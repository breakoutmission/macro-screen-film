import argparse
import json
import os
import re
import subprocess
import wave
import numpy as np
from scipy import signal

SR = 48000

parser = argparse.ArgumentParser(description="Synthesize beat-synced audio for macro-screen-film.")
parser.add_argument("--dir", default=os.getcwd(), help="Project directory containing beats.json")
args = parser.parse_args()

ROOT = os.path.abspath(args.dir)
with open(os.path.join(ROOT, "beats.json"), "r", encoding="utf-8") as f:
    BEATS = json.load(f)

DURATION = float(BEATS.get("duration", 10.0))
N = int(round(DURATION * SR))
rng = np.random.default_rng(42)

mix = np.zeros((N, 2), dtype=np.float64)


def add_stereo(buf, start_s, sig_mono, pan=0.0, gain=1.0):
    i0 = int(round(start_s * SR))
    if i0 >= N:
        return
    if i0 < 0:
        sig_mono = sig_mono[-i0:]
        i0 = 0
    length = min(len(sig_mono), N - i0)
    if length <= 0:
        return
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * 0.25 * np.pi
    gl = np.cos(angle) * gain
    gr = np.sin(angle) * gain
    seg = sig_mono[:length]
    buf[i0:i0 + length, 0] += seg * gl
    buf[i0:i0 + length, 1] += seg * gr


