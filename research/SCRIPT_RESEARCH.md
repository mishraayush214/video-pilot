# Script Research — Viral Hinglish Short-Video Structure + Improved 10s Scripts

Date: 2026-12-28 · Research only, no build · Context: Navya rated script -600

## 1. Diagnosis: current scripts (read from stories/*/story.json)

| Story | Current narration | Words | Problem |
|---|---|---|---|
| mountain-jeep (= kashmir-jeep, identical line) | "Barf gir rahi thi, aur jeep pahadon ke beech aage badh rahi thi. Thandi hawa chal rahi thi, lekin safar rukne wala nahi tha." | 24 | Pure description of what viewer already sees. "rahi thi" x3. No person, no question, no stakes. |
| river-boat | "Subah ki pehli roshni mein naav nadi par dheere dheere chal rahi thi, aur kinare par dhundh chhayi thi." | 19 | One long written-style sentence, under-filled for 10s, textbook tone ("chhayi thi"). |
| city-road | "Shaam ko sheher ki sadak par gaadi aage badh rahi thi, aur chaaron taraf roshni jal uthi thi." | 18 | Same pattern. Essay narration, zero Hinglish (no English word at all), no emotion. |

Common faults, all three:
1. **No hook.** First line describes weather/scenery — viewer has no reason to stay past 1s.
2. **Past-tense, third-person, written Hindi** ("thi", "uthi thi") — sounds like a school essay read aloud, not a person talking. This is exactly the "shuddh/written" register Navya rejected.
3. **Narration repeats the visual** instead of adding what the visual can't show (fear, destination, feeling). If voice only says what eyes see, voice adds nothing.
4. **No open loop, no payoff, no loop-back** — ending just stops; nothing pulls a replay.
5. **No direct address / relatable feeling** — nobody is *in* the story.

## 2. Research findings (with evidence quality)

Honesty note: most short-form "research" online is practitioner/SEO blog advice, not controlled studies. Below, each point is graded. Word-count maths is arithmetic (solid). Hook/open-loop structure is consistent practitioner consensus across many independent sources (usable as craft rules, not proven % lifts). Caption statistics quoted by blogs trace to unnamed secondary analyses — treat exact % as **unverified**.

### 2.1 Hook in first 1–3 seconds
- Viewers decide stay/scroll in under ~3s; open with a curiosity gap / question / pattern interrupt, never a greeting or scene-setting. Hook on-screen text ≤8 words; voice starts at frame 1, no dead air. [Practitioner consensus: crewai-remotion shortform guide; Domer; FreeSocialMap; GrowIT]
- Start **mid-action / mid-tension**, not chronologically ("start in the middle of something"). [Domer]
- Hinglish-specific: hook = first breath, one short spoken sentence (~≤10 words) with a concrete picture or puzzle; no "Namaste dosto, aaj hum…". Test 3 versions of line 1 aloud. [ViralEdits Hinglish guide; Viral OS]
- Hook formulas that fit our faceless scenes: **question loop** ("ja kahan rahi hai?"), **stakes/danger** ("fisli toh?"), **relatable callout** ("sabko… kyun?"), confession/story opener. [Frameread Hinglish hook formulas; ViralEdits 30 hooks]

