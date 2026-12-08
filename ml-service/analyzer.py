
"""KoraLens match analyzer.

Detect/track players and ball, assign teams, compute possession, passes and
turnovers, and write an annotated H.264 video plus a stats JSON.

CLI:
    python analyzer.py --video <path> --out <path.mp4> [--json <path.json>]
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from collections import Counter, deque
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import cv2
import numpy as np
import supervision as sv
from sklearn.cluster import KMeans
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
PLAYER_MODEL_PATH = MODELS_DIR / "best.pt"
BALL_MODEL_PATH = MODELS_DIR / "football-ball-detection.pt"

# Player model classes
BALL_ID, GOALKEEPER_ID, PLAYER_ID, REFEREE_ID = 0, 1, 2, 3

# Detection settings (validated in Colab)
PLAYER_IMGSZ, PLAYER_CONF = 1280, 0.3
BALL_IMGSZ, BALL_CONF = 1280, 0.1
NMS_THRESHOLD = 0.5

# Tracking. A track must be seen on 3 consecutive frames before it gets an ID, so one-frame
# false detections no longer burn ID numbers; a looser IoU match (0.9 vs default 0.8) keeps
# small/low-res players on their track. Halved ID churn on a 940x528 broadcast clip.
TRACK_MATCH_THRESHOLD = 0.9
TRACK_MIN_CONSECUTIVE = 3

# Team assignment
KMEANS_SAMPLE_STRIDE = 30
# Rolling majority over the last N sightings (not frozen after the first N): when an ID
# jumps to a player of the other team after a crossing, the ring follows the new shirt.
VOTE_WINDOW = 15
REFEREE_TEAM = 2

# Possession
POSSESSION_DIST_RATIO = 0.8
STABLE = 5
# No pass/turnover events while the tracker is still settling at the start of a clip
# (IDs swap in the first frames and produce fake passes). Possession is still counted.
EVENT_WARMUP_SECONDS = 0.5

TEAM_DRAW_COLORS = ["#00BFFF", "#FF1493", "#FFD700"]  # team0, team1, referee

ProgressCallback = Callable[[float], None]


@dataclass
class Models:
    player: YOLO
    ball: YOLO


def load_models(player_path: Path = PLAYER_MODEL_PATH, ball_path: Path = BALL_MODEL_PATH) -> Models:
    """Load both YOLO models once; reuse the result across analyze() calls."""
    return Models(player=YOLO(str(player_path)), ball=YOLO(str(ball_path)))


# ---------------------------------------------------------------- detection

def detect_people(models: Models, frame: np.ndarray) -> sv.Detections:
    result = models.player(frame, imgsz=PLAYER_IMGSZ, conf=PLAYER_CONF, verbose=False)[0]
    detections = sv.Detections.from_ultralytics(result)
    detections = detections[detections.class_id != BALL_ID]
    return detections.with_nms(threshold=NMS_THRESHOLD, class_agnostic=True)


def detect_ball(models: Models, frame: np.ndarray) -> sv.Detections:
    result = models.ball(frame, imgsz=BALL_IMGSZ, conf=BALL_CONF, verbose=False)[0]
    detections = sv.Detections.from_ultralytics(result)
    if len(detections) > 1:
        detections = detections[[int(np.argmax(detections.confidence))]]
    return detections


# ------------------------------------------------------------ team colours

def shirt_color(frame: np.ndarray, xyxy: np.ndarray) -> np.ndarray | None:
    """Median LAB colour of the shirt region of a box, with grass pixels removed."""
    x1, y1, x2, y2 = xyxy.astype(int)
    h, w = y2 - y1, x2 - x1
    crop = frame[max(y1 + int(0.15 * h), 0):max(y1 + int(0.50 * h), 0),
                 max(x1 + int(0.25 * w), 0):max(x1 + int(0.75 * w), 0)]
    if crop.size == 0:
        return None
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV).reshape(-1, 3)
    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).reshape(-1, 3)
    grass = (hsv[:, 0] >= 35) & (hsv[:, 0] <= 85) & (hsv[:, 1] > 50)
    pixels = lab[~grass]
    if len(pixels) == 0:
        return None
    return np.median(pixels, axis=0)


def fit_team_kmeans(models: Models, video_path: str) -> KMeans:
    colors = []
    for frame in sv.get_video_frames_generator(video_path, stride=KMEANS_SAMPLE_STRIDE):
        people = detect_people(models, frame)
        for xyxy in people.xyxy[people.class_id == PLAYER_ID]:
            color = shirt_color(frame, xyxy)
            if color is not None:
                colors.append(color)
    if len(colors) < 2:
        raise RuntimeError("Not enough player detections to fit team colours")
    return KMeans(n_clusters=2, n_init=10).fit(np.array(colors))


def lab_to_hex(lab: np.ndarray) -> str:
    pixel = np.clip(np.round(lab), 0, 255).astype(np.uint8).reshape(1, 1, 3)
    b, g, r = cv2.cvtColor(pixel, cv2.COLOR_LAB2BGR)[0, 0]
    return f"#{r:02X}{g:02X}{b:02X}"


class TeamAssigner:
    """Majority vote of the last VOTE_WINDOW shirt-colour predictions per track."""

    def __init__(self, kmeans: KMeans):
        self.kmeans = kmeans
        self.votes: dict[int, deque[int]] = {}

    def team_for(self, frame: np.ndarray, tracker_id: int, xyxy: np.ndarray) -> int | None:
        votes = self.votes.setdefault(tracker_id, deque(maxlen=VOTE_WINDOW))
        color = shirt_color(frame, xyxy)
        if color is not None:
            votes.append(int(self.kmeans.predict(color.reshape(1, -1))[0]))
        if not votes:
            return None
        return Counter(votes).most_common(1)[0][0]


def assign_teams(frame: np.ndarray, people: sv.Detections, assigner: TeamAssigner) -> np.ndarray:
    """Team index per detection: 0/1 for players and goalkeepers, 2 for referees, -1 unknown."""
    teams = np.full(len(people), -1, dtype=int)
    for i, (xyxy, cls, tid) in enumerate(zip(people.xyxy, people.class_id, people.tracker_id)):
        if cls == PLAYER_ID:
            team = assigner.team_for(frame, int(tid), xyxy)
            teams[i] = -1 if team is None else team
        elif cls == REFEREE_ID:
            teams[i] = REFEREE_TEAM

    # Goalkeepers join the team whose players' mean foot position is closest.
    feet = people.get_anchors_coordinates(sv.Position.BOTTOM_CENTER)
    centroids = {
        t: feet[(people.class_id == PLAYER_ID) & (teams == t)].mean(axis=0)
        for t in (0, 1)
        if np.any((people.class_id == PLAYER_ID) & (teams == t))
    }
    if centroids:
        for i in np.where(people.class_id == GOALKEEPER_ID)[0]:
            teams[i] = min(centroids, key=lambda t: np.linalg.norm(feet[i] - centroids[t]))
    return teams


# --------------------------------------------------------------- possession

class PossessionTracker:
    def __init__(self, fps: float):
        self.fps = fps
        self.turnover_stable = int(fps * 0.5)
        self.event_warmup_frames = int(fps * EVENT_WARMUP_SECONDS)
        self.holder: tuple[int, int] | None = None  # (tracker_id, team)
        self.candidate: tuple[int, int] | None = None
        self.candidate_since = 0
        self.candidate_count = 0
        self.held_frames = [0, 0]
        self.passes = [0, 0]
        self.turnovers_lost = [0, 0]
        self.events: list[dict] = []

    @staticmethod
    def find_raw_holder(people: sv.Detections, teams: np.ndarray, ball: sv.Detections) -> tuple[int, int] | None:
        if len(ball) == 0:
            return None
        mask = np.isin(people.class_id, [PLAYER_ID, GOALKEEPER_ID]) & np.isin(teams, [0, 1])
        if not np.any(mask):
            return None
        ball_center = ball.get_anchors_coordinates(sv.Position.CENTER)[0]
        feet = people.get_anchors_coordinates(sv.Position.BOTTOM_CENTER)[mask]
        heights = (people.xyxy[mask, 3] - people.xyxy[mask, 1])
        dists = np.linalg.norm(feet - ball_center, axis=1)
        i = int(np.argmin(dists))
        if dists[i] >= POSSESSION_DIST_RATIO * heights[i]:
            return None
        return int(people.tracker_id[mask][i]), int(teams[mask][i])

    def update(self, frame_idx: int, raw: tuple[int, int] | None) -> None:
        if raw is None:
            self.candidate, self.candidate_count = None, 0
            return

        if self.holder is None:
            self.holder = raw
        elif raw[0] != self.holder[0]:
            if raw != self.candidate:
                self.candidate, self.candidate_since, self.candidate_count = raw, frame_idx, 0
            self.candidate_count += 1
            same_team = raw[1] == self.holder[1]
            needed = STABLE if same_team else self.turnover_stable
            if self.candidate_count >= needed:
                self._change_holder(raw, same_team)
        else:
            self.candidate, self.candidate_count = None, 0

        self.held_frames[self.holder[1]] += 1

    def _change_holder(self, new: tuple[int, int], same_team: bool) -> None:
        old_id, old_team = self.holder
        self.holder = new
        self.candidate, self.candidate_count = None, 0
        if self.candidate_since < self.event_warmup_frames:
            return
        if same_team:
            self.passes[old_team] += 1
            event_type, team = "pass", old_team
        else:
            self.turnovers_lost[old_team] += 1
            event_type, team = "turnover", old_team
        self.events.append({
            "frame": self.candidate_since,
            "time": round(self.candidate_since / self.fps, 2),
            "type": event_type,
            "team": team,
            "from": old_id,
            "to": new[0],
        })

    def possession_percent(self) -> list[float]:
        total = sum(self.held_frames)
        if total == 0:
            return [0.0, 0.0]
        return [round(100 * f / total, 1) for f in self.held_frames]


# --------------------------------------------------------------- annotation

class FrameAnnotator:
    def __init__(self):
        palette = sv.ColorPalette.from_hex(TEAM_DRAW_COLORS)
        self.ellipse = sv.EllipseAnnotator(color=palette, thickness=2)
        self.label = sv.LabelAnnotator(
            color=palette, text_color=sv.Color.BLACK,
            text_position=sv.Position.BOTTOM_CENTER, text_scale=0.5, text_padding=4,
        )
        self.ball_triangle = sv.TriangleAnnotator(color=sv.Color.WHITE, base=20, height=17)
        self.holder_triangle = sv.TriangleAnnotator(color=sv.Color.RED, base=22, height=18)

    def annotate(self, frame: np.ndarray, people: sv.Detections, teams: np.ndarray,
                 ball: sv.Detections, holder_id: int | None, stats: PossessionTracker) -> np.ndarray:
        scene = frame.copy()
        known = teams >= 0
        shown, shown_teams = people[known], teams[known]
        if len(shown):
            scene = self.ellipse.annotate(scene, shown, custom_color_lookup=shown_teams)
            labels = [f"#{tid}" for tid in shown.tracker_id]
            scene = self.label.annotate(scene, shown, labels=labels, custom_color_lookup=shown_teams)
        if len(ball):
            scene = self.ball_triangle.annotate(scene, ball)
        if holder_id is not None:
            holder = people[people.tracker_id == holder_id]
            if len(holder):
                scene = self.holder_triangle.annotate(scene, holder)
        self._stats_box(scene, stats)
        return scene

    @staticmethod
    def _stats_box(scene: np.ndarray, stats: PossessionTracker) -> None:
        h, w = scene.shape[:2]
        box_w, box_h, margin = 360, 120, 20
        x1, y1 = w - box_w - margin, h - box_h - margin
        overlay = scene.copy()
        cv2.rectangle(overlay, (x1, y1), (x1 + box_w, y1 + box_h), (255, 255, 255), -1)
        cv2.addWeighted(overlay, 0.7, scene, 0.3, 0, dst=scene)

        pct = stats.possession_percent()
        lines = [("Possession / Passes / Lost", (0, 0, 0))]
        for t in (0, 1):
            color = sv.Color.from_hex(TEAM_DRAW_COLORS[t]).as_bgr()
            lines.append((
                f"Team {t}: {pct[t]:5.1f}%  P {stats.passes[t]}  L {stats.turnovers_lost[t]}",
                color,
            ))
        for i, (text, color) in enumerate(lines):
            cv2.putText(scene, text, (x1 + 12, y1 + 30 + i * 32),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2, cv2.LINE_AA)


# ------------------------------------------------------------------- ffmpeg

def ffmpeg_exe() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def reencode_h264(src: Path, dst: Path) -> None:
    # x264 buffers frames per thread; capping threads keeps peak RAM low on a busy 16 GB laptop.
    cmd = [
        ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(src),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-threads", "4",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dst),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, errors="replace")
    if result.returncode != 0:
        # Keep ffmpeg's own message (e.g. "malloc ... failed") so the UI can explain the failure.
        raise RuntimeError(f"ffmpeg re-encode failed (exit {result.returncode}): {result.stderr.strip()[-1500:]}")


# ----------------------------------------------------------------- pipeline

def analyze(video_path: str, output_path: str, progress_cb: ProgressCallback | None = None,
            models: Models | None = None) -> dict:
    """Run the full pipeline; writes the annotated H.264 mp4 to output_path and returns stats."""
    models = models or load_models()
    report = progress_cb or (lambda _: None)

    video_info = sv.VideoInfo.from_video_path(video_path)
    fps = video_info.fps or 25
    total_frames = video_info.total_frames or 1

    report(0)
    kmeans = fit_team_kmeans(models, video_path)
    report(5)

    assigner = TeamAssigner(kmeans)
    tracker = sv.ByteTrack(frame_rate=int(round(fps)),
                           minimum_matching_threshold=TRACK_MATCH_THRESHOLD,
                           minimum_consecutive_frames=TRACK_MIN_CONSECUTIVE)
    possession = PossessionTracker(fps)
    annotator = FrameAnnotator()

    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    raw_path = output_path.with_name(output_path.stem + ".raw.mp4")

    ball_frames = 0
    frame_count = 0
    with sv.VideoSink(str(raw_path), video_info=video_info, codec="mp4v") as sink:
        for frame_idx, frame in enumerate(sv.get_video_frames_generator(video_path)):
            people = tracker.update_with_detections(detect_people(models, frame))
            ball = detect_ball(models, frame)
            ball_frames += int(len(ball) > 0)

            teams = assign_teams(frame, people, assigner)
            possession.update(frame_idx, PossessionTracker.find_raw_holder(people, teams, ball))

            holder_id = possession.holder[0] if possession.holder else None
            sink.write_frame(annotator.annotate(frame, people, teams, ball, holder_id, possession))

            frame_count += 1
            if frame_idx % 10 == 0:
                report(5 + 90 * frame_idx / total_frames)

    reencode_h264(raw_path, output_path)
    raw_path.unlink(missing_ok=True)
    report(100)

    pct = possession.possession_percent()
    return {
        "possession_percent": {"team_0": pct[0], "team_1": pct[1]},
        "passes": {"team_0": possession.passes[0], "team_1": possession.passes[1]},
        "turnovers_lost": {"team_0": possession.turnovers_lost[0], "team_1": possession.turnovers_lost[1]},
        "ball_detection_rate": round(ball_frames / max(frame_count, 1), 3),
        "team_colors": {f"team_{t}": lab_to_hex(kmeans.cluster_centers_[t]) for t in (0, 1)},
        "events": possession.events,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="KoraLens football match analyzer")
    parser.add_argument("--video", required=True, help="input video path")
    parser.add_argument("--out", required=True, help="annotated output mp4 path")
    parser.add_argument("--json", help="stats JSON path (default: <out>.json)")
    args = parser.parse_args(argv)

    if not os.path.isfile(args.video):
        parser.error(f"video not found: {args.video}")
    json_path = Path(args.json) if args.json else Path(args.out).with_suffix(".json")

    def progress(p: float) -> None:
        print(f"\rprogress: {p:5.1f}%", end="", file=sys.stderr, flush=True)

    stats = analyze(args.video, args.out, progress)
    print(file=sys.stderr)

    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(json.dumps(stats, indent=2))
    print(f"video: {args.out}\nstats: {json_path}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
