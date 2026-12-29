#!/usr/bin/env python3
"""Finish Chatterbox narration wav -> public/audio/<id>/{narration,sfx,music}.wav
+ caption chunk starts written into story.json (v27).

Reuses tools/audio.py mastering: trim internal silence >0.30s to 0.28s,
head 0.09s, two-pass loudnorm I=-14 LUFS TP=-1, music duck -16 dB,
sfx duck -6 dB, hook/payoff hits. No time squeeze: voice over budget fails.
Caption timing = energy segmentation (NOT ASR; no free ASR installed).
Usage: python3 tools/finish-audio.py <story-id> <raw-narration.wav>
"""
import json, os, subprocess, sys, tempfile
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import audio as A

sid, raw = sys.argv[1], sys.argv[2]
root = os.path.join(os.path.dirname(__file__), '..')
story_path = os.path.join(root, 'stories', sid, 'story.json')
story = json.load(open(story_path))
scene = story['scenes'][0]
dur = scene['durationSec']

with tempfile.TemporaryDirectory() as td:
    conv = os.path.join(td, 'conv.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw,
                    '-ar', str(A.SR), '-ac', '1', conv], check=True)
    voice = A.read_wav(conv)
voice = A.trim_internal_silence(A.trim_silence(voice))
head = 0.09
budget = dur - head - A.TAIL_MIN_SEC
if len(voice) / A.SR > budget:
    raise SystemExit(f'voice {len(voice)/A.SR:.2f}s over budget {budget:.2f}s; cut words, no squeeze')
buf = np.zeros(int(dur * A.SR), dtype=np.float32)
buf[int(head * A.SR):int(head * A.SR) + len(voice)] = voice
mastered, raw_lufs = A.master_narration(buf)
base = os.path.join(root, 'public', 'audio', sid)
A.write_wav(os.path.join(base, 'narration.wav'), mastered)
env = scene['environment']
mus = A.normalise_peak(A.music(dur), -19) * A.duck_envelope(mastered, -16)
sfxa = A.normalise_peak(A.sfx(env, dur), -19) * A.duck_envelope(mastered, -6)
sfxa = A.add_hits(sfxa, head + len(voice) / A.SR)
A.write_wav(os.path.join(base, 'music.wav'), mus)
A.write_wav(os.path.join(base, 'sfx.wav'), sfxa)

# Caption chunk starts: speech segments from energy, words split by
# sentence/clause groups proportionally inside each segment.
words = scene['narration'].split()
# chunking mirrors StoryScene chunkWords (sentence-local 3/2 alternation)
sentences, cur = [], []
for w in words:
    cur.append(w)
    if w[-1] in '.!?' or w.endswith('...'):
        sentences.append(cur); cur = []
if cur: sentences.append(cur)
chunks = []
for sent in sentences:
    i = 0
    while i < len(sent):
        rem = len(sent) - i
        size = rem if rem <= 3 else (3 if len(chunks) % 2 == 0 else 2)
        chunks.append(sent[i:i + size]); i += size
# energy segments on mastered narration
win = int(A.SR * 0.02)
m = len(mastered) // win
rms = np.sqrt((mastered[:m * win].reshape(m, win) ** 2).mean(1))
thr = max(0.008, float(np.percentile(rms, 90)) * 0.08)
speech = rms > thr
segs, i = [], 0
while i < m:
    if speech[i]:
        j = i
        while j < m and (speech[j] or (j + 1 < m and speech[j + 1])):
            j += 1
        segs.append([i * 0.02, j * 0.02]); i = j
    else:
        i += 1
merged = []
for s in segs:
    if merged and s[0] - merged[-1][1] < 0.15:
        merged[-1][1] = s[1]
    else:
        merged.append(list(s))
segs = [s for s in merged if s[1] - s[0] > 0.08]
# map chunks onto segments by cumulative word fraction of speech time
total_speech = sum(b - a for a, b in segs) or 1
starts, acc_words = [], 0
for ch in chunks:
    frac = acc_words / len(words)
    target = frac * total_speech
    t, run = segs[-1][1], 0
    for a, b in segs:
        if run + (b - a) >= target:
            t = a + (target - run); break
        run += b - a
    starts.append(round(max(head, t), 2))
    acc_words += len(ch)
for i in range(1, len(starts)):
    starts[i] = max(starts[i], round(starts[i - 1] + 0.05, 2))
scene['voiceStartSec'] = head
scene['voiceEndSec'] = round(head + len(voice) / A.SR, 2)
scene['captionChunkStarts'] = starts
json.dump(story, open(story_path, 'w'), ensure_ascii=False, indent=2)
print(json.dumps({'story': sid, 'voiceSec': round(len(voice) / A.SR, 2),
                  'voiceEndSec': scene['voiceEndSec'], 'rawLufs': raw_lufs,
                  'segments': [[round(a, 2), round(b, 2)] for a, b in segs],
                  'chunkStarts': starts, 'chunks': [' '.join(c) for c in chunks]},
                 ensure_ascii=False))
