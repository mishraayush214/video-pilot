#!/usr/bin/env python3
"""Director layer (engine-v59): plan -> story.json + directed narration audio.

Navya ka 2026-12-30 order: narrator + script fix, pilot director jaise
soche, har video director plan se bane. Source of truth is
stories/director-30s/director.json (hook/beats, per-line emotion/pause/
speed, second-by-second shots). This tool:
  1. Validates the plan (hook <=3s planned + <=8 words, 22-26 words/scene,
     every line mapped to shots, shot <=2.6s, side character present).
  2. Converts Roman Hinglish -> Devanagari for TTS via an explicit word
     map. Unknown word = build FAIL (never guess pronunciation).
     Captions stay Roman Hinglish, exact spoken line.
  3. Synthesises narration LINE BY LINE (Kokoro-82M Apache-2.0, hm_omega
     male, free/local) at each line's directed speed, inserts directed
     pauses, measures actual line windows, and times caption chunks and
     camera cuts to those measured windows (cut on line change).
     No time squeeze: voice overrunning a scene budget fails the build.
  4. Writes story.json (render data incl. directorShots), narration/sfx/
     music wavs (mastering reused from tools/audio.py), and
     director-actual.json (planned vs measured = deviation record).

Honest limits: Kokoro speed/pause is the only prosody control the free
local tool exposes; emotion direction maps to speed+pause+punctuation,
not real acting. Voice quality is NOT claimed; ear-test is Navya's.
Chatterbox (previous stories) has no per-line speed control in this repo
and needs a CI run, so it cannot be directed line-by-line in one push.
"""
import copy, json, os, re, sys
import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), '..')
sys.path.insert(0, os.path.dirname(__file__))
import audio as A  # mastering/duck/music/sfx reuse

SR = A.SR
HEAD_SEC = 0.09
SCENE_SEC = 10.0

# Roman Hinglish -> Devanagari, word by word. Add words here deliberately;
# a missing word fails the build instead of being mispronounced.
WORD_MAP = {
    'ruko': 'रुको', 'ye': 'ये', 'chitthi': 'चिट्ठी', 'pachaas': 'पचास',
    'saal': 'साल', 'purani': 'पुरानी', 'hai': 'है', 'subah': 'सुबह',
    'paanch': 'पाँच', 'baje': 'बजे', 'varanasi': 'वाराणसी', 'se': 'से',
    'naav': 'नाव', 'chali': 'चली', 'naavik': 'नाविक', 'bola': 'बोला',
    'pata': 'पता', 'kab': 'कब', 'ka': 'का', 'gaya': 'गया', 'phir': 'फिर',
    'bhi': 'भी', 'hum': 'हम', 'rukey': 'रुके', 'nahi': 'नहीं',
    'delhi': 'दिल्ली', 'shaam': 'शाम', 'saat': 'सात', 'gaadi': 'गाड़ी',
    'ruki': 'रुकी', 'horn': 'हॉर्न', 'bheed': 'भीड़', 'aur': 'और',
    'waqt': 'वक़्त', 'haath': 'हाथ', 'tabhi': 'तभी', 'gali': 'गली',
    'board': 'बोर्ड', 'dikha': 'दिखा', 'wahi': 'वही', 'naam': 'नाम',
    'jo': 'जो', 'par': 'पर', 'tha': 'था', 'pahad': 'पहाड़', 'barf': 'बर्फ़',
    'aakhri': 'आख़िरी', 'mod': 'मोड़', 'aaya': 'आया', 'jeep': 'जीप',
    'phisli': 'फिसली', 'dil': 'दिल', 'zor': 'ज़ोर', 'dhadka': 'धड़का',
    'steering': 'स्टीयरिंग', 'sambhala': 'संभाला', 'saamne': 'सामने',
    'chhota': 'छोटा', 'ghar': 'घर', 'baad': 'बाद', 'pahunchi': 'पहुँची',
}

