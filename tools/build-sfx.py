#!/usr/bin/env python3
"""
Procedural Cue-Synced Alpine SFX + Music Bed Generator (100% Free, Zero Paid APIs).

Reads beat timestamps from tools/tts-indian.py timing JSON and synthesizes a
48 kHz mono SFX track containing:
  - Continuous Himalayan wind bed (band-limited sweeping gusts)
  - Continuous tyre-on-snow crunch + muffled diesel SUV hum
  - Sub-bass hook drop at beat 0 ("bass_drop")
  - Helicopter rotor doppler fly-by at cue "helicopter"
  - Temple brass ghanti harmonic bell at cue "temple_bell"
  - Seamless transition whoosh at cue "loop_whoosh"

Also generates a subtle cinematic alpine drone/pad music bed (kept OUTSIDE
the core 200-4000 Hz vocal pocket so it never fights Hindi narration).

Note: Replace stems with CC0 Freesound.org / Pixabay recordings anytime in
public/audio/sfx/ for organic field recordings.
"""
import argparse
import json
import os
import wave
import numpy as np


SR = 48000


def write_wav(path: str, samples: np.ndarray) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    pcm = np.clip(samples, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())


def lowpass_simple(x: np.ndarray, alpha: float) -> np.ndarray:
    """Fast vectorized-ish 1-pole lowpass via FFT for clean audio filtering."""
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), d=1.0 / SR)
    cutoff = max(40.0, alpha)
    h = 1.0 / np.sqrt(1.0 + (freqs / cutoff) ** 4)
    return np.fft.irfft(spec * h, n=len(x))


def bandpass_simple(x: np.ndarray, f_lo: float, f_hi: float) -> np.ndarray:
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), d=1.0 / SR)
    lo = 1.0 / np.sqrt(1.0 + (f_lo / np.maximum(freqs, 1.0)) ** 4)
    hi = 1.0 / np.sqrt(1.0 + (freqs / max(f_hi, f_lo + 10.0)) ** 4)
    return np.fft.irfft(spec * lo * hi, n=len(x))


