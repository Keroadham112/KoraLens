"""KoraLens ML service: FastAPI job API around analyzer.analyze().

    cd D:\\football\\ml-service
    ..\\venv\\Scripts\\python.exe -m uvicorn main:app --port 8000
"""

from __future__ import annotations

import json
import logging
import queue
import shutil
import tempfile
import threading
import traceback
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / "storage"
JOBS_DIR = STORAGE_DIR / "jobs"
TMP_DIR = STORAGE_DIR / "tmp"

# C: is nearly full: keep multipart spooling and other temp files on D:.
TMP_DIR.mkdir(parents=True, exist_ok=True)
tempfile.tempdir = str(TMP_DIR)

import analyzer  # noqa: E402  (after tempdir is set)

log = logging.getLogger("ml-service")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

INPUT_NAME, VIDEO_NAME, STATS_NAME, STATE_NAME = "input", "output.mp4", "stats.json", "job.json"
UPLOAD_CHUNK = 1024 * 1024


class JobStore:
    """In-memory job table mirrored to storage/jobs/{id}/job.json."""

    def __init__(self, root: Path):
        self.root = root
        self.jobs: dict[str, dict] = {}
        self.lock = threading.Lock()

    def dir(self, job_id: str) -> Path:
        return self.root / job_id

    def create(self, job_id: str, filename: str) -> dict:
        job = {
            "job_id": job_id,
            "status": "queued",
            "progress": 0,
            "filename": filename,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        with self.lock:
            self.jobs[job_id] = job
            self._save(job)
        return dict(job)

    def get(self, job_id: str) -> dict | None:
        with self.lock:
            job = self.jobs.get(job_id)
            return dict(job) if job else None

    def update(self, job_id: str, persist: bool = True, **fields) -> None:
        with self.lock:
            job = self.jobs[job_id]
            job.update(fields)
            if persist:
                self._save(job)

    def claim(self, job_id: str) -> bool:
        """Mark a queued job as processing; False if it was deleted while waiting in the queue."""
        with self.lock:
            job = self.jobs.get(job_id)
            if job is None:
                return False
            job.update(status="processing", progress=0, started_at=datetime.now(timezone.utc).isoformat())
            self._save(job)
            return True

    def delete(self, job_id: str) -> dict | None:
        """Forget a job and remove its files; returns the job, or None if unknown.
        Raises HTTP 409 while it is processing (the GPU run can't be cancelled)."""
        with self.lock:
            job = self.jobs.get(job_id)
            if job is None:
                return None
            if job["status"] == "processing":
                raise HTTPException(status_code=409, detail="job is processing")
            del self.jobs[job_id]
        shutil.rmtree(self.dir(job_id), ignore_errors=True)
        return job

    def _save(self, job: dict) -> None:
        path = self.dir(job["job_id"]) / STATE_NAME
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(job, indent=2), encoding="utf-8")
        tmp.replace(path)

    def load(self) -> list[str]:
        """Reload jobs from disk; returns ids of jobs that still need processing."""
        pending = []
        for state in sorted(self.root.glob(f"*/{STATE_NAME}")):
            try:
                job = json.loads(state.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                log.warning("skipping unreadable job state %s", state)
                continue
            if job["status"] == "processing":
                job.update(status="failed", error="interrupted by service restart")
            self.jobs[job["job_id"]] = job
            self._save(job)
            if job["status"] == "queued":
                pending.append(job["job_id"])
        return pending


store = JobStore(JOBS_DIR)
job_queue: queue.Queue[str | None] = queue.Queue()


def worker(models: analyzer.Models) -> None:
    """Single GPU worker: processes one job at a time."""
    while (job_id := job_queue.get()) is not None:
        job_dir = store.dir(job_id)
        if not store.claim(job_id):
            continue
        log.info("job %s: processing", job_id)

        def progress(p: float) -> None:
            store.update(job_id, persist=False, progress=int(min(max(p, 0), 99)))

        try:
            stats = analyzer.analyze(str(job_dir / INPUT_NAME), str(job_dir / VIDEO_NAME),
                                     progress, models=models)
            (job_dir / STATS_NAME).write_text(json.dumps(stats, indent=2), encoding="utf-8")
            store.update(job_id, status="done", progress=100,
                         finished_at=datetime.now(timezone.utc).isoformat())
            log.info("job %s: done", job_id)
        except Exception as exc:  # report any analyzer failure on the job
            log.error("job %s: failed\n%s", job_id, traceback.format_exc())
            store.update(job_id, status="failed", error=f"{type(exc).__name__}: {exc}",
                         finished_at=datetime.now(timezone.utc).isoformat())


@asynccontextmanager
async def lifespan(app: FastAPI):
    JOBS_DIR.mkdir(parents=True, exist_ok=True)
    log.info("loading models...")
    models = analyzer.load_models()
    for job_id in store.load():
        job_queue.put(job_id)
    thread = threading.Thread(target=worker, args=(models,), name="analyzer-worker", daemon=True)
    thread.start()
    log.info("ready")
    yield
    job_queue.put(None)


app = FastAPI(title="KoraLens ML service", lifespan=lifespan)


def require_job(job_id: str) -> dict:
    job = store.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="job not found")
    return job


def require_done(job_id: str) -> dict:
    job = require_job(job_id)
    if job["status"] != "done":
        raise HTTPException(status_code=409, detail=f"job is {job['status']}")
    return job


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "queued": job_queue.qsize()}


@app.post("/jobs", status_code=202)
def create_job(video: UploadFile = File(...)) -> dict:
    job_id = uuid.uuid4().hex
    job_dir = store.dir(job_id)
    job_dir.mkdir(parents=True)
    try:
        with open(job_dir / INPUT_NAME, "wb") as f:
            shutil.copyfileobj(video.file, f, UPLOAD_CHUNK)
    except OSError:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise
    if (job_dir / INPUT_NAME).stat().st_size == 0:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="empty upload")

    store.create(job_id, video.filename or INPUT_NAME)
    job_queue.put(job_id)
    log.info("job %s: queued (%s)", job_id, video.filename)
    return {"job_id": job_id}


@app.get("/jobs/{job_id}")
def get_job(job_id: str) -> dict:
    job = require_job(job_id)
    body = {"status": job["status"], "progress": job["progress"]}
    if job.get("error"):
        body["error"] = job["error"]
    return body


@app.get("/jobs/{job_id}/result")
def get_result(job_id: str) -> dict:
    require_done(job_id)
    return json.loads((store.dir(job_id) / STATS_NAME).read_text(encoding="utf-8"))


@app.get("/jobs/{job_id}/video")
def get_video(job_id: str) -> FileResponse:
    require_done(job_id)
    return FileResponse(store.dir(job_id) / VIDEO_NAME, media_type="video/mp4",
                        filename=f"{job_id}.mp4")


@app.delete("/jobs/{job_id}", status_code=204)
def delete_job(job_id: str) -> None:
    if store.delete(job_id) is None:
        raise HTTPException(status_code=404, detail="job not found")
    log.info("job %s: deleted", job_id)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