# Camera params per environment + shot type, adapted from the proven
# StoryScene preset tables (VEHICLE/RIVER/CITY_10S). The director plan
# chooses type + timing; params stay in the tested ranges.
CAM = {
    'vehicle': {
        'close':  dict(az=[145, 136], r=[8.3, 7.7], h=[0.66, 0.72], look=[-0.15, 1.66, 0.55], fov=47, ease='out'),
        'wide':   dict(az=[-38, -30], r=[9.9, 8.7], h=[1.32, 1.14], look=[0, 1.72, 1.0], fov=45, ease='inOut'),
        'track':  dict(az=[78, 98], r=[9.7, 9.3], h=[0.86, 0.82], look=[0, 1.84, 0.1], fov=47, ease='track'),
        'detail': dict(az=[0, 0], r=[0, 0], h=[0.95, 0.88], look=[0.15, 0.92, 0.95], fov=46, ease='out',
                       off=[[4.75, 1.00, 5.85], [4.45, 0.92, 5.45]]),
        'power':  dict(az=[162, 152], r=[7.9, 7.5], h=[0.60, 0.66], look=[-0.15, 1.68, 0.45], fov=47, ease='out'),
        'payoff': dict(az=[140, 136], r=[8.2, 7.9], h=[0.72, 0.72], look=[-0.1, 1.66, 0.55], fov=47, ease='inOut'),
    },
    'river': {
        'close':  dict(az=[145, 136], r=[7.3, 6.6], h=[0.80, 0.86], look=[0, 1.52, 0.4], fov=46, ease='out'),
        'wide':   dict(az=[-38, -30], r=[9.6, 8.7], h=[2.05, 1.88], look=[0, 1.44, 1.0], fov=45, ease='inOut'),
        'track':  dict(az=[75, 94], r=[6.8, 6.5], h=[1.95, 1.84], look=[0, 1.52, 0.3], fov=44, ease='track'),
        'detail': dict(az=[0, 0], r=[0, 0], h=[1.30, 1.20], look=[0, 0.82, 0.6], fov=46, ease='out',
                       off=[[4.85, 1.30, 5.8], [4.6, 1.20, 5.45]]),
        'power':  dict(az=[162, 152], r=[7.1, 6.6], h=[0.52, 0.56], look=[0, 1.54, 0.3], fov=46, ease='out'),
        'payoff': dict(az=[140, 136], r=[7.1, 6.8], h=[0.88, 0.88], look=[0, 1.52, 0.4], fov=46, ease='inOut'),
    },
    'city': {
        'close':  dict(az=[145, 136], r=[8.6, 8.0], h=[0.66, 0.72], look=[-0.1, 1.62, 0.50], fov=47, ease='out'),
        'wide':   dict(az=[-38, -30], r=[9.9, 8.7], h=[1.32, 1.14], look=[0, 1.72, 1.0], fov=43, ease='inOut'),
        'track':  dict(az=[78, 98], r=[9.7, 9.3], h=[0.86, 0.82], look=[0, 1.78, 0.15], fov=45, ease='track'),
        'detail': dict(az=[18, 12], r=[8.9, 8.5], h=[1.66, 1.56], look=[0.2, 1.58, 2.2], fov=45, ease='out'),
        'power':  dict(az=[162, 152], r=[8.2, 7.8], h=[0.60, 0.66], look=[-0.1, 1.64, 0.45], fov=45, ease='out'),
        'payoff': dict(az=[140, 136], r=[8.5, 8.2], h=[0.72, 0.72], look=[-0.05, 1.62, 0.50], fov=45, ease='inOut'),
    },
}


def to_devanagari(text):
    out = []
    for tok in text.split():
        m = re.match(r'^([A-Za-z]+)([.!?,]*|\.\.\.)$', tok)
        if not m:
            raise SystemExit(f'director: unparseable token {tok!r} in {text!r}')
        word, punct = m.group(1).lower(), m.group(2)
        if word not in WORD_MAP:
            raise SystemExit(f'director: Roman word {word!r} not in WORD_MAP; '
                             'add its Devanagari form deliberately, never guess')
        out.append(WORD_MAP[word] + punct)
    return ' '.join(out)


def chunk_words(words):
    """Mirror of chunkWords() in src/core/StoryScene.tsx (sentence-local)."""
    sentences = [[]]
    for w in words:
        sentences[-1].append(w)
        if w[-1] in '.!?' or w.endswith('...'):
            sentences.append([])
    chunks = []
    for sent in sentences:
        i = 0
        while i < len(sent):
            rem = len(sent) - i
            size = rem if rem <= 3 else (3 if len(chunks) % 2 == 0 else 2)
            chunks.append(sent[i:i + size])
            i += size
    return [c for c in chunks if c]


