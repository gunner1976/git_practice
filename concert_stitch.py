#!/usr/bin/env python3
"""Stitch fan-shot clips of ONE live performance into a multicam rough cut.

    python3 concert_stitch.py --master master.wav --clips clips/ --out cut.mp4

Pipeline: sync every clip to the master audio (onset-envelope correlation,
refined on the waveform), score each clip's picture over time, cut on musical
onsets to the best available angle, render to 1080p with the master audio.
Also writes <out>.edl.json so a human editor can adjust the decisions.

Needs ffmpeg/ffprobe on PATH and numpy.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

SR = 8000          # analysis sample rate
HOP = 80           # envelope hop: 10 ms
ENV_RATE = SR / HOP
FPS = 30
W, H = 1920, 1080
VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi", ".3gp"}


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kw)


def load_audio(path):
    out = run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1",
               "-ar", str(SR), "-f", "s16le", "-"]).stdout
    return np.frombuffer(out, dtype=np.int16).astype(np.float32) / 32768.0


def duration(path):
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
               "-of", "csv=p=0", str(path)]).stdout
    return float(out.strip())


def onset_envelope(x, n_fft=512):
    """Positive spectral flux, z-normalised. Survives phone-mic distortion far
    better than the raw waveform does."""
    if len(x) < n_fft:
        return np.zeros(1, dtype=np.float32)
    n = 1 + (len(x) - n_fft) // HOP
    idx = np.arange(n_fft)[None, :] + HOP * np.arange(n)[:, None]
    mag = np.abs(np.fft.rfft(x[idx] * np.hanning(n_fft), axis=1))
    flux = np.maximum(np.diff(np.log1p(100 * mag), axis=0), 0).sum(axis=1)
    return ((flux - flux.mean()) / (flux.std() + 1e-9)).astype(np.float32)


def xcorr(a, b):
    """Cross-correlation of b against a; returns (lags, values) where lag is
    the position of b's start on a's timeline."""
    n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
    c = np.fft.irfft(np.fft.rfft(a, n) * np.conj(np.fft.rfft(b, n)), n)
    c = np.concatenate([c[-(len(b) - 1):], c[:len(a)]]) if len(b) > 1 else c[:len(a)]
    return np.arange(-(len(b) - 1), len(a)), c


def find_offset(master, m_env, clip):
    """Seconds into the master at which the clip starts, plus a confidence."""
    c_env = onset_envelope(clip)
    lags, c = xcorr(m_env, c_env)
    peak = int(np.argmax(c))
    conf = float((c[peak] - c.mean()) / (c.std() + 1e-9))
    offset = lags[peak] / ENV_RATE

    # Refine to sample accuracy on a 20 s chunk from the middle of the clip.
    win = min(len(clip), 20 * SR)
    c0 = (len(clip) - win) // 2
    m0 = int(round(offset * SR)) + c0
    pad = int(0.05 * SR)
    if m0 - pad >= 0 and m0 + win + pad <= len(master):
        seg_m, seg_c = master[m0 - pad:m0 + win + pad], clip[c0:c0 + win]
        n = 1 << int(np.ceil(np.log2(len(seg_m) + win)))
        X = np.fft.rfft(seg_m, n) * np.conj(np.fft.rfft(seg_c, n))
        g = np.fft.irfft(X / (np.abs(X) + 1e-9), n)[:2 * pad + 1]   # GCC-PHAT
        k = int(np.argmax(g))
        if g[k] > 6 * g.std():
            offset += (k - pad) / SR
    return offset, conf


def visual_scores(path):
    """Per-half-second picture quality: sharp, well exposed, steady is better."""
    w, h = 320, 180
    raw = run(["ffmpeg", "-v", "error", "-i", str(path), "-an",
               "-vf", f"fps=2,scale={w}:{h},format=gray", "-f", "rawvideo", "-"]).stdout
    f = np.frombuffer(raw, dtype=np.uint8).reshape(-1, h, w).astype(np.float32)
    if len(f) == 0:
        return np.zeros(1, dtype=np.float32)
    lap = (4 * f[:, 1:-1, 1:-1] - f[:, :-2, 1:-1] - f[:, 2:, 1:-1]
           - f[:, 1:-1, :-2] - f[:, 1:-1, 2:])
    sharp = np.log1p(lap.var(axis=(1, 2)))
    clipped = ((f < 12) | (f > 243)).mean(axis=(1, 2))
    motion = np.zeros(len(f), dtype=np.float32)
    motion[1:] = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))
    return sharp - 4.0 * clipped - 0.05 * motion


def cut_points(m_env, start, end, min_len, max_len):
    """Cut on the strongest onset inside each [min_len, max_len] window."""
    cuts, t = [start], start
    while end - t > max_len:
        a, b = int((t + min_len) * ENV_RATE), int((t + max_len) * ENV_RATE)
        seg = m_env[a:b]
        t = (a + int(np.argmax(seg))) / ENV_RATE if len(seg) else t + max_len
        t = round(t * FPS) / FPS
        cuts.append(t)
    cuts.append(end)
    return cuts


def choose(clips, cuts):
    """Greedy angle pick per shot: best picture, avoid repeating the last angle,
    spread screen time across contributors."""
    edl, prev, used = [], None, {c["name"]: 0.0 for c in clips}
    for s, e in zip(cuts[:-1], cuts[1:]):
        best, best_score = None, -1e9
        for c in clips:
            if c["start"] > s or c["end"] < e:
                continue
            i0, i1 = int((s - c["start"]) * 2), max(int((e - c["start"]) * 2), int((s - c["start"]) * 2) + 1)
            score = float(c["scores"][i0:i1].mean()) if i0 < len(c["scores"]) else -1e9
            score -= 1.0 * (c["name"] == prev) + 0.02 * used[c["name"]]
            if score > best_score:
                best, best_score = c, score
        if best:
            used[best["name"]] += e - s
            prev = best["name"]
        edl.append({"start": round(s, 4), "end": round(e, 4),
                    "clip": best["name"] if best else None,
                    "clip_in": round(s - best["start"], 4) if best else None})
    return edl


def render(edl, clips_by_name, master, out, t0, tmp):
    vf = (f"split[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,"
          f"crop={W}:{H},boxblur=24:2[bg];"
          f"[b]scale={W}:{H}:force_original_aspect_ratio=decrease[fg];"
          f"[bg][fg]overlay=(W-w)/2:(H-h)/2,fps={FPS},setsar=1,format=yuv420p")
    enc = ["-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", str(FPS)]
    parts = []
    for i, shot in enumerate(edl):
        frames = int(round((shot["end"] - shot["start"]) * FPS))
        if frames <= 0:
            continue
        part = tmp / f"shot{i:04d}.mp4"
        if shot["clip"]:
            src = clips_by_name[shot["clip"]]["path"]
            run(["ffmpeg", "-v", "error", "-y", "-ss", f"{shot['clip_in']:.4f}", "-i", str(src),
                 "-filter_complex", vf, "-frames:v", str(frames), *enc, str(part)])
        else:  # nobody filmed this stretch
            run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi",
                 "-i", f"color=black:s={W}x{H}:r={FPS}", "-frames:v", str(frames),
                 "-pix_fmt", "yuv420p", *enc, str(part)])
        parts.append(part)
    lst = tmp / "list.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in parts))
    total = edl[-1]["end"] - t0
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
         "-ss", f"{t0:.4f}", "-t", f"{total:.4f}", "-i", str(master),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
         "-movflags", "+faststart", str(out)])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--master", required=True, help="clean audio of the same performance")
    ap.add_argument("--clips", required=True, help="folder of fan videos")
    ap.add_argument("--out", default="cut.mp4")
    ap.add_argument("--min-shot", type=float, default=3.0)
    ap.add_argument("--max-shot", type=float, default=7.0)
    ap.add_argument("--min-confidence", type=float, default=8.0,
                    help="reject clips whose sync peak is weaker than this (std devs)")
    ap.add_argument("--edl-only", action="store_true", help="sync and plan, skip rendering")
    args = ap.parse_args()

    paths = sorted(p for p in Path(args.clips).iterdir() if p.suffix.lower() in VIDEO_EXT)
    if not paths:
        sys.exit(f"no video files in {args.clips}")

    master = load_audio(args.master)
    m_env = onset_envelope(master)
    m_dur = len(master) / SR

    clips = []
    for p in paths:
        audio = load_audio(p)
        if len(audio) < 3 * SR:
            print(f"skip  {p.name}: under 3 s of audio")
            continue
        offset, conf = find_offset(master, m_env, audio)
        if conf < args.min_confidence:
            print(f"skip  {p.name}: no confident match (conf {conf:.1f}) - different performance?")
            continue
        dur = duration(p)
        print(f"sync  {p.name}: starts at {offset:8.3f}s  conf {conf:5.1f}  len {dur:.1f}s")
        clips.append({"name": p.name, "path": p, "offset": offset, "conf": conf,
                      "start": offset,
                      "end": offset + dur, "scores": visual_scores(p)})
    if not clips:
        sys.exit("no clips could be synced to the master")

    # Normalise picture scores across clips so they are comparable.
    allv = np.concatenate([c["scores"] for c in clips])
    for c in clips:
        c["scores"] = (c["scores"] - allv.mean()) / (allv.std() + 1e-9)

    t0 = np.ceil(max(0.0, min(c["start"] for c in clips)) * FPS) / FPS
    t1 = np.floor(min(m_dur, max(c["end"] for c in clips)) * FPS) / FPS
    cuts = cut_points(m_env, t0, t1, args.min_shot, args.max_shot)
    # Where no single clip spans a whole shot, also cut where clips begin/end.
    edges = sorted({float(np.ceil(c["start"] * FPS) / FPS) for c in clips}
                   | {float(np.floor(c["end"] * FPS) / FPS) for c in clips})
    full = []
    for s, e in zip(cuts[:-1], cuts[1:]):
        full.append(s)
        if not any(c["start"] <= s and c["end"] >= e for c in clips):
            full += [x for x in edges if s < x < e]
    cuts = full + [cuts[-1]]
    edl = choose(clips, cuts)

    gaps = sum(s["end"] - s["start"] for s in edl if not s["clip"])
    print(f"plan  {len(edl)} shots over {t1 - t0:.1f}s, {len({s['clip'] for s in edl if s['clip']})} "
          f"angles used, {gaps:.1f}s uncovered")

    out = Path(args.out)
    out.with_suffix(".edl.json").write_text(json.dumps({
        "master": str(args.master), "timeline_start": t0, "fps": FPS,
        "clips": [{"name": c["name"], "offset": round(c["offset"], 4),
                   "confidence": round(c["conf"], 1)} for c in clips],
        "shots": edl}, indent=2))
    if args.edl_only:
        return
    with tempfile.TemporaryDirectory() as tmp:
        render(edl, {c["name"]: c for c in clips}, args.master, out, t0, Path(tmp))
    print(f"done  {out}")


if __name__ == "__main__":
    main()
