#!/usr/bin/env python3
"""Automatic audio: Kokoro voice (Apache-2.0, hm_omega) + synthesised SFX/music.

Usage: python3 tools/audio.py stories/<id>/story.json
Writes public/audio/<id>/{narration,sfx,music}.wav (scene duration, 24 kHz mono).

Narration rules (research/NARRATION_RESEARCH.md):
- TTS input is the Devanagari `narrationTts` field, never the Roman caption
  text (Roman input is mispronounced as English by the Hindi phonemizer).
  Latin letters in narrationTts are a hard error.
- Speed from story data (v6: 1.05, measured, never squeezed; per-sentence
  synthesis measured ~0.7 s slower, so whole-text + pause trim), sentence
  pause 0.24 / clause 0.10, internal silences >0.30 s trimmed to 0.28 s
  (research/VIRAL_REEL_RESEARCH.md sections 3/8: dead air kills).
- No time squeeze, ever. If the voice overruns the scene budget the build
  fails: cut words or lengthen the scene.
- Finishing: peak-normalise, highpass + compressor + two-pass loudnorm
  I=-14 LUFS / TP=-1 dBTP via ffmpeg (v6 research target).
- Music ducked 16 dB under voice (attack 150 ms, release 600 ms); SFX
  ducked 6 dB; hook hit at 0.0 s, payoff hit at voice end, light whoosh
  on every camera cut (baked into the wavs). Sound from frame 1.
"""
import json, os, re, shutil, subprocess, sys, tempfile, wave
import numpy as np

SR = 24000
ROOT = os.path.join(os.path.dirname(__file__), '..')
HEAD_SEC = 0.05          # voice starts here (sound from frame 1); captions sync to it
SENTENCE_PAUSE = 0.24    # < 0.30 s dead-air ceiling
CUT_FRACS = [0.14, 0.34, 0.52, 0.66, 0.84]  # camera hard cuts (StoryScene shots)
TAIL_MIN_SEC = 0.35      # minimum silence after voice inside the scene


def find_ffmpeg():
    if shutil.which('ffmpeg'):
        return 'ffmpeg'
    for sub in ('@remotion/compositor-linux-x64-gnu/ffmpeg', '@remotion/compositor-linux-x64-musl/ffmpeg'):
        p = os.path.join(ROOT, 'node_modules', sub)
        if os.path.isfile(p):
            return p
    return 'ffmpeg'


FFMPEG = find_ffmpeg()


def write_wav(path, audio):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pcm = (np.clip(audio, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def read_wav(path):
    with wave.open(path, 'r') as w:
        assert w.getframerate() == SR and w.getnchannels() == 1
        return np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32767.0


def trim_silence(audio, thresh=0.01, keep=0.05):
    idx = np.where(np.abs(audio) > thresh)[0]
    if len(idx) == 0:
        return audio
    start = max(0, idx[0] - int(keep * SR))
    end = min(len(audio), idx[-1] + int(keep * SR))
    return audio[start:end]

def trim_internal_silence(audio, thresh=0.015, max_gap=0.28):
    """Cut silent runs longer than 0.30 s down to max_gap (dead-air rule)."""
    silent = np.abs(audio) <= thresh
    out, i, n = [], 0, len(audio)
    limit = int(0.30 * SR); keep = int(max_gap * SR)
    while i < n:
        if silent[i]:
            j = i
            while j < n and silent[j]:
                j += 1
            run = j - i
            out.append(audio[i:i + (keep if run > limit else run)])
            i = j
        else:
            j = i
            while j < n and not silent[j]:
                j += 1
            out.append(audio[i:j]); i = j
    return np.concatenate(out) if out else audio


def detect_sentence_starts(audio, text):
    """Approximate sentence start times from the longest internal pauses.
    Used for caption sync + twist-timing proof; labelled approximate."""
    n_sent = len([x for x in re.split(r'[.!?]+', text) if x.strip()])
    if n_sent < 2:
        return [HEAD_SEC]
    silent = np.abs(audio) <= 0.015
    runs, i = [], 0
    while i < len(audio):
        if silent[i]:
            j = i
            while j < len(audio) and silent[j]:
                j += 1
            if j - i > int(0.14 * SR) and i > int(0.3 * SR):
                runs.append((j - i, j))
            i = j
        else:
            i += 1
    runs.sort(reverse=True)
    ends = sorted(j for _, j in runs[:n_sent - 1])
    return [HEAD_SEC] + [round(HEAD_SEC + j / SR, 2) for j in ends]


def master_narration(audio):
    """Peak-normalise to -1 dBTP, then ffmpeg comp + two-pass loudnorm -14 LUFS."""
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = audio * (10 ** (-1.0 / 20) / peak)
    chain = ('highpass=f=70,'
             'acompressor=threshold=-18dB:ratio=3:attack=5:release=120:makeup=2,'
             'loudnorm=I=-14:TP=-1:LRA=7')
    with tempfile.TemporaryDirectory() as td:
        raw, out = os.path.join(td, 'raw.wav'), os.path.join(td, 'out.wav')
        write_wav(raw, audio)
        # Pass 1: measure.
        p = subprocess.run([FFMPEG, '-v', 'info', '-i', raw, '-af',
                            chain + ':print_format=json', '-f', 'null', '-'],
                           capture_output=True, text=True)
        m = re.search(r'\{\s*"input_i".*?\}', p.stderr, re.S)
        if not m:
            raise RuntimeError('loudnorm measure failed:\n' + p.stderr[-1500:])
        meas = json.loads(m.group(0))
        # Pass 2: linear loudnorm with measured values.
        chain2 = chain + (f":measured_I={meas['input_i']}:measured_TP={meas['input_tp']}"
                          f":measured_LRA={meas['input_lra']}:measured_thresh={meas['input_thresh']}"
                          f":offset={meas['target_offset']}:linear=true")
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', raw, '-af', chain2,
                        '-ar', str(SR), out], check=True)
        mastered = read_wav(out)
    # Loudnorm may pad/trim a few ms; restore exact length.
    if len(mastered) < len(audio):
        mastered = np.pad(mastered, (0, len(audio) - len(mastered)))
    return mastered[:len(audio)], float(meas['input_i'])