def validate_plan(plan):
    errs = []
    hook = plan['scenes'][0]['lines'][0]
    if len(hook['text'].split()) > 8:
        errs.append('hook line > 8 words')
    if hook['plannedSec'] > plan['rules']['hookMaxSec']:
        errs.append('hook planned > 3s')
    for sc in plan['scenes']:
        words = sum(len(l['text'].split()) for l in sc['lines'])
        lo, hi = plan['rules']['wordsPerScene']
        if not lo <= words <= hi:
            errs.append(f"{sc['id']}: {words} words outside {lo}-{hi}")
        if not sc.get('sideCharacter'):
            errs.append(f"{sc['id']}: no side character planned")
        covered = {sh['line'] for sh in sc['shots']}
        if covered != set(range(len(sc['lines']))):
            errs.append(f"{sc['id']}: shots do not cover every line {covered}")
        for l in sc['lines']:
            if not (0.8 <= l['speed'] <= 1.15):
                errs.append(f"{sc['id']}: line speed {l['speed']} outside 0.8-1.15")
            if l['pauseAfterSec'] > 0.45:
                errs.append(f"{sc['id']}: pause {l['pauseAfterSec']}s = dead air")
            to_devanagari(l['text'])  # raises on unknown word
    if errs:
        raise SystemExit('director plan invalid:\n  ' + '\n  '.join(errs))