### 2.2 Open loop
- Open a question in line 1, **do not answer it in the hook**; close it near the end. Nested loops for longer videos. [crewai-remotion; FreeSocialMap]
- **Payoff honesty rule (ours, from Navya's verified-history bar):** the loop must actually close inside the video, and must not promise an event the visual/facts can't deliver (no fake crash, no invented person reveal). A hook that lies kills trust and, for history topics, breaks the verified-facts rule.
- **Loop architecture:** final line flows back into the hook so replay feels seamless — completion/replay is a key ranking signal on Shorts/Reels. [FreeSocialMap; GrowIT; love369]

### 2.3 Conversational Hinglish (not shuddh Hindi)
- Hinglish = Hindi grammar/rhythm + English words where they naturally drop in. For storytelling, Hindi-heavy ratio; English carries field/object words (jeep, tyre, boat, city lights, traffic), Hindi carries verbs, feeling, connectors. [Viral OS; ViralEdits]
- Method: **speak it aloud first, type what you said**, cut anything that sounds written. Written "Aapko apne vyay ko niyantrit karna chahiye" → spoken "Apna kharcha control karo." Short lines, small connectors (par, bas, phir bhi, jaise), repetition of a key word. [ViralEdits]
- One spelling per word across all captions (nahi, kahan, kyun — never mix nhi/nahin). Roman script for on-screen text because that's how people type/chat. [ViralEdits; Viral OS]
- Present tense + direct address ("Ruko…", "Sabko… kyun?") feels like a person talking *now*; past-tense "rahi thi" feels like a report.

### 2.4 Sentence length / word count for 10s
- Arithmetic: 150 wpm = 2.5 words/sec → 10s ≈ 25 words continuous; 180 wpm (fast short-form) → 30 words. Real scripts need breath/pause room, so **22–28 words for 10s** is the practical band; energetic delivery sits at the top. [VelunaKit word-count guide; ScriptSea]
- Hinglish guide estimate: 2–2.5 words/sec spoken (30s ≈ 60–75 words) → 10s ≈ 20–25 words at calm pace. Our scripts below are 27–28 words = brisk conversational pace (~2.7 w/s) with two short pauses; **must be timed against actual Kokoro output** and trimmed if it overruns — do not speed the voice up to fit.
- No sentence over ~12 words; one idea per line; vary pace (short hook → longer middle → short payoff) — predictable rhythm = scroll-away. [crewai-remotion]

### 2.5 Emotion arc in 10s (compressed)
Structure used below, scaled down from Hook → Tension/Stakes → Payoff → Loop [GrowIT 4-part; Domer beat structure]:
- **0–2.5s Hook:** curiosity / fear / relatability (one emotion, instantly)
- **2.5–6.5s Tension:** sensory, specific, present-tense detail that raises the stakes
- **6.5–10s Turn + payoff:** emotion flips (fear→relief, confusion→calm, tired→ghar) and last words loop into the hook on replay
- New stimulus (caption chunk, camera move, tone shift) every ~2–3s minimum; Navya's own rule is background change every 2s — caption chunks changing ~every 0.8–1s support that rhythm, they don't replace visual change. [FreeSocialMap micro-pacing; Navya benchmark rule]

### 2.6 Caption sync
- Word-by-word / 2–3-word kinetic captions synced to speech dominate top short-form; static full-sentence subtitles are rare. Blogs cite ~80–85% sound-off viewing and large retention lifts — **exact numbers unverified** (secondary citations, unnamed datasets), but the direction (many viewers start muted; hook text must work sound-off) is consistent everywhere. [KreateFlo caption analyses — treat % as claims, not facts]
- Spec for us: caption chunk appears **on the spoken word** (use TTS word timestamps / forced alignment, not equal-time splitting), 2–3 words per chunk, 1 keyword highlighted per chunk, hook caption visible from 0.0s, Roman Hinglish, consistent spelling, centre/lower-third safe zone away from platform UI.

### 2.7 Critical TTS finding: Roman text ≠ voice input
- Kokoro Hindi reads **Devanagari accurately but Roman Hindi poorly** (reads it with English spelling rules: "main"→"mane"). One vendor-run bench (LetsVoice, competitor of Kokoro — so treat as signal, not neutral proof) measured Kokoro Hindi CER 1.5% on Devanagari vs 42.3% on Roman chat text. Independent explainer shows same failure mode with Kokoro clips. [Hugging Face LetsVoice model card; adsk2050 TTS explainer; OfflineTTS Hindi guide]
- **Recommendation (test before adopting): split the fields** — `narration_tts` in Devanagari (conversational words, English words transliterated: जीप, टायर, बोट, सिटी लाइट्स) for Kokoro, `captions` in Roman Hinglish for screen. Same spoken words, two scripts. A/B one line Roman vs Devanagari input and let Navya's ear decide. This may be part of why voice felt broken/foreign earlier — script register and input script are separate problems.

## 3. Improved scripts (each ~10s, 27–28 words, hook first line)

Timing assumes ~2.7 words/sec + short pauses; verify against real Kokoro duration.

### 3.1 mountain-jeep — fear → control → relief
> **Ruko... is barf mein jeep fisli toh?**
> **Tyre barf mein dhans rahe the, saamne sirf safed pahad the.**
> **Par jeep ruki nahi — bas dheere dheere aage badhti gayi.**
(28 words)

- Line 1 (0–2.5s, hook/stakes): "Ruko..." = pattern interrupt + direct address, stops thumb. Question opens loop (fisli toh?) that only line 3 closes. Danger is real for the visual (snow + jeep) without faking a crash.
- Line 2 (2.5–6.5s, tension): specific sensory detail (tyre dhans rahe) the wide shot can't say; "sirf safed pahad" = isolation. English "tyre/jeep" where a real person would say them.
- Line 3 (6.5–10s, payoff/loop): "Par jeep ruki nahi" answers the hook; "dheere dheere" slows delivery for relief; ending "badhti gayi" replays naturally into "Ruko...".
- Captions: `RUKO...` / `is barf mein` / `jeep FISLI toh?` / `tyre barf mein` / `dhans rahe the` / `saamne sirf` / `safed pahad the` / `par jeep` / `RUKI NAHI` / `bas dheere dheere` / `aage badhti gayi`
- TTS input (Devanagari): रुको... इस बर्फ़ में जीप फिसली तो? टायर बर्फ़ में धँस रहे थे, सामने सिर्फ़ सफ़ेद पहाड़ थे। पर जीप रुकी नहीं — बस धीरे-धीरे आगे बढ़ती गई।
- Alt hook for A/B: "Ek galti, aur jeep barf mein phans jaati!" (contrarian/stakes, no question)

### 3.2 river-boat — curiosity → uncertainty → calm trust
> **Itni subah, ye boat ja kahan rahi hai?**
> **Dhundh itni thi, dusra kinara dikh hi nahi raha tha.**
> **Phir bhi boat chalti rahi... jaise raasta use yaad ho.**
(28 words)

- Line 1 (0–2.8s, hook/question loop): destination mystery in 8 words; "itni subah" is how people actually talk. Viewer stays to find out where/why.
- Line 2 (2.8–6.4s, tension): raises stakes — no visible destination ("dikh hi nahi raha tha", spoken emphasis particle "hi"). Matches fog visual exactly.
- Line 3 (6.4–10s, payoff/loop): loop closes emotionally, not factually — boat knows the way. "jaise raasta use yaad ho" gives the empty boat a character without inventing a person the visual doesn't show. Pause before "jaise" = tone shift. Replay flows back to the question.
- Captions: `itni subah` / `ye BOAT` / `ja KAHAN rahi hai?` / `dhundh itni thi` / `dusra kinara` / `DIKH hi nahi` / `raha tha` / `phir bhi boat` / `chalti rahi...` / `jaise raasta` / `use YAAD ho`
- TTS input (Devanagari): इतनी सुबह, ये बोट जा कहाँ रही है? धुंध इतनी थी, दूसरा किनारा दिख ही नहीं रहा था। फिर भी बोट चलती रही... जैसे रास्ता उसे याद हो।
- Alt hook for A/B: "Dhundh mein boat akeli kyun nikli thi?" (mystery, slightly more written — primary preferred)

### 3.3 city-road — relatable question → visual → ghar feeling
> **Sabko shaam ko ghar ki jaldi kyun?**
> **City lights jal gayi, gaadi ghar ki taraf badh gayi.**
> **Din kitna bhi lamba ho, ghar paas lagne lagta hai.**
(27 words)

- Line 1 (0–2.5s, hook/relatable callout): 7-word incomplete spoken sentence — exactly how a friend asks it. Every viewer has felt this; question loop opens.
- Line 2 (2.5–6.2s, context): only line that describes the visual, but in spoken words ("city lights jal gayi", not "roshni jal uthi thi") and it moves the story (ghar ki taraf).
- Line 3 (6.2–10s, payoff/loop): answers the "kyun" with feeling, not fact — tired → relief arc. "ghar paas lagne lagta hai" is universal, shareable, and loops into "Sabko shaam ko...".
- Captions: `sabko shaam ko` / `GHAR ki jaldi` / `KYUN?` / `city lights` / `jal gayi` / `gaadi ghar ki` / `taraf badh gayi` / `din kitna bhi` / `lamba ho` / `ghar PAAS` / `lagne lagta hai`
- TTS input (Devanagari): सबको शाम को घर की जल्दी क्यों? सिटी लाइट्स जल गई, गाड़ी घर की तरफ बढ़ गई। दिन कितना भी लंबा हो, घर पास लगने लगता है।
- Alt hook for A/B: "Traffic mein phanse ho? Ye feeling pehchante ho?" — only if visual actually shows traffic; current free-moving car would mismatch, so not primary.

## 4. Rules to lock for future scripts (incl. 8–12 min history videos)
1. Hook first line, ≤8–10 words, question/stakes/relatable — never scene-setting, never greeting.
2. Open loop in line 1, honest payoff before the end; never promise what visual/facts can't show.
3. Speak-aloud test: if you wouldn't say it to a friend, rewrite. Present tense, direct address, small connectors (par, bas, phir bhi).
4. Hindi = feeling/verbs/connectors; English = object/field words only. No shuddh words (chhayi, uthi, safar-type essay register) unless a real person would say them.
5. ≤12 words per sentence, one idea per line; ~25–28 words per 10s, timed against real TTS, never voice sped up to fit.
6. Emotion flips at least once (fear→relief, confusion→calm); last line loops into first.
7. Captions: Roman Hinglish, 2–3-word chunks on the spoken word, 1 highlighted keyword, hook text at 0.0s, one spelling per word.
8. Voice input separate from captions: test Devanagari `narration_tts` vs Roman input on Kokoro (see 2.7).
9. For long history videos, same skeleton scaled: hook question → stakes → nested loops per segment → payoff; every hook claim must be verified history.

## 5. Sources
- Short-form structure/hooks/open loop: https://github.com/aryaniyaps/crewai-remotion/blob/HEAD/src/crewai_remotion/references/shortform_scripting.md · https://domer.io/blog/reels-short-video-strategy-ai-workflow · https://freesocialmap.com/blog/short-form-video-scripting-playbook · https://www.grow-it.se/en/resources/short-form-video-scripting-retention-hooks · https://love369.cc/en/blog/short-form-video-hook-ideas-3
- Hinglish writing/hooks: https://viraledits.ai/blog/hinglish-scripts · https://viraledits.ai/blog/hinglish-hooks-for-reels · https://viralosstudio.com/blog/hinglish-reels-scripts-a-complete-guide-with-templates · https://www.frameread.ai/blog/hinglish-hook-formulas
- Word count/pacing: https://www.velunakit.com/guides/voiceover-word-count-calculator-guide · https://www.scriptsea.com/blog/how-many-words-per-minute-script · https://onecraft.app/blog/voiceover-speed-for-videos/
- Captions (stats = unverified secondary claims): https://kreateflo.com/blog/which-caption-styles-increase-watch-time-on-social-platforms · https://kreateflo.com/blog/why-dynamic-text-animations-outperform-static-subtitles
- Kokoro Roman vs Devanagari: https://huggingface.co/alpha-ai/LetsVoice-Hinglish-TTS-0.5B (vendor bench, signal only) · https://adsk2050.github.io/blog/speech-you-can-hear.html · https://offlinetts.com/tts/hindi/
