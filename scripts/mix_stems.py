import argparse
import json
import pathlib
import re
import subprocess
import wave
import numpy as np
from scipy.signal import butter, sosfiltfilt

SR = 48000


def read_wav_stereo(path: pathlib.Path) -> tuple[int, np.ndarray]:
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        nch = wf.getnchannels()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)

    if sr != SR:
        raw_rs = subprocess.check_output(
            ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "2", "-ar", str(SR), "-f", "f64le", "-"]
        )
        return SR, np.frombuffer(raw_rs, dtype=np.float64).reshape(-1, 2).copy()

    if sw == 2:
        arr = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
    elif sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3)
        ints = b[:, 0].astype(np.int32) | (b[:, 1].astype(np.int32) << 8) | (b[:, 2].astype(np.int32) << 16)
        ints = np.where(ints & 0x800000, ints - 0x1000000, ints)
        arr = ints.astype(np.float64) / 8388608.0
    elif sw == 4:
        arr = np.frombuffer(raw, dtype=np.int32).astype(np.float64) / 2147483648.0
    else:
        raise ValueError(f"Unsupported WAV sample width: {sw}")

    arr = arr.reshape(-1, nch)
    if nch == 1:
        arr = np.repeat(arr, 2, axis=1)
    elif nch > 2:
        arr = arr[:, :2]
    return SR, arr


def write_wav_stereo(path: pathlib.Path, sr: int, samples: np.ndarray) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def pad_or_trim(arr: np.ndarray, n_samples: int) -> np.ndarray:
    if len(arr) >= n_samples:
        return arr[:n_samples].copy()
    return np.vstack([arr, np.zeros((n_samples - len(arr), 2), dtype=np.float64)])


def build_room_tone(n_samples: int, sr: int, low_db: float, air_db: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)

    shared_low = rng.normal(0.0, 1.0, n_samples)
    sos_low = butter(3, [42.0, 185.0], btype="bandpass", fs=sr, output="sos")
    low_bed = sosfiltfilt(sos_low, shared_low)
    low_bed /= max(1e-9, float(np.sqrt(np.mean(low_bed ** 2))))
    low_gain = 10.0 ** (low_db / 20.0)

    sos_air = butter(2, [550.0, 7000.0], btype="bandpass", fs=sr, output="sos")
    sos_tilt = butter(1, 2000.0, btype="lowpass", fs=sr, output="sos")
    stereo_air = np.zeros((n_samples, 2), dtype=np.float64)
    common_air = rng.normal(0.0, 1.0, n_samples)
    for ch in range(2):
        indep = rng.normal(0.0, 1.0, n_samples)
        raw = 0.65 * common_air + 0.35 * indep
        shaped = sosfiltfilt(sos_tilt, sosfiltfilt(sos_air, raw))
        shaped /= max(1e-9, float(np.sqrt(np.mean(shaped ** 2))))
        stereo_air[:, ch] = shaped
    air_gain = 10.0 ** (air_db / 20.0)

    bed = np.column_stack([low_bed * low_gain, low_bed * low_gain]) + stereo_air * air_gain
    fade_in = min(int(0.15 * sr), n_samples // 4)
    fade_out = min(int(0.50 * sr), n_samples // 4)
    if fade_in > 0:
        bed[:fade_in] *= np.linspace(0.0, 1.0, fade_in)[:, None]
    if fade_out > 0:
        bed[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)[:, None]
    return bed


def build_envelope_db(n_samples: int, sr: int, windows_with_db: list, ramp_sec: float = 0.14) -> np.ndarray:
    env_db = np.zeros(n_samples, dtype=np.float64)
    ramp_n = max(1, int(round(ramp_sec * sr)))
    for win in windows_with_db:
        t0, t1, db = float(win[0]), float(win[1]), float(win[2])
        i0 = max(0, int(round(t0 * sr)))
        i1 = min(n_samples, int(round(t1 * sr)))
        if i1 <= i0:
            continue
        w = np.ones(i1 - i0, dtype=np.float64)
        a = min(ramp_n, len(w) // 2)
        if a > 0:
            w[:a] = 0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, a)))
            w[-a:] = 0.5 * (1.0 - np.cos(np.pi * np.linspace(1.0, 0.0, a)))
        env_db[i0:i1] = np.minimum(env_db[i0:i1], db * w)
    return 10.0 ** (env_db / 20.0)


