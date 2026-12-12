import argparse
import json
import pathlib
import subprocess
import wave
import numpy as np
from scipy.signal import butter, find_peaks, sosfiltfilt

SR = 48000


def decode_audio_stereo(path: pathlib.Path, sr: int = SR) -> np.ndarray:
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-ac",
            "2",
            "-ar",
            str(sr),
            "-f",
            "f64le",
            "-",
        ]
    )
    return np.frombuffer(raw, dtype=np.float64).reshape(-1, 2).copy()


def write_wav_stereo(path: pathlib.Path, sr: int, samples: np.ndarray) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def estimate_bpm(mono: np.ndarray) -> tuple[float, float]:
    hop = int(SR * 0.01)  # 100 Hz onset curve
    n_hops = len(mono) // hop
    if n_hops < 200:
        return 120.0, 0.5
    sos_perc = butter(3, [50.0, 4500.0], btype="bandpass", fs=SR, output="sos")
    y = sosfiltfilt(sos_perc, mono[: n_hops * hop])
    rms = np.sqrt(np.mean(y.reshape(n_hops, hop) ** 2, axis=1))
    onset = np.maximum(0.0, np.diff(rms, prepend=rms[0]))
    onset -= np.mean(onset)
    ac = np.correlate(onset, onset, mode="full")[n_hops - 1 :]

    min_lag = int(round((60.0 / 180.0) * 100.0))
    max_lag = min(len(ac) - 1, int(round((60.0 / 70.0) * 100.0)))
    if max_lag <= min_lag:
        return 120.0, 0.5

    sub = ac[min_lag : max_lag + 1]
    best_lag = int(np.argmax(sub)) + min_lag
    bpm = 60.0 / (best_lag * 0.01)
    # Normalize octave ambiguity toward standard 85-170 pocket
    if bpm < 85.0 and bpm * 2.0 <= 175.0:
        bpm *= 2.0
    elif bpm > 170.0:
        bpm *= 0.5
    bpm = round(float(bpm), 1)
    return bpm, round(60.0 / bpm, 4)


def spectral_audit(mono: np.ndarray) -> dict:
    def band_db(lo: float, hi: float) -> float:
        sos = butter(3, [lo, hi], btype="bandpass", fs=SR, output="sos")
        y = sosfiltfilt(sos, mono)
        rms = float(np.sqrt(np.mean(y ** 2)))
        return round(20.0 * np.log10(max(1e-9, rms)), 2)

    low_db = band_db(40.0, 240.0)
    mid_db = band_db(240.0, 2500.0)
    harsh_db = band_db(2800.0, 7500.0)
    harsh_warn = (harsh_db > -24.0) or ((harsh_db - low_db) > -10.0)
    return {
        "low_40_240_db": low_db,
        "mid_240_2500_db": mid_db,
        "harsh_2800_7500_db": harsh_db,
        "harshness_warning": bool(harsh_warn),
        "advice": (
            "High 2.8-7.5 kHz cymbal/hi-hat energy detected; duck BGM -10 to -14 dB, apply warm shelf EQ, or pick sparser brush/bass instrumentation."
            if harsh_warn
            else "Spectral balance is clean and warm; safe for foreground motion UI and short SFX."
        ),
    }