def add_at(buf: np.ndarray, start_s: float, clip: np.ndarray, gain: float = 1.0) -> None:
    i0 = max(0, int(start_s * SR))
    i1 = min(len(buf), i0 + len(clip))
    if i1 > i0:
        buf[i0:i1] += clip[: i1 - i0] * gain


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--timing", required=True, help="Beat timing JSON from tts-indian.py")
    ap.add_argument("--sfx-out", required=True)
    ap.add_argument("--music-out", required=True)
    ap.add_argument("--dur", type=float, default=14.0)
    ap.add_argument("--bell-db", type=float, default=0.0)
    ap.add_argument("--heli-db", type=float, default=0.0)
    ap.add_argument("--drop-gain", type=float, default=0.55)
    ap.add_argument("--soft-limit", action="store_true")
    args = ap.parse_args()

    bell_mul = 10.0 ** (args.bell_db / 20.0)
    heli_mul = 10.0 ** (args.heli_db / 20.0)

    with open(args.timing, "r", encoding="utf-8") as f:
        timing = json.load(f)

    n = int(args.dur * SR)
    t = np.linspace(0.0, args.dur, n, endpoint=False)
    rng = np.random.default_rng(108)

    sfx = np.zeros(n, dtype=np.float64)

    # 1. Himalayan wind bed (slow sweeping low/mid gusts)
    wind_raw = rng.standard_normal(n)
    wind_bed = bandpass_simple(wind_raw, 180.0, 900.0)
    gust = 0.55 + 0.45 * np.sin(2.0 * np.pi * 0.21 * t + 0.6) * np.cos(2.0 * np.pi * 0.09 * t)
    sfx += wind_bed * gust * 0.22

    # 2. Tyre snow crunch (textured high-band grit modulated by driving motion)
    crunch_raw = rng.standard_normal(n)
    crunch = bandpass_simple(crunch_raw, 1400.0, 5200.0)
    crunch_env = 0.45 + 0.35 * np.sin(2.0 * np.pi * 3.1 * t) + 0.2 * np.sin(2.0 * np.pi * 7.3 * t)
    sfx += crunch * np.maximum(0.0, crunch_env) * 0.045

    # 3. Subtle SUV diesel hum (kept deep so it stays out of vocal clarity)
    hum = 0.55 * np.sin(2.0 * np.pi * 58.0 * t) + 0.25 * np.sin(2.0 * np.pi * 116.0 * t)
    hum_mod = 0.8 + 0.2 * np.sin(2.0 * np.pi * 0.4 * t)
    sfx += lowpass_simple(hum * hum_mod, 140.0) * 0.085

    # 4. Synced per-beat cues
    for b in timing.get("beats", []):
        cue = str(b.get("cue", ""))
        st = float(b.get("startSec", 0.0))

        if cue == "bass_drop":
            d = 0.95 if args.drop_gain > 0.6 else 0.85
            tt = np.linspace(0.0, d, int(d * SR), endpoint=False)
            freq = 128.0 * np.exp(-3.4 * tt) + 32.0
            phase = 2.0 * np.pi * np.cumsum(freq) / SR
            if args.drop_gain > 0.6:
                # Extra punchy harmonic so phone speakers FEEL the hook drop!
                drop = (np.sin(phase) + 0.38 * np.sin(2.0 * phase)) * np.exp(-2.8 * tt)
            else:
                drop = np.sin(phase) * np.exp(-3.2 * tt)
            add_at(sfx, max(0.0, st), drop, args.drop_gain)

        elif cue == "jeep_hum":
            d = 1.6
            tt = np.linspace(0.0, d, int(d * SR), endpoint=False)
            env = np.sin(np.pi * tt / d) ** 1.4
            rev = np.sin(2.0 * np.pi * np.cumsum(68.0 + 38.0 * np.sin(np.pi * tt / d)) / SR)
            add_at(sfx, st, lowpass_simple(rev * env, 220.0), 0.20)

        elif cue == "helicopter":
            d = 2.4
            tt = np.linspace(0.0, d, int(d * SR), endpoint=False)
            # Classic ~11 Hz twin-blade thump + air wash with doppler arch
            blade = (0.5 + 0.5 * np.sin(2.0 * np.pi * (10.5 + 1.8 * np.sin(np.pi * tt / d)) * tt)) ** 2.6
            wash = bandpass_simple(rng.standard_normal(len(tt)), 120.0, 950.0)
            env = np.sin(np.pi * tt / d) ** 1.5
            heli = (wash * 0.7 + np.sin(2.0 * np.pi * 52.0 * tt) * 0.35) * blade * env
            add_at(sfx, max(0.0, st - 0.15), heli, 0.42 * heli_mul)

        elif cue == "temple_bell":
            d = 3.0
            tt = np.linspace(0.0, d, int(d * SR), endpoint=False)
            # Sacred brass ghanti inharmonic partials
            bell = (
                0.55 * np.sin(2.0 * np.pi * 528.0 * tt) * np.exp(-1.15 * tt)
                + 0.32 * np.sin(2.0 * np.pi * 1058.0 * tt) * np.exp(-1.8 * tt)
                + 0.22 * np.sin(2.0 * np.pi * 1584.0 * tt) * np.exp(-2.6 * tt)
                + 0.14 * np.sin(2.0 * np.pi * 2240.0 * tt) * np.exp(-3.8 * tt)
            )
            add_at(sfx, st, bell, 0.28 * bell_mul)

        elif cue == "loop_whoosh":
            d = 0.65
            tt = np.linspace(0.0, d, int(d * SR), endpoint=False)
            env = np.sin(np.pi * tt / d) ** 1.8
            whoosh = bandpass_simple(rng.standard_normal(len(tt)), 260.0, 2600.0) * env
            add_at(sfx, max(0.0, st - 0.1), whoosh, 0.38)

    if args.soft_limit:
        # Preserve perceived loudness of bell & helicopter even when bass_drop peaks strong
        sfx = np.tanh(sfx * 1.1) / np.tanh(1.1) * 0.92
    else:
        sfx = sfx / max(1.0, float(np.max(np.abs(sfx))) / 0.88)
    write_wav(args.sfx_out, sfx)

    # 5. Cinematic low alpine music pad (deep harmonic bed avoiding 200-4000 Hz vocal clutter)
    # Root D2 (73.42 Hz) + A2 (110 Hz) + D3 (146.83 Hz) + airy shimmer high above 4k
    pad = (
        0.48 * np.sin(2.0 * np.pi * 73.42 * t)
        + 0.28 * np.sin(2.0 * np.pi * 110.00 * t + 0.4)
        + 0.16 * np.sin(2.0 * np.pi * 146.83 * t + 1.1)
        + 0.05 * np.sin(2.0 * np.pi * 587.33 * t) * (0.5 + 0.5 * np.sin(2.0 * np.pi * 0.15 * t))
    )
    swell = 0.65 + 0.35 * np.sin(2.0 * np.pi * (t / args.dur) - 0.6)
    music = lowpass_simple(pad * swell, 380.0)
    # Gentle fade in/out for seamless loop seam
    fade_n = int(0.35 * SR)
    music[:fade_n] *= np.linspace(0.0, 1.0, fade_n)
    music[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)
    music = music / max(1e-6, float(np.max(np.abs(music)))) * 0.55
    write_wav(args.music_out, music)
    print(f"OK sfx={args.sfx_out} music={args.music_out} dur={args.dur:.2f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
