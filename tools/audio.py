#!/usr/bin/env python3
"""Automatic audio: Kokoro voice (Apache-2.0, hm_omega) + synthesised SFX/music.
Usage: python3 tools/audio.py stories/<id>/story.json
Writes public/audio/<id>/{narration,sfx,music}.wav (10s, 24kHz mono).
SFX/music are generated locally (no licence risk), ducked in the mix by volume.
"""
import json, math, os, sys, wave
import numpy as np

SR = 24000
ROOT = os.path.join(os.path.dirname(__file__), '..')

def write_wav(path, audio):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pcm = (np.clip(audio, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

def voice(story, out):
    kokoro_dir = os.environ.get('KOKORO_DIR', os.path.expanduser('~/workspace/video-analysis/gandhi-30s/kokoro'))
    sys.path.insert(0, os.path.join(kokoro_dir, 'pylibs'))
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(kokoro_dir, 'kokoro-v1.0.onnx'), os.path.join(kokoro_dir, 'voices-v1.0.bin'))
    text = ' '.join(s['narration'] for s in story['scenes'])
    audio, sr = k.create(text, voice=story['voice']['voice'], speed=story['voice']['speed'], lang='hi')
    audio = np.asarray(audio, dtype=np.float32)
    if sr != SR:  # linear resample
        n = int(len(audio) * SR / sr)
        audio = np.interp(np.linspace(0, len(audio) - 1, n), np.arange(len(audio)), audio).astype(np.float32)
    total = int(sum(s['durationSec'] for s in story['scenes']) * SR)
    if len(audio) > total:  # fit: gentle time-compress by resampling
        audio = np.interp(np.linspace(0, len(audio) - 1, total), np.arange(len(audio)), audio).astype(np.float32)
    buf = np.zeros(total, dtype=np.float32)
    buf[:min(len(audio), total)] = audio[:total]
    write_wav(out, buf)
    return round(len(audio) / SR, 2)

def sfx(env, dur=10.0):
    t = np.arange(int(dur * SR)) / SR
    rng = np.random.default_rng(7)
    noise = rng.standard_normal(len(t)).astype(np.float32)
    # one-pole lowpass
    def lp(x, a):
        y = np.empty_like(x); acc = 0.0
        for i, v in enumerate(x):
            acc += a * (v - acc); y[i] = acc
        return y
    if env == 'river':
        base = lp(noise, 0.04) * 0.5
        lap = (np.sin(2 * np.pi * 0.7 * t) * 0.5 + 0.5) * lp(noise, 0.2) * 0.12
        out = base + lap
    elif env == 'city':
        engine = np.sin(2 * np.pi * (55 + 18 * t / dur) * t) * 0.16 + np.sin(2 * np.pi * 110 * t) * 0.05
        out = engine + lp(noise, 0.015) * 0.35
    else:  # mountain wind + engine
        wind = lp(noise, 0.008) * (0.55 + 0.3 * np.sin(2 * np.pi * 0.13 * t))
        engine = np.sin(2 * np.pi * (48 + 22 * t / dur) * t) * 0.13
        out = wind + engine
    fade = np.minimum(1, np.minimum(t / 0.6, (dur - t) / 0.8))
    return (out * fade * 0.8).astype(np.float32)

def music(dur=10.0):
    t = np.arange(int(dur * SR)) / SR
    chords = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63),
              (196.0, 246.94, 293.66), (164.81, 196.0, 246.94)]
    out = np.zeros(len(t), dtype=np.float64)
    seg = dur / len(chords)
    for i, chord in enumerate(chords):
        mask = (t >= i * seg) & (t < (i + 1) * seg)
        env = np.sin(np.pi * (t[mask] - i * seg) / seg) ** 1.5
        for f in chord:
            out[mask] += (np.sin(2 * np.pi * f * t[mask]) + 0.4 * np.sin(2 * np.pi * f * 2 * t[mask])) * env
    return (out / 6.0).astype(np.float32)

def main():
    story = json.load(open(sys.argv[1]))
    sid = story['meta']['id']; env = story['scenes'][0]['environment']
    base = os.path.join(ROOT, 'public', 'audio', sid)
    dur = voice(story, os.path.join(base, 'narration.wav'))
    write_wav(os.path.join(base, 'sfx.wav'), sfx(env))
    write_wav(os.path.join(base, 'music.wav'), music())
    print(json.dumps({'story': sid, 'voiceSec': dur, 'env': env}))

if __name__ == '__main__':
    main()
