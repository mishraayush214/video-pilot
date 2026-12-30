# Viral Hindi Voice Guide (100% Free)

How to turn flat robotic AI speech into punchy, authentic Indian social-media narration.

## 1. Why Single-Paragraph TTS Sounds Robotic

Sending an entire script in one `edge-tts` call gives uniform speed, zero dramatic breath pauses, and zero emotional contrast between hook and payoff.

> **Important `edge-tts` technical rule:** Microsoft Edge's `edge-tts` library **does NOT support raw custom SSML (`<break time="..."/>`)** — tags are rejected or spoken aloud. Always split into **separate beat files** and insert **exact PCM silence WAV buffers** between beats.

## 2. Beat-Wise Prosody Table (Implemented in `tools/tts-indian.py`)

| Beat Type | Voice | Rate | Pitch | Volume | Pause After | Purpose |
|---|---|---|---|---|---|---|
| `hook` | `hi-IN-MadhurNeural` | `+10%` to `+14%` | `+2Hz` | `+4%` | `220–400 ms` | Scroll-stopping urgency |
| `story` | `hi-IN-SwaraNeural` | `+0%` to `+12%` | `+0Hz` | `+0%` | `180–300 ms` | Smooth conversational clarity |
| `punch` | `hi-IN-MadhurNeural` | `-5%` to `+6%` | `-2Hz` | `+3%` | `260–500 ms` | Authority & emotional payoff |

Always write `tts` fields in **Devanagari** (`केदारनाथ`, `सोनप्रयाग`, `गौरीकुंड`, `हेलीकॉप्टर`, `सोलह किलोमीटर`) so Indian phonemes stay crisp and natural, while keeping `caption` fields in punchy Roman Hinglish (max 3 words shown at a time!).

## 3. Conceptual SSML Equivalent (For Azure / Colab Engines That Accept SSML)

```xml
<speak version="1.0" xml:lang="hi-IN">
  <voice name="hi-IN-MadhurNeural">
    <prosody rate="+10%" pitch="+2Hz">केदारनाथ जाना है? ये तीन गलती मत करना!</prosody>
    <break time="400ms"/>
  </voice>
  <voice name="hi-IN-SwaraNeural">
    <prosody rate="+0%">पहली — सोनप्रयाग के आगे अपनी गाड़ी बंद।</prosody>
    <break time="300ms"/>
  </voice>
  <voice name="hi-IN-MadhurNeural">
    <prosody rate="-5%" pitch="-2Hz">तीसरी सबसे खतरनाक — शाम को सोलह किलोमीटर ट्रेक!</prosody>
    <break time="500ms"/>
  </voice>
</speak>
```

## 4. Exact FFmpeg Mastering Chain (`VOICE_MASTER_AF`)

Requires **full system FFmpeg** (not Remotion's stripped binary). Always run `loudnorm` **LAST**:

```text
highpass=f=80,
equalizer=f=160:width_type=q:width=1.0:g=1.8,
equalizer=f=3000:width_type=q:width=1.2:g=2.5,
equalizer=f=6800:width_type=q:width=2.0:g=-3.0,
acompressor=threshold=-20dB:ratio=3:attack=8:release=110:makeup=2,
loudnorm=I=-14:TP=-1.5:LRA=11
```

- `80 Hz highpass`: cuts rumble/mud
- `+1.8 dB @ 160 Hz`: chest warmth (kills thin phone-speaker voice)
- `+2.5 dB @ 3 kHz`: Hindi consonant clarity
- `-3.0 dB @ 6.8 kHz`: de-ess harsh AI `स / श` sibilance
- `3:1 acompressor`: evens out quiet and punchy lines smoothly (never use `agate`)
- `loudnorm -14 LUFS / -1.5 dBTP`: YouTube Shorts / Instagram Reels standard

## 5. Free GPU Upgrades (Google Colab T4)

When you want ultra-expressive voice cloning beyond `edge-tts`:
1. **Chatterbox Multilingual v3** (Resemble AI, MIT, 25 languages including Hindi, PerTh watermark)
2. **AI4Bharat Indic Parler-TTS** (Apache 2.0, prompt-controlled tone/emotion for 20+ Indian languages)

Invoke `tools/tts-indian.py --engine chatterbox` (or `indic-parler`) on GPU; on CPU it gracefully falls back to beat-wise `edge-tts`.

## 6. Per-Beat SFX Sync (`tools/build-sfx.py`)

Add `"cue"` tags in `stories/<id>/beats.json`:
- `bass_drop` → deep sub-bass hit at frame 0
- `jeep_hum` → subtle muffled diesel acceleration
- `helicopter` → twin-blade doppler pass-by on the word *"हेलीकॉप्टर"*
- `temple_bell` → sacred brass ghanti harmonics on reveal
- `loop_whoosh` → clean air whoosh tying ending back into frame 0

Music bed is **sidechain-ducked `-12 dB`** during speech so it swells cleanly inside the `300–500 ms` pauses. Replace procedural beds with CC0 field recordings from **Freesound.org** / **Pixabay** anytime.