def detect_window_peaks(mono: np.ndarray, t0: float, t1: float) -> list:
    hop = int(SR * 0.01)
    a = max(0, int(round(t0 / 0.01)))
    b = min(len(mono) // hop, int(round(t1 / 0.01)))
    if b - a < 10:
        return []
    rms = np.sqrt(np.mean(mono[a * hop : b * hop].reshape(b - a, hop) ** 2, axis=1))
    onset = np.maximum(0.0, np.diff(rms, prepend=0.0))
    pks, _ = find_peaks(onset, distance=18, prominence=max(0.012, float(np.percentile(onset, 75))))
    return [
        {"t": round(t0 + idx * 0.01, 2), "onset": round(float(onset[idx]), 3), "rms": round(float(rms[idx]), 3)}
        for idx in pks
    ]


def compute_frame_beat_energy(mono: np.ndarray, total_frames: int, fps: int) -> list[float]:
    sos_low = butter(3, [40.0, 240.0], btype="bandpass", fs=SR, output="sos")
    sos_perc = butter(3, [600.0, 4500.0], btype="bandpass", fs=SR, output="sos")
    y_low = sosfiltfilt(sos_low, mono)
    y_perc = sosfiltfilt(sos_perc, mono)

    spf = max(1, SR // fps)
    need = total_frames * spf
    if len(y_low) < need:
        pad = need - len(y_low)
        y_low = np.pad(y_low, (0, pad))
        y_perc = np.pad(y_perc, (0, pad))

    r_low = np.sqrt(np.mean(y_low[:need].reshape(total_frames, spf) ** 2, axis=1))
    r_perc = np.sqrt(np.mean(y_perc[:need].reshape(total_frames, spf) ** 2, axis=1))

    o_low = np.maximum(0.0, np.diff(r_low, prepend=r_low[0]))
    o_perc = np.maximum(0.0, np.diff(r_perc, prepend=r_perc[0]))

    norm_low = o_low / max(1e-9, float(np.percentile(o_low, 99.0)))
    norm_perc = o_perc / max(1e-9, float(np.percentile(o_perc, 99.0)))
    raw_flux = np.clip(0.55 * norm_low + 0.65 * norm_perc, 0.0, 1.25)

    env = np.zeros(total_frames, dtype=np.float64)
    cur = 0.0
    for i in range(total_frames):
        lvl = min(1.0, float(raw_flux[i]))
        cur = lvl if lvl > cur else cur * 0.62
        env[i] = cur

    r_mix = np.clip((r_low / max(1e-9, float(np.percentile(r_low, 97.0)))) * 0.28, 0.0, 0.28)
    out = np.clip(np.maximum(env, r_mix), 0.0, 1.0)
    return [round(float(v), 3) for v in out]


def build_aligned_audio(
    y: np.ndarray,
    target_sec: float,
    splice: tuple[float, float] | None,
    xfade_ms: float,
    tail_fade_sec: float,
) -> np.ndarray:
    target_samples = int(round(target_sec * SR))
    if splice is not None:
        splice_a, splice_b = splice
        xfade_sec = max(0.005, xfade_ms / 1000.0)
        half_xf = int(round(0.5 * xfade_sec * SR))
        a_center = int(round(splice_a * SR))
        b_center = int(round(splice_b * SR))
        part_a_end = min(len(y), a_center + half_xf)
        part_b_start = max(0, b_center - half_xf)

        seg_a = y[:part_a_end].copy()
        xf_len = min(2 * half_xf, len(seg_a))
        need_b = max(xf_len, target_samples - (len(seg_a) - xf_len))
        seg_b = y[part_b_start : part_b_start + need_b].copy()
        if seg_b.shape[0] < need_b:
            seg_b = np.vstack([seg_b, np.zeros((need_b - seg_b.shape[0], 2), dtype=np.float64)])

        theta = np.linspace(0.0, np.pi * 0.5, xf_len)[:, None]
        xf = seg_a[-xf_len:] * np.cos(theta) + seg_b[:xf_len] * np.sin(theta)
        out_y = np.vstack([seg_a[:-xf_len], xf, seg_b[xf_len:]])[:target_samples]
    else:
        if len(y) >= target_samples:
            out_y = y[:target_samples].copy()
        else:
            out_y = np.vstack([y, np.zeros((target_samples - len(y), 2), dtype=np.float64)])

    fade_in_n = min(int(0.030 * SR), len(out_y) // 4)
    if fade_in_n > 0:
        out_y[:fade_in_n] *= np.linspace(0.0, 1.0, fade_in_n)[:, None]
    fade_out_n = min(int(max(0.0, tail_fade_sec) * SR), len(out_y) // 2)
    if fade_out_n > 0:
        out_y[-fade_out_n:] *= (np.linspace(1.0, 0.0, fade_out_n)[:, None] ** 1.4)

    raw_peak = float(np.max(np.abs(out_y)))
    if raw_peak > 0.89:
        out_y *= 0.89 / raw_peak
    return out_y


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Analyze BGM BPM, spectral harshness, onset peaks, optional beat-locked splice, and per-frame beatEnergy."
    )
    parser.add_argument("--input", required=True, help="Path to source audio (mp3/wav/m4a/flac)")
    parser.add_argument("--duration", type=float, default=None, help="Target duration in seconds")
    parser.add_argument("--fps", type=int, default=30, help="Video FPS for beatEnergy array (default 30)")
    parser.add_argument("--splice", default=None, help="Optional splice 'a_sec:b_sec' to attach real musical ending")
    parser.add_argument("--xfade-ms", type=float, default=50.0, help="Equal-power splice crossfade in ms")
    parser.add_argument("--tail-fade", type=float, default=0.50, help="Tail fade-out duration in seconds")
    parser.add_argument("--out-wav", default=None, help="Optional path to write aligned 48kHz stereo WAV")
    parser.add_argument("--write-beats", default=None, help="Optional beats.json path to update bpm/beatEnergy")
    parser.add_argument("--peak-windows", default=None, help="Comma-separated t0-t1 windows, e.g. '0-10,10-20,20-30'")
    parser.add_argument("--report-only", action="store_true", help="Analyze source without writing WAV/JSON")
    args = parser.parse_args()

    src_path = pathlib.Path(args.input).resolve()
    y = decode_audio_stereo(src_path, SR)
    src_duration = len(y) / SR
    target_sec = float(args.duration) if args.duration is not None else src_duration

    splice_pair = None
    if args.splice:
        parts = [float(x) for x in args.splice.split(":")]
        if len(parts) != 2:
            raise ValueError(f"Invalid --splice '{args.splice}', expected 'a_sec:b_sec'")
        splice_pair = (parts[0], parts[1])

    if args.report_only or (args.out_wav is None and args.splice is None):
        work_y = y[: int(round(target_sec * SR))] if args.duration is not None else y
    else:
        work_y = build_aligned_audio(y, target_sec, splice_pair, args.xfade_ms, args.tail_fade)

    mono = np.mean(work_y, axis=1)
    bpm, beat_sec = estimate_bpm(np.mean(y, axis=1))
    audit = spectral_audit(mono)
    total_frames = int(round((len(work_y) / SR) * args.fps))
    beat_energy = compute_frame_beat_energy(mono, total_frames, args.fps)

    if args.peak_windows:
        windows = []
        for token in args.peak_windows.split(","):
            a_s, b_s = [float(v) for v in token.strip().split("-")]
            windows.append((a_s, b_s))
    else:
        span = len(work_y) / SR
        w1, w2 = round(span / 3.0, 2), round(2.0 * span / 3.0, 2)
        windows = [(0.0, w1), (w1, w2), (w2, round(span, 2))]

    peaks_by_window = {f"{a:.2f}-{b:.2f}s": detect_window_peaks(mono, a, b) for a, b in windows}

    if not args.report_only and args.out_wav:
        write_wav_stereo(pathlib.Path(args.out_wav).resolve(), SR, work_y)

    if not args.report_only and args.write_beats:
        beats_path = pathlib.Path(args.write_beats).resolve()
        beats_data = json.loads(beats_path.read_text(encoding="utf-8")) if beats_path.exists() else {}
        beats_data["bpm"] = bpm
        beats_data["beatEnergy"] = beat_energy
        beats_data["bgmMeta"] = {
            "source": src_path.name,
            "durationSec": round(len(work_y) / SR, 3),
            "bpm": bpm,
            "beatSec": beat_sec,
            "spectral": audit,
        }
        beats_path.write_text(json.dumps(beats_data, indent=2, ensure_ascii=False), encoding="utf-8")

    report = {
        "source": src_path.name,
        "source_duration_sec": round(src_duration, 3),
        "duration_sec": round(len(work_y) / SR, 3),
        "bpm": bpm,
        "beat_sec": beat_sec,
        "peak_dbfs": round(20.0 * np.log10(max(1e-9, float(np.max(np.abs(work_y))))), 2),
        "spectral": audit,
        "beatEnergy_len": len(beat_energy),
        "beatEnergy_max": max(beat_energy) if beat_energy else 0.0,
        "peaks": peaks_by_window,
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
