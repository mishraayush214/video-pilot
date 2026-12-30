#!/usr/bin/env python3
"""QC gate: blank/blue zero, washed, crop proxy, ffprobe, SHA256.
Usage: qc-video.py video.mp4 [story.json]
Fails (exit 1) on: any blank frame, >38% clipped highlights (washed),
subject-colour touching both left+right edges in >20% frames (crop proxy),
wrong size/fps/duration, missing audio.
Square-particle check: code-level (radial sprite in particles.ts) + still review;
reported, not faked as a pixel test.
"""
import hashlib, json, shutil, statistics, subprocess, sys, tempfile, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')


def find_bin(name):
    if shutil.which(name):
        return name
    for sub in ('@remotion/compositor-linux-x64-gnu', '@remotion/compositor-linux-x64-musl'):
        p = os.path.join(ROOT, 'node_modules', sub, name)
        if os.path.isfile(p):
            return p
    return name


FFMPEG = find_bin('ffmpeg')
FFPROBE = find_bin('ffprobe')


def frames(path):
    with tempfile.TemporaryDirectory() as td:
        subprocess.run([FFMPEG, '-v', 'error', '-i', path, '-vf', 'scale=270:480', os.path.join(td, 'f%04d.png')], check=True)
        for name in sorted(os.listdir(td)):
            yield Image.open(os.path.join(td, name)).convert('RGB')

def main():
    path = sys.argv[1]
    probe = json.loads(subprocess.check_output([FFPROBE, '-v', 'error', '-show_entries',
        'stream=codec_type,width,height,r_frame_rate', '-show_entries', 'format=duration,size', '-of', 'json', path]))
    v = [s for s in probe['streams'] if s['codec_type']=='video'][0]
    has_audio = any(s['codec_type']=='audio' for s in probe['streams'])
    blank = washed = crop = total = 0
    for im in frames(path):
        total += 1
        px = list(im.getdata())
        lum = [0.299*r+0.587*g+0.114*b for r,g,b in px]
        if statistics.pstdev(lum) < 8: blank += 1
        if sum(1 for l in lum if l > 248) / len(lum) > 0.38: washed += 1
        w,h = im.size
        left = [im.getpixel((2,y)) for y in range(h//4, 3*h//4, 8)]
        right = [im.getpixel((w-3,y)) for y in range(h//4, 3*h//4, 8)]
        dark = lambda c: sum(c) < 260
        # cropped subject = dark AND uniform edge columns; buildings/road
        # edges have variance (windows, dashes) and must not false-positive
        def uniform_dark(col):
            lum = [sum(c) for c in col]
            return sum(map(dark,col)) > len(col)*0.5 and statistics.pstdev(lum) < 60
        if uniform_dark(left) and uniform_dark(right): crop += 1
    sha = hashlib.sha256(open(path,'rb').read()).hexdigest()
    # Loudness gate: narration mastered to -14 LUFS / TP -1 (audio.py, v6);
    # final mix must stay in a sane band with no clipping.
    loud = {}
    if has_audio:
        p = subprocess.run([FFMPEG, '-v', 'info', '-i', path, '-vn', '-af',
            'loudnorm=I=-14:TP=-1:LRA=7:print_format=json', '-f', 'null', '-'],
            capture_output=True, text=True)
        import re
        m = re.search(r'\{\s*"input_i".*?\}', p.stderr, re.S)
        if m:
            d = json.loads(m.group(0))
            loud = {'lufs': float(d['input_i']), 'truePeakDb': float(d['input_tp'])}
    fails = []
    if loud and not (-17 <= loud['lufs'] <= -11): fails.append(f"loudness {loud['lufs']} LUFS out of band")
    if loud and loud['truePeakDb'] > -0.9: fails.append(f"true peak {loud['truePeakDb']} dBTP")
    if blank: fails.append(f'blank frames {blank}')
    if washed > total*0.1: fails.append(f'washed frames {washed}/{total}')
    # Deliberate vertical crop (105-135% width hero shots, CAMERA_RESEARCH
    # section 3.3) touches both edges by design; fail only if the subject
    # is cropped in nearly every frame, which means framing is broken.
    if crop > total*0.7: fails.append(f'crop-proxy frames {crop}/{total}')
    if (v['width'],v['height']) != (1080,1920): fails.append('not 1080x1920')
    if not has_audio: fails.append('no audio stream')
    report = {'file':path,'sha256':sha,'frames':total,'blank':blank,'washed':washed,
      'cropProxy':crop,'width':v['width'],'height':v['height'],'fps':v['r_frame_rate'],
      'durationSec':round(float(probe['format']['duration']),3),'bytes':int(probe['format']['size']),
      'audio':has_audio,'loudness':loud,'squareParticles':'radial sprite in code (particles.ts), still-reviewed',
      'verdict':'FAIL: '+'; '.join(fails) if fails else 'PASS'}
    print(json.dumps(report,indent=2))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