# 1. Studio dark room tone
noise_l = rng.standard_normal(N)
noise_r = rng.standard_normal(N)
sos_room = signal.butter(3, [42.0, 175.0], btype="bandpass", fs=SR, output="sos")
room = np.stack([signal.sosfilt(sos_room, noise_l), signal.sosfilt(sos_room, noise_r)], axis=1)
room /= np.max(np.abs(room)) + 1e-9
env_room = np.ones(N)
fade_in = min(int(0.35 * SR), N // 4)
fade_out = min(int(0.45 * SR), N // 4)
env_room[:fade_in] = np.linspace(0.0, 1.0, fade_in)
env_room[-fade_out:] = np.linspace(1.0, 0.0, fade_out)
mix += room * env_room[:, None] * 0.012


# 2. Ticking cursor pulses synced to cursorBlinks
def make_cursor_tick(brightness=1.0):
    dur = 0.095
    t = np.arange(int(dur * SR)) / SR
    f0 = 1920.0 * (0.98 + 0.04 * brightness)
    ping = np.sin(2 * np.pi * f0 * t) * np.exp(-t / 0.0085)
    sub = np.sin(2 * np.pi * 340.0 * t) * np.exp(-t / 0.012) * 0.45
    click_n = signal.sosfilt(
        signal.butter(2, [2200.0, 6200.0], btype="bandpass", fs=SR, output="sos"),
        rng.standard_normal(len(t)),
    )
    click = click_n * np.exp(-t / 0.0022) * 0.65
    return (ping * 0.55 + sub + click) * np.exp(-t / 0.025)


for idx, bt in enumerate(BEATS.get("cursorBlinks", [])):
    amp = 0.24 if bt < 2.0 else (0.16 if bt < 6.0 else 0.11)
    pan = -0.18 if bt < 2.0 else 0.0
    add_stereo(mix, float(bt), make_cursor_tick(1.0 + 0.03 * idx), pan=pan, gain=amp)


# 3. Tactile mechanical keystrokes
def make_keystroke(pitch_mul=1.0, crispness=1.0):
    dur = 0.085
    t = np.arange(int(dur * SR)) / SR
    f_body = 215.0 * pitch_mul
    body = np.sin(2 * np.pi * (f_body * np.exp(-t / 0.035) + 95.0) * t) * np.exp(-t / 0.014)
    snap_noise = signal.sosfilt(
        signal.butter(2, [1400.0 * crispness, 4800.0], btype="bandpass", fs=SR, output="sos"),
        rng.standard_normal(len(t)),
    )
    snap = snap_noise * np.exp(-t / 0.0028)
    up_t = np.maximum(0.0, t - 0.034)
    up_mask = (t >= 0.034).astype(np.float64)
    upstroke = np.sin(2 * np.pi * 680.0 * pitch_mul * up_t) * np.exp(-up_t / 0.004) * up_mask * 0.20
    sig = body * 0.68 + snap * 0.55 + upstroke
    return sig / (np.max(np.abs(sig)) + 1e-9)


keystrokes = BEATS.get("keystrokes", [])
total_keys = len(keystrokes)
for i, ks in enumerate(keystrokes):
    pitch_mul = 0.93 + 0.16 * rng.random()
    crisp = 0.90 + 0.22 * rng.random()
    pan = -0.22 + 0.44 * (i / max(1, total_keys - 1))
    vel = 0.34 + 0.07 * rng.random()
    add_stereo(mix, float(ks["t"]), make_keystroke(pitch_mul, crisp), pan=pan, gain=vel)


# 4. Enter impact + hardware confirmation chime
def make_enter_impact():
    dur = 0.85
    t = np.arange(int(dur * SR)) / SR
    stab = signal.sosfilt(
        signal.butter(2, [950.0, 3800.0], btype="bandpass", fs=SR, output="sos"),
        rng.standard_normal(len(t)),
    ) * np.exp(-t / 0.004) * 0.55
    thock = np.sin(2 * np.pi * 118.0 * t) * np.exp(-t / 0.024) * 0.65
    freq_env = 42.0 + 24.0 * np.exp(-t / 0.14)
    phase = 2 * np.pi * np.cumsum(freq_env) / SR
    sub = np.sin(phase) * (1.0 - np.exp(-t / 0.006)) * np.exp(-t / 0.42) * 0.72
    return stab + thock + sub


def make_confirm_chord():
    dur = 2.4
    t = np.arange(int(dur * SR)) / SR
    atk = 1.0 - np.exp(-t / 0.035)
    d4 = np.sin(2 * np.pi * 293.66 * t) + 0.16 * np.sin(2 * np.pi * 587.33 * t) * np.exp(-t / 0.55)
    a4 = np.sin(2 * np.pi * 440.00 * t) * 0.75 + 0.10 * np.sin(2 * np.pi * 880.00 * t) * np.exp(-t / 0.40)
    env = atk * np.exp(-t / 0.92)
    return (d4 + a4) * env * 0.42


if "enterTime" in BEATS:
    add_stereo(mix, float(BEATS["enterTime"]), make_enter_impact(), pan=0.0, gain=0.62)

if "confirmTime" in BEATS:
    ct = float(BEATS["confirmTime"])
    add_stereo(mix, ct, make_confirm_chord(), pan=-0.06, gain=0.45)
    add_stereo(mix, ct + 0.006, make_confirm_chord() * 0.92, pan=0.08, gain=0.42)

peak = np.max(np.abs(mix))
if peak > 0.85:
    mix *= 0.85 / peak

raw_wav = os.path.join(ROOT, "audio_raw.wav")
master_wav = os.path.join(ROOT, "audio_master.wav")

pcm = np.clip(mix * 32767.0, -32768, 32767).astype(np.int16)
with wave.open(raw_wav, "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(pcm.tobytes())

p1 = subprocess.run(
    [
        "ffmpeg", "-y", "-i", raw_wav,
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
        "-f", "null", "-",
    ],
    capture_output=True, text=True, check=True,
)
m = re.search(r"\{[\s\S]*\}", p1.stderr)
if not m:
    raise RuntimeError("loudnorm pass1 JSON missing")
stats = json.loads(m.group(0))

af_p2 = (
    f"loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:"
    f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
    f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
    f"offset={stats['target_offset']}"
)
subprocess.run(
    ["ffmpeg", "-y", "-i", raw_wav, "-af", af_p2, "-ar", str(SR), "-ac", "2", master_wav],
    capture_output=True, text=True, check=True,
)
os.remove(raw_wav)

p3 = subprocess.run(
    ["ffmpeg", "-i", master_wav, "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
    capture_output=True, text=True, check=True,
)
for line in p3.stderr.splitlines():
    if "I:" in line or "True peak" in line or "Peak:" in line:
        print("AUDIO_CHECK:", line.strip())
print("Saved master audio:", master_wav)
