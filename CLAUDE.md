# KoraLens — Football Match Analyzer

Full-stack app: upload a football match clip → detect/track players and ball →
assign teams → compute possession, passes, turnovers → show annotated video + stats.

## Environment
- Windows, project root: D:\football
- Python venv at D:\football\venv (Python 3.12), torch cu128, GPU: RTX 5050 Laptop (8GB)
- Activate venv: `D:\football\venv\Scripts\activate`
- supervision MUST stay at 0.25.1 (newer versions removed sv.ByteTrack)
- .NET 10 SDK, Node 24
- C: drive is nearly full: keep everything (files, temp, caches) on D:

## Structure
```
D:\football\
  CLAUDE.md
  venv\
  ml-service\        Python FastAPI + analyzer
    models\best.pt                    (player/goalkeeper/referee model, my fine-tuned YOLOv8s)
    models\football-ball-detection.pt (dedicated ball model, single class 0 = "ball")
    analyzer.py
    main.py
  backend\           ASP.NET Core 10 Web API (FootballAnalyzer.Api), already scaffolded with controllers
  frontend\          React 19 + Vite + TypeScript, already scaffolded
                     (axios, @microsoft/signalr, recharts, react-router-dom installed)
```

## ML pipeline (already validated in Colab — keep this logic and these values)
- Player model classes: 0 ball, 1 goalkeeper, 2 player, 3 referee.
  Use it for people only (ignore its ball class): imgsz=1280, conf=0.3.
- Ball model: imgsz=1280, conf=0.1, keep only the highest-confidence ball per frame.
- Tracking: sv.ByteTrack on people after with_nms(0.5, class_agnostic=True),
  minimum_matching_threshold=0.9, minimum_consecutive_frames=3 (cuts ID churn on low-res clips).
- Team assignment:
  - shirt_color(): crop rows 15%–50% of box height and columns 25%–75% of width,
    remove grass pixels (HSV H 35–85 and S > 50), convert the rest to LAB, take the median.
  - Fit KMeans(2, n_init=10) on shirt colors of players from frames sampled every 30 frames.
  - Per tracker_id: rolling majority over the last 15 sightings (not frozen after the first N,
    so the ring follows the shirt when an ID jumps to another player). Raw LAB stays: chroma-only
    (a, b) breaks dark-vs-white kits.
  - Goalkeeper → team whose players' mean foot position is closest.
  - Referees get team index 2.
- Possession: nearest player/goalkeeper foot (BOTTOM_CENTER) to ball center;
  counts only if distance < 0.8 × that player's box height.
- Holder change: new candidate must hold the ball for STABLE=5 consecutive frames if same team
  (pass) or TURNOVER_STABLE = int(fps * 0.5) frames if other team (turnover).
- Possession % = frames each team held the ball / total held frames.
- Outputs:
  - Annotated video: ellipses colored by team (team0 #00BFFF, team1 #FF1493, referee #FFD700),
    track IDs, white triangle on ball, red triangle on current holder, stats box bottom-right.
    Re-encode to H.264 with ffmpeg so browsers can play it.
  - Stats JSON (contract below).
- Reference result on sample clip 2e57b9_0.mp4: ball detected ~82% of frames,
  team1 4 passes, team0 1 turnover lost, possession ~23/77.

## Stats JSON contract
```json
{
  "possession_percent": {"team_0": 23.0, "team_1": 77.0},
  "passes": {"team_0": 0, "team_1": 4},
  "turnovers_lost": {"team_0": 1, "team_1": 0},
  "ball_detection_rate": 0.82,
  "team_colors": {"team_0": "#RRGGBB", "team_1": "#RRGGBB"},
  "events": [
    {"frame": 351, "time": 14.04, "type": "pass", "team": 1, "from": 1, "to": 13}
  ]
}
```
team_colors = real shirt colors (convert KMeans LAB centers back to RGB hex).

## FastAPI (ml-service)
- analyze(video_path, output_path, progress_cb) → stats dict. Models load once at startup.
- POST /jobs (multipart video) → {job_id}. Background worker, one job at a time (single GPU).
- GET /jobs/{id} → {status: queued|processing|done|failed, progress: 0–100, error?}
- GET /jobs/{id}/result → stats JSON
- GET /jobs/{id}/video → annotated mp4
- Store uploads and outputs under ml-service\storage\ (on D:).

## ASP.NET Core backend
- Database: SQLite for now (Microsoft.EntityFrameworkCore.Sqlite),
  connection string: `Data Source=koralens.db`.
  Keep the DbContext provider-agnostic so we can switch to SQL Server later.
- Entity Match: Id, Title, CreatedAt, Status, Progress, OriginalVideoPath, AnnotatedVideoPath,
  StatsJson, MlJobId, Error.
- POST /api/matches (upload) → saves file, creates Match, sends video to ML service.
- GET /api/matches, GET /api/matches/{id}, GET /api/matches/{id}/video (supports range requests).
- BackgroundService polls the ML job and pushes progress via SignalR hub /hubs/matches
  (event "MatchProgress": matchId, status, progress).
- Clean layering: Controllers → Services → Data, DTOs for responses.
- CORS for the React dev server (http://localhost:5173). Backend dev URL: http://localhost:5218.
- ML service base URL in appsettings.json (default http://localhost:8000).

## React frontend
- Pages: Upload (with live progress from SignalR), Matches list, Match details.
- Match details: annotated video, possession bar/pie (Recharts), passes and turnovers per team,
  events timeline (click an event → seek video to that time).
- Axios for REST, @microsoft/signalr for progress. Use team_colors from the stats.

## Build order (one phase at a time — run and test before moving on)
1. ml-service/analyzer.py runnable from CLI on a sample video:
   `python analyzer.py --video <path> --out <path>` → prints stats, writes JSON + mp4.
2. FastAPI endpoints around it.
3. ASP.NET Core API + DB + SignalR.
4. React UI.
5. Later: Arabic AI match report from stats JSON, pass network graph, Docker Compose, README,
   switch database from SQLite to SQL Server (UseSqlServer) before final release.

## Working rules
- Explain briefly what you changed and how to run/test it after each phase.
- Don't change ML thresholds without saying why.

## Status
- Phases 1–4 done and verified (analyzer, FastAPI, ASP.NET Core backend, React UI).
- Reference result on 2e57b9_0.mp4 (local, accepted): ball 82%, possession 42.5/57.5,
  passes 2/3, team0 1 turnover lost.
- Windows page file is now 4–8 GB on C: (earlier CUDA/ffmpeg OOM errors were system RAM, not GPU).
- Current issue (real World Cup clip, Portugal red vs Uzbekistan white):
  team assignment is mixed, and tracker IDs churn heavily (>470 IDs in 39 s).
- Next: fix team assignment + tracking, then long video / full match support,
  