def main():
    plan = json.load(open(os.path.join(ROOT, 'stories/director-30s/director.json')))
    validate_plan(plan)

    kokoro_dir = os.environ.get(
        'KOKORO_DIR', os.path.expanduser('~/workspace/video-analysis/gandhi-30s/kokoro'))
    sys.path.insert(0, os.path.join(kokoro_dir, 'pylibs'))
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(kokoro_dir, 'kokoro-v1.0.onnx'),
               os.path.join(kokoro_dir, 'voices-v1.0.bin'))

    total = int(SCENE_SEC * len(plan['scenes']) * SR)
    narration = np.zeros(total, dtype=np.float32)
    scenes_out, actual = [], {'scenes': []}
    cut_times = []

    for si, psc in enumerate(plan['scenes']):
        template = json.load(open(os.path.join(
            ROOT, 'stories', psc['template'], 'story.json')))['scenes'][0]
        scene = copy.deepcopy(template)
        scene.update(id=psc['id'], durationSec=SCENE_SEC,
                     hookText=psc['hookText'],
                     captionKeywords=psc['captionKeywords'])
        scene['characters'] = list(scene.get('characters', [])) + [{
            'config': psc['sideCharacter']['config'],
            'animation': psc['sideCharacter']['animation'],
            'followLead': psc['sideCharacter']['followLead'],
            'scale': psc['sideCharacter']['scale'],
        }]

        # Per-line directed synthesis, placed on the scene timeline.
        cursor = HEAD_SEC
        line_windows = []
        for line in psc['lines']:
            deva = to_devanagari(line['text'])
            audio, sr = k.create(deva, voice='hm_omega', speed=line['speed'],
                                 lang='hi', sentence_pause=0.30, clause_pause=0.14)
            assert sr == SR, sr
            audio = A.trim_internal_silence(
                A.trim_silence(np.asarray(audio, dtype=np.float32)))
            start, end = cursor, cursor + len(audio) / SR
            if end > SCENE_SEC - A.TAIL_MIN_SEC:
                raise SystemExit(
                    f"{psc['id']}: line {line['text']!r} ends {end:.2f}s, over "
                    f"scene budget {SCENE_SEC - A.TAIL_MIN_SEC:.2f}s. Cut words; never squeeze.")
            base = int((si * SCENE_SEC + start) * SR)
            narration[base:base + len(audio)] = audio
            line_windows.append((start, end, deva))
            cursor = end + line['pauseAfterSec']

        scene['narration'] = ' '.join(l['text'] for l in psc['lines'])
        scene['narrationTts'] = ' '.join(w[2] for w in line_windows)
        scene['voiceStartSec'] = round(line_windows[0][0], 3)
        scene['voiceEndSec'] = round(line_windows[-1][1], 3)

        # Caption chunks timed inside each line's MEASURED window.
        words = scene['narration'].split()
        chunks = chunk_words(words)
        word_line, idx = [], 0
        for li, line in enumerate(psc['lines']):
            word_line += [li] * len(line['text'].split())
        chunk_starts, wi = [], 0
        for chunk in chunks:
            li = word_line[wi]
            ls, le, _ = line_windows[li]
            line_words = len(psc['lines'][li]['text'].split())
            pos_in_line = wi - sum(len(psc['lines'][j]['text'].split())
                                   for j in range(li))
            chunk_starts.append(round(ls + (le - ls) * pos_in_line / line_words, 3))
            wi += len(chunk)
        scene['captionChunkStarts'] = chunk_starts

        # Director shots: cut on line change; a line with 2 shots splits
        # at its measured midpoint. Last shot runs to scene end (payoff
        # hold), first shot starts at 0 (hook frame 1).
        shots_by_line = {}
        for sh in psc['shots']:
            shots_by_line.setdefault(sh['line'], []).append(sh)
        env_key = scene['environment'] if scene['environment'] in CAM else 'vehicle'
        director_shots, shot_actual = [], []
        for li, line_shots in sorted(shots_by_line.items()):
            ls, le, _ = line_windows[li]
            span_start = 0.0 if li == 0 else ls
            span_end = SCENE_SEC if li == len(psc['lines']) - 1 else line_windows[li + 1][0]
            bounds = [span_start]
            for j in range(1, len(line_shots)):
                bounds.append(round(ls + (le - ls) * j / len(line_shots), 3))
            bounds.append(span_end)
            for j, sh in enumerate(line_shots):
                cam = copy.deepcopy(CAM[env_key][sh['type']])
                director_shots.append({
                    'until': round(bounds[j + 1] / SCENE_SEC, 4),
                    'label': sh['label'], 'lineIndex': li,
                    'expression': sh['expression'],
                    'leadAnimation': sh['leadAnimation'],
                    'sideAnimation': sh['sideAnimation'], **cam})
                shot_actual.append({'label': sh['label'], 'line': li,
                                    'startSec': round(bounds[j], 3),
                                    'endSec': round(bounds[j + 1], 3),
                                    'type': sh['type']})
                if bounds[j] > 0:
                    cut_times.append(si * SCENE_SEC + bounds[j])
        scene['directorShots'] = director_shots
        scenes_out.append(scene)
        actual['scenes'].append({
            'id': psc['id'], 'beat': psc['beat'],
            'lines': [{'text': l['text'], 'devanagari': w[2],
                       'emotion': l['emotion'], 'speed': l['speed'],
                       'pauseAfterSec': l['pauseAfterSec'],
                       'plannedSec': l['plannedSec'],
                       'measuredStartSec': round(w[0], 3),
                       'measuredEndSec': round(w[1], 3),
                       'measuredSec': round(w[1] - w[0], 3)}
                      for l, w in zip(psc['lines'], line_windows)],
            'shots': shot_actual,
            'captionChunks': [' '.join(c) for c in chunks],
            'captionChunkStarts': chunk_starts,
        })

    story = {
        'meta': {'id': 'director-30s', 'title': plan['title'],
                 'language': 'hinglish', 'fps': 30, 'width': 1080,
                 'height': 1920, 'seed': 59},
        'voice': {'engine': 'kokoro', 'voice': 'hm_omega', 'speed': 1.0,
                  'licence': 'Apache-2.0 (Kokoro-82M), per-line directed speed/pause, tools/director.py'},
        'audio': {'narration': 'audio/director-30s/narration.wav',
                  'sfx': 'audio/director-30s/sfx.wav',
                  'music': 'audio/director-30s/music.wav',
                  'sfxVolume': 1.0, 'musicVolume': 1.0},
        'scenes': scenes_out,
        'facts': [],
    }
    out_dir = os.path.join(ROOT, 'stories/director-30s')
    json.dump(story, open(os.path.join(out_dir, 'story.json'), 'w'),
              indent=2, ensure_ascii=False)
    json.dump(actual, open(os.path.join(out_dir, 'director-actual.json'), 'w'),
              indent=2, ensure_ascii=False)

    mastered, raw_lufs = A.master_narration(narration)
    base = os.path.join(ROOT, 'public/audio/director-30s')
    A.write_wav(os.path.join(base, 'narration.wav'), mastered)
    dur = SCENE_SEC * len(plan['scenes'])
    mus = A.normalise_peak(A.music(dur), -19) * A.duck_envelope(mastered, -16)
    A.write_wav(os.path.join(base, 'music.wav'), mus)
    sfx_parts = [A.sfx(sc['environment'], SCENE_SEC) for sc in scenes_out]
    sfxa = np.concatenate(sfx_parts).astype(np.float32)
    sfxa = A.normalise_peak(sfxa, -19) * A.duck_envelope(mastered, -6)
    sfxa = A.add_hits(sfxa, dur - 1.2, dur=dur, cut_times=cut_times)
    A.write_wav(os.path.join(base, 'sfx.wav'), sfxa)
    print(json.dumps({'story': 'director-30s', 'durationSec': dur,
                      'rawLufs': raw_lufs,
                      'scenes': [{'id': s['id'],
                                  'voice': [s['voiceStartSec'], s['voiceEndSec']],
                                  'shots': len(s['directorShots'])}
                                 for s in scenes_out]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
