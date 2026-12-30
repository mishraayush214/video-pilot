#!/usr/bin/env python3
"""
Generate a clean viral ASS subtitle file (single track, max 3 words at a time,
bold white text, crisp black drop shadow — NO dark pill box, NO yellow border)
from tools/tts-indian.py beat timing JSON.
"""
import argparse
import json
import os
from typing import List


def fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = sec % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def chunk_words(text: str, max_words: int = 3) -> List[str]:
    words = [w for w in text.strip().split() if w]
    return [" ".join(words[i : i + max_words]) for i in range(0, len(words), max_words)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--timing", required=True, help="Beat timing JSON from tools/tts-indian.py")
    ap.add_argument("--out", required=True, help="Output .ass subtitle file")
    ap.add_argument("--margin-v", type=int, default=260, help="Bottom vertical margin on 1080x1920 canvas")
    args = ap.parse_args()

    with open(args.timing, "r", encoding="utf-8") as f:
        data = json.load(f)

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: ViralClean,DejaVu Sans,76,&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,1,0,1,5,6,2,60,60,{args.margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines: List[str] = []
    for beat in data.get("beats", []):
        cap = str(beat.get("caption") or "").strip()
        if not cap:
            continue
        start = float(beat["startSec"])
        end = float(beat["endSec"])
        chunks = chunk_words(cap, 3)
        if not chunks:
            continue
        step = (end - start) / len(chunks)
        for i, ch in enumerate(chunks):
            cs = start + i * step
            ce = start + (i + 1) * step
            # Subtle crisp pop-in (112% -> 100% over 90ms)
            styled = r"{\fscx112\fscy112\t(0,90,\fscx100\fscy100)}" + ch.upper()
            lines.append(f"Dialogue: 0,{fmt_ass_time(cs)},{fmt_ass_time(ce)},ViralClean,,0,0,0,,{styled}")

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(header + "\n".join(lines) + "\n")
    print(f"OK ass={args.out} events={len(lines)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
