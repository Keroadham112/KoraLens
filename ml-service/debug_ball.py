"""Ball-detection diagnostics (kept separate from analyzer.py).

    python debug_ball.py [--video samples/2e57b9_0.mp4] [--frames 100 375 600]

Prints VideoInfo + container codec, saves raw sample frames and frames with
both models' detections drawn to samples/debug/.
"""

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path

import cv2
import supervision as sv

from analyzer import (BALL_CONF, BALL_ID, BALL_IMGSZ, PLAYER_CONF, PLAYER_IMGSZ,
                      ffmpeg_exe, load_models)

BASE_DIR = Path(__file__).resolve().parent
DEBUG_DIR = BASE_DIR / "samples" / "debug"


def container_info(video: str) -> str:
    out = subprocess.run([ffmpeg_exe(), "-hide_banner", "-i", video],
                         capture_output=True, text=True).stderr
    return "\n".join(l.strip() for l in out.splitlines() if l.strip().startswith(("Input", "Stream")))


def read_frame(video: str, index: int):
    cap = cv2.VideoCapture(video)
    cap.set(cv2.CAP_PROP_POS_FRAMES, index)
    ok, frame = cap.read()
    cap.release()
    return frame if ok else None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", default=str(BASE_DIR / "samples" / "2e57b9_0.mp4"))
    parser.add_argument("--frames", type=int, nargs="+", default=[100, 375, 600])
    args = parser.parse_args()

    info = sv.VideoInfo.from_video_path(args.video)
    print(f"VideoInfo: {info.width}x{info.height} @ {info.fps} fps, {info.total_frames} frames")
    print(container_info(args.video))

    DEBUG_DIR.mkdir(parents=True, exist_ok=True)
    models = load_models()
    box = sv.BoxAnnotator(color=sv.Color.from_hex("#00FF00"), thickness=2)
    ball_box = sv.BoxAnnotator(color=sv.Color.RED, thickness=3)
    label = sv.LabelAnnotator(color=sv.Color.RED, text_scale=0.6)

    for idx in args.frames:
        frame = read_frame(args.video, idx)
        if frame is None:
            print(f"frame {idx}: could not read")
            continue
        cv2.imwrite(str(DEBUG_DIR / f"frame_{idx:04d}_raw.jpg"), frame)

        player = sv.Detections.from_ultralytics(
            models.player(frame, imgsz=PLAYER_IMGSZ, conf=PLAYER_CONF, verbose=False)[0])
        # Low conf on purpose, to show near-misses; labels carry the confidence.
        ball = sv.Detections.from_ultralytics(
            models.ball(frame, imgsz=BALL_IMGSZ, conf=0.01, verbose=False)[0])
        player_ball = sv.Detections.from_ultralytics(
            models.player(frame, imgsz=PLAYER_IMGSZ, conf=0.01, verbose=False)[0])
        player_ball = player_ball[player_ball.class_id == BALL_ID]

        scene = box.annotate(frame.copy(), player[player.class_id != BALL_ID])
        both = sv.Detections.merge([ball, player_ball])
        labels = ([f"ballmodel {c:.2f}" for c in ball.confidence]
                  + [f"best.pt {c:.2f}" for c in player_ball.confidence])
        scene = ball_box.annotate(scene, both)
        scene = label.annotate(scene, both, labels=labels)
        cv2.imwrite(str(DEBUG_DIR / f"frame_{idx:04d}_detections.jpg"), scene)

        print(f"frame {idx}: people={int((player.class_id != BALL_ID).sum())}  "
              f"ball model conf>={BALL_CONF}: {int((ball.confidence >= BALL_CONF).sum())} "
              f"(any>=0.01: {[round(float(c), 2) for c in ball.confidence]})  "
              f"best.pt ball: {[round(float(c), 2) for c in player_ball.confidence]}")
    print(f"saved to {DEBUG_DIR}")


if __name__ == "__main__":
    main()