def voice(story, out):
    kokoro_dir = os.environ.get(
        'KOKORO_DIR', os.path.expanduser('~/workspace/video-analysis/gandhi-30s/kokoro'))
    sys.path.insert(0, os.path.join(kokoro_dir, 'pylibs'))
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(kokoro_dir, 'kokoro-v1.0.onnx'),
               os.path.join(kokoro_dir, 'voices-v1.0.bin'))
    total = int(sum(s['durationSec'] for s in story['scenes']) * SR)
    buf = np.zeros(total, dtype=np.float32)
    cursor = int(HEAD_SEC * SR)
    info = []
    vconf = story.get('voice', {})
    voice_name = vconf.get('voice', 'hm_omega')
    if voice_name == 'default-hi':
        voice_name = 'hm_omega'
    speed = float(vconf.get('speed', 1.05))
    for scene in story['scenes']:
        text = scene.get('narrationTts')
        if not text:
            raise SystemExit(f"scene {scene['id']}: narrationTts (Devanagari) missing")
        if re.search(r'[A-Za-z]', text):
            raise SystemExit(f"scene {scene['id']}: narrationTts contains Latin letters: {text}")
        # Whole-text synthesis measured faster/more natural than per-sentence
        # (v6 loop: per-sentence added ~0.7 s final-lengthening). Dead air
        # >0.30 s is trimmed after synthesis instead.
        audio, sr = k.create(text, voice=voice_name,
                             speed=speed, lang='hi',
                             sentence_pause=0.24, clause_pause=0.10)
        if sr != SR:
            raise SystemExit(f'unexpected Kokoro sample rate {sr}')
        audio = trim_internal_silence(trim_silence(np.asarray(audio, dtype=np.float32)))
        starts = detect_sentence_starts(audio, text)
        budget = int(scene['durationSec'] * SR) - int((HEAD_SEC + TAIL_MIN_SEC) * SR)
        if len(audio) > budget:
            raise SystemExit(
                f"scene {scene['id']}: voice {len(audio)/SR:.2f}s overruns budget "
                f"{budget/SR:.2f}s. Cut words; never squeeze.")
        buf[cursor:cursor + len(audio)] = audio
        info.append({'scene': scene['id'], 'voiceSec': round(len(audio) / SR, 2),
                     'voiceStartSec': HEAD_SEC,
                     'voiceEndSec': round(HEAD_SEC + len(audio) / SR, 2),
                     'sentenceStartsSec': starts,
                     'words': len(scene['narration'].split())})
        cursor += int(scene['durationSec'] * SR)
    mastered, raw_lufs = master_narration(buf)
    write_wav(out, mastered)
    return info, raw_lufs, mastered


