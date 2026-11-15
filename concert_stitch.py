#!/usr/bin/env python3
"""Stitch fan-shot concert clips into one multicam cut laid over a single audio track.

    python3 concert_stitch.py --master song.m4a --clips clips/ --out cut.mp4

Two ways of placing clips on the timeline:

  --mode song  (default)  Clips can come from ANY show. Each clip is matched to
               the point of the song it captures (chroma features + local
               alignment), so tempo and key differences between nights are
               absorbed; the picture is gently sped up / slowed down to fit.
  --mode show  All clips are of the SAME performance as the master audio.
               Rigid, sample-accurate sync.

Then: score each clip's picture over time, cut on musical onsets to the best
available angle, render 1080p with the master audio on top. Also writes
<out>.edl.json so the decisions can be inspected or hand-edited.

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
HOP = 80           # onset envelope hop: 10 ms
ENV_RATE = SR / HOP
C_HOP = 800        # chroma hop: 100 ms
C_RATE = SR / C_HOP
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


# ---------------------------------------------------------------- same-show sync

def onset_envelope(x, n_fft=512):
    """Positive spectral flux, z-normalised. Survives phone-mic distortion far
    better than the raw waveform does."""
    if len(x) < n_fft:
        return np.zeros(1, dtype=np.float32)
    n = 1 + (len(x) - n_fft) // HOP
    win = np.hanning(n_fft).astype(np.float32)
    flux, prev = np.zeros(n, dtype=np.float32), None
    for a in range(0, n, 4096):                       # chunked to bound memory
        idx = np.arange(n_fft)[None, :] + HOP * np.arange(a, min(a + 4096, n))[:, None]
        mag = np.log1p(100 * np.abs(np.fft.rfft(x[idx] * win, axis=1)))
        full = mag if prev is None else np.vstack([prev, mag])
        d = np.maximum(np.diff(full, axis=0), 0).sum(axis=1)
        flux[a + (prev is None):a + (prev is None) + len(d)] = d
        prev = mag[-1:]
    return ((flux - flux.mean()) / (flux.std() + 1e-9)).astype(np.float32)


def xcorr(a, b):
    """Cross-correlation of b against a; lag = position of b's start on a."""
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


# ------------------------------------------------------- any-show song alignment

def chroma(x, n_fft=2048):
    """12-bin pitch-class profile at 10 Hz: what notes are sounding, regardless
    of who recorded it or how loud the crowd is."""
    if len(x) < n_fft:
        return np.zeros((1, 12), dtype=np.float32)
    freqs = np.fft.rfftfreq(n_fft, 1 / SR)
    keep = (freqs >= 65) & (freqs <= 2000)
    pc = (np.round(12 * np.log2(freqs[keep] / 440.0)).astype(int) + 69) % 12
    fold = np.zeros((keep.sum(), 12), dtype=np.float32)
    fold[np.arange(keep.sum()), pc] = 1
    n = 1 + (len(x) - n_fft) // C_HOP
    win = np.hanning(n_fft).astype(np.float32)
    out = np.zeros((n, 12), dtype=np.float32)
    for a in range(0, n, 1024):
        idx = np.arange(n_fft)[None, :] + C_HOP * np.arange(a, min(a + 1024, n))[:, None]
        p = np.abs(np.fft.rfft(x[idx] * win, axis=1))[:, keep] ** 2
        out[a:a + len(p)] = p @ fold
    out = np.log1p(1000 * out / (out.max() + 1e-12))
    k = np.ones(5, dtype=np.float32) / 5                       # 0.5 s smoothing
    out = np.stack([np.convolve(out[:, i], k, mode="same") for i in range(12)], axis=1)
    out -= out.mean(axis=1, keepdims=True)
    return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-9)