def master_eq_bgm(bgm: np.ndarray, sr: int, hpf_hz: float, hi_cut_hz: float, hi_cut_db: float) -> np.ndarray:
    out = bgm.copy()
    if hpf_hz > 0.0:
        sos_hp = butter(2, hpf_hz, btype="highpass", fs=sr, output="sos")
        for ch in range(2):
            out[:, ch] = sosfiltfilt(sos_hp, out[:, ch])
    if hi_cut_hz > 0.0 and abs(hi_cut_db) > 0.01:
        sos_hi = butter(1, hi_cut_hz, btype="lowpass", fs=sr, output="sos")
        hi_scale = 10.0 ** (hi_cut_db / 20.0)
        for ch in range(2):
            lo = sosfiltfilt(sos_hi, out[:, ch])
            hi_excess = out[:, ch] - lo
            out[:, ch] = lo + hi_excess * hi_scale
    return out


def apply_peak_lookahead_limiter(mix: np.ndarray, sr: int, thresh: float, ceiling: float) -> np.ndarray:
    n = len(mix)
    abs_mono = np.max(np.abs(mix), axis=1)
    win_pre = int(0.004 * sr)
    win_rel = int(0.035 * sr)
    over_ratio = np.ones(n, dtype=np.float64)
    idx_over = np.where(abs_mono > thresh)[0]
    denom = max(1e-6, ceiling - thresh)
    for idx in idx_over:
        req = min(1.0, (thresh + denom * np.tanh((abs_mono[idx] - thresh) / denom)) / abs_mono[idx])
        i0 = max(0, idx - win_pre)
        i1 = min(n, idx + win_rel)
        span = i1 - i0
        if span > 2:
            att = max(1, idx - i0)
            rel = max(1, i1 - idx)
            curve = np.ones(span, dtype=np.float64)
            curve[:att] = np.linspace(1.0, req, att)
            curve[att:] = np.linspace(req, 1.0, rel) ** 0.7
            over_ratio[i0:i1] = np.minimum(over_ratio[i0:i1], curve)
    out = mix * over_ratio[:, None]
    peak = float(np.max(np.abs(out)))
    if peak > ceiling:
        out *= ceiling / peak
    return out