def duck_envelope(narration, duck_db, attack=0.15, release=0.60):
    """Gain envelope: 1.0 in silence, 10^(duck_db/20) while voice is active."""
    win = int(0.05 * SR)
    energy = np.convolve(narration ** 2, np.ones(win) / win, mode='same')
    active = (np.sqrt(energy) > 0.02).astype(np.float32)
    # Smooth with attack/release one-pole filters (forward + backward pass).
    def smooth(x, tau):
        a = 1 - np.exp(-1 / (tau * SR))
        y = np.empty_like(x); acc = 0.0
        for i, v in enumerate(x):
            acc += a * (v - acc); y[i] = acc
        return y
    env = smooth(active, attack)
    env = smooth(env[::-1], release)[::-1]
    env = np.clip(env * 1.6, 0, 1)  # reach full duck during speech
    floor = 10 ** (duck_db / 20)
    return (1 - env * (1 - floor)).astype(np.float32)


def sfx(env, dur=10.0):
    t = np.arange(int(dur * SR)) / SR
    rng = np.random.default_rng(7)
    noise = rng.standard_normal(len(t)).astype(np.float32)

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


def normalise_peak(audio, db):
    peak = float(np.max(np.abs(audio))) or 1.0
    return audio * (10 ** (db / 20) / peak)


def add_hits(sfxa, payoff_sec, dur=10.0, cut_times=None):
    """Hook hit at 0.0 s, payoff hit at voice end, light whoosh per cut.
    Synthesised (free, no samples): low thump + filtered-noise sweep."""
    out = sfxa.astype(np.float64).copy()
    rng = np.random.default_rng(11)
    def thump(at, gain, freq=62.0):
        n = int(0.45 * SR); t = np.arange(n) / SR
        sig = np.sin(2 * np.pi * (freq - 22 * t) * t) * np.exp(-t * 9) * gain
        i = int(at * SR); out[i:i + n] += sig[:max(0, len(out) - i)]
    def whoosh(at, gain=0.05):
        n = int(0.28 * SR); t = np.arange(n) / SR
        noise = rng.standard_normal(n)
        # crude band sweep: difference filter amount rises then falls
        sig = np.diff(np.concatenate([[0], noise])) * np.sin(np.pi * t / 0.28) ** 2 * gain
        i = max(0, int(at * SR) - n // 2); out[i:i + n] += sig[:max(0, len(out) - i)]
    thump(0.0, 0.20)                       # hook hit, frame 1
    whoosh(0.05, 0.06)
    cuts = cut_times if cut_times is not None else [f * dur for f in CUT_FRACS]
    for c in cuts:
        whoosh(c, 0.045)                   # light cut whoosh
    thump(max(0.0, payoff_sec - 0.05), 0.16, freq=74.0)  # payoff hit
    return np.clip(out, -0.95, 0.95).astype(np.float32)


def main():
    story = json.load(open(sys.argv[1]))
    sid = story['meta']['id']; env = story['scenes'][0]['environment']
    dur = sum(s['durationSec'] for s in story['scenes'])
    base = os.path.join(ROOT, 'public', 'audio', sid)
    info, raw_lufs, narration = voice(story, os.path.join(base, 'narration.wav'))
    # Music sits well under voice: peak -22 dBFS, ducked a further -12 dB
    # while speaking. SFX peak -19 dBFS, ducked -8 dB. Renderer volumes = 1.
    mus = normalise_peak(music(dur), -19) * duck_envelope(narration, -16)
    sfxa = normalise_peak(sfx(env, dur), -19) * duck_envelope(narration, -6)
    cut_times = []
    offset = 0.0
    for s in story['scenes']:
        sd = s['durationSec']
        cut_times.extend(offset + f * sd for f in CUT_FRACS)
        offset += sd
    sfxa = add_hits(sfxa, info[-1]['voiceEndSec'] + (dur - story['scenes'][-1]['durationSec']), dur, cut_times)
    write_wav(os.path.join(base, 'music.wav'), mus)
    write_wav(os.path.join(base, 'sfx.wav'), sfxa)
    print(json.dumps({'story': sid, 'scenes': info, 'rawLufs': raw_lufs,
                      'targetLufs': -14, 'env': env}))


if __name__ == '__main__':
    main()
