#!/usr/bin/env python3
"""Full blank/blue frame scan. Fails (exit 1) if ANY frame is blank/blue.

Usage:
  blank-scan.py image.png [more.png ...]
  blank-scan.py video.mp4        (scans EVERY frame via ffmpeg)
A frame is blank/blue when it has almost no luminance variation, or is
dominated by a flat blue (the old background colour) with low variation.
"""
import json, shutil, statistics, subprocess, sys, tempfile, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')


def find_ffmpeg():
    if shutil.which('ffmpeg'):
        return 'ffmpeg'
    for sub in ('@remotion/compositor-linux-x64-gnu/ffmpeg', '@remotion/compositor-linux-x64-musl/ffmpeg'):
        p = os.path.join(ROOT, 'node_modules', sub)
        if os.path.isfile(p):
            return p
    return 'ffmpeg'


FFMPEG = find_ffmpeg()

def frame_stats(im):
    small = im.convert('RGB').resize((108, 192))
    px = list(small.getdata())
    lum = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b in px]
    sd = statistics.pstdev(lum)
    mean_r = statistics.fmean(p[0] for p in px)
    mean_g = statistics.fmean(p[1] for p in px)
    mean_b = statistics.fmean(p[2] for p in px)
    unique = len(set(px))
    return sd, (mean_r, mean_g, mean_b), unique

def is_blank(im):
    sd, (r, g, b), unique = frame_stats(im)
    flat = sd < 8 or unique < 60
    blue_flat = b > r + 18 and b > g + 8 and sd < 16
    # Band check catches partial paints (scene strip + black rest) whose
    # overall stdev is deceptively high.
    rgb = im.convert('RGB')
    w, h = rgb.size
    band_bad = False
    for i in range(6):
        band = rgb.crop((0, h * i // 6, w, h * (i + 1) // 6)).convert('L').resize((54, 32))
        if statistics.pstdev(list(band.getdata())) < 5:
            band_bad = True
    # Background-colour dominance (#9db9d9 family) in the scene area.
    crop = rgb.crop((0, 0, w, int(h * 0.73))).resize((108, 140))
    px = list(crop.getdata())
    bg = sum(1 for pr, pg, pb in px
             if abs(pr - 157) < 18 and abs(pg - 185) < 18 and abs(pb - 217) < 18)
    bg_frac = bg / max(1, len(px))
    return (flat or blue_flat or band_bad or bg_frac > 0.35), round(sd, 2), [round(r), round(g), round(b)], unique

def scan_image(path):
    with Image.open(path) as im:
        blank, sd, rgb, unique = is_blank(im)
    return {'file': path, 'blank': blank, 'stdev': sd, 'mean_rgb': rgb, 'unique_colours_small': unique}

def scan_video(path):
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([FFMPEG, '-y', '-v', 'error', '-i', path,
                        os.path.join(tmp, 'f%05d.png')], check=True)
        files = sorted(os.listdir(tmp))
        bad = []
        min_sd = None
        for i, name in enumerate(files):
            with Image.open(os.path.join(tmp, name)) as im:
                blank, sd, rgb, unique = is_blank(im)
            min_sd = sd if min_sd is None else min(min_sd, sd)
            if blank:
                bad.append({'frame': i, 'stdev': sd, 'mean_rgb': rgb})
        return {'file': path, 'frames_scanned': len(files), 'blank_frames': bad,
                'min_stdev': min_sd, 'blank': len(bad) > 0}

def main():
    results = []
    for path in sys.argv[1:]:
        if path.lower().endswith(('.mp4', '.mov', '.webm')):
            results.append(scan_video(path))
        else:
            results.append(scan_image(path))
    print(json.dumps(results, indent=2))
    if any(r['blank'] for r in results):
        print('BLANK SCAN FAIL: blank/blue frame found', file=sys.stderr)
        return 1
    print('BLANK SCAN PASS: zero blank/blue frames')
    return 0

if __name__ == '__main__':
    sys.exit(main())
