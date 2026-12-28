#!/usr/bin/env python3
"""Caption chunk timing from narration energy segmentation (free, no ASR).

Why: v6 captions were timed proportional to word count across the whole
voice window. Measured speech segments (RMS energy, 20 ms windows) show
that drifts: river twist caption appeared ~0.66 s before the words were
spoken. This tool finds speech segments separated by >=0.15 s pauses,
groups them to narration word counts (grouping table below, checked by
words-per-second plausibility), and writes per-chunk start times into
story.json as scene.captionChunkStarts. StoryScene uses them when present.

Honest limit: this is pause/energy timing, NOT ASR word alignment. Chunk
starts inside a segment are still proportional within that segment, so
error is bounded by segment length (~1-2 s) instead of the whole 9 s.
No free ASR was installed in the build environment (whisper/faster-whisper/
vosk all absent, checked 2026-12-28); installing one is a future option.

Usage: caption-timing.py [--write]   (default: report only)
"""
import json, sys, wave
import numpy as np

# Word counts per measured speech segment, per story. Derived from the
# clause structure of each narration (pauses land on commas/full stops);
# each grouping gives 0.24-0.45 s/word, consistent across segments.
SEGMENT_WORDS = {
    'mountain-jeep': [4, 4, 3, 5, 3, 4],   # twist "Steering ulta ghumaya!" seg 5
    'river-boat': [4, 2, 5, 4, 3, 2, 2],   # twist "Phir ghanti baji!" seg 5
    'city-road': [3, 3, 3, 6, 3, 2, 4],    # twist "Signal hara!" seg 6
}
TWIST_WORD_INDEX = {'mountain-jeep': 16, 'river-boat': 15, 'city-road': 18}


def segments(path):
    w = wave.open(path)
    n, sr, ch, sw = w.getnframes(), w.getframerate(), w.getnchannels(), w.getsampwidth()
    raw = w.readframes(n)
    dt = {1: np.uint8, 2: np.int16, 4: np.int32}[sw]
    a = np.frombuffer(raw, dtype=dt).astype(float)
    if ch > 1:
        a = a.reshape(-1, ch).mean(1)
    a /= {1: 128, 2: 32768, 4: 2147483648}[sw]
    win = int(sr * 0.02)
    m = len(a) // win
    rms = np.sqrt((a[:m * win].reshape(m, win) ** 2).mean(1))
    thr = max(0.008, float(np.percentile(rms, 90)) * 0.08)
    speech = rms > thr
    segs, i = [], 0
    while i < m:
        if speech[i]:
            j = i
            while j < m and (speech[j] or (j + 1 < m and speech[j + 1])):
                j += 1
            segs.append([i * 0.02, j * 0.02])
            i = j
        else:
            i += 1
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < 0.15:
            merged[-1][1] = s[1]
        else:
            merged.append(s[:])
    return [s for s in merged if s[1] - s[0] >= 0.08]


def chunk_words(words):
    """Mirror of chunkWords() in src/core/StoryScene.tsx."""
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


def word_starts(story_id, words, segs):
    counts = SEGMENT_WORDS[story_id]
    assert len(counts) == len(segs), f'{story_id}: {len(segs)} segments vs grouping {counts}'
    assert sum(counts) == len(words), f'{story_id}: grouping sums {sum(counts)} vs {len(words)} words'
    starts, idx = [], 0
    for (t0, t1), count in zip(segs, counts):
        for k in range(count):
            starts.append(t0 + (t1 - t0) * k / count)
        idx += count
    return starts


def main():
    write = '--write' in sys.argv
    for story_id in SEGMENT_WORDS:
        story_path = f'stories/{story_id}/story.json'
        story = json.load(open(story_path))
        scene = story['scenes'][0]
        words = scene['narration'].split()
        segs = segments(f'public/audio/{story_id}/narration.wav')
        starts = word_starts(story_id, words, segs)
        chunks = chunk_words(words)
        chunk_starts, idx = [], 0
        for c in chunks:
            chunk_starts.append(round(starts[idx], 3))
            idx += len(c)
        twist = TWIST_WORD_INDEX[story_id]
        prop_twist = scene['voiceStartSec'] + (scene['voiceEndSec'] - scene['voiceStartSec']) * twist / len(words)
        print(f"{story_id}: segments={[(round(a,2),round(b,2)) for a,b in segs]}")
        print(f"  chunks={[' '.join(c) for c in chunks]}")
        print(f"  chunkStarts={chunk_starts}")
        print(f"  twist word '{words[twist]}' measured start {starts[twist]:.2f}s "
              f"vs v6 proportional {prop_twist:.2f}s (drift {prop_twist - starts[twist]:+.2f}s), "
              f"camera twist cut 6.60s")
        gaps = [round(segs[i+1][0] - segs[i][1], 2) for i in range(len(segs) - 1)]
        print(f"  inter-segment pauses={gaps} (dead-air check: max {max(gaps)}s)")
        if write:
            scene['captionChunkStarts'] = chunk_starts
            with open(story_path, 'w') as f:
                json.dump(story, f, indent=2, ensure_ascii=False)
                f.write('\n')
            print(f"  wrote captionChunkStarts -> {story_path}")


if __name__ == '__main__':
    main()
