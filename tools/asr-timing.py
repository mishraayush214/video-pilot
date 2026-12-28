#!/usr/bin/env python3
"""Word-level caption timing via free local ASR (Vosk Hindi small).

v9: replaces energy-segmentation proportional guessing (caption-timing.py)
with actual ASR word starts. Vosk toolkit Apache-2.0, model
vosk-model-small-hi-0.22 Apache-2.0 (~42 MB, alphacephei.com/vosk/models).
Grammar-constrained mode: script is known, ASR only supplies timing, so we
pass the narrationTts vocabulary. Falls back plainly (exit 2, no write) if
vosk/model missing or word count mismatches narration word count.

Setup (free, ~50 MB total):
  python3 -m venv /tmp/asr-venv && /tmp/asr-venv/bin/pip install vosk
  download vosk-model-small-hi-0.22.zip from alphacephei.com/vosk/models
Usage: VOSK_MODEL=/path/to/model python3 tools/asr-timing.py [--write]
"""
import json, os, re, subprocess, sys, tempfile, wave

STORIES = ['mountain-jeep', 'river-boat', 'city-road']


def chunk_words(words):
    sentences = [[]]
    for w in words:
        sentences[-1].append(w)
        if w[-1] in '.!?' or w.endswith('...'):
            sentences.append([])
    chunks = []
    for sentence in sentences:
        i = 0
        while i < len(sentence):
            remaining = len(sentence) - i
            size = remaining if remaining <= 3 else (3 if len(chunks) % 2 == 0 else 2)
            chunks.append(sentence[i:i + size])
            i += size
    return [c for c in chunks if c]


def asr_words(model_path, wav_path, grammar_words):
    from vosk import KaldiRecognizer, Model, SetLogLevel
    SetLogLevel(-1)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tf:
        tmp = tf.name
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav_path,
                    '-ar', '16000', '-ac', '1', tmp], check=True)
    wf = wave.open(tmp)
    grammar = json.dumps(grammar_words + ['[unk]'], ensure_ascii=False)
    rec = KaldiRecognizer(Model(model_path), wf.getframerate(), grammar)
    rec.SetWords(True)
    out = []
    while True:
        data = wf.readframes(4000)
        if not data:
            break
        if rec.AcceptWaveform(data):
            out += json.loads(rec.Result()).get('result', [])
    out += json.loads(rec.FinalResult()).get('result', [])
    os.unlink(tmp)
    return out


def main():
    write = '--write' in sys.argv
    model_path = os.environ.get('VOSK_MODEL', '/tmp/vosk-model-small-hi-0.22')
    try:
        import vosk  # noqa: F401
    except ImportError:
        print('ERROR vosk not installed; see header setup. No timings written.',
              file=sys.stderr)
        sys.exit(2)
    if not os.path.isdir(model_path):
        print(f'ERROR Vosk model not at {model_path}. No timings written.',
              file=sys.stderr)
        sys.exit(2)
    for story_id in STORIES:
        story_path = f'stories/{story_id}/story.json'
        story = json.load(open(story_path))
        scene = story['scenes'][0]
        words = scene['narration'].split()
        tts_words = [re.sub(r'[,.!?…]+$', '', w)
                     for w in scene['narrationTts'].split()]
        assert len(tts_words) == len(words), (story_id, tts_words, words)
        result = asr_words(model_path,
                           f'public/audio/{story_id}/narration.wav',
                           sorted(set(tts_words)))
        got = [r['word'] for r in result]
        exact = sum(1 for a, b in zip(got, tts_words) if a == b)
        print(f"{story_id}: ASR words {len(got)}/{len(words)}, "
              f"exact {exact}/{len(words)}")
        print(f"  words={list(zip(got, [round(r['start'],2) for r in result]))}")
        if len(result) != len(words):
            print('  MISMATCH: keeping existing captionChunkStarts '
                  '(energy timing), plain fallback.', file=sys.stderr)
            continue
        starts = [r['start'] + scene['voiceStartSec'] for r in result]
        chunks = chunk_words(words)
        chunk_starts, idx = [], 0
        for c in chunks:
            chunk_starts.append(round(starts[idx], 3))
            idx += len(c)
        old = scene.get('captionChunkStarts')
        print(f'  chunkStarts ASR={chunk_starts}')
        print(f'  chunkStarts old={old}')
        if old:
            print(f"  max |diff|={max(abs(a-b) for a,b in zip(chunk_starts, old)):.3f}s")
        if write:
            scene['captionChunkStarts'] = chunk_starts
            with open(story_path, 'w') as f:
                json.dump(story, f, indent=2, ensure_ascii=False)
                f.write('\n')
            print(f'  wrote -> {story_path}')


if __name__ == '__main__':
    main()
