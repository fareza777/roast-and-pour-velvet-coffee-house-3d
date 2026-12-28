"""
Synthesizes a 22.0-second 48kHz Stereo Pure Barista ASMR Foley Soundtrack (asmr_trailer.wav)
synced frame-accurately to the 660-frame @ 30fps Remotion Trailer.

STRICT SALAF COMPLIANCE (NON-NEGOTIABLE):
- ZERO musical instruments, ZERO melodies, ZERO chords, ZERO BGM music.
- 100% pure acoustic barista foley: ceramic clinks, burr grinder whir, brass tamper click,
  bayonet lock, 9-bar espresso hiss, milk frothing microfoam, bamboo chasen whisk, crystal ice
  clinks, golden liquid pour trickle, evening rainfall, and smooth hinoki wooden tray glide.
"""
import math
import os
import random
import struct
import wave

SR = 48000
DUR = 22.0
N = int(SR * DUR)

random.seed(777)

buf_l = [0.0] * N
buf_r = [0.0] * N


def add_stereo(start_s, samples, pan=0.0, gain=1.0):
    i0 = int(start_s * SR)
    gl = gain * math.cos((pan + 1.0) * math.pi * 0.25)
    gr = gain * math.sin((pan + 1.0) * math.pi * 0.25)
    end = min(N, i0 + len(samples))
    for i in range(max(0, i0), end):
        v = samples[i - i0]
        buf_l[i] += v * gl
        buf_r[i] += v * gr