def local_align(gain, want_path=True):
    """Smith-Waterman over a clip-by-song similarity matrix with steps
    (1,1) (2,1) (1,2): finds the best stretch of clip that follows a stretch of
    song at 0.5x-2x tempo, ignoring anything before/after (banter, applause)."""
    n, m = gain.shape
    S = np.zeros((n, m), dtype=np.float32)
    ptr = np.zeros((n, m), dtype=np.int8) if want_path else None
    zero = np.zeros(m, dtype=np.float32)
    for i in range(n):
        p1 = S[i - 1] if i >= 1 else zero
        p2 = S[i - 2] if i >= 2 else zero
        cand = np.zeros((3, m), dtype=np.float32)
        cand[0, 1:] = p1[:-1]            # clip +1, song +1
        cand[1, 1:] = p2[:-1]            # clip +2, song +1  (band playing slower)
        cand[2, 2:] = p1[:-2]            # clip +1, song +2  (band playing faster)
        best = cand.max(axis=0)
        S[i] = np.maximum(best + gain[i], 0)
        if want_path:
            ptr[i] = cand.argmax(axis=0)
    score = float(S.max())
    if not want_path:
        return score, None
    i, j = np.unravel_index(int(S.argmax()), S.shape)
    path = []
    while i >= 0 and j >= 0 and S[i, j] > 0:
        path.append((i, j))
        di, dj = ((1, 1), (2, 1), (1, 2))[ptr[i, j]]
        i, j = i - di, j - dj
    return score, np.array(path[::-1])


def align_to_song(ref_ch, clip_ch):
    """Map a clip onto the song. Returns (song_times, clip_times, quality,
    semitone_shift) or None."""
    def gain_for(shift, step):
        c = np.roll(clip_ch[::step], shift, axis=1)
        sim = c @ ref_ch[::step].T
        return sim - np.percentile(sim, 90)       # only clearly-similar frames score
    # Bands often tune down live: try all 12 transpositions on a coarse grid.
    shift = max(range(12), key=lambda s: local_align(gain_for(s, 5), False)[0])
    gain = gain_for(shift, 1)
    score, path = local_align(gain)
    if path is None or len(path) < 2:
        return None
    clip_t, song_t = path[:, 0] / C_RATE, path[:, 1] / C_RATE
    # Thin the 100 ms staircase to anchors ~2 s apart for a smooth time map.
    keep = np.unique(np.r_[np.arange(0, len(path), 20), len(path) - 1])
    quality = score / len(path)
    return song_t[keep], clip_t[keep], float(quality), shift


# ------------------------------------------------------------- picture + editing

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


def choose(clips, cuts, max_stretch):
    """Greedy angle pick per shot: best picture, avoid repeating the last angle,
    spread screen time across contributors."""
    edl, prev, used = [], None, {c["name"]: 0.0 for c in clips}
    for s, e in zip(cuts[:-1], cuts[1:]):
        best, best_score, best_io = None, -1e9, None
        for c in clips:
            if c["start"] > s or c["end"] < e:
                continue
            cin, cout = float(c["to_clip"](s)), float(c["to_clip"](e))
            speed = (cout - cin) / (e - s)
            if not (1 / max_stretch <= speed <= max_stretch):
                continue
            i0 = int(cin * 2)
            i1 = max(int(cout * 2), i0 + 1)
            if i0 >= len(c["scores"]):
                continue
            score = float(c["scores"][i0:i1].mean())
            score -= 1.0 * (c["name"] == prev) + 0.02 * used[c["name"]]
            score -= 2.0 * abs(np.log(speed))            # prefer natural speed
            if score > best_score:
                best, best_score, best_io = c, score, (cin, speed)
        if best:
            used[best["name"]] += e - s
            prev = best["name"]
        edl.append({"start": round(s, 4), "end": round(e, 4),
                    "clip": best["name"] if best else None,
                    "clip_in": round(best_io[0], 4) if best else None,
                    "speed": round(best_io[1], 4) if best else None})
    return edl