def measure_ebur128(wav_path: pathlib.Path) -> dict:
    proc = subprocess.run(
        ["ffmpeg", "-i", str(wav_path), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    txt = proc.stderr
    m_i = re.search(r"I:\s*([-\d.]+)\s*LUFS", txt)
    m_lra = re.search(r"LRA:\s*([-\d.]+)\s*LU", txt)
    m_tp = re.search(r"Peak:\s*([-\d.]+)\s*dBFS", txt)
    return {
        "integrated_lufs": float(m_i.group(1)) if m_i else None,
        "lra_lu": float(m_lra.group(1)) if m_lra else None,
        "true_peak_dbfs": float(m_tp.group(1)) if m_tp else None,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Mix BGM + short transient SFX + studio room-tone bed with breathing ducking and peak-only limiter."
    )
    parser.add_argument("--dir", default=".", help="Project directory")
    parser.add_argument("--bgm", default=None, help="Path to BGM WAV stem")
    parser.add_argument("--sfx", default=None, help="Path to SFX WAV stem")
    parser.add_argument("--out", default=None, help="Output master WAV path (default <dir>/audio_master.wav)")
    parser.add_argument("--duration", type=float, default=None, help="Target duration in seconds")
    parser.add_argument("--bgm-gain-db", type=float, default=0.0, help="BGM stem gain in dB")
    parser.add_argument("--sfx-gain-db", type=float, default=-3.0, help="SFX stem gain in dB")
    parser.add_argument("--room-tone", dest="room_tone", action="store_true", default=True)
    parser.add_argument("--no-room-tone", dest="room_tone", action="store_false")
    parser.add_argument("--room-low-db", type=float, default=-42.0)
    parser.add_argument("--room-air-db", type=float, default=-46.0)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--bgm-hpf", type=float, default=36.0)
    parser.add_argument("--bgm-hi-cut-hz", type=float, default=5200.0)
    parser.add_argument("--bgm-hi-cut-db", type=float, default=-1.5)
    parser.add_argument("--duck", default=None, help="JSON list or file path of [[t0, t1, db], ...]")
    parser.add_argument("--ramp-sec", type=float, default=0.14)
    parser.add_argument("--ceiling-dbfs", type=float, default=-1.5)
    parser.add_argument("--limiter-thresh", type=float, default=0.74)
    parser.add_argument("--target-lufs", type=float, default=None, help="Optional gentle linear trim toward LUFS")
    parser.add_argument("--min-lra", type=float, default=5.5)
    args = parser.parse_args()

    root = pathlib.Path(args.dir).resolve()
    beats_path = root / "beats.json"
    beats_data = json.loads(beats_path.read_text(encoding="utf-8")) if beats_path.exists() else {}

    bgm_path = pathlib.Path(args.bgm).resolve() if args.bgm else (root / "bgm_aligned.wav")
    if args.sfx:
        sfx_path = pathlib.Path(args.sfx).resolve()
    elif (root / "sfx_events.wav").exists():
        sfx_path = root / "sfx_events.wav"
    else:
        sfx_path = root / "sfx.wav"

    has_bgm = bgm_path.exists()
    has_sfx = sfx_path.exists()
    if not has_bgm and not has_sfx:
        raise FileNotFoundError(f"Neither BGM ({bgm_path}) nor SFX ({sfx_path}) exists.")

    bgm_arr = read_wav_stereo(bgm_path)[1] if has_bgm else None
    sfx_arr = read_wav_stereo(sfx_path)[1] if has_sfx else None

    if args.duration is not None:
        n_samples = int(round(args.duration * SR))
    elif "duration" in beats_data:
        n_samples = int(round(float(beats_data["duration"]) * SR))
    else:
        n_samples = min([a.shape[0] for a in (bgm_arr, sfx_arr) if a is not None])

    duck_windows = []
    if args.duck:
        duck_p = pathlib.Path(args.duck)
        if duck_p.exists():
            duck_windows = json.loads(duck_p.read_text(encoding="utf-8"))
        else:
            duck_windows = json.loads(args.duck)
    elif isinstance(beats_data.get("mixConfig"), dict):
        duck_windows = beats_data["mixConfig"].get("duckWindows", [])

    mix = np.zeros((n_samples, 2), dtype=np.float64)
    if bgm_arr is not None:
        bgm_clean = master_eq_bgm(
            pad_or_trim(bgm_arr, n_samples), SR, args.bgm_hpf, args.bgm_hi_cut_hz, args.bgm_hi_cut_db
        )
        env = build_envelope_db(n_samples, SR, duck_windows, ramp_sec=args.ramp_sec) if duck_windows else np.ones(n_samples)
        mix += bgm_clean * (10.0 ** (args.bgm_gain_db / 20.0)) * env[:, None]

    if sfx_arr is not None:
        mix += pad_or_trim(sfx_arr, n_samples) * (10.0 ** (args.sfx_gain_db / 20.0))

    if args.room_tone:
        mix += build_room_tone(n_samples, SR, args.room_low_db, args.room_air_db, args.seed)

    ceiling = 10.0 ** (args.ceiling_dbfs / 20.0)
    mix_limited = apply_peak_lookahead_limiter(mix, SR, args.limiter_thresh, ceiling)

    out_path = pathlib.Path(args.out).resolve() if args.out else (root / "audio_master.wav")
    write_wav_stereo(out_path, SR, mix_limited)
    ebur = measure_ebur128(out_path)

    if args.target_lufs is not None and ebur.get("integrated_lufs") is not None:
        delta_db = float(args.target_lufs) - float(ebur["integrated_lufs"])
        delta_db = float(np.clip(delta_db, -6.0, 6.0))
        scaled = mix * (10.0 ** (delta_db / 20.0))
        mix_limited = apply_peak_lookahead_limiter(scaled, SR, args.limiter_thresh, ceiling)
        write_wav_stereo(out_path, SR, mix_limited)
        ebur = measure_ebur128(out_path)

    q0, q1 = min(n_samples, int(0.15 * SR)), min(n_samples, int(0.95 * SR))
    intro_rms_db = (
        round(20.0 * np.log10(max(1e-9, float(np.sqrt(np.mean(mix_limited[q0:q1] ** 2))))), 2)
        if q1 > q0
        else None
    )
    overall_rms_db = round(20.0 * np.log10(max(1e-9, float(np.sqrt(np.mean(mix_limited ** 2))))), 2)
    peak_db = round(20.0 * np.log10(max(1e-9, float(np.max(np.abs(mix_limited))))), 2)

    warnings = []
    if ebur.get("lra_lu") is not None and ebur["lra_lu"] < args.min_lra:
        warnings.append(f"LRA {ebur['lra_lu']} LU is below {args.min_lra} LU (mix may sound over-compressed).")
    if ebur.get("true_peak_dbfs") is not None and ebur["true_peak_dbfs"] > -1.0:
        warnings.append(f"True peak {ebur['true_peak_dbfs']} dBFS exceeds -1.0 dBFS safety ceiling.")

    summary = {
        "out": str(out_path),
        "duration_sec": round(n_samples / SR, 3),
        "integrated_lufs": ebur.get("integrated_lufs"),
        "lra_lu": ebur.get("lra_lu"),
        "true_peak_dbfs": ebur.get("true_peak_dbfs"),
        "intro_rms_dbfs": intro_rms_db,
        "overall_rms_dbfs": overall_rms_db,
        "sample_peak_dbfs": peak_db,
        "warnings": warnings,
    }
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