def biquad_bandpass(x, fc, q):
    w0 = 2.0 * math.pi * fc / SR
    alpha = math.sin(w0) / (2.0 * max(0.2, q))
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * math.cos(w0)
    a2 = 1.0 - alpha
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0
    y = [0.0] * len(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, xi in enumerate(x):
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        y[i] = yi
        x2, x1 = x1, xi
        y2, y1 = y1, yi
    return y


def biquad_lowpass(x, fc, q=0.707):
    w0 = 2.0 * math.pi * fc / SR
    c = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * q)
    b0 = (1.0 - c) * 0.5
    b1 = 1.0 - c
    b2 = (1.0 - c) * 0.5
    a0 = 1.0 + alpha
    a1 = -2.0 * c
    a2 = 1.0 - alpha
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0
    y = [0.0] * len(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, xi in enumerate(x):
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        y[i] = yi
        x2, x1 = x1, xi
        y2, y1 = y1, yi
    return y


def white_noise(dur_s):
    return [random.uniform(-1.0, 1.0) for _ in range(int(dur_s * SR))]


def pink_noise(dur_s):
    n = int(dur_s * SR)
    out = [0.0] * n
    b0 = b1 = b2 = 0.0
    for i in range(n):
        w = random.uniform(-1.0, 1.0)
        b0 = 0.997 * b0 + w * 0.029
        b1 = 0.985 * b1 + w * 0.032
        b2 = 0.950 * b2 + w * 0.048
        out[i] = (b0 + b1 + b2 + w * 0.16) * 1.4
    return out


def env_smooth(x, attack_s=0.04, release_s=0.08):
    n = len(x)
    na = max(1, int(attack_s * SR))
    nr = max(1, int(release_s * SR))
    out = list(x)
    for i in range(min(na, n)):
        out[i] *= i / na
    for i in range(min(nr, n)):
        out[n - 1 - i] *= i / nr
    return out


def make_modal_clink(freqs, decay_s, amp=0.55):
    """Physical acoustic stoneware/glass resonant tap — inharmonic body modes, zero musical melody."""
    n = int((decay_s + 0.06) * SR)
    raw = white_noise(n / SR)
    out = [0.0] * n
    # Short contact impulse click
    click = biquad_bandpass(raw[:int(0.025 * SR)], freqs[0] * 1.1, 3.0)
    for i, v in enumerate(click):
        out[i] += v * math.exp(-i / (0.005 * SR)) * 0.8
    for idx, f in enumerate(freqs):
        mode = biquad_bandpass(raw, f, 28.0 + idx * 10.0)
        tau = decay_s * (0.34 - idx * 0.06)
        w = 1.0 if idx == 0 else 0.45 / idx
        for i in range(n):
            out[i] += mode[i] * math.exp(-i / max(1.0, tau * SR)) * w
    return [v * amp for v in out]


def make_pour_stream(dur_s, pitch_start=720, pitch_end=1450, amp=0.38):
    """Organic liquid pouring trickle with rising vessel-cavity resonance + water bubble droplets."""
    n = int(dur_s * SR)
    base = pink_noise(dur_s)
    # Chunked sliding bandpass to mimic rising cavity resonance as cup fills
    chunk = int(0.08 * SR)
    out = [0.0] * n
    for s in range(0, n, chunk):
        e = min(n, s + chunk)
        frac = s / max(1, n)
        fc = pitch_start + (pitch_end - pitch_start) * frac
        seg = biquad_bandpass(base[s:e], fc, 2.6)
        for i in range(e - s):
            out[s + i] = seg[i]
    # Add micro liquid bubble bursts
    num_drops = int(dur_s * 18)
    for _ in range(num_drops):
        pos = random.randint(int(0.05 * SR), max(int(0.06 * SR), n - int(0.05 * SR)))
        frac = pos / max(1, n)
        f_drop = (pitch_start * 1.15) + frac * (pitch_end - pitch_start) * 1.2 + random.uniform(-160, 220)
        dlen = int(0.028 * SR)
        for j in range(dlen):
            if pos + j < n:
                t = j / SR
                f_inst = f_drop * (1.0 + t * 8.0)
                out[pos + j] += math.sin(2.0 * math.pi * f_inst * t) * math.exp(-t / 0.007) * 0.14
    return [v * amp for v in env_smooth(out, 0.08, 0.14)]


def make_grinder(dur_s, amp=0.32):
    """Electric burr coffee grinder mechanical hum + roasted bean crackles."""
    raw = pink_noise(dur_s)
    body = biquad_bandpass(raw, 430, 1.8)
    grit = biquad_bandpass(raw, 1950, 2.2)
    n = len(raw)
    out = [0.0] * n
    for i in range(n):
        mod = 0.78 + 0.22 * math.sin(2.0 * math.pi * 24.0 * (i / SR))
        out[i] = (body[i] * 0.75 + grit[i] * 0.45) * mod
    # Bean crackles
    for _ in range(int(dur_s * 24)):
        pos = random.randint(0, max(1, n - 400))
        for j in range(min(300, n - pos)):
            out[pos + j] += random.uniform(-1, 1) * math.exp(-j / 85.0) * 0.32
    return [v * amp for v in env_smooth(out, 0.05, 0.08)]


def make_thud(fc=195, dur_s=0.11, amp=0.58):
    raw = pink_noise(dur_s)
    lp = biquad_lowpass(raw, fc, 1.1)
    n = len(lp)
    return [lp[i] * math.exp(-i / (0.025 * SR)) * amp for i in range(n)]


def make_steam_hiss(dur_s, fc_start=2300, fc_end=1500, amp=0.30):
    n = int(dur_s * SR)
    raw = white_noise(dur_s)
    chunk = int(0.09 * SR)
    out = [0.0] * n
    for s in range(0, n, chunk):
        e = min(n, s + chunk)
        frac = s / max(1, n)
        fc = fc_start + (fc_end - fc_start) * frac
        seg = biquad_bandpass(raw[s:e], fc, 1.6)
        for i in range(e - s):
            out[s + i] = seg[i]
    return [v * amp for v in env_smooth(out, 0.06, 0.14)]


def make_tray_glide(dur_s=0.75, amp=0.32):
    raw = pink_noise(dur_s)
    wood = biquad_bandpass(raw, 340, 2.2)
    air = biquad_bandpass(raw, 1180, 1.5)
    n = len(raw)
    out = [(wood[i] * 0.7 + air[i] * 0.35) * math.sin(math.pi * i / max(1, n)) for i in range(n)]
    return [v * amp for v in out]


# === 1. AMBIENT NATURAL BED (Morning Courtyard Breeze 0..14s -> Soft Rain 14..22s) ===
breeze = biquad_lowpass(pink_noise(14.5), 420, 0.7)
add_stereo(0.0, env_smooth([v * 0.085 for v in breeze], 0.3, 0.9), pan=0.0)

rain_l = biquad_bandpass(pink_noise(8.5), 1150, 0.75)
rain_r = biquad_bandpass(pink_noise(8.5), 1280, 0.75)
rain_l = env_smooth([v * 0.13 for v in rain_l], 0.45, 1.2)
rain_r = env_smooth([v * 0.13 for v in rain_r], 0.45, 1.2)
add_stereo(13.5, rain_l, pan=-0.55)
add_stereo(13.5, rain_r, pan=0.55)

# === 2. SCENE 1 (0.0s–2.5s): 0-SECOND HOOK — CERAMIC CUP SETTLE + VELVET POUR ===
add_stereo(0.12, make_modal_clink([1920, 3420, 5180], 0.16, 0.65), pan=0.0)
add_stereo(0.35, make_pour_stream(2.05, 720, 1380, 0.44), pan=0.05)

# === 3. SCENE 2 (2.5s–6.0s): BURR GRIND -> TAMPER -> BAYONET -> 9.0 BAR PULL ===
add_stereo(2.55, make_grinder(1.22, 0.38), pan=-0.42)
add_stereo(3.82, make_thud(220, 0.10, 0.62), pan=-0.35)
add_stereo(3.86, make_modal_clink([3800, 5500], 0.06, 0.42), pan=-0.32)
add_stereo(4.18, make_modal_clink([940, 2380], 0.08, 0.48), pan=-0.12)
add_stereo(4.40, make_steam_hiss(1.38, 2600, 1950, 0.34), pan=-0.08)
add_stereo(5.72, make_steam_hiss(0.32, 3100, 1200, 0.32), pan=-0.18)

# === 4. SCENE 3 (6.0s–10.0s): SILKY MICROFOAM & BOTANICAL LATTE ART ===
add_stereo(6.05, make_steam_hiss(1.30, 1350, 920, 0.30), pan=-0.24)
add_stereo(7.35, make_pour_stream(2.15, 800, 1620, 0.46), pan=0.04)
add_stereo(9.50, make_steam_hiss(0.32, 4200, 3200, 0.16), pan=0.10)  # cocoa spice dust swish

# === 5. SCENE 4 (10.0s–14.0s): MATCHA WHISK -> CRYSTAL ICE -> ARABIC QAHWA -> AFFOGATO ===
for w_i in range(7):
    add_stereo(10.05 + w_i * 0.13, make_steam_hiss(0.09, 2200 + w_i * 80, 1600, 0.22), pan=-0.05 + (w_i % 2) * 0.12)
# 3 crisp borosilicate crystal ice clinks!
add_stereo(11.15, make_modal_clink([3420, 5780, 7420], 0.18, 0.60), pan=-0.08)
add_stereo(11.38, make_modal_clink([3680, 6120, 7850], 0.18, 0.56), pan=0.06)
add_stereo(11.60, make_modal_clink([3250, 5450, 7100], 0.20, 0.58), pan=0.0)
# Golden Arabic Qahwa Dallah pour
add_stereo(11.95, make_pour_stream(1.18, 920, 1580, 0.42), pan=0.10)
# Halal Affogato gelato soft plop + crystal coupe settle
add_stereo(13.28, make_thud(290, 0.08, 0.35), pan=0.0)
add_stereo(13.55, make_modal_clink([2950, 4880, 6650], 0.22, 0.52), pan=0.0)

# === 6. SCENE 5 (14.0s–17.5s): COZY RAINY EVENING DARK MODE POUR ===
add_stereo(14.05, make_tray_glide(0.45, 0.24), pan=0.0)
add_stereo(14.70, make_pour_stream(2.15, 760, 1480, 0.42), pan=0.0)

# === 7. SCENE 6 (17.5s–22.0s): SMOOTH HINOKI TRAY GLIDE + HERO SETTLE ===
add_stereo(17.65, make_tray_glide(0.82, 0.42), pan=0.32)
add_stereo(18.52, make_modal_clink([1780, 3260, 4950], 0.22, 0.62), pan=0.15)
add_stereo(18.70, make_modal_clink([2140, 3820], 0.16, 0.38), pan=0.18)

# Soft peak limiter (warm analog tanh saturation, zero digital clipping)
out_path = r"c:\Velvet Coffee House\remotion\public\asmr_trailer.wav"
os.makedirs(os.path.dirname(out_path), exist_ok=True)
with wave.open(out_path, "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    frames = bytearray()
    for i in range(N):
        l = math.tanh(buf_l[i] * 1.15) * 0.92
        r = math.tanh(buf_r[i] * 1.15) * 0.92
        frames += struct.pack("<hh", int(l * 32767), int(r * 32767))
    wf.writeframes(frames)

print(f"Generated Pure Barista ASMR WAV: {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")