def render(edl, clips_by_name, master, out, t0, tmp):
    look = (f"split[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,"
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
            vf = f"setpts=(PTS-STARTPTS)/{shot['speed']:.5f}," + look
            run(["ffmpeg", "-v", "error", "-y", "-ss", f"{max(shot['clip_in'], 0):.4f}",
                 "-i", str(src), "-filter_complex", vf, "-frames:v", str(frames),
                 *enc, str(part)])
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
    ap.add_argument("--master", required=True, help="the audio laid over the whole cut (audio or video file)")
    ap.add_argument("--clips", required=True, help="folder of fan videos")
    ap.add_argument("--out", default="cut.mp4")
    ap.add_argument("--mode", choices=["song", "show"], default="song")
    ap.add_argument("--min-shot", type=float, default=3.0)
    ap.add_argument("--max-shot", type=float, default=7.0)
    ap.add_argument("--max-stretch", type=float, default=1.2,
                    help="song mode: largest speed change allowed on the picture")
    ap.add_argument("--min-match", type=float, default=15.0,
                    help="song mode: seconds of song a clip must follow to be used")
    ap.add_argument("--min-quality", type=float, default=0.08,
                    help="song mode: reject weaker matches than this")
    ap.add_argument("--min-confidence", type=float, default=8.0,
                    help="show mode: reject clips whose sync peak is weaker than this")
    ap.add_argument("--edl-only", action="store_true", help="sync and plan, skip rendering")
    args = ap.parse_args()

    paths = sorted(p for p in Path(args.clips).iterdir() if p.suffix.lower() in VIDEO_EXT)
    if not paths:
        sys.exit(f"no video files in {args.clips}")

    master = load_audio(args.master)
    m_env = onset_envelope(master)
    m_dur = len(master) / SR
    ref_ch = chroma(master) if args.mode == "song" else None

    clips = []
    for p in paths:
        audio = load_audio(p)
        if len(audio) < 3 * SR:
            print(f"skip  {p.name}: under 3 s of audio")
            continue
        dur = duration(p)
        if args.mode == "show":
            offset, conf = find_offset(master, m_env, audio)
            if conf < args.min_confidence:
                print(f"skip  {p.name}: no confident match (conf {conf:.1f}) - different performance?")
                continue
            print(f"sync  {p.name}: starts at {offset:8.3f}s  conf {conf:5.1f}  len {dur:.1f}s")
            clip = {"start": offset, "end": offset + dur, "info": {"offset": round(offset, 4)},
                    "to_clip": lambda t, o=offset: t - o}
        else:
            res = align_to_song(ref_ch, chroma(audio))
            span = res[0][-1] - res[0][0] if res else 0.0
            need = min(args.min_match, 0.6 * dur)
            if not res or span < need or res[2] < args.min_quality:
                why = f"matched {span:.0f}s, quality {res[2]:.2f}" if res else "no match"
                print(f"skip  {p.name}: does not follow the song ({why})")
                continue
            song_t, clip_t, q, shift = res
            tempo = (clip_t[-1] - clip_t[0]) / span
            print(f"sync  {p.name}: song {song_t[0]:6.1f}-{song_t[-1]:6.1f}s  from clip "
                  f"{clip_t[0]:6.1f}-{clip_t[-1]:6.1f}s  speed x{tempo:.3f}  key {shift:+d}  q {q:.2f}")
            clip = {"start": float(song_t[0]), "end": float(song_t[-1]),
                    "info": {"song_span": [round(float(song_t[0]), 2), round(float(song_t[-1]), 2)],
                             "clip_span": [round(float(clip_t[0]), 2), round(float(clip_t[-1]), 2)],
                             "quality": round(q, 3)},
                    "to_clip": lambda t, a=song_t, b=clip_t: np.interp(t, a, b)}
        clip.update(name=p.name, path=p, scores=visual_scores(p))
        clips.append(clip)
    if not clips:
        sys.exit("no clips could be matched to the master audio")

    # Normalise picture scores across clips so they are comparable.
    allv = np.concatenate([c["scores"] for c in clips])
    for c in clips:
        c["scores"] = (c["scores"] - allv.mean()) / (allv.std() + 1e-9)

    # Song mode fills the whole track (black where nothing matches); show mode
    # only spans what was filmed.
    if args.mode == "song":
        t0, t1 = 0.0, np.floor(m_dur * FPS) / FPS
    else:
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
    edl = choose(clips, cuts, args.max_stretch if args.mode == "song" else 1.001)

    gaps = sum(s["end"] - s["start"] for s in edl if not s["clip"])
    print(f"plan  {len(edl)} shots over {t1 - t0:.1f}s, {len({s['clip'] for s in edl if s['clip']})} "
          f"clips used, {gaps:.1f}s uncovered")

    out = Path(args.out)
    out.with_suffix(".edl.json").write_text(json.dumps({
        "master": str(args.master), "mode": args.mode, "timeline_start": t0, "fps": FPS,
        "clips": [{"name": c["name"], **c["info"]} for c in clips],
        "shots": edl}, indent=2))
    if args.edl_only:
        return
    with tempfile.TemporaryDirectory() as tmp:
        render(edl, {c["name"]: c for c in clips}, args.master, out, t0, Path(tmp))
    print(f"done  {out}")


if __name__ == "__main__":
    main()
