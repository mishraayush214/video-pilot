import React, {useMemo} from 'react';
import * as THREE from 'three';
import {seeded} from '../core/types';
import {useGlb, useHdriEnvironment, useTextures} from '../core/useAsset';
import {assetFile} from '../core/assets';
import {softDotTexture} from './particles';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBox} from '@react-three/drei';

// Scene templates selected by story data: mountain | river | city.
// Visual rules (research/VISUAL_RESEARCH.md): gradient sky with fog colour
// exactly equal to horizon colour, one warm key + cool hemisphere fill +
// rim, shadow camera follows the lead actor, palette-locked colours,
// foreground/mid/background layers in every shot, real-world scale.


// Procedural canvas textures (free, no assets): snow/ground noise breakup,
// pavement grid, water streaks. They multiply material colour.
const canvasTexture = (draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat: [number, number], srgb = true): THREE.CanvasTexture => {
  const size = 512; // v27: 256 canvas bade ground par magnify hokar soft padta tha
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  // v28: data maps (normal/rough) linear — SRGB hota to lighting galat padhti.
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 16; // v27 max: grazing angle par ground/road sharp
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
};
const texFromCanvas = (canvas: HTMLCanvasElement, repeat: [number, number],
  srgb: boolean): THREE.CanvasTexture => {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
};
// v28 TOWN P0 foundation: height canvas -> tangent-space normal map
// (Sobel, wrap-aware taaki tile seam na aaye). Ek height draw se diffuse
// ke saath aligned normal+rough milta hai, zero asset cost.
const normalFromHeight = (height: HTMLCanvasElement, repeat: [number, number],
  strength = 2.0): THREE.CanvasTexture => {
  const w = height.width, h = height.height;
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(w, h);
  const hv = (x: number, y: number) =>
    src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (hv(x + 1, y - 1) + 2 * hv(x + 1, y) + hv(x + 1, y + 1))
      - (hv(x - 1, y - 1) + 2 * hv(x - 1, y) + hv(x - 1, y + 1));
    const dy = (hv(x - 1, y + 1) + 2 * hv(x, y + 1) + hv(x + 1, y + 1))
      - (hv(x - 1, y - 1) + 2 * hv(x, y - 1) + hv(x + 1, y - 1));
    const nx = -dx * strength, ny = dy * strength, nz = 1;
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    const i = (y * w + x) * 4;
    img.data[i] = (nx * inv * 0.5 + 0.5) * 255;
    img.data[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
    img.data[i + 2] = (nz * inv * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return texFromCanvas(out, repeat, false);
};
// Height-only PBR: normal + roughness (height zyada = smooth/polished,
// kam = rough; invert se ulta). Roughness green channel padhta hai,
// grayscale canvas chalega.
export const pbrFromHeight = (
  drawHeight: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat: [number, number],
  opts: {strength?: number; roughLo?: number; roughHi?: number; invert?: boolean} = {},
) => {
  const size = 512;
  const height = document.createElement('canvas');
  height.width = size; height.height = size;
  drawHeight(height.getContext('2d')!, size);
  const lo = opts.roughLo ?? 0.35, hi = opts.roughHi ?? 0.95;
  const rough = canvasTexture((ctx) => {
    const src = height.getContext('2d')!.getImageData(0, 0, size, size).data;
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      let t = src[i * 4] / 255;
      if (opts.invert) t = 1 - t;
      const v = Math.round((hi - t * (hi - lo)) * 255);
      img.data.set([v, v, v, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  }, repeat, false);
  return {normalMap: normalFromHeight(height, repeat, opts.strength ?? 2.0),
    roughnessMap: rough};
};
export interface PbrSet {map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture}
// Diffuse+height+rough teeno ek draw me (alignment perfect): draw ko
// (d, hgt, rgh, size) milta hai; rgh me gray value = roughness.
const pbrSet = (repeat: [number, number], strength: number,
  draw: (d: CanvasRenderingContext2D, hgt: CanvasRenderingContext2D,
    rgh: CanvasRenderingContext2D, size: number) => void): PbrSet => {
  const size = 512;
  const mk = () => { const c = document.createElement('canvas');
    c.width = size; c.height = size; return c; };
  const dc = mk(), hc = mk(), rc = mk();
  draw(dc.getContext('2d')!, hc.getContext('2d')!, rc.getContext('2d')!, size);
  return {map: texFromCanvas(dc, repeat, true),
    normalMap: normalFromHeight(hc, repeat, strength),
    roughnessMap: texFromCanvas(rc, repeat, false)};
};
const cloneSet = (set: PbrSet, repeat: [number, number]): PbrSet => {
  const cl = (t: THREE.CanvasTexture) => { const c = t.clone();
    c.repeat.set(repeat[0], repeat[1]); c.needsUpdate = true; return c; };
  return {map: cl(set.map), normalMap: cl(set.normalMap),
    roughnessMap: cl(set.roughnessMap)};
};
// v11: soft large blotches + faint grain. v10 2px high-contrast speckle
// read as grey dirt on snow / stains on pavement in every foreground.
const blotches = (ctx: CanvasRenderingContext2D, size: number, seedOff: number,
  tones: string[], count = 110) => {
  for (let i = 0; i < count; i++) {
    const x = seeded(i, seedOff) * size, y = seeded(i, seedOff + 2) * size;
    const r = 14 + seeded(i, seedOff + 4) * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, tones[i % tones.length]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
};
const noiseTexture = (repeat: [number, number]) => canvasTexture((ctx, size) => {
  ctx.fillStyle = '#f6f8fa'; ctx.fillRect(0, 0, size, size);
  // v43 snow patchy-slab kam: bade blotch halke (foreground me neele/
  // bhoore slab padhte the), chhoti layer zyada taaki plain bhi na ho.
  // v47 snow patchy: garam tan blotch gaya (foreground me bhoora slab
  // padhta tha), neela blotch halka, uski jagah lambe hawa-drift streak.
  blotches(ctx, size, 11, ['rgba(140,166,198,0.10)', 'rgba(255,255,255,0.12)',
    'rgba(160,182,208,0.08)'], 150);
  blotches(ctx, size, 61, ['rgba(126,152,186,0.07)', 'rgba(255,255,255,0.09)'], 240);
  for (let i = 0; i < 340; i++) { // wind-packed drift streak, gol patch nahi
    const x = seeded(i, 71) * size, y = seeded(i, 73) * size;
    const len = 20 + seeded(i, 79) * 84, bend = (seeded(i, 83) - 0.5) * 22; // v57 drift bend irregular, sheet-band toote
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.10)'
      : 'rgba(132,160,194,0.07)';
    ctx.lineWidth = 2.2 + seeded(i, 89) * 3.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y + bend, x + len, y + bend * (seeded(i, 91) - 0.5) * 1.6);
    ctx.stroke();
  }
  for (let i = 0; i < 6200; i++) { // v27 fine grain layer
    const v = 238 + Math.floor(seeded(i, 7) * 17);
    ctx.fillStyle = `rgba(${v - 14},${v - 6},${v},0.5)`;
    ctx.fillRect(seeded(i, 11) * size, seeded(i, 13) * size, 2, 2);
  }
}, repeat);
// v28: pavement ab PBR set hai — slab centre polished (rough kam),
// joint gehra+rough (baked AO joint darkening diffuse me pehle se tha).
const pavementPbr = (): PbrSet => pbrSet([64, 64], 2.4, (ctx, hgt, rgh, size) => {
  ctx.fillStyle = '#dcdcd8'; ctx.fillRect(0, 0, size, size);
  hgt.fillStyle = '#c8c8c8'; hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#9e9e9e'; rgh.fillRect(0, 0, size, size); // slab ~0.62
  const slabTints = ['rgba(96,104,116,0.08)', 'rgba(116,122,130,0.07)',
    'rgba(104,112,122,0.06)', 'rgba(84,92,104,0.09)'];
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([cx, cy], i) => {
    ctx.fillStyle = slabTints[i];
    ctx.fillRect(cx * size / 2, cy * size / 2, size / 2, size / 2);
    // Slab centre polished patch: rough aur kam, height halka upar.
    const g = rgh.createRadialGradient(cx * size / 2 + size / 4,
      cy * size / 2 + size / 4, 10, cx * size / 2 + size / 4,
      cy * size / 2 + size / 4, size / 4);
    g.addColorStop(0, 'rgba(120,120,120,0.85)');
    g.addColorStop(1, 'rgba(120,120,120,0)');
    rgh.fillStyle = g;
    rgh.fillRect(cx * size / 2, cy * size / 2, size / 2, size / 2);
  });
  blotches(ctx, size, 19, ['rgba(92,100,110,0.15)', 'rgba(255,255,255,0.08)',
    'rgba(110,116,124,0.13)'], 90);
  blotches(ctx, size, 43, ['rgba(80,88,98,0.10)', 'rgba(240,242,244,0.09)'], 160);
  blotches(hgt, size, 43, ['rgba(90,90,90,0.18)', 'rgba(235,235,235,0.16)'], 160);
  blotches(rgh, size, 19, ['rgba(215,215,215,0.35)', 'rgba(110,110,110,0.30)'], 90);
  for (let i = 0; i < 6200; i++) { // v27 fine aggregate
    const v = 178 + Math.floor(seeded(i, 17) * 62);
    ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
    ctx.fillRect(seeded(i, 19) * size, seeded(i, 23) * size, 2, 2);
    const hv = 150 + Math.floor(seeded(i, 17) * 90);
    hgt.fillStyle = `rgba(${hv},${hv},${hv},0.6)`;
    hgt.fillRect(seeded(i, 19) * size, seeded(i, 23) * size, 2, 2);
  }
  // Slab joints: repeat 64 over the 120 m plane = ~0.94 m slabs.
  ctx.strokeStyle = 'rgba(40,44,52,0.48)'; ctx.lineWidth = 6;
  hgt.strokeStyle = 'rgba(30,30,30,0.95)'; hgt.lineWidth = 7;
  rgh.strokeStyle = 'rgba(242,242,242,0.95)'; rgh.lineWidth = 7;
  [ctx, hgt, rgh].forEach((c) => {
    c.strokeRect(0, 0, size, size);
    c.beginPath(); c.moveTo(size / 2, 0); c.lineTo(size / 2, size);
    c.moveTo(0, size / 2); c.lineTo(size, size / 2); c.stroke();
  });
  ctx.strokeStyle = 'rgba(40,44,52,0.28)'; ctx.lineWidth = 3;
  hgt.strokeStyle = 'rgba(70,70,70,0.8)'; hgt.lineWidth = 4;
  [ctx, hgt].forEach((c) => {
    c.beginPath();
    [size / 4, 3 * size / 4].forEach((v) => {
      c.moveTo(v, 0); c.lineTo(v, size); c.moveTo(0, v); c.lineTo(size, v);
    }); c.stroke();
  });
});
// v28 sabse bada gap: city asphalt ab asli texture hai (pehle snow
// noise tinted tha). Aggregate speckle + tar patch + crack + oil stain;
// wet patch rough kam (0.27) taaki lamp streak padhe, dry 0.65.
const asphaltPbr = (): PbrSet => pbrSet([2, 20], 2.2, (d, hgt, rgh, size) => {
  d.fillStyle = '#7d838c'; d.fillRect(0, 0, size, size);
  hgt.fillStyle = '#808080'; hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#a6a6a6'; rgh.fillRect(0, 0, size, size);
  blotches(d, size, 71, ['rgba(52,58,66,0.35)', 'rgba(150,158,168,0.22)',
    'rgba(70,74,80,0.30)'], 130);
  blotches(hgt, size, 71, ['rgba(96,96,96,0.30)', 'rgba(170,170,170,0.25)'], 130);
  blotches(rgh, size, 73, ['rgba(70,70,70,0.55)', 'rgba(190,190,190,0.35)'], 110);
  // v30 tar patch: rectangle graphic padhta tha — ab irregular
  // jittered blob, parat-dar-parat alpha (bahar halka, andar gehra),
  // koi stroke kinara nahi. Count 7->5, alpha halki.
  for (let i = 0; i < 5; i++) {
    const cx = (0.15 + seeded(i, 81) * 0.7) * size;
    const cy = (0.15 + seeded(i, 83) * 0.7) * size;
    const rx = 42 + seeded(i, 87) * 78, ry = 30 + seeded(i, 89) * 58;
    const pts: [number, number][] = [];
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      const j = 0.72 + seeded(i * 13 + k, 93) * 0.5;
      pts.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j]);
    }
    const blob = (c: CanvasRenderingContext2D, scale: number) => {
      c.beginPath();
      pts.forEach(([px, py], k) => {
        const qx = cx + (px - cx) * scale, qy = cy + (py - cy) * scale;
        if (k === 0) c.moveTo(qx, qy);
        else {
          const [ox, oy] = pts[k - 1];
          c.quadraticCurveTo(cx + (ox - cx) * scale, cy + (oy - cy) * scale,
            (qx + cx + (ox - cx) * scale) / 2, (qy + cy + (oy - cy) * scale) / 2);
        }
      });
      c.closePath(); c.fill();
    };
    d.fillStyle = 'rgba(46,50,56,0.16)'; blob(d, 1.18);
    d.fillStyle = 'rgba(44,48,54,0.30)'; blob(d, 1.0);
    d.fillStyle = 'rgba(40,44,50,0.22)'; blob(d, 0.78);
    hgt.fillStyle = 'rgba(108,108,108,0.35)'; blob(hgt, 1.05);
    hgt.fillStyle = 'rgba(104,104,104,0.45)'; blob(hgt, 0.85);
    rgh.fillStyle = 'rgba(70,70,70,0.40)'; blob(rgh, 1.05);
    rgh.fillStyle = 'rgba(64,64,64,0.50)'; blob(rgh, 0.85);
  }
  // Oil stains: bahut smooth gehre blotch.
  blotches(d, size, 91, ['rgba(30,32,36,0.42)'], 26);
  blotches(rgh, size, 91, ['rgba(48,48,48,0.8)'], 26);
  // Crack lines v29: v28 rear shot me 16 crack/tile repeat [2,20] par
  // spidery/graphic padhte the. Ab 7 crack, chhote segment, halki
  // alpha, pehle chaudi naram tar-bhari under-stroke phir patli core
  // — asli bhari hui darar jaisi, jaala nahi.
  for (let i = 0; i < 7; i++) {
    let x = seeded(i, 97) * size, y = seeded(i, 101) * size;
    const segs = 3 + Math.floor(seeded(i, 103) * 4);
    const pts: [number, number][] = [[x, y]];
    let cx = x, cy = y;
    for (let k = 0; k < segs; k++) {
      cx += (seeded(i * 9 + k, 107) - 0.5) * 52;
      cy += 16 + seeded(i * 9 + k, 109) * 32;
      pts.push([cx, cy]);
    }
    const trace = (c: CanvasRenderingContext2D) => {
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      pts.slice(1).forEach(([px, py]) => c.lineTo(px, py));
      c.stroke();
    };
    d.lineCap = 'round'; hgt.lineCap = 'round'; rgh.lineCap = 'round';
    d.strokeStyle = 'rgba(34,36,40,0.16)'; d.lineWidth = 6; trace(d);
    d.strokeStyle = 'rgba(28,30,34,0.40)'; d.lineWidth = 1.6; trace(d);
    hgt.strokeStyle = 'rgba(46,46,46,0.45)'; hgt.lineWidth = 2; trace(hgt);
    rgh.strokeStyle = 'rgba(215,215,215,0.45)'; rgh.lineWidth = 2; trace(rgh);
  }
  // Fine aggregate: teeno map me ek hi jagah (alignment).
  for (let i = 0; i < 15000; i++) {
    const x = seeded(i, 113) * size, y = seeded(i, 127) * size;
    const v = 86 + Math.floor(seeded(i, 131) * 110);
    d.fillStyle = `rgba(${v},${v + 4},${v + 9},0.65)`;
    d.fillRect(x, y, 2, 2);
    const hv = 96 + Math.floor(seeded(i, 131) * 80);
    hgt.fillStyle = `rgba(${hv},${hv},${hv},0.7)`;
    hgt.fillRect(x, y, 2, 2);
  }
});
// Concrete (curb/metro): expansion joints lambi direction me + speckle.
const concretePbr = (repeat: [number, number]): PbrSet =>
  pbrSet(repeat, 1.8, (d, hgt, rgh, size) => {
    d.fillStyle = '#c9ccd0'; d.fillRect(0, 0, size, size);
    hgt.fillStyle = '#b4b4b4'; hgt.fillRect(0, 0, size, size);
    rgh.fillStyle = '#c2c2c2'; rgh.fillRect(0, 0, size, size);
    blotches(d, size, 137, ['rgba(105,112,120,0.20)', 'rgba(240,242,244,0.14)'], 110);
    blotches(rgh, size, 139, ['rgba(225,225,225,0.4)', 'rgba(150,150,150,0.35)'], 90);
    for (let i = 0; i < 9000; i++) {
      const v = 150 + Math.floor(seeded(i, 149) * 80);
      d.fillStyle = `rgba(${v},${v},${v},0.5)`;
      d.fillRect(seeded(i, 151) * size, seeded(i, 157) * size, 2, 2);
      const hv = 140 + Math.floor(seeded(i, 149) * 70);
      hgt.fillStyle = `rgba(${hv},${hv},${hv},0.55)`;
      hgt.fillRect(seeded(i, 151) * size, seeded(i, 157) * size, 2, 2);
    }
    [0, size / 2].forEach((y) => {
      d.fillStyle = 'rgba(52,56,62,0.55)'; d.fillRect(0, y, size, 5);
      hgt.fillStyle = 'rgba(40,40,40,0.9)'; hgt.fillRect(0, y, size, 6);
      rgh.fillStyle = 'rgba(240,240,240,0.9)'; rgh.fillRect(0, y, size, 6);
    });
  });
// Shop wall plaster: blotch + halki vertical rain streak (weathering
// halka, polished bar — ganda nahi).
const plasterPbr = (): PbrSet => pbrSet([4, 2], 1.2, (d, hgt, rgh, size) => {
  d.fillStyle = '#e8e2d8'; d.fillRect(0, 0, size, size);
  hgt.fillStyle = '#a8a8a8'; hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#e0e0e0'; rgh.fillRect(0, 0, size, size);
  blotches(d, size, 163, ['rgba(150,138,120,0.22)', 'rgba(255,252,244,0.16)',
    'rgba(128,118,104,0.16)'], 120);
  blotches(hgt, size, 163, ['rgba(120,120,120,0.25)', 'rgba(200,200,200,0.2)'], 120);
  blotches(rgh, size, 167, ['rgba(245,245,245,0.4)', 'rgba(190,190,190,0.35)'], 80);
  for (let i = 0; i < 26; i++) { // rain streaks upar se
    const x = seeded(i, 173) * size, len = 90 + seeded(i, 179) * 300;
    const g = d.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(96,88,76,0.20)'); g.addColorStop(1, 'rgba(96,88,76,0)');
    d.fillStyle = g; d.fillRect(x, 0, 3 + seeded(i, 181) * 7, len);
  }
  // Base splash band (baked AO/weathering): neeche gehra.
  const bg = d.createLinearGradient(0, size * 0.78, 0, size);
  bg.addColorStop(0, 'rgba(70,62,52,0)'); bg.addColorStop(1, 'rgba(70,62,52,0.34)');
  d.fillStyle = bg; d.fillRect(0, size * 0.78, size, size * 0.22);
  for (let i = 0; i < 7000; i++) {
    const v = 190 + Math.floor(seeded(i, 191) * 55);
    d.fillStyle = `rgba(${v},${v - 6},${v - 16},0.45)`;
    d.fillRect(seeded(i, 193) * size, seeded(i, 197) * size, 2, 2);
  }
});
// Ghat stone: asli block courses (horizontal band + offset vertical
// joint), pehle noise reuse tha. Neeche wet/algae tint rough kam.
const stonePbr = (): PbrSet => pbrSet([12, 0.5], 2.2, (d, hgt, rgh, size) => {
  d.fillStyle = '#d8c4a4'; d.fillRect(0, 0, size, size);
  hgt.fillStyle = '#c2c2c2'; hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#dcdcdc'; rgh.fillRect(0, 0, size, size);
  // v44 ghat grid toodo: row unchai har row alag (regular banding
  // sabse dikhti thi), har block ka apna halka tint, kuch joint
  // gayab/halke, groove contrast kam — eent-grid ki jagah purana
  // patthar course padhe.
  const rowW = [1.34, 0.68, 1.12, 0.60, 1.42, 0.78, 1.06, 0.86]; // v57 row unchai farak aur bada, band regular kam
  const rowSum = rowW.reduce((a, b) => a + b, 0);
  let ry = 0;
  for (let r = 0; r < rowW.length; r++) {
    const rh = size * rowW[r] / rowSum;
    const tint = ['rgba(150,120,84,0.08)', 'rgba(255,240,214,0.06)',
      'rgba(132,104,72,0.07)', 'rgba(190,158,116,0.07)'][r % 4];
    d.fillStyle = tint; d.fillRect(0, ry, size, rh);
    const off = (r % 2) * size / 4 + (seeded(r, 231) - 0.5) * size * 0.16;
    for (let cx = -1; cx < 3; cx++) {
      const x = off + cx * size / 2 + (seeded(r * 7 + cx, 233) - 0.5) * 44;
      const bw = size / 2;
      const bt = seeded(r * 13 + cx * 3, 235); // per-block tint farak
      d.fillStyle = bt > 0.66 ? 'rgba(104,78,48,0.11)'
        : bt > 0.33 ? 'rgba(255,242,216,0.08)' : 'rgba(140,110,74,0.05)'; // v57 block tint farak tez
      d.fillRect(x, ry, bw, rh);
      if (seeded(r * 17 + cx, 237) < 0.18) continue; // kuch joint gayab
      const ja = 0.06 + seeded(r * 19 + cx, 239) * 0.07;
      d.fillStyle = `rgba(84,64,42,${ja})`; d.fillRect(x, ry, 3, rh);
      hgt.fillStyle = 'rgba(60,60,60,0.55)'; hgt.fillRect(x, ry, 5, rh);
      rgh.fillStyle = 'rgba(244,244,244,0.6)'; rgh.fillRect(x, ry, 5, rh);
    }
    // v57 groove seedhi poori line nahi: tukdo me, alpha har row alag.
    const ga = 0.05 + seeded(r, 247) * 0.09;
    for (let gx = 0; gx < size; gx += 64) {
      if (seeded(r * 31 + gx, 249) < 0.22) continue;
      d.fillStyle = `rgba(84,64,42,${ga})`; d.fillRect(gx, ry, 64, 3);
      d.fillStyle = 'rgba(255,244,220,0.07)'; d.fillRect(gx, ry + 3, 64, 2);
    }
    hgt.fillStyle = 'rgba(55,55,55,0.6)'; hgt.fillRect(0, ry, size, 5);
    rgh.fillStyle = 'rgba(246,246,246,0.6)'; rgh.fillRect(0, ry, size, 5);
    ry += rh;
  }
  // Upar se behte damp streak: grid ke upar se guzre, banding toote.
  for (let i = 0; i < 40; i++) { // v57 damp streak zyada/chauda, grid dhake
    const x = seeded(i, 241) * size, w = 8 + seeded(i, 243) * 34;
    const len = size * (0.35 + seeded(i, 245) * 0.65);
    const g = d.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(96,78,54,0.20)'); g.addColorStop(1, 'rgba(96,78,54,0)');
    d.fillStyle = g; d.fillRect(x, 0, w, len);
  }
  blotches(d, size, 199, ['rgba(120,94,62,0.20)', 'rgba(255,246,226,0.14)'], 100);
  blotches(hgt, size, 199, ['rgba(110,110,110,0.22)', 'rgba(215,215,215,0.2)'], 100);
  blotches(rgh, size, 211, ['rgba(150,150,150,0.4)', 'rgba(240,240,240,0.35)'], 70);
  for (let i = 0; i < 9000; i++) {
    const v = 165 + Math.floor(seeded(i, 223) * 75);
    d.fillStyle = `rgba(${v},${v - 18},${v - 48},0.5)`;
    d.fillRect(seeded(i, 227) * size, seeded(i, 229) * size, 2, 2);
    const hv = 150 + Math.floor(seeded(i, 223) * 70);
    hgt.fillStyle = `rgba(${hv},${hv},${hv},0.55)`;
    hgt.fillRect(seeded(i, 227) * size, seeded(i, 229) * size, 2, 2);
  }
});
// Shutter slats: height bands -> normal (bump ka sasta badla).
const shutterPbr = () => pbrFromHeight((ctx, size) => {
  ctx.fillStyle = '#909090'; ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 32) {
    const g = ctx.createLinearGradient(0, y, 0, y + 32);
    g.addColorStop(0, '#e8e8e8'); g.addColorStop(0.55, '#8a8a8a');
    g.addColorStop(1, '#2c2c2c');
    ctx.fillStyle = g; ctx.fillRect(0, y, size, 32);
  }
}, [2, 6], {strength: 2.4, roughLo: 0.42, roughHi: 0.72});
// v48 paani flat graphic tha: sirf diffuse map, koi normal nahi —
// leher height se normal+rough, suraj ki chamak tooti hui padhe.
const waterPbr = () => pbrFromHeight((ctx, size) => {
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 620; i++) { // v57 leher stroke kam, graphic sheet toote
    const y = seeded(i, 501) * size, x = seeded(i, 503) * size;
    const len = 26 + seeded(i, 507) * 90, bend = (seeded(i, 509) - 0.5) * 10;
    const v = 92 + Math.floor(seeded(i, 511) * 84);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.40)`;
    ctx.lineWidth = 5 + seeded(i, 513) * 10; // v57 chauda naram, patli lakeer nahi
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y + bend, x + len, y + bend * 0.4);
    ctx.stroke();
  }
  blotches(ctx, size, 521, ['rgba(96,96,96,0.35)', 'rgba(168,168,168,0.35)'], 160);
}, [4.5, 15], {strength: 1.9, roughLo: 0.18, roughHi: 0.58}); // v57 tile bada + rough zyada, mirror-sheet kam
const waterTexture = () => canvasTexture((ctx, size) => {
  // v18 gehra teal base: front shot pale washed kam.
  ctx.fillStyle = '#235c78'; ctx.fillRect(0, 0, size, size); // v27 bugfix: fillRect comment me swallow tha, base transparent tha
  blotches(ctx, size, 29, ['rgba(4,28,46,0.34)', 'rgba(120,180,200,0.06)', 'rgba(255,206,140,0.05)'], 170); // v55 pale blotch kam
  blotches(ctx, size, 53, ['rgba(6,40,62,0.28)', 'rgba(170,210,224,0.07)'], 240); // v55 graphic blotch aur kam
  for (let i = 0; i < 1450; i++) { // v57 streak aur kam, buna-hua sheet pattern toote
    // v26 lambe patle leher-daar streak: chhote dash graphic lagte the.
    const y = seeded(i, 29) * size, x = seeded(i, 31) * size;
    const len = 14 + seeded(i, 37) * 38; // v30 lambe naram streak
    const bend = (seeded(i, 43) - 0.5) * 3;
    ctx.strokeStyle = i % 5 === 0 ? 'rgba(255,226,176,0.08)'
      : i % 3 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(8,40,64,0.07)'; // v57 shimmer halka
    ctx.lineWidth = 1.6 + seeded(i, 41) * 2.6; // v30 chauda halka, patli line nahi
    // v43 do tukdo me toota streak: ek saaf graphic line nahi padhe.
    const gap = 0.35 + seeded(i, 47) * 0.3;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * gap / 2, y + bend * gap,
      x + len * gap, y + bend * gap * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + len * (gap + 0.18), y + bend * 0.3);
    ctx.quadraticCurveTo(x + len * 0.85, y + bend * 0.6,
      x + len, y + bend * 0.4); ctx.stroke();
  }
  // v32 reflection column: canvas-y disha me lambe tehre streak —
  // kinare ki roshni paani par khinchi hui padhe, graphic dash nahi.
  for (let i = 0; i < 125; i++) { // v57 reflection column kam, band-sheet nahi
    const x = seeded(i, 401) * size, y = seeded(i, 403) * size;
    const len = 46 + seeded(i, 407) * 120;
    const sway = (seeded(i, 409) - 0.5) * 7;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,214,156,0.11)'
      : i % 4 === 1 ? 'rgba(190,228,240,0.085)' : 'rgba(6,34,54,0.08)'; // v57 smear halka
    ctx.lineWidth = 7 + seeded(i, 411) * 11; // v57 chauda smear, lakeer nahi
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway, y + len / 2, x + sway * 0.4, y + len); ctx.stroke();
  }
}, [4.5, 15]); // v57 waterPbr repeat se match, bada tile

export interface LightingConf {
  zenith: string; mid: string; horizon: string;
  sun: [number, number, number]; sunColor: string; sunIntensity: number;
  hemiSky: string; hemiGround: string; hemi: number;
  rim: [number, number, number]; rimColor: string; rimIntensity: number;
  envIntensity: number; fogNear: number; fogFar: number;
}

// v11: deeper zenith (sky contrast), fog starts inside the set so tree
// rows separate into value layers, hemi/env lifted so the hero's
// camera-facing side is not a black silhouette against a brighter bg.
export const LIGHTING: Record<string, LightingConf> = {
  golden: {zenith: '#3f6fb4', mid: '#e89a5a', horizon: '#ffc98a',
    sun: [14, 4.5, 6], sunColor: '#ff9e57', sunIntensity: 3.4,
    hemiSky: '#7ea8dc', hemiGround: '#e8d0ae', hemi: 0.56,
    rim: [-10, 6, 16], rimColor: '#ffc98a', rimIntensity: 0.9,
    envIntensity: 0.34, fogNear: 24, fogFar: 96},
  dawn: {zenith: '#4a86c2', mid: '#f0b878', horizon: '#ffd9a0',
    sun: [14, 4.2, -6], sunColor: '#ffab63', sunIntensity: 3.0,
    hemiSky: '#94bce0', hemiGround: '#e8d4ae', hemi: 0.58,
    rim: [-10, 6, 14], rimColor: '#ffd9a0', rimIntensity: 0.95,
    envIntensity: 0.38, fogNear: 25, fogFar: 98},
  day: {zenith: '#5f92c8', mid: '#b0cde8', horizon: '#e3ecf2',
    sun: [10, 18, -8], sunColor: '#fff1dd', sunIntensity: 3.0,
    hemiSky: '#bcd2ea', hemiGround: '#cfc4ae', hemi: 0.6,
    rim: [-8, 8, 14], rimColor: '#ffffff', rimIntensity: 0.4,
    envIntensity: 0.55, fogNear: 26, fogFar: 105},
  dusk: {zenith: '#35477e', mid: '#d97e56', horizon: '#f5a868',
    sun: [15, 3.0, 8], sunColor: '#ff9a5c', sunIntensity: 2.3,
    hemiSky: '#7d8cc4', hemiGround: '#c8ae92', hemi: 0.6,
    rim: [-10, 5, 16], rimColor: '#ffb088', rimIntensity: 0.95,
    envIntensity: 0.32, fogNear: 26, fogFar: 106}, // v30 door skyline orange slab na bane: fog halka door
  night: {zenith: '#101c30', mid: '#24344e', horizon: '#3a4a63',
    sun: [-8, 14, -8], sunColor: '#a9c2e8', sunIntensity: 0.8,
    hemiSky: '#33415e', hemiGround: '#2a2e38', hemi: 0.22,
    rim: [8, 6, 14], rimColor: '#ffd9a0', rimIntensity: 0.5,
    envIntensity: 0.12, fogNear: 16, fogFar: 70},
};

const SkyDome: React.FC<{conf: LightingConf}> = ({conf}) => {
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: {value: new THREE.Color(conf.zenith)},
      mid: {value: new THREE.Color(conf.mid)},
      horizon: {value: new THREE.Color(conf.horizon)},
      below: {value: new THREE.Color(conf.horizon).multiplyScalar(0.92)},
      sunDir: {value: new THREE.Vector3(...conf.sun).normalize()},
      sunColor: {value: new THREE.Color(conf.sunColor)},
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 zenith; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 below; uniform vec3 sunDir; uniform vec3 sunColor;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(horizon, mid, smoothstep(0.02, 0.18, h));
        col = mix(col, zenith, smoothstep(0.18, 0.55, h));
        col = mix(below, col, smoothstep(-0.08, 0.02, h));
        float s = max(dot(dir, sunDir), 0.0);
        col += sunColor * (pow(s, 10.0) * 0.30 + pow(s, 24.0) * 0.55 + pow(s, 350.0) * 1.2);
        // Warm horizon band so the sky has a lit layer, not one flat wash.
        col += sunColor * 0.10 * exp(-abs(h - 0.045) * 14.0);
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [conf]);
  return (
    <mesh material={material} position={[0, 0, 14]} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[280, 32, 16]} />
    </mesh>
  );
};

export const LightingRig: React.FC<{preset: string; lead: [number, number, number]}> =
({preset, lead}) => {
  const conf = LIGHTING[preset] ?? LIGHTING.day;
  const target = useMemo(() => new THREE.Object3D(), []);
  // Shadow frustum follows the lead actor, snapped to a 1 m grid so texels
  // do not swim. v19: 1536 map over +/-14 m = 55 texels/m (render time
  // kam; radius 3 soft shadow me farak halka).
  const snapX = Math.round(lead[0]), snapZ = Math.round(lead[2]);
  return (
    <>
      <SkyDome conf={conf} />
      <hemisphereLight args={[conf.hemiSky, conf.hemiGround, conf.hemi]} />
      <primitive object={target} position={[snapX, 0, snapZ]} />
      <directionalLight target={target}
        position={[snapX + conf.sun[0], conf.sun[1], snapZ + conf.sun[2]]}
        intensity={conf.sunIntensity} color={conf.sunColor} castShadow
        shadow-mapSize={[1536, 1536]} shadow-camera-left={-12.5} shadow-camera-right={12.5} // v28 frustum chhota, texel ghana
        shadow-camera-top={12.5} shadow-camera-bottom={-12.5}
        shadow-camera-near={1} shadow-camera-far={60}
        shadow-radius={3} shadow-bias={-0.0002} shadow-normalBias={0.03} />
      <directionalLight position={[lead[0] + conf.rim[0], conf.rim[1], lead[2] + conf.rim[2]]}
        intensity={conf.rimIntensity} color={conf.rimColor} />
      {/* v11 ground bounce: low cool fill from opposite the sun so the
          shade side of the hero lifts off black (snow/water bounce). */}
      <directionalLight position={[lead[0] - conf.sun[0] * 0.8, 2.5, lead[2] - conf.sun[2] * 0.8]}
        intensity={conf.rimIntensity * 0.62} color={conf.hemiSky} />
    </>
  );
};

const HdriGate: React.FC<{intensity: number}> = ({intensity}) => {
  useHdriEnvironment('assets/snowy-hillside.hdr', intensity);
  return null;
};

// v16 PBR wiring (research plan 3): existing Poly Haven snow_02 CC0 maps
// (registry snow-texture/-normal/-rough, licence file in repo) finally
// loaded — nor/rough linear, repeat + anisotropy 8. Diff map tried in
// still round 1: its grey-brown tint read as dirt on the snowfield, so
// the palette noise map stays as diffuse and PBR detail comes from
// normal+roughness.
const useSnowPbr = (rx: number, ry: number) => {
  const tex = useTextures(['assets/snow-nor.jpg', 'assets/snow-rough.jpg']);
  return useMemo(() => {
    if (!tex) return null;
    const [nor, rough] = tex.map((t) => {
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(rx, ry); c.anisotropy = 16; // v27 c.needsUpdate = true;
      return c;
    });
    return {nor, rough};
  }, [tex, rx, ry]);
};

// Layered-sine heightfield; valley carved along x=0 so the road/river sits flat.
export const heightAt = (x: number, z: number, amp: number) => {
  const valley = Math.min(1, Math.max(0, (Math.abs(x) - 6) / 10));
  const v = valley * valley;
  const hills = Math.sin(x * 0.16 + z * 0.05) * Math.cos(z * 0.11) * 2.2
    + Math.sin(x * 0.045 - z * 0.03) * 5.5
    + Math.sin((x + z) * 0.35) * 0.5;
  const far = Math.max(0, (z - 34) / 26) * 20 * (0.6 + 0.4 * Math.sin(x * 0.08));
  return v * hills * amp + far * Math.min(1, amp) - 0.12; // v12: river far-hill scaled too
};

const Terrain: React.FC<{palette: {low: string; rock: string; high: string};
  amp?: number; snowPbr?: boolean}> = ({palette, amp = 1, snowPbr = false}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(110, 120, 128, 128);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color(palette.low), rock = new THREE.Color(palette.rock),
      high = new THREE.Color(palette.high), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i) + 16;
      // v53 snow micro-undulation: sadak kinare se door chhoti
      // leher-daar satah — foreground pale slab ek flat sheet na lage.
      const micro = snowPbr
        ? Math.min(1, Math.max(0, (Math.abs(x) - 2.6) / 2.6))
          * (Math.sin(x * 1.35 + z * 0.7) * 0.075
            + Math.sin(z * 1.9 - x * 0.6) * 0.058
            + Math.sin((x + z) * 3.1) * 0.030
            + (seeded(Math.round(x * 2), Math.round(z * 2)) - 0.5) * 0.055) // v57 noise term: sine-band sheet toote
        : 0;
      const y = heightAt(x, z, amp) + micro;
      pos.setY(i, y); pos.setZ(i, z);
      const dx = heightAt(x + 0.8, z, amp) - heightAt(x - 0.8, z, amp);
      const dz = heightAt(x, z + 0.8, amp) - heightAt(x, z - 0.8, amp);
      const up = 1 / Math.sqrt(1 + (dx * dx + dz * dz) / 2.56);
      const rockW = Math.min(1, Math.max(0, (0.80 - up) * 3.2));
      const highW = Math.min(1, Math.max(0, (y - 3.2) / 6)) * Math.min(1, Math.max(0, (up - 0.45) * 2.4));
      c.copy(low).lerp(rock, rockW).lerp(high, highW);
      // v28 vertex AO: dhalan/gahrai me halki darkening (baked, free).
      c.multiplyScalar(0.84 + 0.16 * up - rockW * 0.10);
      // Deterministic value breakup so facets never read as flat paper.
      // v47 facet patch: blocky seeded cell ki jagah smooth bilinear
      // value-noise — foreground me chaukor rang-tukde nahi padhenge.
      const gx = x * (snowPbr ? 0.9 : 0.5), gz = z * (snowPbr ? 0.9 : 0.5); // v57 snow tone patch chhota/irregular
      const ix = Math.floor(gx), iz = Math.floor(gz);
      const fx = gx - ix, fz = gz - iz;
      const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
      const vn = (seeded(ix, iz) * (1 - sx) + seeded(ix + 1, iz) * sx) * (1 - sz)
        + (seeded(ix, iz + 1) * (1 - sx) + seeded(ix + 1, iz + 1) * sx) * sz;
      const n = snowPbr ? 0.875 + vn * 0.17 : 0.972 + vn * 0.05; // v57 snow tone breakup aur tez, icy sheet kam
      colors.set([c.r * n, c.g * n, c.b * n], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [palette, amp, snowPbr]);
  const map = useMemo(() => noiseTexture([26, 26]), []);
  const snow = useSnowPbr(30, 30);
  // v28 river bank/mud normal+rough (snow branch ke paas PBR tha, ye nahi).
  const mud = useMemo(() => pbrFromHeight((ctx, size) => {
    ctx.fillStyle = '#8c8c8c'; ctx.fillRect(0, 0, size, size);
    blotches(ctx, size, 239, ['rgba(70,70,70,0.35)', 'rgba(190,190,190,0.3)'], 170);
    for (let i = 0; i < 9000; i++) {
      const v = 90 + Math.floor(seeded(i, 241) * 110);
      ctx.fillStyle = `rgba(${v},${v},${v},0.6)`;
      ctx.fillRect(seeded(i, 251) * size, seeded(i, 257) * size, 2, 2);
    }
  }, [30, 30], {strength: 1.7, roughLo: 0.72, roughHi: 0.97}), []);
  return (
    <mesh receiveShadow geometry={geo}>
      {snowPbr && snow ? (
        <meshStandardMaterial vertexColors map={map}
          normalMap={snow.nor} normalScale={[0.95, 0.95]} // v55 snow slab tode: normal aur tez
          roughnessMap={snow.rough} roughness={1} metalness={0}
          envMapIntensity={0.5} />
      ) : (
        <meshStandardMaterial vertexColors map={map}
          normalMap={mud.normalMap} normalScale={[0.42, 0.42]}
          roughnessMap={mud.roughnessMap} roughness={1}
          metalness={0} envMapIntensity={0.5} />
      )}
    </mesh>
  );
};

// Distant ridge silhouette layer; fog does the aerial perspective.
const Ridge: React.FC<{z: number; baseH: number; varH: number; color: string; seed: number}> =
({z, baseH, varH, color, seed}) => {
  const geo = useMemo(() => {
    const seg = 56, positions: number[] = [], indices: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const x = -130 + (260 * i) / seg;
      const h = baseH + varH * (0.5 + 0.5 * Math.sin(i * 0.7 + seed) * Math.sin(i * 0.23 + seed * 2));
      positions.push(x, -3, 0, x, h, 0);
      if (i < seg) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, [baseH, varH, seed]);
  return (
    <mesh geometry={geo} position={[0, 0, z]}>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} />
    </mesh>
  );
};

const Road: React.FC<{color: string; track: string; width?: number; dashes?: boolean;
  berms?: boolean; snowPbr?: boolean; wet?: boolean}> =
({color, track, width = 4.4, dashes = false, berms = false,
  snowPbr = false, wet = false}) => {
  const map = useMemo(() => noiseTexture([3, 40]), []);
  const asphalt = useMemo(asphaltPbr, []); // v28 asli asphalt (wet branch)
  const snow = useSnowPbr(2, 28);
  return (
  <group>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 14]}>
      <planeGeometry args={[width, 64]} />
      {snowPbr && snow ? (
        <meshStandardMaterial color={color} map={map}
          normalMap={snow.nor} normalScale={[0.88, 0.88]} // v51
          roughnessMap={snow.rough} roughness={0.85} envMapIntensity={0.65} />
      ) : (
        // v28 wet city road: asphalt PBR set (aggregate/patch/crack,
        // wet patch rough 0.27) — snow-noise tinted road gaya.
        wet ? (
          <meshStandardMaterial color={color} map={asphalt.map}
            normalMap={asphalt.normalMap} normalScale={[0.55, 0.55]}
            roughnessMap={asphalt.roughnessMap} roughness={1}
            envMapIntensity={0.65} />
        ) : (
          <meshStandardMaterial color={color} map={map}
            roughness={0.6} envMapIntensity={0.5} />
        )
      )}
    </mesh>
    {/* v11 snow berms: ploughed edge ridges give the road leading lines
        into the frame instead of dissolving into the snowfield. */}
    {berms ? [-1, 1].map((side) => (
      <mesh key={side} receiveShadow castShadow
        position={[side * (width / 2 + 0.28), -0.10, 14]}
        rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.5]}>
        <cylinderGeometry args={[0.34, 0.34, 64, 10]} />
        <meshStandardMaterial color="#d5e2ef" map={map} roughness={0.95} envMapIntensity={0.5} />
      </mesh>
    )) : null}
    {[-0.87, 0.87].map((x) => (
      <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.035, 14]}>
        <planeGeometry args={[0.54, 64]} />
        {/* v51 track solid ribbon tha (snow par neeli patti slab):
            noise map + halki transparency se kinari ghule. */}
        <meshStandardMaterial color={track} map={map}
          transparent opacity={0.88}
          roughness={wet ? 0.32 : 0.55} envMapIntensity={0.7} />
      </mesh>
    ))}
    {dashes ? Array.from({length: 34}, (_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, -14 + i * 1.9]}>
        <planeGeometry args={[0.14, 0.9]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.8} />
      </mesh>
    )) : null}
  </group>
  );
};

// Soft contact shadow: grounds anything standing on the ground.
export const ContactBlob: React.FC<{scale: [number, number]; opacity?: number; y?: number}> =
({scale, opacity = 0.38, y = 0.015}) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} scale={[scale[0], scale[1], 1]}
    renderOrder={1}>
    <planeGeometry args={[1, 1]} />
    <meshBasicMaterial color="#000000" map={softDotTexture()} transparent
      opacity={opacity} depthWrite={false} />
  </mesh>
);

interface ScatterSpec {
  asset: string; seed: number; count: number; minX: number; spreadX: number;
  zMin: number; zMax: number; sMin: number; sMax: number;
  /** GLB origin offset: y = heightAt + yFactor * scale - sink. */
  yFactor: number; amp?: number; castShadow?: boolean;
  materialOverride?: Record<string, string>; tintJitter?: boolean; tintColor?: string; sink?: number;
}

// Cloned GLB scatter (hero band only; far density is instanced).
const GlbScatter: React.FC<ScatterSpec> = (spec) => {
  const scene = useGlb(assetFile(spec.asset));
  const items = useMemo(() => {
    if (!scene) return [];
    return Array.from({length: spec.count}, (_, i) => {
      const sign = seeded(spec.seed, i + 3) < 0.55 ? -1 : 1;
      const x = sign * (spec.minX + seeded(spec.seed, i) * spec.spreadX);
      let z = spec.zMin + seeded(spec.seed, i + 50) * (spec.zMax - spec.zMin);
      if (spec.amp !== 0 && heightAt(x, z, spec.amp ?? 1) > 5) z = Math.max(spec.zMin, z - 20);
      const s = spec.sMin + seeded(spec.seed, i + 90) * (spec.sMax - spec.sMin);
      const clone = scene.clone(true);
      const tint = 0.92 + seeded(spec.seed, i + 170) * 0.08;
      clone.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = spec.castShadow ?? false;
        mesh.receiveShadow = true;
        const m = mesh.material as THREE.MeshStandardMaterial;
        const override = spec.materialOverride?.[(m.name || '').toLowerCase()];
        if (override) {
          mesh.material = new THREE.MeshStandardMaterial(
            {color: override, roughness: 0.95, envMapIntensity: 0.4});
        } else if (spec.tintJitter && 'color' in m) {
          const cm = m.clone();
          cm.color.multiplyScalar(tint);
          if (spec.tintColor) cm.color.multiply(new THREE.Color(spec.tintColor));
          cm.roughness = 0.95; cm.metalness = 0; cm.envMapIntensity = 0.4;
          mesh.material = cm;
        }
      });
      const groundY = spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1);
      const y = groundY + spec.yFactor * s - (spec.sink ?? 0.35);
      return {x, y, z, s, clone,
        sx: 0.9 + seeded(spec.seed, i + 210) * 0.2,
        sy: 0.95 + seeded(spec.seed, i + 250) * 0.3,
        rot: seeded(spec.seed, i + 130) * Math.PI * 2};
    });
  }, [spec, scene]);
  return (
    <>{items.map((it, i) => (
      <group key={i} position={[it.x, it.y, it.z]}
        scale={[it.s * it.sx, it.s * it.sy, it.s * it.sx]} rotation={[0, it.rot, 0]}>
        <primitive object={it.clone} />
      </group>
    ))}</>
  );
};

// v10 procedural pine (EZ-Tree route evaluated in research; own code, no
// asset licence at all): 7 drooping branch tiers with per-vertex jitter so
// the silhouette is irregular, not a perfect toy cone. Unit height 2.1 and
// width ~0.68 match the old Kenney pine footprint, so placement/scale data
// is unchanged. Three seeded variants, instanced (6 draw calls total).
// v11: vertex colours baked in — deep green tiers (v10 instance tint read
// olive/khaki under the warm sun), darker undersides, and snow dusting on
// tier tops for the mountain variant (dry pines in a snow scene was a
// top fault). Instance colour is now only a brightness/distance multiplier.
const PINE_GREENS = ['#2a5a40', '#31634a', '#224c36', '#386b4f']; // v58 halka hara, kaala blob kam // v56 halka desaturate: ek-rang hara blob kam
const paintPine = (g: THREE.BufferGeometry, variant: number, snow: boolean,
  tierT: number) => {
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(PINE_GREENS[variant % PINE_GREENS.length]);
  const snowC = new THREE.Color('#dfeaf4');
  const c = new THREE.Color();
  let minY = Infinity, maxY = -Infinity;
  for (let v = 0; v < pos.count; v++) {
    minY = Math.min(minY, pos.getY(v)); maxY = Math.max(maxY, pos.getY(v));
  }
  for (let v = 0; v < pos.count; v++) {
    const yK = (pos.getY(v) - minY) / Math.max(0.001, maxY - minY);
    // v42 rang sector-wise (per-vertex random nahi): nokile shard
    // patch ki jagah tehni-hisse jaisa naram farak.
    const sector = Math.floor(((Math.atan2(pos.getZ(v), pos.getX(v)) + Math.PI) /
      (Math.PI * 2)) * 7);
    const jitter = 0.80 + seeded(variant * 57 + tierT * 13, sector * 7 + 3) * 0.45; // v58 floor upar // v50 floor upar: tehni kaali silhouette na bane
    c.copy(base).multiplyScalar(jitter * (0.78 + yK * 0.34));
    if (snow) {
      // Snow settles on upper tier surfaces, patchy per vertex.
      const patch = seeded(variant * 91 + tierT * 17, sector * 11 + 5); // v52 barf sector-wise, speckle shard nahi
      const snowK = Math.min(1, Math.max(0, (yK - 0.62) * 2.8)) *
        (patch > 0.58 ? 0.42 : 0.08); // v58 barf halki zyada // v54 barf halki: pad patthar na lage
      c.lerp(snowC, snowK);
    }
    colors.set([c.r, c.g, c.b], v * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
};
// v18 irregular drooping skirt tiers: flat/wide tiers, radius/offset
// jitter zyada, tier tilt, rim droop varied, gaps me trunk dikhe —
// silhouette stacked-cone na lage. Shared 3 variants, instanced hi.
const pineLeafGeometry = (variant: number, snow = false): THREE.BufferGeometry => {
  // v37: geometry halki (mountain ~35min slow tha): tier 9->7,
  // radial 16->11, branch 7-8->4 (radial 7->5) — per-pine tri
  // ~1228->~456. Look saath: sector kheench sankra (spiky shard
  // kam), tier unche/overlap (disc kam), centre offset kam +
  // core chauda (trunk khula kam). Shared 3 variants, instanced.
  const tiers: THREE.BufferGeometry[] = [];
  const tierCount = 7;
  for (let i = 0; i < tierCount; i++) {
    const t = i / (tierCount - 1);
    const r = 0.372 * Math.pow(1 - t * 0.68, 1.05) * // v58 skirt aur sankra // v56 skirt sankra: tehniyon ke beech hawa/sky, solid blob kam
      (0.60 + seeded(variant * 31 + i, 5) * 0.74) * // v58 tier chaudaai variance zyada // v48 variance aur
      (i % 2 === 0 ? 1.07 : 0.86); // v48 stepped silhouette: seedhi triangle kinari toote
    const h = 0.25 - t * 0.06; // v58 tier patla, beech hawa // v56 tier aur patla: beech gap saaf, broccoli mass kam
    // v42 curved tier profile: 2 height segment, beech ring bahar
    // phoola — seedhi cone diwaar (nokila triangle) ki jagah gol
    // tehni-mass padhe. Radial 13->11, tri lagbhag wahi.
    const g = new THREE.CylinderGeometry(r * 0.34, r, h, 11, 2, true) // still-judge: .52 broccoli-blob tha; // v54 kata tier: nokila cone shard nahi, tehni-pad skirt
    const pos = g.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      const rim = y < -h / 2 + 0.01;
      const tY = (y + h / 2) / h; // 0 rim, 1 nok
      const bulge = 1 + Math.sin(tY * Math.PI) * 0.15; // v56 bulge kam: phoola gola pad nahi, tehni skirt
      // Sector clump: 7 hisso me ek jaisa kheench, beech-beech gap.
      const sector = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 7);
      const sj = seeded(variant * 101 + i * 17, sector * 3 + 1);
      // v46 kuch sector andar kheenche (gap/notch): cone diwaar
      // ki jagah tehniyon ke beech khaali jagah padhe.
      const j = (sj < 0.36 ? 0.57 + sj * 0.55 : 0.87 + (sj - 0.36) * 0.30) * bulge; // v56 notch gehre/zyada: cone diwaar toote
      pos.setX(v, x * j + (seeded(variant + i, v + 40) - 0.5) * 0.02);
      pos.setZ(v, z * j + (seeded(variant + i, v + 80) - 0.5) * 0.02);
      if (rim) pos.setY(v, y - 0.01 -
        seeded(variant + i, sector + 120) * 0.085
        - seeded(variant + i, v + 160) * 0.035); // v52 rim per-vertex toote, seedhi kinari nahi
    }
    g.computeVertexNormals();
    paintPine(g, variant, snow, i);
    g.rotateX((seeded(variant, i + 400) - 0.5) * 0.24); // v44 tier tilt zyada
    g.rotateZ((seeded(variant, i + 500) - 0.5) * 0.24); // v44
    const ox = (seeded(variant, i + 200) - 0.5) * 0.24; // v44 tier centre bhatka, seedha stack nahi
    const oz = (seeded(variant, i + 300) - 0.5) * 0.24; // v44
    const ty = 0.34 + Math.pow(t, 0.94) * 1.58 +
      (seeded(variant, i + 600) - 0.5) * 0.13; // v44 tier faasla irregular
    g.translate(ox, ty, oz);
    tiers.push(g);
    // Branch cluster har tier par: lambai/droop alag-alag tehniyaan.
    const branches = 5; // v54 pad tehni bhari hai, 6->5 (tri budget)
    for (let b = 0; b < branches; b++) {
      const a = seeded(variant * 7 + i, b * 13 + 900) * Math.PI * 2;
      const br = r * (0.72 + seeded(variant + i, b + 910) * 0.48); // v48 tehni rim se bahar
      const bl = 0.17 + seeded(variant + i, b + 930) * 0.10; // v48 tehni lambi, cone kinara toote
      // v54 tehni = chapta gola pad (sphere), nokila cone spike nahi:
      // kinare par patti-mass padhe, shard silhouette toote.
      const branch = new THREE.SphereGeometry(1, 6, 4);
      branch.scale(bl * 0.95, 0.020 + seeded(variant + i, b + 940) * 0.012, // v58 tehni lambi-patli
        0.046 * (1 - t * 0.25)); // v56 tehni pad lamba-patla: gola blob nahi
      branch.rotateZ(-0.28 - seeded(variant + i, b + 950) * 0.35); // halka droop
      branch.rotateY(-a);
      paintPine(branch, variant, snow, i + b);
      branch.translate(ox + Math.cos(a) * br,
        ty - 0.03 - seeded(variant + i, b + 920) * 0.08,
        oz + Math.sin(a) * br);
      tiers.push(branch);
    }
  }
  const core = new THREE.CylinderGeometry(0.028, 0.085, 1.66, 6, 1, true); // v58 core patla // v54 core kata: beech nokila triangle nahi
  paintPine(core, variant, snow, 3);
  core.translate(0, 1.26, 0);
  tiers.push(core);
  const tip = new THREE.SphereGeometry(0.075, 6, 4); // v54 nok = gola pad, spike nahi
  tip.scale(1, 1.5, 1);
  paintPine(tip, variant, snow, 6);
  tip.translate((seeded(variant, 700) - 0.5) * 0.10, 1.98,
    (seeded(variant, 800) - 0.5) * 0.10);
  tiers.push(tip);
  const merged = mergeGeometries(tiers)!;
  // Halka lean: seedha khada cone na lage.
  merged.rotateZ((seeded(variant, 1100) - 0.5) * 0.07);
  merged.rotateX((seeded(variant, 1200) - 0.5) * 0.07);
  return merged;
};
const pineBarkGeometry = (): THREE.BufferGeometry => {
  // v37 trunk chhota: upar ke tier gaps me laal-bhoora trunk
  // patch na dikhe, core centre dhakta hai. Neeche asli trunk.
  const g = new THREE.CylinderGeometry(0.03, 0.07, 1.05, 6);
  g.translate(0, 0.52, 0);
  return g;
};

const PineForest: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  zMin: number; zMax: number; sMin: number; sMax: number; amp?: number;
  snow?: boolean; barkColor: string; fixedX?: number}> = (spec) => {
  const meshes = useMemo(() => {
    const variants = [0, 1, 2].map((variant) => pineLeafGeometry(variant, spec.snow));
    const barkGeo = pineBarkGeometry();
    const per = Math.ceil(spec.count / variants.length);
    const out: THREE.InstancedMesh[] = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
      e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const c = new THREE.Color();
    variants.forEach((leafGeo, variant) => {
      const n = Math.min(per, spec.count - variant * per);
      if (n <= 0) return;
      const leaf = new THREE.InstancedMesh(leafGeo,
        new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.95,
          flatShading: false, side: THREE.DoubleSide, envMapIntensity: 0.4}), n); // v40 smooth: facet shard kam
      const bark = new THREE.InstancedMesh(barkGeo,
        new THREE.MeshStandardMaterial({color: spec.barkColor, roughness: 0.95,
          envMapIntensity: 0.4}), n);
      for (let k = 0; k < n; k++) {
        const i = variant * per + k;
        const sign = seeded(spec.seed, i + 3) < 0.5 ? -1 : 1;
        const x = spec.fixedX !== undefined
          ? sign * spec.fixedX
          : sign * (spec.minX + Math.pow(seeded(spec.seed, i), 1.4) * spec.spreadX);
        let z = spec.zMin + seeded(spec.seed, i + 50) * (spec.zMax - spec.zMin);
        const s = spec.sMin + seeded(spec.seed, i + 90) * (spec.sMax - spec.sMin);
        if (spec.amp !== 0 && heightAt(x, z, spec.amp ?? 1) > 5) z = Math.max(spec.zMin, z - 28);
        const y = (spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1)) - 0.35;
        e.set((seeded(spec.seed, i + 410) - 0.5) * 0.07,
          seeded(spec.seed, i + 130) * Math.PI * 2,
          (seeded(spec.seed, i + 420) - 0.5) * 0.07);
        q.setFromEuler(e);
        v.set(x, y, z);
        sc.set(s * (0.85 + seeded(spec.seed, i + 210) * 0.3),
               s * (0.9 + seeded(spec.seed, i + 250) * 0.45),
               s * (0.85 + seeded(spec.seed, i + 290) * 0.3));
        m4.compose(v, q, sc);
        leaf.setMatrixAt(k, m4);
        bark.setMatrixAt(k, m4);
        // Brightness jitter + cool lift with distance (aerial perspective
        // baked in, fog does the rest). Vertex colours carry the green.
        const distK = Math.min(1, Math.abs(x) / 42);
        const bright = (0.85 + seeded(spec.seed, i + 330) * 0.3) * (1 + distK * 0.35);
        c.setRGB(bright * (1 - distK * 0.08), bright, bright * (1 + distK * 0.14));
        leaf.setColorAt(k, c);
      }
      leaf.instanceMatrix.needsUpdate = true;
      bark.instanceMatrix.needsUpdate = true;
      if (leaf.instanceColor) leaf.instanceColor.needsUpdate = true;
      leaf.receiveShadow = true; bark.receiveShadow = true;
      leaf.castShadow = true;
      leaf.frustumCulled = false; bark.frustumCulled = false;
      out.push(leaf, bark);
    });
    return out;
  }, [spec]);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
};

// Hero procedural pines near the bank/road (replaces cone GLB scatter).
const HeroPines: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  amp?: number; snow?: boolean; barkColor: string}> = (spec) => {
  const geos = useMemo(() => [0, 1, 2].map((variant) => pineLeafGeometry(variant, spec.snow)),
    [spec.snow]);
  const barkGeo = useMemo(pineBarkGeometry, []);
  return <>{Array.from({length: spec.count}, (_, i) => {
    const sign = seeded(spec.seed, i + 3) < 0.55 ? -1 : 1;
    const x = sign * (spec.minX + seeded(spec.seed, i) * spec.spreadX);
    const z = -4 + seeded(spec.seed, i + 50) * 42;
    const s = 3.6 + seeded(spec.seed, i + 90) * 1.6;
    const y = heightAt(x, z, spec.amp ?? 1) - 0.3;
    const tint = new THREE.Color().setScalar(0.9 + seeded(spec.seed, i + 170) * 0.2);
    return (
      <group key={i} position={[x, y, z]} scale={[s, s * (0.95 + seeded(spec.seed, i + 250) * 0.3), s]}
        rotation={[0, seeded(spec.seed, i + 130) * Math.PI * 2, 0]}>
        <mesh geometry={geos[i % 3]} castShadow receiveShadow>
          <meshStandardMaterial color={tint} vertexColors roughness={0.95}
            side={THREE.DoubleSide} envMapIntensity={0.4} />
        </mesh>
        <mesh geometry={barkGeo} castShadow>
          <meshStandardMaterial color={spec.barkColor} roughness={0.95} envMapIntensity={0.4} />
        </mesh>
      </group>
    );
  })}</>;
};

// Instanced rocks: cheap set dressing that kills emptiness.
const Rocks: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  amp?: number; color: string; sMax?: number}> = (spec) => {
  const mesh = useMemo(() => {
    // v13: jittered detail-1 + snow-cap vertex colours — detail-0 squashed
    // icosahedra read as black oval blobs in v12 sheets.
    const geo = new THREE.IcosahedronGeometry(0.5, 1);
    const gp = geo.attributes.position;
    const gcol = new Float32Array(gp.count * 3);
    const rockC = new THREE.Color('#ffffff'), snowC = new THREE.Color('#e8f0f8');
    for (let vI = 0; vI < gp.count; vI++) {
      const j = 0.78 + seeded(17, vI * 3) * 0.45;
      gp.setXYZ(vI, gp.getX(vI) * j, gp.getY(vI) * (0.8 + seeded(19, vI) * 0.4),
        gp.getZ(vI) * (0.78 + seeded(23, vI) * 0.45));
      const snowK = Math.min(1, Math.max(0, (gp.getY(vI) - 0.10) * 3.2));
      const cc = rockC.clone().lerp(snowC, snowK * 0.85);
      gcol.set([cc.r, cc.g, cc.b], vI * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial(
      {roughness: 0.92, flatShading: true, envMapIntensity: 0.5, vertexColors: true});
    const inst = new THREE.InstancedMesh(geo, mat, spec.count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const base = new THREE.Color(spec.color);
    for (let i = 0; i < spec.count; i++) {
      const sign = seeded(spec.seed, i + 3) < 0.5 ? -1 : 1;
      let ax = spec.minX + seeded(spec.seed, i) * spec.spreadX;
      // Keep the camera corridor (7<|x|<11.5) clear of foreground rocks.
      if (spec.amp !== 0 && ax > 7 && ax < 11.5) ax = 11.5 + seeded(spec.seed, i + 400) * 3;
      const x = sign * ax;
      let z = -8 + seeded(spec.seed, i + 50) * 52;
      if (spec.amp !== 0 && heightAt(x, z, spec.amp ?? 1) > 5) z -= 20;
      const s = 0.18 + seeded(spec.seed, i + 90) * ((spec.sMax ?? 0.95) - 0.18);
      e.set(seeded(spec.seed, i + 130) * 0.6, seeded(spec.seed, i + 170) * Math.PI * 2,
            seeded(spec.seed, i + 210) * 0.6);
      q.setFromEuler(e);
      // v11: sunk + flattened — v10 rocks sat on the snow like cut gems.
      v.set(x, (spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1)) - s * 0.16, z);
      sc.set(s * (1 + seeded(spec.seed, i + 260) * 0.5),
             s * (0.58 + seeded(spec.seed, i + 250) * 0.35), s);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      c.copy(base).multiplyScalar(0.85 + seeded(spec.seed, i + 290) * 0.3);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  }, [spec]);
  return <primitive object={mesh} />;
};

// v11 underbrush band at the tree line / bank: breaks the hard
// trunk-to-ground horizon line and gives the midground a textured layer.
// Instanced squashed icosahedra, palette colours, snow variant mixes in
// snow-loaded shrubs.
const ShrubBand: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  amp?: number; snow?: boolean; yBase?: number}> = (spec) => {
  const mesh = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(0.5, 1);
    const mat = new THREE.MeshStandardMaterial(
      {roughness: 0.95, flatShading: true, envMapIntensity: 0.3});
    const inst = new THREE.InstancedMesh(geo, mat, spec.count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const palette = spec.snow
      ? ['#2c4a3a', '#37563f', '#2c4a3a', '#b9cbdd', '#37563f']
      : ['#3f5f3c', '#4d6b3f', '#35543e', '#5d7f4a'];
    for (let i = 0; i < spec.count; i++) {
      const sign = seeded(spec.seed, i + 3) < 0.5 ? -1 : 1;
      const x = sign * (spec.minX + Math.pow(seeded(spec.seed, i), 1.3) * spec.spreadX);
      const z = -8 + seeded(spec.seed, i + 50) * 54;
      const s = 0.22 + seeded(spec.seed, i + 90) * 0.38;
      e.set(0, seeded(spec.seed, i + 130) * Math.PI * 2, 0);
      q.setFromEuler(e);
      v.set(x, (spec.yBase ?? (spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1))) + s * 0.16, z);
      sc.set(s, s * (0.38 + seeded(spec.seed, i + 170) * 0.22), s * (0.8 + seeded(spec.seed, i + 210) * 0.4));
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      c.set(palette[i % palette.length]).multiplyScalar(0.85 + seeded(spec.seed, i + 250) * 0.3);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  }, [spec]);
  return <primitive object={mesh} />;
};

// v11 dry grass poking through snow / bank edge: small-scale texture in
// the near foreground band where the camera looks down at ground.
const DryGrass: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  amp?: number; palette: string[]}> = (spec) => {
  const mesh = useMemo(() => {
    const geo = new THREE.ConeGeometry(0.045, 1, 6);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial(
      {roughness: 0.95, flatShading: true, envMapIntensity: 0.25});
    const inst = new THREE.InstancedMesh(geo, mat, spec.count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < spec.count; i++) {
      const sign = seeded(spec.seed, i + 3) < 0.5 ? -1 : 1;
      const x = sign * (spec.minX + seeded(spec.seed, i) * spec.spreadX);
      const z = -8 + seeded(spec.seed, i + 50) * 54;
      const h = 0.028 + seeded(spec.seed, i + 90) * 0.04; // v17 spike khatm: chhota chauda tuft
      e.set((seeded(spec.seed, i + 130) - 0.5) * 0.85, seeded(spec.seed, i + 170) * 3,
            (seeded(spec.seed, i + 210) - 0.5) * 0.85);
      q.setFromEuler(e);
      v.set(x, (spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1)) - 0.04, z);
      const w = 0.75 + seeded(spec.seed, i + 250) * 0.7;
      sc.set(w, h, w);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      c.set(spec.palette[i % spec.palette.length])
        .multiplyScalar(0.85 + seeded(spec.seed, i + 290) * 0.3);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  }, [spec]);
  return <primitive object={mesh} />;
};

const Cabin: React.FC<{position: [number, number, number]; rotationY?: number; scale?: number}> =
({position, rotationY = 0, scale = 1}) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
    <ContactBlob scale={[3.6, 3.0]} opacity={0.3} />
    <RoundedBox castShadow receiveShadow args={[2.4, 1.5, 1.9]}
      radius={0.07} smoothness={3} position={[0, 0.75, 0]}>
      <meshStandardMaterial color="#6e4a2f" roughness={0.9} envMapIntensity={0.35} />
    </RoundedBox>
    <mesh castShadow position={[0, 1.9, 0]} rotation={[0, Math.PI / 4, 0]}>
      <coneGeometry args={[1.8, 0.85, 4]} />
      <meshStandardMaterial color="#e6eef6" roughness={1} flatShading envMapIntensity={0.35} />
    </mesh>
    {[-0.6, 0.6].map((x) => (
      <mesh key={x} position={[x, 0.85, 0.96]}>
        <planeGeometry args={[0.45, 0.5]} />
        <meshStandardMaterial color="#ffd98a" emissive="#ffb84d" emissiveIntensity={2.2}
          toneMapped={false} />
      </mesh>
    ))}
  </group>
);


// v7 sky life: drifting cloud clusters + flapping birds. v6 frames showed
// empty sky taking the top third (river hook especially); viral bar wants
// foreground/mid/background layers in every frame, sky included.
// v11: soft sprites instead of flattened spheres — v9/v10 clouds read as
// hard white pancake ellipses. A radial-gradient sprite at low opacity
// reads as dawn haze/cloud band and always faces the camera.
const Clouds: React.FC<{seed: number; t: number; tint: string}> = ({seed, t, tint}) => (
  <>{Array.from({length: 16}, (_, i) => {
    const speed = 0.22 + seeded(seed, i + 700) * 0.3;
    const fixed = [[-20, 14, -30], [-32, 17, -10], [-6, 13, -42], [16, 15, 34]][i];
    const x = fixed ? fixed[0] + t * speed : -52 + ((seeded(seed, i + 710) * 104 + t * speed) % 104);
    const y = fixed ? fixed[1] : 12 + seeded(seed, i + 720) * 8;
    const z = fixed ? fixed[2] : -40 + seeded(seed, i + 730) * 104;
    const w = 13 + seeded(seed, i + 740) * 15;
    return (
      <sprite key={i} position={[x, y, z]} scale={[w, w * 0.20, 1]}>
        <spriteMaterial map={softDotTexture()} color={tint} transparent
          opacity={0.09 + seeded(seed, i + 750) * 0.10} depthWrite={false} fog={false} />
      </sprite>
    );
  })}</>
);

const Birds: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>{Array.from({length: 7}, (_, i) => {
    const x = -34 + ((i * 5.3 + t * (2.2 + seeded(seed, i + 800) * 0.8)) % 68);
    const y = 9.5 + seeded(seed, i + 810) * 4 + Math.sin(t * 1.7 + i * 2) * 0.35;
    const z = -10 + seeded(seed, i + 820) * 56;
    const flap = Math.sin(t * 9 + i * 1.7) * 0.55;
    return (
      <group key={i} position={[x, y, z]} rotation={[0, -0.35, 0]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.26, 0, 0]} rotation={[0, 0, side * flap]}>
            <boxGeometry args={[0.55, 0.025, 0.13]} />
            <meshBasicMaterial color="#46525e" transparent opacity={0.85} />
          </mesh>
        ))}
      </group>
    );
  })}</>
);

// v7 foreground fill: low props in the near band (x 2.9-5.4) so the bottom
// ~33% of frame carries texture/objects instead of flat snow/water/asphalt.
// Kept low (<1 m) so they dress the foreground without wiping the subject.
// v11: elongated wind drifts, sunk, blue-shadow tint — v10 mounds were
// white pancake ellipses floating on the foreground.
const SnowMounds: React.FC<{seed: number}> = ({seed}) => {
  const map = useMemo(() => noiseTexture([2, 2]), []);
  return <>{Array.from({length: 52}, (_, i) => { // v25 count aur kam: oval patch kam dikhen
    const sign = seeded(seed, i + 900) < 0.5 ? -1 : 1;
    const x = sign * (2.75 + seeded(seed, i + 910) * 3.6);
    const z = -8 + seeded(seed, i + 920) * 54;
    const sc = 0.10 + seeded(seed, i + 930) * 0.14; // v25 chhote
    return (
      <mesh key={i} receiveShadow position={[x, -sc * 1.02, z]} // v25 aur dhanse, kinara soft
        scale={[sc, sc * 0.20, sc * (2.2 + seeded(seed, i + 940) * 1.8)]} // v25 aur chapta/lamba: oval na padhe
        rotation={[0, (seeded(seed, i + 950) - 0.5) * 0.7, 0]}>
        <sphereGeometry args={[1, 12, 9]} />
        <meshStandardMaterial map={map} color={i % 3 === 0 ? '#a9bfd4' : i % 3 === 1 ? '#b4c7da' : '#c0d2e2'} // v47 halka + map asal me laga (pehle comment me tha)
          roughness={0.95} envMapIntensity={0.35} />
      </mesh>
    );
  })}</>;
};

const ReedsAndPads: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>
    {Array.from({length: 110}, (_, i) => {
      const sign = seeded(seed, i + 1000) < 0.5 ? -1 : 1;
      const x = sign * (4.95 + seeded(seed, i + 1010) * 0.6);
      const z = -8 + seeded(seed, i + 1020) * 54;
      const h = 0.2 + seeded(seed, i + 1030) * 0.22;
      return (
        <mesh key={`r${i}`} position={[x, h / 2, z]}
          rotation={[(seeded(seed, i + 1040) - 0.5) * 0.22, 0,
            (seeded(seed, i + 1050) - 0.5) * 0.22 + Math.sin(t * 1.3 + i) * 0.03]}>
          <cylinderGeometry args={[0.007, 0.013, h, 5]} />
          <meshStandardMaterial color={i % 4 === 0 ? '#7a8a4a' : '#4d6b3f'} roughness={0.95} />
        </mesh>
      );
    })}
    {Array.from({length: 44}, (_, i) => {
      const sign = seeded(seed, i + 1100) < 0.5 ? -1 : 1;
      const x = sign * (3.2 + seeded(seed, i + 1110) * 1.4);
      const z = -8 + ((seeded(seed, i + 1120) * 52 + t * 0.35) % 52);
      const r = 0.08 + seeded(seed, i + 1130) * 0.10;
      return (
        <group key={`p${i}`} position={[x, 0.205, z]}>
          <mesh rotation={[-Math.PI / 2, 0, seeded(seed, i + 1140) * 3]}>
            <circleGeometry args={[r, 16, 0.5, Math.PI * 2 - 0.9]} />
            <meshStandardMaterial color={i % 4 === 0 ? '#6fae5e' : '#4d8a52'}
              roughness={0.65} envMapIntensity={0.7} side={THREE.DoubleSide} />
          </mesh>
          {i % 6 === 0 ? (
            <mesh position={[r * 0.3, 0.045, 0]} scale={[1, 1.5, 1]}>
              <sphereGeometry args={[0.032, 10, 10]} />
              <meshStandardMaterial color="#e88bb0" roughness={0.6}
                emissive="#7a2c4a" emissiveIntensity={0.25} />
            </mesh>
          ) : null}
        </group>
      );
    })}
    {/* Foam edge where water meets both banks. */}
    {[-4.82, 4.82].map((x) => (
      <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.20, 14]}>
        <planeGeometry args={[0.34, 64]} />
        <meshBasicMaterial color="#eef6f4" transparent depthWrite={false}
          opacity={0.16 + 0.05 * Math.sin(t * 2.1 + x)} />
      </mesh>
    ))}
  </>
);


// Grass tufts texturing the river banks: v7/v8 tracking shot bottom half
// was a plain dark-green bank. v9: instanced (1 draw call) 1100 tufts over
// a wider band with height/colour variance, so the bank reads as ground
// cover instead of a flat strip with sparse toy cones.
const GrassTufts: React.FC<{seed: number}> = ({seed}) => {
  const mesh = useMemo(() => {
    const geo = new THREE.ConeGeometry(0.06, 1, 6);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial(
      {roughness: 0.95, flatShading: true, envMapIntensity: 0.3});
    const count = 4200;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const palette = ['#5d7a44', '#47663e', '#3a5638', '#688550', '#425f3e'];
    for (let i = 0; i < count; i++) {
      const sign = seeded(seed, i + 1300) < 0.5 ? -1 : 1;
      const x = sign * (9.55 + Math.pow(seeded(seed, i + 1310), 1.25) * 2.4);
      const z = -8 + seeded(seed, i + 1320) * 54;
      const h = 0.05 + seeded(seed, i + 1330) * 0.08;
      e.set((seeded(seed, i + 1340) - 0.5) * 0.4, seeded(seed, i + 1360) * 3,
            (seeded(seed, i + 1350) - 0.5) * 0.4);
      q.setFromEuler(e);
      v.set(x, 1.72, z);
      const w = 0.35 + seeded(seed, i + 1370) * 0.5;
      sc.set(w, h, w);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      c.set(palette[i % palette.length])
        .multiplyScalar(0.85 + seeded(seed, i + 1380) * 0.3);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  }, [seed]);
  return <primitive object={mesh} />;
};


// v10 river bank foreground redesign: Varanasi ghat stone steps descending
// to the water on both banks (story-true), segmented with mooring posts,
// replacing the plain dark-green bank strip that filled the tracking-shot
// foreground in v9. Floating diyas on the water: dawn story detail.
// v11: lower profile + stone texture + wet bottom step. v10 steps read
// as giant brown cardboard boxes blocking the wide-shot foreground.
// v13 ghat: broad stone steps from water (x 5.0) up to a promenade
// (x 9.4-12.4, y 1.75) on both banks, diya rows on the step edges,
// chhatri pavilions + lamps on the promenade, small people figures on
// the steps. Replaces the low invisible step boxes + dark bank void.
const GhatSteps: React.FC<{seed: number}> = ({seed}) => {
  const stone = useMemo(stonePbr, []); // v28 asli block-course stone PBR
  const stoneWide = useMemo(() => cloneSet(stone, [1, 18]), [stone]); // v35 promenade top par square tile
  const stepCols = ['#8d7f6d', '#968872', '#9d9180', '#a4998a', '#aba193', '#b3aa9c', '#bcb3a4']; // v51 thanda grey-bhoora: garam tan x stone map x sunrise = narangi slab tha
  return (
  <>
    {[-1, 1].map((side) => (
      <group key={side}>
        {[0, 1, 2, 3, 4, 5, 6].map((step) => (
          <RoundedBox key={step} receiveShadow castShadow
            args={[0.68, 0.20 + step * 0.24, 66]} radius={0.03} smoothness={2}
            position={[side * (5.32 + step * 0.63), 0.10 + step * 0.24, 14]}>
            <meshStandardMaterial roughness={step < 2 ? 0.62 : 0.94}
              envMapIntensity={0.30} map={stone.map} color={stepCols[step]}
              normalMap={stone.normalMap} normalScale={[0.62, 0.62]}
              roughnessMap={stone.roughnessMap} />
          </RoundedBox>
        ))}
        {/* v51 nosing: har step ke kinare par gehri patti, taaki band
            ek-rang slab na lage, seedhi ki kinari padhe. */}
        {[0, 1, 2, 3, 4, 5, 6].map((step) => (
          <mesh key={`n${step}`} receiveShadow
            position={[side * (5.02 + step * 0.63),
              0.185 + step * 0.36, 14]}>
            <boxGeometry args={[0.08, 0.055, 66]} />
            <meshStandardMaterial roughness={0.9} envMapIntensity={0.25}
              map={stone.map} color="#6e6050"
              normalMap={stone.normalMap} normalScale={[0.5, 0.5]} />
          </mesh>
        ))}
        {/* Promenade slab + parapet edge */}
        <RoundedBox receiveShadow args={[3.1, 0.20, 66]} radius={0.04}
          smoothness={2} position={[side * 10.9, 1.66, 14]}>
          <meshStandardMaterial roughness={1} envMapIntensity={0.35}
            map={stoneWide.map} color="#a99a84" normalMap={stoneWide.normalMap}
            normalScale={[0.55, 0.55]} roughnessMap={stoneWide.roughnessMap} />
        </RoundedBox>
        <RoundedBox receiveShadow args={[0.22, 0.34, 66]} radius={0.04}
          smoothness={2} position={[side * 9.48, 1.92, 14]}>
          <meshStandardMaterial roughness={1} map={stone.map} color="#85765f"
            normalMap={stone.normalMap} normalScale={[0.5, 0.5]}
            roughnessMap={stone.roughnessMap} />
        </RoundedBox>
        {/* Diya rows: water edge + promenade edge */}
        {Array.from({length: 30}, (_, i) => (
          <group key={`d${i}`}>
            {[5.35, 9.48].map((dx, j) => (
              <group key={j} position={[side * dx, j === 0 ? 0.24 : 2.13, -16 + i * 2.2]}>
                <mesh>
                  <cylinderGeometry args={[0.07, 0.042, 0.045, 8]} />
                  <meshStandardMaterial color="#7a4a2a" roughness={0.9} />
                </mesh>
                <mesh position={[0, 0.055, 0]} scale={[1, 1.6, 1]}>
                  <sphereGeometry args={[0.023, 8, 8]} />
                  <meshStandardMaterial color="#ffd98a" emissive="#ffab3d"
                    emissiveIntensity={2.4} toneMapped={false} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        {/* Chhatri pavilions on the promenade (z placed clear of the
            tracking-shot camera z range) */}
        {[-2, 14, 30].map((z) => (
          <group key={z} position={[side * 11.3, 1.76, z]}>
            <mesh receiveShadow position={[0, 0.14, 0]}>
              <boxGeometry args={[1.9, 0.28, 1.9]} />
              <meshStandardMaterial color="#a89070" roughness={1} map={stone.map}
                normalMap={stone.normalMap} normalScale={[0.5, 0.5]}
                roughnessMap={stone.roughnessMap} />
            </mesh>
            {[-0.72, 0.72].map((dx) => [-0.72, 0.72].map((dz) => (
              <mesh key={`${dx}${dz}`} castShadow position={[dx, 0.95, dz]}>
                <cylinderGeometry args={[0.09, 0.11, 1.35, 8]} />
                <meshStandardMaterial color="#c8ae86" roughness={0.9} />
              </mesh>
            )))}
            <mesh castShadow position={[0, 1.78, 0]}>
              <boxGeometry args={[2.05, 0.16, 2.05]} />
              <meshStandardMaterial color="#8f7a5e" roughness={0.94} />
            </mesh>
            <mesh castShadow position={[0, 1.86, 0]} scale={[1, 0.82, 1]}>
              <sphereGeometry args={[1.02, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color="#9c5a40" roughness={0.9} flatShading />
            </mesh>
            <mesh position={[0, 2.78, 0]}>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshStandardMaterial color="#e8b64c" roughness={0.35} metalness={0.7}
                emissive="#8a5c14" emissiveIntensity={0.4} />
            </mesh>
          </group>
        ))}
        {/* Promenade lamps, thin, spaced clear of each other */}
        {[6, 22, 38].map((z) => (
          <group key={`l${z}`} position={[side * 10.7, 1.76, z]}>
            <mesh castShadow position={[0, 1.35, 0]}>
              <cylinderGeometry args={[0.03, 0.045, 2.7, 8]} />
              <meshStandardMaterial color="#3c3428" roughness={0.7} metalness={0.4} />
            </mesh>
            <mesh position={[0, 2.82, 0]}>
              <sphereGeometry args={[0.13, 12, 12]} />
              <meshStandardMaterial color="#ffe6b0" emissive="#ffc46b"
                emissiveIntensity={2.2} toneMapped={false} />
            </mesh>
            <sprite position={[0, 2.82, 0]} scale={[1.1, 1.1, 1]}>
              <spriteMaterial map={softDotTexture()} color="#ffc98a" transparent
                opacity={0.26} depthWrite={false} />
            </sprite>
          </group>
        ))}
        {/* People on the steps: simple colourful figures, dawn bathers/
            priests — life on the ghat, kept small and off-centre. */}
        {Array.from({length: 9}, (_, i) => {
          const step = 1 + (i % 4);
          const x = side * (5.32 + step * 0.63 + (seeded(seed + side, i + 60) - 0.5) * 0.3);
          const y = 0.20 + step * 0.24;
          const z = -6 + i * 6.4 + seeded(seed + side, i + 70) * 2.4;
          const cloth = ['#d96f26', '#b83a4a', '#2e6b8a', '#e8dcc8', '#7a4a8a'][i % 5];
          const sit = i % 3 === 0;
          return (
            <group key={`pp${i}`} position={[x, y, z]} rotation={[0, -side * Math.PI / 2, 0]}>
              <mesh castShadow position={[0, sit ? 0.30 : 0.62, 0]}
                scale={[1.3, sit ? 0.72 : 1, 0.85]}>
                <cylinderGeometry args={[0.13, 0.20, sit ? 0.62 : 1.05, 10]} />
                <meshStandardMaterial color={cloth} roughness={0.92} />
              </mesh>
              <mesh castShadow position={[0, sit ? 0.78 : 1.32, 0]}>
                <sphereGeometry args={[0.135, 12, 12]} />
                <meshStandardMaterial color="#8a5a38" roughness={0.7} />
              </mesh>
              <mesh position={[0, (sit ? 0.78 : 1.32) + 0.055, -0.02]} scale={[1, 0.72, 1]}>
                <sphereGeometry args={[0.12, 12, 10]} />
                <meshStandardMaterial color="#241a14" roughness={0.9} />
              </mesh>
            </group>
          );
        })}
      </group>
    ))}
  </>
  );
};


// Near-bank foreground dressing (bottom of tracking frame): dirt path along
// the bank + squashed bush blobs + stones, both sides.
// v13: bushes on the promenade (steps cover the old bank band).
const BankForeground: React.FC<{seed: number}> = ({seed}) => (
  <>
    {Array.from({length: 60}, (_, i) => {
      const sign = seeded(seed, i + 1600) < 0.5 ? -1 : 1;
      const x = sign * (10.0 + seeded(seed, i + 1610) * 1.9);
      const z = -8 + seeded(seed, i + 1620) * 54;
      const sc = 0.16 + seeded(seed, i + 1630) * 0.26;
      return (
        <mesh key={i} castShadow receiveShadow position={[x, 1.76 + sc * 0.32, z]}
          scale={[sc, sc * 0.62, sc]} rotation={[0, seeded(seed, i + 1640) * 3, 0]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial roughness={0.95} flatShading envMapIntensity={0.35}
            color={['#4d6b3f', '#5d7f4a', '#3f5f3c', '#67854e'][i % 4]} />
        </mesh>
      );
    })}
  </>
);

const Diyas: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>{Array.from({length: 66}, (_, i) => {
    const z = -8 + ((seeded(seed, i + 1500) * 52 + t * 0.55) % 52);
    const x = (seeded(seed, i + 1510) - 0.5) * 7.6;
    const flicker = 0.75 + 0.25 * Math.sin(t * 7 + i * 2.3);
    return (
      <group key={i} position={[x, 0.22 + Math.sin(t * 1.6 + i) * 0.015, z]}>
        <mesh>
          <cylinderGeometry args={[0.075, 0.045, 0.045, 8]} />
          <meshStandardMaterial color="#7a4a2a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.055, 0]} scale={[1, 1.6, 1]}>
          <sphereGeometry args={[0.024, 8, 8]} />
          <meshStandardMaterial color="#ffd98a" emissive="#ffab3d"
            emissiveIntensity={2.6 * flicker} toneMapped={false} />
        </mesh>
      </group>
    );
  })}</>
);

// v31 ghisi hui road paint: safed patti par alpha erosion + asphalt
// speckle + kinara ragged — pale rectangle graphic look toote.
const wornPaintTexture = (variant: number) => canvasTexture((ctx, size) => {
  ctx.fillStyle = '#e8e2d2'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) { // mail/dhool ke dhabbe
    const x = seeded(variant * 91 + i, 11) * size;
    const y = seeded(variant * 91 + i, 13) * size;
    const r = 6 + seeded(variant * 91 + i, 17) * 34;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 3 ? 'rgba(88,86,78,0.20)' : 'rgba(60,62,64,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2400; i++) { // paint ukhda hua: chhote chhed
    const x = seeded(variant * 57 + i, 21) * size;
    const y = seeded(variant * 57 + i, 23) * size;
    ctx.globalAlpha = 0.25 + seeded(variant * 57 + i, 29) * 0.65;
    ctx.beginPath();
    ctx.arc(x, y, 1 + seeded(variant * 57 + i, 31) * 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 90; i++) { // tyre ghisav ki lambe streak
    const x = seeded(variant * 71 + i, 37) * size;
    ctx.globalAlpha = 0.10 + seeded(variant * 71 + i, 41) * 0.22;
    ctx.fillRect(x, seeded(variant * 71 + i, 43) * size * 0.6,
      2 + seeded(variant * 71 + i, 47) * 7, size * (0.25 + seeded(variant * 71 + i, 53) * 0.5));
  }
  for (let i = 0; i < 260; i++) { // kinare ragged
    const edge = i % 4;
    const t = seeded(variant * 83 + i, 59) * size;
    const d = seeded(variant * 83 + i, 61) * 16;
    const x = edge === 0 ? d : edge === 1 ? size - d : t;
    const y = edge === 2 ? d : edge === 3 ? size - d : t;
    ctx.globalAlpha = 0.5 + seeded(variant * 83 + i, 67) * 0.5;
    ctx.beginPath(); ctx.arc(x, y, 2 + seeded(variant * 83 + i, 71) * 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}, [1, 1]);

const CityForeground: React.FC<{seed: number}> = ({seed}) => {
  const worn = useMemo(() => [0, 1, 2].map(wornPaintTexture), []);
  return (<>
    {/* Traffic cones on the curb line: story-true foreground pops. */}
    {/* v14: cones x 3.55 h 0.52 loomed giant between low camera and
        car; smaller, curb-side, sparser. */}
    {Array.from({length: 6}, (_, i) => {
      const x = i % 2 === 0 ? -4.45 : 4.45;
      const z = -0.5 + i * 8.6 + seeded(seed, i + 1200) * 1.2;
      return (
        <group key={`c${i}`} position={[x, 0, z]}>
          <mesh castShadow position={[0, 0.19, 0]}>
            <coneGeometry args={[0.14, 0.38, 12]} />
            <meshStandardMaterial color="#c65a28" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.085, 0.105, 0.08, 12]} />
            <meshStandardMaterial color="#e8e4da" roughness={0.8} />
          </mesh>
          <RoundedBox args={[0.3, 0.04, 0.3]} radius={0.018} smoothness={2}
            position={[0, 0.02, 0]}>
            <meshStandardMaterial color="#a84c22" roughness={0.9} />
          </RoundedBox>
        </group>
      );
    })}
    {/* Crosswalk stripes + yellow/black curb paint: road-surface detail
        that fills the bottom foreground in tracking shots. */}
    {[-2, 5, 12, 19, 26, 33, 40].map((z) => (
      <group key={`x${z}`}>
        {[-2.4, -1.2, 0, 1.2, 2.4].map((x, xi) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.05, z]}>
            <planeGeometry args={[0.50, 1.65]} />
            <meshStandardMaterial color="#a89f8a" map={worn[(xi + Math.abs(z)) % 3]}
              roughness={0.95} transparent opacity={0.94} depthWrite={false} />
          </mesh>
        ))}
      </group>
    ))}
    {Array.from({length: 26}, (_, i) => (
      <group key={`k${i}`}>
        {[-3.28, 3.28].map((x) => (
          <mesh key={x} position={[x, 0.09, -7 + i * 2.1]}>
            <boxGeometry args={[0.16, 0.18, 1.05]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#a8892f' : '#2e3236'} roughness={0.9} />
          </mesh>
        ))}
      </group>
    ))}
    {/* v18 bottom-band road detail, sab flat (camera wipe impossible):
        manhole covers, drain grates, stop lines, lane arrows,
        speed-breaker stripes. */}
    {Array.from({length: 8}, (_, i) => (
      <group key={`mh${i}`} position={[(i % 2 === 0 ? -1.55 : 1.55), 0.052,
        -4 + i * 7.3 + seeded(seed, i + 1300) * 1.6]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.34, 20]} />
          <meshStandardMaterial color="#33383e" roughness={0.6} metalness={0.5}
            envMapIntensity={0.7} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <ringGeometry args={[0.24, 0.30, 20]} />
          <meshStandardMaterial color="#4a5158" roughness={0.55} metalness={0.5} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <circleGeometry args={[0.07, 12]} />
          <meshStandardMaterial color="#4a5158" roughness={0.55} metalness={0.5} />
        </mesh>
      </group>
    ))}
    {Array.from({length: 10}, (_, i) => (
      <group key={`dr${i}`}>
        {[-2.82, 2.82].map((x) => (
          <group key={x} position={[x, 0.052, -6 + i * 5.6]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.42, 0.85]} />
              <meshStandardMaterial color="#262b30" roughness={0.7} metalness={0.4} />
            </mesh>
            {[-0.28, -0.14, 0, 0.14, 0.28].map((dz) => (
              <mesh key={dz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, dz]}>
                <planeGeometry args={[0.36, 0.045]} />
                <meshStandardMaterial color="#565e66" roughness={0.5} metalness={0.6} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    ))}
    {/* Stop lines crosswalk se pehle + lane arrows (+Z direction). */}
    {[-5.6, 1.4, 8.4, 15.4, 22.4, 29.4, 36.4].map((z, zi) => (
      <mesh key={`st${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.052, z]}>
        <planeGeometry args={[5.2, 0.26]} />
        <meshStandardMaterial color="#a89f8a" map={worn[zi % 3]}
          roughness={0.95} transparent opacity={0.92} depthWrite={false} />
      </mesh>
    ))}
    {[-1.6, 1.6].map((x) => [2.2, 16.2, 30.2, 44.2].map((z) => (
      <group key={`ar${x}${z}`} position={[x, 0.052, z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.55]}>
          <planeGeometry args={[0.30, 1.5]} />
          <meshStandardMaterial color="#b3ab96" map={worn[1]} roughness={0.9}
            transparent opacity={0.92} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, Math.PI]} position={[0, 0, 0.55]}>
          <circleGeometry args={[0.52, 3]} />
          <meshStandardMaterial color="#b3ab96" map={worn[2]} roughness={0.9}
            transparent opacity={0.92} depthWrite={false} />
        </mesh>
      </group>
    )))}
    {/* v18 sidewalk foreground: tactile paving strip + slab joints +
        curb drain channel — side shot bottom pavement plain na rahe. */}
    {[-1, 1].map((s) => (
      <group key={`sw${s}`}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[s * 5.65, -0.004, 14]}>
          <planeGeometry args={[0.42, 64]} />
          <meshStandardMaterial color="#b89a4a" roughness={0.9} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[s * 4.95, -0.006, 14]}>
          <planeGeometry args={[0.30, 64]} />
          <meshStandardMaterial color="#3c4147" roughness={0.8} />
        </mesh>
        {Array.from({length: 20}, (_, i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}
            position={[s * 7.6, -0.008, -8 + i * 3.2]}>
            <planeGeometry args={[5.2, 0.07]} />
            <meshStandardMaterial color="#454a51" roughness={0.9} />
          </mesh>
        ))}
        {Array.from({length: 44}, (_, i) => (
          <mesh key={`td${i}`} position={[s * (5.52 + (i % 2) * 0.26), 0.002,
            -8 + Math.floor(i / 2) * 3.0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.02, 8]} />
            <meshStandardMaterial color="#8f7434" roughness={0.9} />
          </mesh>
        ))}
      </group>
    ))}
    {/* Speed-breaker painted stripes (flat, car ke neeche se guzre). */}
    {[10.6, 24.6, 38.6].map((z) => (
      <group key={`sb${z}`}>
        {[-2.4, -1.2, 0, 1.2, 2.4].map((x, i) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.054, z]}>
            <planeGeometry args={[1.05, 0.38]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#a8892f' : '#2e3236'}
              roughness={0.9} />
          </mesh>
        ))}
      </group>
    ))}
    {/* v19 bottom band gehra (side/rear shot ~25% plain dark tha):
        geeli sadak par lamp/signal ke lambe reflection streak, asphalt
        patch, crack line, edge reflector, gire patte — sab flat. */}
    {Array.from({length: 70}, (_, i) => {
      const x = (seeded(seed, i + 1400) - 0.5) * 5.8;
      const z = -8 + seeded(seed, i + 1410) * 54;
      const len = 1.2 + seeded(seed, i + 1420) * 2.4;
      return (
        <mesh key={`wr${i}`} rotation={[-Math.PI / 2, 0,
          (seeded(seed, i + 1430) - 0.5) * 0.1]}
          position={[x, 0.058, z]}>
          <planeGeometry args={[0.45 + seeded(seed, i + 1440) * 0.55, len]} />
          <meshBasicMaterial transparent depthWrite={false} map={softDotTexture()}
            color={['#ffb46b', '#ffd9a0', '#ff8a70', '#9fd0dc'][i % 4]}
            opacity={0.08 + seeded(seed, i + 1450) * 0.08} />
        </mesh>
      );
    })}
    {Array.from({length: 72}, (_, i) => { // v25 lamp reflection ghane
      const onRoad = i % 3 !== 0;
      const x = onRoad ? (seeded(seed, i + 1500) - 0.5) * 5.6
        : (seeded(seed, i + 1500) < 0.5 ? -1 : 1) * (4.6 + seeded(seed, i + 1510) * 3.4);
      const z = -8 + seeded(seed, i + 1520) * 54;
      return (
        <mesh key={`ap${i}`} rotation={[-Math.PI / 2, 0,
          (seeded(seed, i + 1530) - 0.5) * 0.5]}
          position={[x, onRoad ? 0.049 : 0.145, z]}>
          <planeGeometry args={[0.9 + seeded(seed, i + 1540) * 1.3,
            0.7 + seeded(seed, i + 1550) * 1.1]} />
          <meshBasicMaterial transparent depthWrite={false} map={softDotTexture()} opacity={0.24}
            color={['#343a40', '#4c535a', '#5d564c'][i % 3]} />
        </mesh>
      );
    })}
    {Array.from({length: 60}, (_, i) => {
      const x = (seeded(seed, i + 1600) - 0.5) * 6.0;
      const z = -8 + seeded(seed, i + 1610) * 54;
      return (
        <mesh key={`ck${i}`} rotation={[-Math.PI / 2, 0,
          seeded(seed, i + 1620) * 3]}
          position={[x, 0.056, z]}>
          <planeGeometry args={[0.025, 0.5 + seeded(seed, i + 1630) * 0.9]} />
          <meshBasicMaterial color="#1c1f22" transparent opacity={0.5}
            depthWrite={false} />
        </mesh>
      );
    })}
    {Array.from({length: 40}, (_, i) => (
      <group key={`rf${i}`}>
        {[-3.02, 3.02].map((x) => (
          <mesh key={x} position={[x, 0.075, -7 + i * 1.35]}>
            <boxGeometry args={[0.09, 0.05, 0.09]} />
            <meshStandardMaterial color="#e8e4da" emissive="#ffb46b"
              emissiveIntensity={0.9} roughness={0.4} />
          </mesh>
        ))}
      </group>
    ))}
    {Array.from({length: 120}, (_, i) => {
      const onRoad = i % 2 === 0;
      const x = onRoad ? (seeded(seed, i + 1700) - 0.5) * 6.2
        : (seeded(seed, i + 1700) < 0.5 ? -1 : 1) * (3.9 + seeded(seed, i + 1710) * 4.2);
      const z = -8 + seeded(seed, i + 1720) * 54;
      return (
        <mesh key={`lf${i}`} rotation={[-Math.PI / 2, 0,
          seeded(seed, i + 1730) * 3]}
          position={[x, onRoad ? 0.057 : 0.152, z]}>
          <planeGeometry args={[0.09, 0.13]} />
          <meshStandardMaterial roughness={0.95} side={THREE.DoubleSide}
            color={['#a8642e', '#8a5a34', '#c98a3a', '#7d6a3a'][i % 4]} />
        </mesh>
      );
    })}
    {/* v20 side-shot bottom band (sabse plain tha): camera-side pavement
        x 4.4-9.6 par slab tint patch, dukaan light-spill streak, geele
        puddle reflection, bollard + planter depth — sab neeche, wipe nahi. */}
    {[-1, 1].map((sd) => (
      <group key={`fg${sd}`}>
        {Array.from({length: 16}, (_, i) => (
          // v21 slab patch chhota/halka/thanda: orange rectangle na padhe.
          <mesh key={`sl${i}`} rotation={[-Math.PI / 2, 0,
              (seeded(seed, i + 1950) - 0.5) * 0.22]}
            position={[sd * (5.6 + (i % 2) * 2.6), 0.001, -8 + Math.floor(i / 2) * 7.4]}>
            <planeGeometry args={[1.9, 2.7]} />
            {/* v22 soft alpha kinara: geometric rectangle na padhe */}
            <meshBasicMaterial transparent depthWrite={false} map={softDotTexture()} opacity={0.10}
              color={['#8b939e', '#767e88', '#7d8288', '#666e78'][i % 4]} />
          </mesh>
        ))}
        {/* v21 pavement natural detail: manhole cover + drain grate +
            curb paint segment — sab flat, bottom band jeevant. */}
        {Array.from({length: 8}, (_, i) => (
          <group key={`mh${i}`} position={[sd * (6.1 + (i % 2) * 1.9), 0.003,
            -5 + i * 7.3]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.34, 22]} />
              <meshStandardMaterial color="#454b52" roughness={0.75} metalness={0.35} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
              <ringGeometry args={[0.24, 0.29, 22]} />
              <meshStandardMaterial color="#5d646c" roughness={0.7} metalness={0.35} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, i * 0.7]} position={[0, 0.003, 0]}>
              <planeGeometry args={[0.44, 0.045]} />
              <meshStandardMaterial color="#33383e" roughness={0.8} />
            </mesh>
          </group>
        ))}
        {Array.from({length: 14}, (_, i) => (
          <group key={`dg${i}`} position={[sd * 4.42, 0.002, -7 + i * 4.1]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.34, 0.62]} />
              <meshStandardMaterial color="#2e3338" roughness={0.85} />
            </mesh>
            {[-0.2, -0.07, 0.07, 0.2].map((dz) => (
              <mesh key={dz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, dz]}>
                <planeGeometry args={[0.28, 0.035]} />
                <meshStandardMaterial color="#596068" roughness={0.7} metalness={0.3} />
              </mesh>
            ))}
          </group>
        ))}
        {Array.from({length: 27}, (_, i) => (
          <mesh key={`cp${i}`} rotation={[-Math.PI / 2, 0, 0]}
            position={[sd * 3.86, 0.13, -8 + i * 2.05]}>
            <planeGeometry args={[0.30, 1.0]} />
            <meshStandardMaterial roughness={0.9}
              color={i % 2 === 0 ? '#c9a227' : '#2e3236'} />
          </mesh>
        ))}
        {Array.from({length: 22}, (_, i) => (
          <mesh key={`sp${i}`} rotation={[-Math.PI / 2, 0,
              (seeded(seed, i + 1800) - 0.5) * 0.35]}
            position={[sd * (4.9 + seeded(seed, i + 1810) * 4.4), 0.006,
              -8 + seeded(seed, i + 1820) * 54]}>
            <planeGeometry args={[0.7 + seeded(seed, i + 1830) * 1.0,
              1.8 + seeded(seed, i + 1840) * 2.6]} />
            <meshBasicMaterial transparent depthWrite={false} map={softDotTexture()}
              color={['#ffb46b', '#ffd9a0', '#ff9a70'][i % 3]}
              opacity={0.05 + seeded(seed, i + 1850) * 0.045} />
          </mesh>
        ))}
        {Array.from({length: 12}, (_, i) => (
          <mesh key={`pd${i}`} rotation={[-Math.PI / 2, 0, seeded(seed, i + 1900) * 3]}
            position={[sd * (5.0 + seeded(seed, i + 1910) * 4.2), 0.004,
              -6 + seeded(seed, i + 1920) * 50]}
            scale={[0.7 + seeded(seed, i + 1930) * 0.9, 0.32, 1]}>
            <circleGeometry args={[1, 20]} />
            <meshPhysicalMaterial color="#8fb6c8" roughness={0.15} metalness={0}
              clearcoat={0.7} envMapIntensity={1.1} transparent opacity={0.42} />
          </mesh>
        ))}
        {Array.from({length: 15}, (_, i) => (
          <group key={`bo${i}`} position={[sd * 4.45, 0, -6 + i * 4.2]}> {/* v24 curb paas+chhota: side foreground bada na aaye */}
            <mesh castShadow position={[0, 0.20, 0]}>
              <cylinderGeometry args={[0.058, 0.070, 0.40, 10]} />
              <meshStandardMaterial color="#3c4249" roughness={0.6} metalness={0.4} />
            </mesh>
            <mesh position={[0, 0.33, 0]}>
              <cylinderGeometry args={[0.064, 0.064, 0.07, 10]} />
              <meshStandardMaterial color="#e8e4da" emissive="#ffb46b"
                emissiveIntensity={0.7} roughness={0.4} />
            </mesh>
          </group>
        ))}
        {Array.from({length: 10}, (_, i) => (
          // v21 planter chhota + kinaare + rim/soil/groove: brown block
          // na padhe, asli gamla lage.
          <group key={`pl${i}`} position={[sd * 6.75, 0, -3 + i * 6.0]}>
            <mesh castShadow receiveShadow position={[0, 0.15, 0]}>
              <boxGeometry args={[0.48, 0.26, 0.98]} />
              <meshStandardMaterial color="#6e675f" roughness={0.95} />
            </mesh>
            <mesh castShadow position={[0, 0.30, 0]}>
              <boxGeometry args={[0.56, 0.05, 1.06]} />
              <meshStandardMaterial color="#7d766c" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.315, 0]}>
              <boxGeometry args={[0.44, 0.03, 0.92]} />
              <meshStandardMaterial color="#3d2f24" roughness={1} />
            </mesh>
            {[-0.32, 0, 0.32].map((dz) => (
              <mesh key={dz} position={[-sd * 0.245, 0.15, dz]}>
                <boxGeometry args={[0.012, 0.20, 0.035]} />
                <meshStandardMaterial color="#5d5044" roughness={0.95} />
              </mesh>
            ))}
            {[0, 1, 2, 3, 4].map((k) => (
              <mesh key={k} castShadow
                position={[(seeded(seed + i, k + 2600) - 0.5) * 0.26,
                  0.40 + (k % 2) * 0.07, (k - 2) * 0.21]}
                scale={[1, 0.7, 1]} rotation={[k * 0.8, k * 1.3, 0]}>
                <icosahedronGeometry args={[0.135 + (k % 3) * 0.02, 1]} />
                <meshStandardMaterial flatShading roughness={0.95}
                  color={['#3f6b3a', '#4d7a42', '#35603a', '#5a8448', '#47743e'][k]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    ))}
  </>);
};

// v13 foreground interest in the bottom snow band: small snow-dusted
// pine saplings near the road (below camera height, no corridor wipe).
const SnowSaplings: React.FC<{seed: number}> = ({seed}) => {
  const geos = useMemo(() => [0, 1, 2].map((v) => pineLeafGeometry(v, true)), []);
  const barkGeo = useMemo(pineBarkGeometry, []);
  return <>{Array.from({length: 44}, (_, i) => {
    const sign = seeded(seed, i + 3) < 0.5 ? -1 : 1;
    // v14: two bands clear of the hook/payoff camera band x 4.8-6.2.
    const x = sign * (i % 2 === 0 ? 3.0 + seeded(seed, i) * 1.3
                                  : 6.9 + seeded(seed, i) * 1.8);
    const z = -8 + seeded(seed, i + 50) * 54;
    // v19: akela chhota sapling ajeeb lagta tha — scale bada + neeche
    // snow mound base; castShadow off (render time, itna chhota hai).
    const sc = 0.19 + seeded(seed, i + 90) * 0.11; // v39 sapling chhota (toy kam), corridor se aur door
    return (
      <group key={i} position={[x, heightAt(x, z, 1) - 0.10, z]} scale={sc}
        rotation={[0, seeded(seed, i + 130) * Math.PI * 2, 0]}>
        <mesh position={[0, 0.02, 0]} scale={[0.92, 0.15, 0.92]} receiveShadow>{/* v39 mound chapta, safed disc nahi */}
          <sphereGeometry args={[1, 12, 8]} />
          <meshStandardMaterial color="#dce9f4" roughness={0.92}
            envMapIntensity={0.4} />
        </mesh>
        <mesh geometry={geos[i % 3]} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.95} flatShading
            side={THREE.DoubleSide} envMapIntensity={0.45} />
        </mesh>
        <mesh geometry={barkGeo}>
          <meshStandardMaterial color="#463322" roughness={0.95} />
        </mesh>
        {/* v20 saathi sapling: akela ajeeb nahi, jhund lage. */}
        <mesh geometry={geos[(i + 1) % 3]} position={[1.5, -0.15, 0.9]}
          scale={0.62} rotation={[0, 1.3, 0]}>
          <meshStandardMaterial vertexColors roughness={0.95} flatShading
            side={THREE.DoubleSide} envMapIntensity={0.45} />
        </mesh>
      </group>
    );
  })}</>;
};

// v14 flat drift-shadow ellipses: bottom-snow interest at zero height,
// so no camera wipe is possible however close the lens passes.
const DriftShadows: React.FC<{seed: number}> = ({seed}) => (
  // v18 blue shadow drifts gehre + bade: foreground snow pale plain kam.
  <>{Array.from({length: 115}, (_, i) => { // v55 drift patch zyada, pale slab toote
    const sign = seeded(seed, i + 2000) < 0.5 ? -1 : 1;
    const x = sign * (2.6 + seeded(seed, i + 2010) * 5.8);
    const z = -8 + seeded(seed, i + 2020) * 54;
    const w = 0.45 + seeded(seed, i + 2030) * 0.95; // v21 disc patch chhota
    return (
      <mesh key={i} rotation={[-Math.PI / 2, 0, (seeded(seed, i + 2040) - 0.5) * 0.9]}
        position={[x, 0.012, z]} scale={[w * 0.85, w * 0.27, 1]}>
        <planeGeometry args={[2, 2]} />
        <meshBasicMaterial color="#41648e" transparent depthWrite={false}
          map={softDotTexture()}
          opacity={0.075 + seeded(seed, i + 2050) * 0.065} /> {/* v55 drift saaf dikhe, pale slab toote */}
      </mesh>
    );
  })}</>
);


// v15 ice patches: flat glossy reflection ellipses on the snow
// foreground (zero height, corridor wipe impossible).
const IcePatches: React.FC<{seed: number}> = ({seed}) => (
  <>{Array.from({length: 9}, (_, i) => { // v25 ice patch aur kam
    const sign = seeded(seed, i + 2100) < 0.5 ? -1 : 1;
    const x = sign * (2.6 + seeded(seed, i + 2110) * 6.0);
    const z = -8 + seeded(seed, i + 2120) * 54;
    const w = 0.28 + seeded(seed, i + 2130) * 0.6; // v21 ice disc chhota
    return (
      <mesh key={i} receiveShadow rotation={[-Math.PI / 2, 0, seeded(seed, i + 2140) * 3]}
        position={[x, 0.015, z]} scale={[w * 0.8, w * 0.19, 1]}>
        <planeGeometry args={[2, 2]} />
        <meshBasicMaterial color="#557fa8" transparent depthWrite={false}
          map={softDotTexture()} opacity={0.035} /> {/* v49 ice patch padhe */}
      </mesh>
    );
  })}</>
);

// v15 snow sparkle: tiny emissive glints flat on the snow.
const SnowSparkle: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>{Array.from({length: 130}, (_, i) => {
    const sign = seeded(seed, i + 2200) < 0.5 ? -1 : 1;
    const x = sign * (2.4 + seeded(seed, i + 2210) * 7.0);
    const z = -8 + seeded(seed, i + 2220) * 54;
    const tw = 0.5 + 0.5 * Math.sin(t * 4 + i * 2.7);
    return (
      <sprite key={i} position={[x, 0.05, z]} scale={[0.045 + tw * 0.04, 0.045 + tw * 0.04, 1]}>
        <spriteMaterial map={softDotTexture()} color="#ffffff" transparent
          opacity={0.18 + tw * 0.38} depthWrite={false} />
      </sprite>
    );
  })}</>
);

// v15 low snow banks along road edges: foreground leading lines,
// top ~0.28 m so low cameras see over them.
const SnowBanks: React.FC<{seed: number}> = ({seed}) => (
  <>{[-1, 1].map((side) => (
    <group key={side}>
      {Array.from({length: 26}, (_, i) => {
        const z = -8 + i * 2.15 + seeded(seed + side, i + 2300) * 0.8;
        const sc = 0.30 + seeded(seed + side, i + 2310) * 0.16;
        return (
          <mesh key={i} receiveShadow
            position={[side * (3.45 + seeded(seed + side, i + 2320) * 0.25), -sc * 0.80, z]} // v25 dhansa
            scale={[sc, sc * 0.36, sc * 2.6]}> // v25 chapta
            <sphereGeometry args={[1, 12, 9]} />
            {/* v49 bank tone 3-range: ek-rang pale patti nahi */}
            <meshStandardMaterial
              color={['#8aa6c2', '#a8bfd6', '#7d9cb8'][i % 3]}
              roughness={0.92} envMapIntensity={0.4} />
          </mesh>
        );
      })}
    </group>
  ))}</>
);

// v15 ground fog banks: soft low sprites (river dhundh / mountain
// dawn mist), kept off the subject centre, slow drift.
const FogBanks: React.FC<{seed: number; t: number; tint: string; y?: number;
  opacityScale?: number; count?: number}> =
({seed, t, tint, y = 0.55, opacityScale = 1, count = 14}) => (
  <>{Array.from({length: count}, (_, i) => {
    const sign = i % 2 === 0 ? -1 : 1;
    const x = sign * (4.5 + seeded(seed, i + 2400) * 7);
    const z = -10 + ((seeded(seed, i + 2410) * 56 + t * 0.45) % 56);
    const w = 7 + seeded(seed, i + 2420) * 7;
    return (
      <sprite key={i} position={[x, y + seeded(seed, i + 2430) * 0.5, z]}
        scale={[w, w * 0.16, 1]}>
        <spriteMaterial map={softDotTexture()} color={tint} transparent
          opacity={(0.07 + seeded(seed, i + 2440) * 0.06) * opacityScale}
          depthWrite={false} />
      </sprite>
    );
  })}</>
);

// v19 marigold petals: flat circle disc (sikka) hata ke cupped petal —
// flattened sphere, lambai chaudi se zyada, halka tilt, beech me gehra
// centre dot; shading se 3D padhta hai, disc nahi lagta.
const Petals: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>{Array.from({length: 125}, (_, i) => {
    const x = (seeded(seed, i + 2500) - 0.5) * 8.2;
    const z = i % 5 < 3
      ? -3 + ((seeded(seed, i + 2510) * 24 + t * 0.5) % 24)
      : -8 + ((seeded(seed, i + 2510) * 52 + t * 0.5) % 52);
    const w = 0.042 + seeded(seed, i + 2530) * 0.03;
    const bob = Math.sin(t * 1.6 + i * 1.7) * 0.006;
    return (
      <group key={i} position={[x, 0.212 + bob, z]}
        rotation={[(seeded(seed, i + 2540) - 0.5) * 0.35,
          seeded(seed, i + 2520) * 3,
          (seeded(seed, i + 2550) - 0.5) * 0.35]}>
        {/* v20 genda cluster: 3 chhoti teardrop pankhudi + gehra centre
            — ek bada sikka-disc nahi, phool padhe. */}
        {[0, 1, 2].map((k) => (
          <mesh key={k} position={[Math.cos(k * 2.1 + i) * w * 0.55, k * w * 0.08,
              Math.sin(k * 2.1 + i) * w * 0.55]}
            rotation={[0.25, -k * 2.1 - i, 0.15]}
            scale={[w * 0.62, w * 0.20, w * 1.25]}>
            <sphereGeometry args={[1, 9, 6]} />
            <meshStandardMaterial roughness={0.8} emissive="#5a2c08"
              emissiveIntensity={0.25}
              color={['#e8862a', '#f2c14e', '#d96f26', '#e8a13a'][(i + k) % 4]} />
          </mesh>
        ))}
        <mesh position={[0, w * 0.22, 0]} scale={[w * 0.4, w * 0.24, w * 0.4]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshStandardMaterial color="#8a4a12" roughness={0.9} />
        </mesh>
      </group>
    );
  })}</>
);

const MOUNTAIN_PALETTE = {low: '#dbe7f4', rock: '#5c7189', high: '#e9f1fa'}; // v55 low gehra: foreground pale slab kam
const RIVER_PALETTE = {low: '#8a7f63', rock: '#6d6455', high: '#7d8a7a'};

const Mountain: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>
    <HdriGate intensity={LIGHTING.golden.envIntensity} />
    <Terrain palette={MOUNTAIN_PALETTE} snowPbr />
    <Ridge z={62} baseH={9} varH={11} color="#6d87a3" seed={3} />
    <Ridge z={88} baseH={15} varH={15} color="#93a9bd" seed={7} />
    {/* v18 tyre-track gehra: road band snow se alag padhe. */}
    <Road color="#7d9bb6" track="#35597e" berms snowPbr /> {/* v55 sadak band gehra, foreground slab kam */}
    {/* v13: tall pines out of the camera corridor (|x| <= 11) — hero pines
        at 6.4-7.9 caused the end-shot canopy wedge in v12.1. */}
    <GlbScatter asset="snow-pine" seed={seed} count={5} minX={12.6} spreadX={4}
      zMin={-4} zMax={40} sMin={3.0} sMax={4.2} yFactor={0.95}
      castShadow tintJitter />
    <HeroPines seed={seed + 15} count={9} minX={12.4} spreadX={2.4} snow
      barkColor="#463322" />
    <PineForest seed={seed + 40} count={300} minX={12.6} spreadX={24}
      zMin={-12} zMax={58} sMin={3.5} sMax={7.0} snow barkColor="#463322" />
    <ShrubBand seed={seed + 55} count={170} minX={11.9} spreadX={2.8} snow />
    {/* v18 exposed foreground rocks zyada + gehre (pale snow break). */}
    <Rocks seed={seed + 80} count={155} minX={2.9} spreadX={10} color="#8ba3ba" sMax={0.42} />
    <DryGrass seed={seed + 95} count={650} minX={2.9} spreadX={2.6}
      palette={['#8a7f68', '#7d7460', '#968a72', '#a39a86']} />
    <SnowSaplings seed={seed + 97} />
    <Cabin position={[-13.5, heightAt(-13.5, 18, 1) - 0.1, 18]} rotationY={0.5} scale={1.6} />
    <Cabin position={[14, heightAt(14, 28, 1) - 0.1, 28]} rotationY={-0.6} scale={1.9} />
    <SnowMounds seed={seed} />
    <DriftShadows seed={seed} />
    <IcePatches seed={seed} />
    <SnowSparkle seed={seed} t={t} />
    <SnowBanks seed={seed} />
    <FogBanks seed={seed + 31} t={t} tint="#f2e2cc" y={0.7} />
    <Clouds seed={seed} t={t} tint="#f4e4d2" />
    <Birds seed={seed} t={t} />
  </>
);

const River: React.FC<{seed: number; t: number; lead: [number, number, number]}> =
({seed, t, lead}) => {
  const waterMap = useMemo(() => waterTexture(), []);
  const waterSurf = useMemo(() => waterPbr(), []); // v48
  const bankMap = useMemo(() => noiseTexture([3, 40]), []);
  waterMap.offset.y = -((t * 0.035) % 1); // v37 movement halki tez
  waterMap.offset.x = Math.sin(t * 0.22) * 0.012; // v37 side drift
  // v48 normal/rough bhi map ke saath behein, warna leher sthir lagegi.
  waterSurf.normalMap.offset.copy(waterMap.offset);
  waterSurf.roughnessMap.offset.copy(waterMap.offset);
  return (
  <>
    <HdriGate intensity={LIGHTING.dawn.envIntensity} />
    <Terrain palette={RIVER_PALETTE} amp={0.38} />
    {/* v12: no mountain ridges / pine forest — Varanasi is a flat ghat
        city: sandstone buildings, temple shikharas, broadleaf trees. */}
    <GhatSkyline seed={seed} />
    <GhatParts seed={seed} />
    {/* v11: teal dawn water with sky reflection — v10 was a black band
        in tracking and a grey slab in front shots. */}
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.18, 14]}>
      <planeGeometry args={[10, 64]} />
      {/* v18: gehra teal, env/clearcoat kam — front shot sky-wash pale
          band kam, paani paani lage. */}
      <meshPhysicalMaterial color="#6d96a8" map={waterMap} roughness={1} metalness={0}
        normalMap={waterSurf.normalMap} normalScale={[1.35, 1.35]} // v55 leher normal tez, satah tooti padhe
        roughnessMap={waterSurf.roughnessMap}
        clearcoat={0.22} clearcoatRoughness={0.5} envMapIntensity={0.16} // v55 sky-wash pale band kam
        emissive="#0a2c40" emissiveIntensity={0.08} /> {/* v37 map x color double-dark tha, tint halka */}
    </mesh>
    {[-5.6, 5.6].map((x) => (
      <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.10, 14]}>
        <planeGeometry args={[1.8, 64]} />
        <meshStandardMaterial color="#b8a888" map={bankMap} roughness={0.97} envMapIntensity={0.25} />
      </mesh>
    ))}
    {/* Muddy waterline edge so bank/water boundary is not a hard ruler line. */}
    {[-4.95, 4.95].map((x) => (
      <mesh key={`mud${x}`} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.17, 14]}>
        <planeGeometry args={[0.42, 64]} />
        <meshStandardMaterial color="#5d5340" map={bankMap} roughness={0.9} envMapIntensity={0.3} />
      </mesh>
    ))}
    {/* Sun glitter streaks drifting downstream. */}
    {Array.from({length: 300}, (_, i) => {
      const z = -10 + ((i * 0.37 + t * 1.1) % 54);
      // v15 sun-glitter path: biased to centre band, dawn reflection.
      const x = (seeded(seed, i + 400) - 0.5) * (i % 3 === 0 ? 8.6 : 3.6);
      return (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.21, z]}>
          <planeGeometry args={[0.07 + seeded(seed, i) * 0.13, 0.026]} />
          <meshBasicMaterial color="#ffe2b0" transparent depthWrite={false}
            map={softDotTexture()}
            opacity={0.13 + 0.15 * (0.5 + 0.5 * Math.sin(t * 3 + i))} />
        </mesh>
      );
    })}
    {/* v18 boat ke neeche dark reflection streak: hull paani se juda
        na lage, front shot me gehra anchor. */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[lead[0], 0.198, lead[2] - 1.1]}
      scale={[1.5, 4.2, 1]}>
      <planeGeometry args={[2, 2]} />
      <meshBasicMaterial color="#0a2e3c" transparent depthWrite={false}
        map={softDotTexture()} opacity={0.34} />
    </mesh>
    {/* Wake: two fading foam strips behind the boat. */}
    <group position={[lead[0], 0.205, lead[2] - 1.9]}>
      {[-1, 1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, s * 0.21]} position={[s * 0.8, 0, -1.9]}>
          <planeGeometry args={[0.35, 4.2]} />
          <meshBasicMaterial color="#e8f2f2" transparent opacity={0.11}
            map={softDotTexture()} depthWrite={false} />
        </mesh>
      ))}
    </group>
    {/* Bow/side foam hugging the hull so water contact reads in close shots. */}
    <group position={[lead[0], 0.21, lead[2] + 0.4]}>
      {[-1, 1].map((sd) => (
        <mesh key={sd} rotation={[-Math.PI / 2, 0, sd * 0.06]} position={[sd * 0.95, 0, 0]}>
          <planeGeometry args={[0.42, 4.0]} />
          <meshBasicMaterial color="#eef6f4" transparent depthWrite={false}
            map={softDotTexture()}
            opacity={0.10 + 0.04 * Math.sin(t * 3.2 + sd)} />
        </mesh>
      ))}
    </group>
    {/* v19 ripple: poora perfect ring graphic lagta tha — ab toote
        hue arc (2 hisse), patli line, halki opacity. */}
    {Array.from({length: 30}, (_, i) => {
      const phase = (seeded(seed, i + 600) + t * 0.14) % 1;
      const x = (seeded(seed, i + 610) - 0.5) * 8.4;
      const z = -8 + seeded(seed, i + 620) * 52;
      const r = 0.15 + phase * 0.55;
      const a0 = seeded(seed, i + 630) * Math.PI * 2;
      return (
        <group key={`rp${i}`} position={[x, 0.205, z]} scale={[r, 1, r * 0.55]}>
          {[0, 1].map((k) => (
            <mesh key={k} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.965, 1, 26, 1,
                a0 + k * (Math.PI + 0.9), 1.35 - k * 0.45]} />
              <meshBasicMaterial color="#dff2f2" transparent depthWrite={false}
                opacity={(1 - phase) * 0.08} side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>
      );
    })}
    {/* v19 paani bottom texture: lambe gehre/halke current streak
        band taaki neeche ka paani ek-rang dark plain na rahe. */}
    {Array.from({length: 135}, (_, i) => { // v25 current streak ghane
      const x = (seeded(seed, i + 700) - 0.5) * 8.6;
      const z = -8 + ((seeded(seed, i + 710) * 54 + t * 0.35) % 54);
      const len = 0.5 + seeded(seed, i + 720) * 0.9; // v35 chhota, smear nahi
      return (
        <mesh key={`cs${i}`} rotation={[-Math.PI / 2, 0,
          (seeded(seed, i + 730) - 0.5) * 0.16]}
          position={[x, 0.202, z]}>
          <planeGeometry args={[0.22 + seeded(seed, i + 740) * 0.30, len]} />
          <meshBasicMaterial transparent depthWrite={false} map={softDotTexture()}
            color={i % 3 === 0 ? '#9fd0dc' : '#0e4258'}
            opacity={i % 3 === 0 ? 0.09 : 0.12} /> {/* v37 variation halka upar, graphic nahi */}
        </mesh>
      );
    })}
    {/* v21 front bottom paani: ghat lamp ke garam reflection column +
        foam fleck — neeche ka paani ek-rang plain na rahe. */}
    {Array.from({length: 46}, (_, i) => {
      const x = (seeded(seed, i + 2700) - 0.5) * 8.4;
      const z = -8 + ((seeded(seed, i + 2710) * 54 + t * 0.3) % 54);
      return (
        <mesh key={`lr${i}`} rotation={[-Math.PI / 2, 0,
            (seeded(seed, i + 2720) - 0.5) * 0.1]}
          position={[x, 0.204, z]}>
          <planeGeometry args={[0.15 + seeded(seed, i + 2730) * 0.14,
            0.8 + seeded(seed, i + 2740) * 1.2]} />
          <meshBasicMaterial transparent depthWrite={false} map={softDotTexture()}
            color={i % 3 === 0 ? '#ffd9a0' : '#ffb46b'}
            opacity={0.10 + seeded(seed, i + 2750) * 0.06} /> {/* v35 column patla/halka */}
        </mesh>
      );
    })}
    {Array.from({length: 115}, (_, i) => { // v25 foam fleck ghane
      const x = (seeded(seed, i + 2800) - 0.5) * 8.8;
      const z = -8 + ((seeded(seed, i + 2810) * 54 + t * 0.55) % 54);
      return (
        <mesh key={`ff${i}`} rotation={[-Math.PI / 2, 0,
            (seeded(seed, i + 2820) - 0.5) * 0.5]}
          position={[x, 0.206, z]}>
          <planeGeometry args={[0.30 + seeded(seed, i + 2830) * 0.4, 0.14]} />
          <meshBasicMaterial color="#eef6f4" transparent depthWrite={false}
            map={softDotTexture()}
            opacity={0.07 + seeded(seed, i + 2840) * 0.09} /> {/* v30 foam fleck halka */}
        </mesh>
      );
    })}
    {/* v32 kinare ki chamak: ghat ki roshni paani ke kinare par
        toote hue garam segment me jhalke, seedhi line nahi. */}
    {[-4.68, 4.68].map((x) => Array.from({length: 26}, (_, i) => (
      <mesh key={`eg${x}-${i}`} rotation={[-Math.PI / 2, 0, 0]}
        position={[x + (seeded(seed, i + 2900) - 0.5) * 0.22, 0.207,
          -9 + i * 2.1 + seeded(seed, i + 2910) * 0.9]}>
        <planeGeometry args={[0.24, 1.2 + seeded(seed, i + 2920) * 0.9]} />
        <meshBasicMaterial color="#ffd9a0" transparent depthWrite={false}
          map={softDotTexture()}
          opacity={0.10 + 0.07 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7))} />
      </mesh>
    )))}
    <BroadleafTrees seed={seed + 9} />
    <ShrubBand seed={seed + 59} count={90} minX={10.1} spreadX={1.8} amp={0} yBase={1.76} />
    <MooredBoats seed={seed} />
    <GhatSteps seed={seed} />
    <BankForeground seed={seed} />
    <Diyas seed={seed} t={t} />
    <Petals seed={seed} t={t} />
    <FogBanks seed={seed + 47} t={t} tint="#f7e8d4" y={0.5} />
    <ReedsAndPads seed={seed} t={t} />
    <GrassTufts seed={seed} />
    <Clouds seed={seed + 5} t={t} tint="#f7e8d4" />
    <Birds seed={seed + 5} t={t} />
  </>
  );
};

// v11 Delhi mid-rise blocks with procedural facade (diffuse + emissive
// lit windows). v10 GLB apartments read as murky slabs with dark windows
// at dusk; a lit-window facade is what makes a dusk city frame alive.
// GLB towers stay behind as far skyline.
// v47 building flat window-grid: bay chaudaai + floor unchai har
// variant me alag (cumulative edges), ek sankra stair-core bay jisme
// sirf slit khidki — barabar grid ka rhythm toote. Texture aur 3D
// parts dono yahi grid padhte hain, alignment bana rahe.
const facadeGrid = (variant: number) => {
  const cols = [6, 5, 7, 6, 5, 8, 4][variant % 7];
  const rows = [14, 11, 16, 12, 10, 15, 9][variant % 7];
  const core = Math.floor(seeded(variant, 601) * cols);
  const colW = Array.from({length: cols}, (_, cx) =>
    cx === core ? 0.52 : 0.74 + seeded(variant * 19 + cx, 603) * 0.58);
  const rowW = Array.from({length: rows}, (_, ry) =>
    0.80 + seeded(variant * 23 + ry, 607) * 0.44);
  const edges = (ws: number[]) => {
    const tot = ws.reduce((a, b) => a + b, 0); let acc = 0;
    return [0, ...ws.map((wv) => (acc += wv / tot))];
  };
  return {cols, rows, core, colEdges: edges(colW), rowEdges: edges(rowW)};
};
const facadeTextures = (variant: number) => {
  const w = 512, h = 1024; // v27 POT + bada: khidki kinare sharp
  const diffuse = document.createElement('canvas'); diffuse.width = w; diffuse.height = h;
  const emissive = document.createElement('canvas'); emissive.width = w; emissive.height = h;
  // v28 height+rough canvas diffuse ke saath: khidki recess, pier raised,
  // glass rough 0.15 vs deewar 0.88 — ek material me glass chamkega.
  const heightC = document.createElement('canvas'); heightC.width = w; heightC.height = h;
  const roughC = document.createElement('canvas'); roughC.width = w; roughC.height = h;
  const d = diffuse.getContext('2d')!, e = emissive.getContext('2d')!;
  const hg = heightC.getContext('2d')!, rg = roughC.getContext('2d')!;
  const bases = ['#6d7a90', '#5f7086', '#68727e', '#66788c', '#5e6a76']; // v32 garam brown gaya, thanda slate
  d.fillStyle = bases[variant % 5]; d.fillRect(0, 0, w, h);
  hg.fillStyle = '#aaaaaa'; hg.fillRect(0, 0, w, h);
  rg.fillStyle = '#e0e0e0'; rg.fillRect(0, 0, w, h);
  const grid = facadeGrid(variant);
  const {cols, rows, core, colEdges, rowEdges} = grid;
  // v47 floor band asal rowEdges par (barabar 18 band gaya).
  for (let ry = 0; ry < rows; ry++) {
    const top = rowEdges[ry] * h, bandH = (rowEdges[ry + 1] - rowEdges[ry]) * h;
    d.fillStyle = seeded(variant, ry + 501) < 0.5
      ? 'rgba(52,64,80,0.17)' : 'rgba(214,220,228,0.11)'; // v56 floor band farak tez: ek flat deewar kam
    d.fillRect(0, top, w, bandH);
    d.fillStyle = 'rgba(40,44,52,0.16)'; d.fillRect(0, top, w, 3);
    hg.fillStyle = 'rgba(70,70,70,0.8)'; hg.fillRect(0, top, w, 4);
    const fg = d.createLinearGradient(0, top + 3, 0, top + 16);
    fg.addColorStop(0, 'rgba(24,28,36,0.22)'); fg.addColorStop(1, 'rgba(24,28,36,0)');
    d.fillStyle = fg; d.fillRect(0, top + 3, w, 13);
  }
  e.fillStyle = '#000000'; e.fillRect(0, 0, w, h);
  blotches(d, w, variant * 37 + 5, ['rgba(70,64,58,0.24)', 'rgba(255,255,255,0.13)'], 80); // v58 tone breakup zyada // v56 deewar gandagi/tone breakup zyada
  blotches(hg, w, variant * 37 + 5, ['rgba(120,120,120,0.25)', 'rgba(210,210,210,0.2)'], 40);
  blotches(rg, w, variant * 41 + 9, ['rgba(245,245,245,0.4)', 'rgba(190,190,190,0.35)'], 40);
  const litRatio = [0.34, 0.22, 0.42, 0.28, 0.18, 0.38, 0.25][variant % 7];
  // v47 pier asal bay edges par; core bay ke dono kinare gehre.
  for (let cx = 0; cx <= cols; cx++) {
    // v54 pier rekha halki: kaali grid/cage ki jagah deewar ka hissa padhe.
    d.fillStyle = (cx === core || cx === core + 1)
      ? 'rgba(28,32,40,0.34)' : 'rgba(34,38,46,0.20)';
    const px = colEdges[cx] * w - 3 - seeded(variant, cx + 61) * 4;
    const pw = 6 + seeded(variant, cx + 62) * 8;
    d.fillRect(px, 0, pw, h);
    // v49 pier ke ek kinare roshni rekha: utha hua hissa padhe,
    // facade ek flat slab na lage.
    d.fillStyle = 'rgba(226,232,240,0.16)'; d.fillRect(px + pw, 0, 2.5, h); // v54
    hg.fillStyle = 'rgba(225,225,225,0.9)'; hg.fillRect(px, 0, pw, h); // pier raised
    rg.fillStyle = 'rgba(200,200,200,0.8)'; rg.fillRect(px, 0, pw, h);
  }
  // v58 bay tone strip: kuch bay poori unchai me gehre/halke —
  // ek flat deewar par barabar grid ka rhythm toote.
  for (let cx = 0; cx < cols; cx++) {
    const bt = seeded(variant * 43 + cx, 881);
    if (bt < 0.38) continue;
    d.fillStyle = bt < 0.69 ? 'rgba(30,38,50,0.15)' : 'rgba(220,228,238,0.10)';
    d.fillRect(colEdges[cx] * w, 0, (colEdges[cx + 1] - colEdges[cx]) * w, h);
  }
  for (let cx = 0; cx < cols; cx++) {
    for (let ry = 0; ry < rows; ry++) {
      // v26 kuch floor band khaali (deewar band): ek-jaisi grid toote.
      if (seeded(variant * 17 + 3, ry * 7 + 77) < 0.17) continue; // v58 band floor zyada
      // v25 har khidki alag: size/offset jitter, kuch band (deewar),
      // kuch aadha parda, lit rang 3 tone — repetition kam.
      const jr = seeded(variant * 131 + cx * 17, ry * 11 + 31);
      if (jr < 0.07) continue; // band khidki: deewar hi dikhe
      const bayX = colEdges[cx] * w;
      const bayW = (colEdges[cx + 1] - colEdges[cx]) * w;
      const rowY = rowEdges[ry] * h;
      const rowH = (rowEdges[ry + 1] - rowEdges[ry]) * h;
      const isCore = cx === core;
      const ww = isCore ? bayW * 0.30
        : Math.max(11, (bayW - 24) * (0.52 + jr * 0.62)); // v58 khidki chaudaai variance zyada
      const hh = Math.max(14, (rowH - 16)
        * (0.68 + seeded(cx + variant, ry * 3 + 41) * 0.48));
      const x = bayX + (bayW - ww) / 2 + (isCore ? 0 : (jr - 0.5) * 11);
      const y = rowY + 8 + (rowH - 16 - hh) / 2;
      // v47 lit cluster: padosi khidkiyan saath jalein/band hon,
      // random checkerboard grid kam padhe. Core slit kabhi-kabhi.
      const cluster = seeded(variant * 31 + (cx >> 1) * 7, (ry >> 1) * 13 + 5);
      const litK = cluster > 0.72 ? 1.7 : cluster < 0.25 ? 0.35 : 1;
      const lit = isCore
        ? seeded(variant * 101 + cx * 13, ry * 7 + 3) < 0.10
        : seeded(variant * 101 + cx * 13, ry * 7 + 3) < litRatio * litK;
      // v56 khidki recess frame: gehra kinara + upar saaya, khidki
      // deewar par chipki patti nahi, andar dhansi padhe.
      d.fillStyle = 'rgba(18,22,30,0.55)'; d.fillRect(x - 4, y - 4, ww + 8, hh + 8);
      d.fillStyle = lit ? '#c8a06a' : (jr < 0.4 ? '#2b3542' : '#3d4a5a');
      d.fillRect(x, y, ww, hh);
      if (!lit) { // band khidki par halki glass dhalaan, flat dabba nahi
        const gg = d.createLinearGradient(x, y, x + ww, y + hh);
        gg.addColorStop(0, 'rgba(190,210,230,0.20)');
        gg.addColorStop(0.45, 'rgba(190,210,230,0)');
        gg.addColorStop(1, 'rgba(10,14,20,0.22)');
        d.fillStyle = gg; d.fillRect(x, y, ww, hh);
      }
      hg.fillStyle = '#383838'; hg.fillRect(x, y, ww, hh); // khidki recess
      hg.fillStyle = '#d8d8d8'; hg.fillRect(x - 3, y - 3, ww + 6, 4); // lintel
      rg.fillStyle = lit ? '#3d3d3d' : '#262626'; rg.fillRect(x, y, ww, hh); // glass
      // Baked AO: sill ke neeche soft shadow + halki rain streak.
      const sg = d.createLinearGradient(0, y + hh, 0, y + hh + 26);
      sg.addColorStop(0, 'rgba(22,26,34,0.34)'); sg.addColorStop(1, 'rgba(22,26,34,0)');
      d.fillStyle = sg; d.fillRect(x - 2, y + hh, ww + 4, 26);
      if (seeded(variant + cx * 3, ry * 5 + 13) < 0.4) {
        const sx = x + seeded(cx, ry + 71) * ww;
        const rgd = d.createLinearGradient(0, y + hh, 0, y + hh + 90);
        rgd.addColorStop(0, 'rgba(40,42,46,0.20)'); rgd.addColorStop(1, 'rgba(40,42,46,0)');
        d.fillStyle = rgd; d.fillRect(sx, y + hh, 4 + jr * 5, 90);
      }
      if (jr > 0.62) { // aadha parda
        d.fillStyle = 'rgba(210,200,180,0.5)';
        d.fillRect(x, y, ww * (0.35 + jr * 0.3), hh);
      }
      d.fillStyle = 'rgba(255,255,255,0.20)';
      d.fillRect(x, y, ww, 5);
      if (jr > 0.45) { // beech ki mullion line
        d.fillStyle = 'rgba(30,34,40,0.55)';
        d.fillRect(x + ww / 2 - 1.5, y, 3, hh);
      }
      if (lit) {
        // v41 lit khidki flat cream dabba nahi: tone me dim bhi, upar-
        // neeche gradient, blind slat, mullion andhera, parda kabhi
        // daayein bhi — har khidki alag padhe.
        const tone = seeded(cx, ry + variant);
        const inset = 5 + jr * 5;
        const iw = Math.max(4, ww - inset * 2), ih = Math.max(4, hh - 10);
        const lg = e.createLinearGradient(0, y + 5, 0, y + 5 + ih);
        if (tone < 0.30) { lg.addColorStop(0, '#8a5a30'); lg.addColorStop(1, '#c98a4e'); }
        else if (tone < 0.62) { lg.addColorStop(0, '#d99a58'); lg.addColorStop(1, '#ffb46b'); }
        else if (tone < 0.86) { lg.addColorStop(0, '#e8b878'); lg.addColorStop(1, '#ffd9a0'); }
        else { lg.addColorStop(0, '#f2d8a8'); lg.addColorStop(1, '#fff0c8'); }
        e.fillStyle = lg;
        e.fillRect(x + inset, y + 5, iw, ih);
        // v43 kuch khidki aadhi jali (upar ya neeche band): ek-jaisi
        // roshan dabba-grid toote, har khidki ka aakar alag padhe.
        const half = seeded(cx * 7 + variant, ry * 3 + 91);
        if (half < 0.34) {
          e.fillStyle = '#000000';
          if (half < 0.17) e.fillRect(x + inset, y + 5, iw, ih * (0.38 + half));
          else e.fillRect(x + inset, y + 5 + ih * (0.55 + half * 0.3), iw, ih);
        }
        // v43 frame ki andheri kinari roshni ke chaaron taraf.
        e.strokeStyle = 'rgba(10,8,4,0.85)'; e.lineWidth = 3;
        e.strokeRect(x + inset + 1.5, y + 6.5, iw - 3, ih - 3);
        if (jr > 0.35 && jr <= 0.62) { // blind slats
          e.fillStyle = 'rgba(26,18,8,0.42)';
          for (let by = y + 9; by < y + 5 + ih - 3; by += 8) e.fillRect(x + inset, by, iw, 2.5);
        }
        if (jr > 0.45) { // mullion roshni me bhi kaate
          e.fillStyle = 'rgba(20,14,6,0.85)';
          e.fillRect(x + ww / 2 - 2, y + 5, 4, ih);
        }
        if (jr > 0.62) { // parda: aadhe case me daayein taraf
          e.fillStyle = '#1a1208';
          const pw = iw * (0.35 + jr * 0.3);
          e.fillRect(seeded(cx * 3, ry + 17) < 0.5 ? x + inset : x + inset + iw - pw,
            y + 5, pw, ih);
        }
        // v48 badi lit khidki ek cream dabba padhti thi (centre shot):
        // chaudi khidki 2-3 sub-pane me kaato, ek hissa mand karo,
        // unchi khidki par transom — roshni ka aakar toote.
        if (iw > 30) {
          const panes = iw > 52 ? 3 : 2;
          const dimPane = Math.floor(seeded(cx * 11 + variant, ry * 5 + 97) * panes);
          for (let pn = 0; pn < panes; pn++) {
            if (pn === dimPane) {
              e.fillStyle = 'rgba(0,0,0,0.58)';
              e.fillRect(x + inset + (iw * pn) / panes, y + 5, iw / panes, ih);
            }
            if (pn > 0) {
              e.fillStyle = 'rgba(16,11,5,0.92)';
              e.fillRect(x + inset + (iw * pn) / panes - 2.5, y + 5, 5, ih);
            }
          }
        }
        if (ih > 30) {
          e.fillStyle = 'rgba(16,11,5,0.88)';
          e.fillRect(x + inset, y + 5 + ih * (0.42 + jr * 0.2), iw, 4.5);
        }
      }
      // Balcony slab + AC box under some windows.
      if (seeded(variant + cx, ry * 3 + 9) < 0.36) {
        // v49 balcony railing khadi salaiyan + slab ke neeche gehra
        // saaya: slab akeli patti nahi, bahar nikli balcony padhe.
        d.fillStyle = 'rgba(24,28,34,0.5)';
        for (let rb = 0; rb < 7; rb++)
          d.fillRect(x - 2 + rb * (bayW - 20) / 6, rowY + rowH - 34, 2.5, 20);
        d.fillRect(x - 4, rowY + rowH - 36, bayW - 16, 3);
        const bsg = d.createLinearGradient(0, rowY + rowH - 8, 0, rowY + rowH + 22);
        bsg.addColorStop(0, 'rgba(18,22,28,0.42)'); bsg.addColorStop(1, 'rgba(18,22,28,0)');
        d.fillStyle = bsg; d.fillRect(x - 4, rowY + rowH - 8, bayW - 16, 30);
        // AC dabba slab par: halka dabba + pankha gola.
        if (seeded(cx * 5 + variant, ry * 7 + 761) < 0.6) {
          const acx = x + ww * 0.55, acy = rowY + rowH - 32;
          d.fillStyle = 'rgba(196,200,204,0.85)'; d.fillRect(acx, acy, 26, 19);
          d.strokeStyle = 'rgba(70,76,84,0.8)'; d.lineWidth = 2;
          d.beginPath(); d.arc(acx + 13, acy + 9.5, 6.5, 0, Math.PI * 2); d.stroke();
          hg.fillStyle = '#f0f0f0'; hg.fillRect(acx, acy, 26, 19);
        }
        d.fillStyle = 'rgba(60,56,52,0.55)';
        d.fillRect(x - 4, rowY + rowH - 14, bayW - 16, 6);
        hg.fillStyle = '#e2e2e2'; hg.fillRect(x - 4, rowY + rowH - 14, bayW - 16, 6);
        rg.fillStyle = 'rgba(170,170,170,0.9)'; rg.fillRect(x - 4, rowY + rowH - 14, bayW - 16, 6);
        // AC drip stain slab ke neeche (halka weathering).
        const dg = d.createLinearGradient(0, rowY + rowH - 8, 0, rowY + rowH + 46);
        dg.addColorStop(0, 'rgba(52,54,50,0.22)'); dg.addColorStop(1, 'rgba(52,54,50,0)');
        d.fillStyle = dg; d.fillRect(x + ww * 0.3, rowY + rowH - 8, 10, 54);
      }
    }
  }
  // Baked AO base gradient + splash-dark band (canvas bottom = building
  // bottom, flipY default).
  const bg = d.createLinearGradient(0, h * 0.86, 0, h);
  bg.addColorStop(0, 'rgba(20,24,32,0)'); bg.addColorStop(1, 'rgba(20,24,32,0.42)');
  d.fillStyle = bg; d.fillRect(0, h * 0.86, w, h * 0.14);
  const make = (canvas: HTMLCanvasElement) => texFromCanvas(canvas, [1, 1], true);
  return {map: make(diffuse), emissiveMap: make(emissive),
    normalMap: normalFromHeight(heightC, [1, 1], 2.2),
    roughnessMap: texFromCanvas(roughC, [1, 1], false)};
};


// v13 ghat facade: sandstone with arched dark windows, cornices, few
// warm lit windows — the city lit-grid texture made v12 read as
// apartment blocks, not a ghat.
const ghatTextures = (variant: number) => {
  const w = 512, h = 1024; // v27 POT + bada: khidki kinare sharp
  const diffuse = document.createElement('canvas'); diffuse.width = w; diffuse.height = h;
  const emissive = document.createElement('canvas'); emissive.width = w; emissive.height = h;
  const heightC = document.createElement('canvas'); heightC.width = w; heightC.height = h;
  const roughC = document.createElement('canvas'); roughC.width = w; roughC.height = h;
  const d = diffuse.getContext('2d')!, e = emissive.getContext('2d')!;
  const hg = heightC.getContext('2d')!, rg = roughC.getContext('2d')!;
  const bases = ['#e0c096', '#d8b98c', '#e8cea6', '#dcb08a', '#d6bf9c']; // v49 halka gehra (zyada gehra narangi ho gaya tha, still-judge)
  d.fillStyle = bases[variant % 5]; d.fillRect(0, 0, w, h);
  hg.fillStyle = '#b0b0b0'; hg.fillRect(0, 0, w, h);
  rg.fillStyle = '#ebebeb'; rg.fillRect(0, 0, w, h);
  e.fillStyle = '#000000'; e.fillRect(0, 0, w, h);
  blotches(d, w, variant * 41 + 7, ['rgba(150,110,70,0.14)', 'rgba(255,244,220,0.10)'], 46);
  blotches(hg, w, variant * 41 + 7, ['rgba(130,130,130,0.25)', 'rgba(215,215,215,0.2)'], 46);
  blotches(rg, w, variant * 43 + 3, ['rgba(250,250,250,0.4)', 'rgba(200,200,200,0.35)'], 40);
  // v47 stone courses: unchai har course alag, rekha tukdo me tooti
  // (kuch hisse gayab) — barabar 42px banding patchwork padhti thi.
  for (let yy = 0, ci = 0; yy < h; ci++) {
    const step = 28 + seeded(variant * 13 + ci, 701) * 38;
    const alpha = 0.10 + seeded(variant + ci, 703) * 0.12;
    for (let seg = 0; seg < 3; seg++) {
      if (seeded(variant * 7 + ci * 3 + seg, 707) < 0.24) continue;
      const sx = seg * w / 3 + seeded(ci + seg, 709) * 26;
      const sw = w / 3 - 14 - seeded(ci * 3 + seg, 711) * 60;
      d.fillStyle = `rgba(140,104,66,${alpha})`; d.fillRect(sx, yy, sw, 3);
      hg.fillStyle = 'rgba(80,80,80,0.55)'; hg.fillRect(sx, yy, sw, 4);
    }
    yy += step;
  }
  const cols = [4, 3, 5, 4, 3][variant % 5], rows = [5, 4, 6, 5, 4][variant % 5];
  for (let ry = 0; ry < rows; ry++) {
    // v47 har floor halka alag tint + cornice tukdo me (poori chaudaai
    // ki seedhi patti block-patchwork ko aur pakka karti thi).
    d.fillStyle = seeded(variant, ry + 713) < 0.5
      ? 'rgba(150,110,70,0.09)' : 'rgba(255,242,220,0.08)';
    d.fillRect(0, ry * (h / rows), w, h / rows);
    for (let seg = 0; seg < 3; seg++) {
      if (seeded(variant * 11 + ry * 3 + seg, 719) < 0.20) continue;
      const sx = seg * w / 3 + seeded(ry + seg, 721) * 20;
      const sw = w / 3 - 10 - seeded(ry * 3 + seg, 723) * 52;
      const cy = 18 + ry * (h / rows) + (seeded(ry + seg, 727) - 0.5) * 5;
      d.fillStyle = 'rgba(140,102,64,0.50)'; d.fillRect(sx, cy, sw, 7);
      d.fillStyle = 'rgba(255,240,214,0.32)'; d.fillRect(sx, cy + 7, sw, 3);
      hg.fillStyle = '#e6e6e6'; hg.fillRect(sx, cy, sw, 8);
    }
    // Baked AO cornice ke neeche + halki streak.
    const cg = d.createLinearGradient(0, 28 + ry * (h / rows), 0, 52 + ry * (h / rows));
    cg.addColorStop(0, 'rgba(96,70,42,0.26)'); cg.addColorStop(1, 'rgba(96,70,42,0)');
    d.fillStyle = cg; d.fillRect(0, 28 + ry * (h / rows), w, 24);
    for (let cx = 0; cx < cols; cx++) {
      const cw = w / cols;
      // v47 arch har khidki alag: chaudaai/unchai/offset jitter, kuch
      // sankri slit — ek-jaisi arch-grid patchwork toote.
      const jr2 = seeded(variant * 41 + cx * 19, ry * 17 + 731);
      const slit = jr2 < 0.16;
      // v49 arch bade/gehre: chhoti halki khidki pale deewar me ghul
      // jaati thi, building ek-rang slab padhti thi.
      const aw = cw * (slit ? 0.18 : 0.38 + jr2 * 0.14);
      const ah = Math.min(h / rows - 64,
        98 + seeded(cx + variant, ry * 7 + 733) * 30);
      const x = cx * cw + (cw - aw) / 2 + (jr2 - 0.5) * cw * 0.16;
      const y = 48 + ry * (h / rows) + (seeded(cx, ry + 737) - 0.5) * 12;
      const lit = seeded(variant * 77 + cx * 11, ry * 5 + 2) < [0.20, 0.32, 0.12, 0.26, 0.16][variant % 5];
      const arch = (ctx: CanvasRenderingContext2D, inset: number) => {
        const ax = x + inset, aw2 = aw - inset * 2, top = y + inset;
        ctx.beginPath();
        ctx.moveTo(ax, y + ah - inset);
        ctx.lineTo(ax, top + aw2 / 2);
        ctx.arc(ax + aw2 / 2, top + aw2 / 2, aw2 / 2, Math.PI, 0);
        ctx.lineTo(ax + aw2, y + ah - inset);
        ctx.closePath();
      };
      d.fillStyle = jr2 > 0.6 ? '#a87c4c' : '#966e42'; arch(d, -6); d.fill();
      d.fillStyle = lit ? '#d8a860' : (jr2 < 0.4 ? '#2b1f16' : '#3a2a1c');
      arch(d, 0); d.fill();
      // v49 kuch arch ke dono taraf band shutter panel: deewar par
      // doosri surface, flat slab toote.
      if (!slit && seeded(variant * 3 + cx, ry * 9 + 751) < 0.45) {
        d.fillStyle = seeded(cx, ry + 753) < 0.5 ? '#7a5a38' : '#5f6b52';
        d.fillRect(x - aw * 0.34, y + ah * 0.16, aw * 0.26, ah * 0.78);
        d.fillRect(x + aw * 1.08, y + ah * 0.16, aw * 0.26, ah * 0.78);
        d.fillStyle = 'rgba(30,20,12,0.45)';
        for (let sl = 0; sl < 5; sl++) {
          d.fillRect(x - aw * 0.34, y + ah * (0.24 + sl * 0.15), aw * 0.26, 3);
          d.fillRect(x + aw * 1.08, y + ah * (0.24 + sl * 0.15), aw * 0.26, 3);
        }
      }
      hg.fillStyle = '#3a3a3a'; arch(hg, 0); hg.fill(); // arch recess
      rg.fillStyle = lit ? '#4a4a4a' : '#333333'; arch(rg, 0); rg.fill();
      // Sill shadow neeche.
      const sg2 = d.createLinearGradient(0, y + ah, 0, y + ah + 26);
      sg2.addColorStop(0, 'rgba(96,70,42,0.30)'); sg2.addColorStop(1, 'rgba(96,70,42,0)');
      d.fillStyle = sg2; d.fillRect(x - 4, y + ah, aw + 8, 26);
      if (lit) {
        // v47 lit arch do-tone: neeche garam, upar halka — flat dabba nahi.
        e.fillStyle = '#e8a558'; arch(e, 3); e.fill();
        e.fillStyle = 'rgba(255,205,130,0.85)';
        e.fillRect(x + 3, y + ah * 0.55, aw - 6, ah * 0.42);
        if (jr2 > 0.45) { // beech mullion roshni kaate
          e.fillStyle = 'rgba(30,20,10,0.8)';
          e.fillRect(x + aw / 2 - 2, y + 6, 4, ah - 12);
        }
      }
      // Balcony rail under some windows.
      if (seeded(variant + cx, ry * 3 + 4) < 0.5) {
        d.fillStyle = 'rgba(110,80,50,0.7)';
        d.fillRect(x - 6, y + ah + 2, aw + 12, 5);
        for (let b = 0; b < 6; b++)
          d.fillRect(x - 4 + b * (aw + 6) / 5, y + ah - 10, 3, 13);
      }
    }
  }
  // v47 lambe damp streak poori unchai par: course/cornice banding ke
  // upar se guzar kar patchwork todein.
  for (let i = 0; i < 22; i++) {
    const sx = seeded(i, 743) * w, sw = 7 + seeded(i, 745) * 26;
    const len = h * (0.3 + seeded(i, 747) * 0.7);
    const g = d.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(110,84,54,0.15)'); g.addColorStop(1, 'rgba(110,84,54,0)');
    d.fillStyle = g; d.fillRect(sx, 0, sw, len);
  }
  // Paani ki line + algae tint base par (ghat weathering, halka).
  const wg = d.createLinearGradient(0, h * 0.88, 0, h);
  wg.addColorStop(0, 'rgba(84,96,62,0)'); wg.addColorStop(1, 'rgba(72,88,58,0.38)');
  d.fillStyle = wg; d.fillRect(0, h * 0.88, w, h * 0.12);
  const make = (canvas: HTMLCanvasElement) => texFromCanvas(canvas, [1, 1], true);
  return {map: make(diffuse), emissiveMap: make(emissive),
    normalMap: normalFromHeight(heightC, [1, 1], 2.0),
    roughnessMap: texFromCanvas(roughC, [1, 1], false)};
};

// v12 Varanasi ghat skyline: sandstone/ochre ghat buildings with lit dawn
// windows, temple shikharas (stepped spire + gold kalash), domed chhatris,
// broadleaf peepal/banyan trees, moored boats. Replaces the pine forest +
// cabin + mountain ridges that made v11 read as a Himalayan lake, not
// Varanasi. Facade texture reuse keeps draw calls low.
const GhatSkyline: React.FC<{seed: number}> = ({seed}) => {
  const variants = useMemo(() => [0, 1, 2, 3, 4].map(ghatTextures), []);
  const walls = ['#ecd2ac', '#e4c49a', '#f0dab8', '#e0bc92', '#e9d0aa', '#e2c09c', '#dac29e']; // v49
  return <>{[-1, 1].map((side) => (
    <group key={side}>
      {Array.from({length: 8}, (_, i) => {
        const hgt = 3.6 + seeded(seed + side, i + 200) * 4.2;
        const wid = 5.0 + seeded(seed + side, i + 210) * 2.4;
        const dep = 5.6 + seeded(seed + side, i + 215) * 1.8;
        const x = side * (13.9 + seeded(seed + side, i + 220) * 2.2);
        const z = -9 + i * 7.6 + seeded(seed + side, i + 230) * 1.6;
        const tex = variants[(i * 2 + (side > 0 ? 1 : 0)) % 5];
        const temple = i % 3 === 1;
        return (
          <group key={i} position={[x, 1.2, z]}>
            <mesh receiveShadow castShadow position={[0, hgt / 2, 0]}>
              <boxGeometry args={[wid, hgt, dep]} />
              <meshStandardMaterial map={tex.map} color={walls[i % walls.length]}
                emissive="#ffca8a" emissiveMap={tex.emissiveMap}
                emissiveIntensity={1.0} normalMap={tex.normalMap}
                normalScale={[0.5, 0.5]} roughnessMap={tex.roughnessMap}
                roughness={1} envMapIntensity={0.45} />
            </mesh>
            {/* Flat-roof parapet */}
            <mesh position={[0, hgt + 0.14, 0]}>
              <boxGeometry args={[wid + 0.24, 0.28, dep + 0.24]} />
              <meshStandardMaterial color={['#8a6c4c', '#9c5a40', '#7a6248'][i % 3]} roughness={0.95} />
            </mesh>
            {/* v17 setback upper floor on some buildings: skyline variety */}
            {i % 4 === 3 ? (
              <mesh receiveShadow castShadow position={[0, hgt + 0.85, 0]}>
                <boxGeometry args={[wid * 0.62, 1.15, dep * 0.62]} />
                <meshStandardMaterial map={tex.map} color={walls[(i + 2) % walls.length]}
                  normalMap={tex.normalMap} normalScale={[0.5, 0.5]}
                  roughnessMap={tex.roughnessMap} roughness={1}
                  envMapIntensity={0.45} />
              </mesh>
            ) : null}
            {temple ? (
              <group position={[-side * (wid / 2 - 1.1), hgt, 0]}>
                {[0, 1, 2, 3].map((s) => (
                  <mesh key={s} castShadow position={[0, 0.55 + s * 0.85, 0]}>
                    <boxGeometry args={[2.3 - s * 0.42, 1.05, 2.3 - s * 0.42]} />
                    <meshStandardMaterial color={s % 2 ? '#c08552' : '#a85a40'}
                      roughness={0.9} flatShading />
                  </mesh>
                ))}
                <mesh castShadow position={[0, 4.35, 0]}>
                  <coneGeometry args={[0.55, 1.15, 8]} />
                  <meshStandardMaterial color="#9c5138" roughness={0.85} flatShading />
                </mesh>
                <mesh position={[0, 5.12, 0]}>
                  <sphereGeometry args={[0.17, 10, 10]} />
                  <meshStandardMaterial color="#e8b64c" roughness={0.35} metalness={0.7}
                    emissive="#8a5c14" emissiveIntensity={0.4} />
                </mesh>
              </group>
            ) : i % 3 === 2 ? (
              /* Domed chhatri pavilion on the roof */
              <group position={[0, hgt + 0.28, 0]}>
                {[-0.8, 0.8].map((dx) => [-0.8, 0.8].map((dz) => (
                  <mesh key={`${dx}${dz}`} position={[dx, 0.55, dz]}>
                    <cylinderGeometry args={[0.09, 0.09, 1.1, 7]} />
                    <meshStandardMaterial color="#d8c49c" roughness={0.9} />
                  </mesh>
                )))}
                <mesh castShadow position={[0, 1.45, 0]} scale={[1, 0.78, 1]}>
                  <sphereGeometry args={[1.25, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color="#9c5a40" roughness={0.9} flatShading />
                </mesh>
              </group>
            ) : null}
          </group>
        );
      })}
      {/* Far-bank low silhouette line so the horizon is city, not void */}
      <mesh position={[side * 30, 2.2, 16]}>
        <boxGeometry args={[10, 4.4, 78]} />
        <meshStandardMaterial color="#a68a68" roughness={1} envMapIntensity={0.2} />
      </mesh>
    </group>
  ))}</>;
};

// Broadleaf trees (peepal/banyan): thick trunk + clustered round canopy,
// the tree shape Varanasi ghats actually have — not conifer tiers.
// v18: trunk se 4 angled branches + 8 varied blobs (seeded offset/scale/
// colour/rotation) — lollipop perfect-ball silhouette khatm.
const BroadleafTrees: React.FC<{seed: number}> = ({seed}) => (
  <>{Array.from({length: 22}, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (11.0 + seeded(seed, i + 300) * 2.4);
    const z = -8 + seeded(seed, i + 310) * 54;
    const s = 0.78 + seeded(seed, i + 320) * 0.42;
    const y = 1.76;
    const greens = ['#3f6b3a', '#4d7a42', '#35603a', '#5a8448', '#47743e'];
    // v19 lollipop fix: canopy chauda > uncha, kinare ke blob neeche
    // droop, zyada chhote blob, neeche wale gehre (underside shade).
    // v21 asymmetry: har ped ka canopy ek taraf zyada phaila, kinare
    // aur droop — wide me lollipop gola kam.
    const asym = 0.75 + seeded(seed, i + 335) * 0.7;
    const lean = (seeded(seed, i + 336) - 0.5) * 0.8;
    const blobs = Array.from({length: 14}, (_, j) => {
      const a = seeded(seed + i * 7, j + 340) * Math.PI * 2;
      const rad = j === 0 ? 0 : 0.6 + seeded(seed + i * 7, j + 350) * 1.2;
      return {
        dx: Math.cos(a) * rad * 1.32 * (Math.cos(a) > 0 ? asym : 2 - asym) + lean,
        dy: 2.72 + (seeded(seed + i * 7, j + 360) - 0.5) * 0.95 - rad * 0.72,
        dz: Math.sin(a) * rad * 0.9,
        r: (j === 0 ? 0.76 : 0.38 + seeded(seed + i * 7, j + 370) * 0.48),
        sy: 0.6 + seeded(seed + i * 7, j + 380) * 0.26,
        rot: seeded(seed + i * 7, j + 390) * 3,
        dark: rad > 1.05,
      };
    });
    return (
      <group key={i} position={[x, y - 0.1, z]} scale={s}
        rotation={[0, seeded(seed, i + 330) * Math.PI * 2, 0]}>
        {/* v19 trunk mota + root flare: patli stick par gola nahi. */}
        <mesh castShadow position={[0, 1.05, 0]}>
          <cylinderGeometry args={[0.17, 0.34, 2.1, 9]} />
          <meshStandardMaterial color="#5a4230" roughness={0.95} />
        </mesh>
        <mesh castShadow position={[0, 0.10, 0]}>
          <cylinderGeometry args={[0.34, 0.52, 0.22, 9]} />
          <meshStandardMaterial color="#4e3828" roughness={0.95} />
        </mesh>
        {/* Angled branches trunk top se canopy blobs tak. */}
        {blobs.slice(1, 7).map((b, j) => {
          const len = Math.hypot(b.dx, b.dy - 2.05, b.dz);
          return (
            <mesh key={`br${j}`} castShadow
              position={[b.dx / 2, (2.05 + b.dy) / 2, b.dz / 2]}
              rotation={[Math.atan2(b.dz, b.dy - 2.05), 0,
                -Math.atan2(b.dx, b.dy - 2.05)]}>
              <cylinderGeometry args={[0.05, 0.10, len, 6]} />
              <meshStandardMaterial color="#5a4230" roughness={0.95} />
            </mesh>
          );
        })}
        {blobs.map((b, j) => (
          <mesh key={j} castShadow position={[b.dx, b.dy, b.dz]}
            scale={[1, b.sy, 0.9 + (j % 3) * 0.12]} rotation={[b.rot, b.rot * 1.7, 0]}>
            <icosahedronGeometry args={[b.r, 1]} />
            <meshStandardMaterial roughness={0.95} flatShading envMapIntensity={0.32}
              color={b.dark ? '#2e5230' : greens[(i + j) % greens.length]} />
          </mesh>
        ))}
      </group>
    );
  })}</>
);

// Moored wooden boats along both ghats: hull + rim + bench, story-true
// foreground/midground dressing on the water edge.
// Moored wooden boats along both ghats (v13: rim + benches, no deck
// slab — the slab filled the end-shot foreground in v12).
const MooredBoats: React.FC<{seed: number}> = ({seed}) => (
  <>{Array.from({length: 10}, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (4.9 + seeded(seed, i + 400) * 0.1); // v14 bank-hugging, end-cam clear
    const z = 4.5 + i * 6.1 + seeded(seed, i + 410) * 2;
    const hull = ['#14666e', '#9c5a34', '#7a4a2a', '#2e5f8a'][i % 4];
    return (
      <group key={i} position={[x, 0.08, z]} scale={0.52}
        rotation={[0, (seeded(seed, i + 420) - 0.5) * 0.35, 0]}>
        <mesh castShadow position={[0, 0.10, 0]} scale={[0.52, 0.30, 1.85]}>
          <sphereGeometry args={[1, 14, 10]} />
          <meshStandardMaterial color={hull} roughness={0.8} envMapIntensity={0.4} />
        </mesh>
        <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.52, 1.85, 1]}>
          <torusGeometry args={[0.98, 0.035, 8, 32]} />
          <meshStandardMaterial color="#6e4a2c" roughness={0.88} />
        </mesh>
        {[-0.9, 0, 0.9].map((dz) => (
          <mesh key={dz} position={[0, 0.36, dz]}>
            <boxGeometry args={[0.82, 0.05, 0.30]} />
            <meshStandardMaterial color="#a8845c" roughness={0.92} />
          </mesh>
        ))}
      </group>
    );
  })}</>
);

// v12 traffic signal: pole + arm over the road + 3-lamp housing facing
// -Z (toward the approaching car/camera). Phase is story-timed: red
// while the narration says the car is stuck, amber 6.0-6.3 s, green from
// 5.85 s inside the "signal hara" caption window 5.0-6.3 s (v15).
const TrafficSignal: React.FC<{position: [number, number, number]; t: number;
  rotationY?: number}> = ({position, t, rotationY = 0}) => {
  const phase = t < 5.5 ? 0 : t < 5.85 ? 1 : 2; // v15 green inside 'signal hara' caption 5.0-6.3
  const lamps = [
    {y: 0.36, on: '#ff3b30', off: '#4a2320'},
    {y: 0, on: '#ffb340', off: '#4a3a20'},
    {y: -0.36, on: '#2ee66b', off: '#1e4030'},
  ];
  const armDir = position[0] > 0 ? -1 : 1;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow position={[0, 2.1, 0]}>
        <cylinderGeometry args={[0.045, 0.06, 4.2, 10]} />
        <meshStandardMaterial color="#2e3236" roughness={0.55} metalness={0.6} />
      </mesh>
      <mesh castShadow position={[armDir * 0.85, 4.18, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.035, 0.035, 1.7, 8]} />
        <meshStandardMaterial color="#2e3236" roughness={0.55} metalness={0.6} />
      </mesh>
      <group position={[armDir * 1.55, 3.88, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.38, 1.05, 0.30]} />
          <meshStandardMaterial color="#1c1f22" roughness={0.7} />
        </mesh>
        {lamps.map((lamp, i) => (
          <group key={i} position={[0, lamp.y, -0.19]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.12, 0.12, 0.05, 18]} />
              <meshStandardMaterial color={phase === i ? lamp.on : lamp.off}
                emissive={lamp.on} emissiveIntensity={phase === i ? 2.6 : 0.04}
                toneMapped={phase !== i} roughness={0.4} />
            </mesh>
            {phase === i ? (
              <sprite position={[0, 0, -0.12]} scale={[0.85, 0.85, 1]}>
                <spriteMaterial map={softDotTexture()} color={lamp.on} transparent
                  opacity={0.4} depthWrite={false} />
              </sprite>
            ) : null}
          </group>
        ))}
      </group>
    </group>
  );
};

const FacadeBuildings: React.FC<{seed: number}> = ({seed}) => {
  const variants = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map(facadeTextures), []); // v25
  // v28 modular parts: balcony slab + AC unit + cornice + plinth asli
  // geometry, per-side ek merged mesh (draw call budget: +1/side).
  // Parts facade line par hi (camera corridor |x|<=10.5 saaf rahe).
  const sides = useMemo(() => [-1, 1].map((side) => {
    const buildings = Array.from({length: 6}, (_, i) => {
      const variant = (i * 3 + (side > 0 ? 2 : 0)
        + Math.floor(seeded(seed, i + 99) * 3)) % 7;
      return {
        i, variant,
        hgt: 11.5 + seeded(seed + side, i + 40) * 10.5, // v58 skyline unchai farak zyada
        dep: 9 + seeded(seed + side, i + 50) * 2.5,
        x: side * (15 + seeded(seed + side, i + 60) * 2.5),
        z: -10 + i * 11.5 + seeded(seed + side, i + 70) * 2,
        wid: 6.2 + seeded(seed + side, i + 55) * 2.6, // v58 chaudaai farak zyada // v26 chaudaai alag
        tex: variants[variant],
      };
    });
    const parts: THREE.BufferGeometry[] = [];
    const addBox = (sx: number, sy: number, sz: number,
      px: number, py: number, pz: number) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(px, py, pz); parts.push(g);
    };
    buildings.forEach((b) => {
      const front = b.x - side * (b.wid / 2); // road-facing face
      addBox(0.34, 0.30, b.dep + 0.2, front - side * 0.14, b.hgt - 0.55, b.z); // cornice
      addBox(0.30, 0.95, b.dep + 0.1, front - side * 0.12, 0.48, b.z); // plinth
      // v52 facade flat slab: pier fin + floor ledge asli geometry me
      // bahar nikle — texture akeli chapti padhti thi, ab saaya rekha
      // har bay/floor par padhegi. Merged parts me hi, draw call wahi.
      const fg = facadeGrid(b.variant);
      // v54 cage grid toota: fin har bay par nahi (ek chhod ke ek,
      // core kinare hamesha), chauda par kam bahar nikla — khadi
      // salaiyon ki jagah deewar ke hisse padhein. Floor ledge har
      // floor par nahi, har teesre floor par moti slab-band.
      for (let cx = 0; cx <= fg.cols; cx++) {
        if (cx % 2 === 1 && cx !== fg.core && cx !== fg.core + 1) continue;
        const dz = -b.dep / 2 + fg.colEdges[cx] * b.dep;
        addBox(0.10, b.hgt - 0.7, 0.30, front - side * 0.02, b.hgt / 2, b.z + dz);
      }
      for (let ry = 1; ry < fg.rows; ry++) {
        if (ry % 3 !== 0) continue;
        const ly = b.hgt * (1 - fg.rowEdges[ry]);
        if (ly < 2.7 || ly > b.hgt - 1.1) continue;
        addBox(0.16, 0.13, b.dep * 0.98, front - side * 0.05, ly, b.z);
      }
      // v29 parts facade texture ke asal window grid par: v28 me
      // fixed 2.9/2.7 grid texture ke cols/rows se match nahi karta
      // tha, parts khidkiyon ke upar random padte the. Ab variant ke
      // cols/rows se cell centre + sill height nikala, aur texture
      // wale skip (band floor / band khidki) bhi replicate kiye.
      const {cols, rows, core, colEdges, rowEdges} = facadeGrid(b.variant);
      for (let ry = 0; ry < rows; ry++) {
        if (seeded(b.variant * 17 + 3, ry * 7 + 77) < 0.17) continue; // v58 texture skip match
        // Sill world-Y v47 rowEdges se: canvas row upar se, flipY baad neeche.
        const sillY = b.hgt * (1 - (rowEdges[ry + 1]
          - 0.14 * (rowEdges[ry + 1] - rowEdges[ry])));
        if (sillY < 2.9 || sillY > b.hgt - 1.4) continue;
        for (let cx = 0; cx < cols; cx++) {
          if (cx === core) continue; // core slit par balcony/AC nahi
          const jr = seeded(b.variant * 131 + cx * 17, ry * 11 + 31);
          if (jr < 0.07) continue; // texture me khidki hi nahi hai
          const r = seeded(seed + b.i * 31, ry * 37 + cx * 13 + 400);
          if (r < 0.40) continue; // v56 balcony/AC zyada: facade par asli gehrai, flat dabba kam
          const cellW = (colEdges[cx + 1] - colEdges[cx]) * b.dep;
          const dz = -b.dep / 2
            + (colEdges[cx] + colEdges[cx + 1]) / 2 * b.dep;
          if (r < 0.84) { // balcony: slab sill ke theek neeche, cell chaudaai me
            const bw = Math.min(1.55, cellW * 0.92);
            addBox(0.62, 0.13, bw, front - side * 0.30, sillY - 0.04, b.z + dz);
            [0.18, 0.38, 0.56].forEach((off) =>
              addBox(0.05, 0.055, bw, front - side * 0.58, sillY + off, b.z + dz));
            [-bw / 2 + 0.04, 0, bw / 2 - 0.04].forEach((rz) =>
              addBox(0.05, 0.56, 0.05, front - side * 0.58, sillY + 0.30, b.z + dz + rz));
          } else { // AC unit khidki ke bagal-neeche, cell ke andar
            // v45 AC chhota/chapta/deewar se chipka: tairta beige dabba nahi.
            addBox(0.28, 0.40, Math.min(0.62, cellW * 0.42),
              front - side * 0.15, sillY + 0.12, b.z + dz + cellW * 0.16);
          }
        }
      }
    });
    return {side, buildings, partsGeo: mergeGeometries(parts)!};
  }), [seed, variants]);
  return <>{sides.map(({side, buildings, partsGeo}) => (
    <group key={side}>
      {buildings.map((b) => (
        <group key={b.i} position={[b.x, 0, b.z]}>
          <mesh receiveShadow position={[0, b.hgt / 2, 0]}>
            <boxGeometry args={[b.wid, b.hgt, b.dep]} />
            <meshStandardMaterial map={b.tex.map} color="#ccd9e6" emissive="#ffffff"
              emissiveMap={b.tex.emissiveMap} emissiveIntensity={0.70} // v58 lit aur mand // v56 lit khidki aur mand, cream dabba-grid kam
              normalMap={b.tex.normalMap} normalScale={[1.15, 1.15]} // v56 recess/pier normal aur tez: chapti deewar kam
              roughnessMap={b.tex.roughnessMap} roughness={1}
              envMapIntensity={0.45} />
          </mesh>
          {/* v26 parapet slab, v28 bevel kinara. */}
          <RoundedBox args={[b.wid + 0.45, 0.30, b.dep + 0.45]}
            radius={0.06} smoothness={2} position={[0, b.hgt + 0.14, 0]}>
            <meshStandardMaterial color="#3a3f47" roughness={0.9} envMapIntensity={0.35} />
          </RoundedBox>
          {/* Rooftop water tank silhouette. */}
          <mesh position={[(seeded(seed, b.i + 80) - 0.5) * 3, b.hgt + 0.55,
            (seeded(seed, b.i + 90) - 0.5) * 4]}>
            <cylinderGeometry args={[0.85, 0.85, 1.1, 10]} />
            <meshStandardMaterial color="#2e3236" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh receiveShadow geometry={partsGeo}>
        <meshStandardMaterial color="#6b7480" roughness={0.88} envMapIntensity={0.45} />{/* v58 parts halke, balcony gehrai padhe */}{/* v45 parts andhere: garam roshni me beige cube nahi */}
      </mesh>
    </group>
  ))}</>;
};

// v28 ghat modular cornice/balcony bands merged per side (GhatSkyline
// ke seeded params exact copy — drift ho to band building se alag padega).
const GhatParts: React.FC<{seed: number}> = ({seed}) => {
  const geos = useMemo(() => [-1, 1].map((side) => {
    const parts: THREE.BufferGeometry[] = [];
    const addBox = (sx: number, sy: number, sz: number,
      px: number, py: number, pz: number) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(px, py, pz); parts.push(g);
    };
    for (let i = 0; i < 8; i++) {
      const hgt = 3.6 + seeded(seed + side, i + 200) * 4.2;
      const wid = 5.0 + seeded(seed + side, i + 210) * 2.4;
      const dep = 5.6 + seeded(seed + side, i + 215) * 1.8;
      const x = side * (13.9 + seeded(seed + side, i + 220) * 2.2);
      const z = -9 + i * 7.6 + seeded(seed + side, i + 230) * 1.6;
      const front = x - side * (wid / 2);
      addBox(0.32, 0.24, dep + 0.15, front - side * 0.13, 1.2 + hgt - 0.42, z);
      addBox(0.26, 0.20, dep + 0.1, front - side * 0.10, 1.2 + hgt * 0.55, z);
      addBox(0.28, 0.80, dep + 0.1, front - side * 0.11, 1.2 + 0.4, z); // plinth
      for (let dz = -dep / 2 + 1.4; dz < dep / 2 - 1.0; dz += 2.2) {
        if (seeded(seed + i * 17, Math.round(dz * 10) + 600) < 0.45) continue;
        const y = 1.2 + hgt * 0.55 + 0.85;
        addBox(0.55, 0.12, 1.45, front - side * 0.26, y, z + dz); // balcony
        [0.16, 0.34, 0.50].forEach((ry) =>
          addBox(0.045, 0.05, 1.45, front - side * 0.50, y + ry, z + dz)); // rail bars
        [-0.68, 0, 0.68].forEach((rz) =>
          addBox(0.045, 0.5, 0.045, front - side * 0.50, y + 0.3, z + dz + rz));
      }
    }
    return mergeGeometries(parts)!;
  }), [seed]);
  return <>{geos.map((g, i) => (
    <mesh key={i} receiveShadow geometry={g}>
      <meshStandardMaterial color="#b89368" roughness={0.92} envMapIntensity={0.42} />
    </mesh>
  ))}</>;
};

// v11 wet-look puddles: dark glossy ellipses catching dusk/lamp light in
// the road foreground (bottom-third texture + reflection layer).
const Puddles: React.FC<{seed: number}> = ({seed}) => (
  <>{Array.from({length: 86}, (_, i) => {
    const onRoad = i % 3 !== 0;
    const x = onRoad ? (seeded(seed, i + 300) - 0.5) * 5.2
      : (seeded(seed, i + 300) < 0.5 ? -1 : 1) * (4.6 + seeded(seed, i + 310) * 3.6);
    const z = -8 + seeded(seed, i + 320) * 54;
    const s = 0.24 + seeded(seed, i + 330) * 0.42;
    return (
      <mesh key={i} rotation={[-Math.PI / 2, 0, seeded(seed, i + 340) * 3]}
        position={[x, onRoad ? 0.055 : 0.16, z]} scale={[s, s * 0.55, 1]}>
        <circleGeometry args={[1, 18]} />
        <meshStandardMaterial color="#54687e" roughness={0.22} metalness={0}
          envMapIntensity={1.05} transparent opacity={0.88} />
      </mesh>
    );
  })}</>
);

const StreetLight: React.FC<{position: [number, number, number]; leadZ: number}> =
({position, leadZ}) => (
  <group position={position}>
    <mesh castShadow position={[0, 2.2, 0]}>
      <cylinderGeometry args={[0.028, 0.042, 4.4, 8]} />
      <meshStandardMaterial color="#3c4248" roughness={0.6} metalness={0.6} />
    </mesh>
    <mesh position={[0, 4.45, 0]}>
      <sphereGeometry args={[0.14, 12, 12]} />
      <meshStandardMaterial color="#ffe6b0" emissive="#ffc46b" emissiveIntensity={2.4}
        toneMapped={false} />
    </mesh>
    {/* v11 halo sprite: bare emissive sphere read as a flat white disc. */}
    <sprite position={[0, 4.45, 0]} scale={[1.15, 1.15, 1]}>
      <spriteMaterial map={softDotTexture()} color="#ffc98a" transparent
        opacity={0.22} depthWrite={false} />
    </sprite>
    {/* Only the nearest lamps carry a real point light (swangle budget). */}
    {Math.abs(position[2] - leadZ) < 11 ? (
      <pointLight position={[0, 4.4, 0]} intensity={14} distance={12} decay={2} color="#ffd9a0" />
    ) : null}
  </group>
);

// v13 Delhi shopfront strip at |x| 11.5 (behind camera corridor):
// coloured sign boards + awnings + shutters fill the midground between
// road and towers; planters dress the sidewalk foreground.
// v31 sign board: flat rang-band ki jagah naam wala board — muted base,
// cream border, bold naam, mail streak. Canvas 1024x96 (board aspect).
const SIGN_NAMES = ['SHARMA KIRANA', 'CHAI ADDA', 'MOBILE POINT',
  'PUNJABI DHABA', 'MEDICAL STORE', 'SAREE BAZAR', 'AUTO PARTS'];
const SIGN_BASES = ['#9c4438', '#3d6b7d', '#b5763a', '#43755a',
  '#6d4d7d', '#a8893a', '#46648c'];
const signBoardTexture = (variant: number) => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = SIGN_BASES[variant % 7]; ctx.fillRect(0, 0, 1024, 96);
  const g = ctx.createLinearGradient(0, 0, 0, 96);
  g.addColorStop(0, 'rgba(255,244,220,0.14)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(20,16,12,0.30)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 96);
  ctx.strokeStyle = 'rgba(246,238,218,0.85)'; ctx.lineWidth = 4;
  ctx.strokeRect(9, 9, 1006, 78);
  ctx.fillStyle = '#f6eeda';
  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(SIGN_NAMES[variant % 7], 512, 50);
  for (const dx of [52, 972]) {
    ctx.save(); ctx.translate(dx, 48); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-8, -8, 16, 16); ctx.restore();
  }
  for (let i = 0; i < 26; i++) {
    const x = seeded(variant * 37 + i, 73) * 1024;
    const lg = ctx.createLinearGradient(0, 0, 0, 96);
    lg.addColorStop(0, 'rgba(40,34,28,0.20)'); lg.addColorStop(1, 'rgba(40,34,28,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(x, 0, 3 + seeded(variant * 37 + i, 79) * 9, 96);
  }
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,250,235,0.08)';
    ctx.fillRect(seeded(variant * 41 + i, 83) * 1024,
      seeded(variant * 41 + i, 89) * 96, 2, 2);
  }
  ctx.fillStyle = 'rgba(30,26,22,0.8)';
  for (const [sx, sy] of [[20, 20], [1004, 20], [20, 76], [1004, 76]]) {
    ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
  }
  return texFromCanvas(c, [1, 1], true);
};
// v31 awning: flat rang ki jagah dhari-daar kapda, kinara maila.
const awningTexture = (variant: number) => canvasTexture((ctx, size) => {
  const base = SIGN_BASES[variant % 7];
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#ddd3bc' : base;
    ctx.fillRect(0, i * size / 8, size, size / 8);
  }
  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0, 'rgba(30,26,20,0.34)'); g.addColorStop(0.4, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(255,244,220,0.10)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, variant * 19 + 97, ['rgba(70,60,48,0.16)'], 36);
}, [1, 7]);

const Shopfronts: React.FC<{seed: number}> = ({seed}) => {
  const plaster = useMemo(plasterPbr, []); // v28 wall plain color nahi
  const shutter = useMemo(shutterPbr, []); // v28 slat normal
  const signs = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map(signBoardTexture), []);
  const awnings = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map(awningTexture), []);
  return (
  <>{[-1, 1].map((side) => (
    <group key={side}>
      {Array.from({length: 7}, (_, i) => {
        const z = -8 + i * 9.5;
        const vi = (i + (side > 0 ? 3 : 0)) % 7;
        const board = SIGN_BASES[vi];
        return (
          <group key={i} position={[side * 11.6, 0, z]}>
            <mesh receiveShadow position={[0, 1.7, 0]}>
              <boxGeometry args={[1.6, 3.4, 9.2]} />
              <meshStandardMaterial color={['#9a8a7a', '#8a7a6e', '#a29484'][i % 3]}
                map={plaster.map} normalMap={plaster.normalMap}
                normalScale={[0.4, 0.4]} roughnessMap={plaster.roughnessMap}
                roughness={1} envMapIntensity={0.3} />
            </mesh>
            <RoundedBox args={[0.14, 0.85, 8.6]} radius={0.05} smoothness={2}
              position={[-side * 0.85, 3.05, 0]}>
              <meshStandardMaterial color={board} roughness={0.75}
                emissive={board} emissiveIntensity={0.18} />
            </RoundedBox>
            {/* v31 naam wala sign face: backing se 0.01 aage plane */}
            <mesh position={[-side * 0.93, 3.05, 0]}
              rotation={[0, -side * Math.PI / 2, 0]}>
              <planeGeometry args={[8.4, 0.78]} />
              <meshStandardMaterial map={signs[vi]} roughness={0.6}
                emissive="#ffffff" emissiveMap={signs[vi]}
                emissiveIntensity={0.34} envMapIntensity={0.4} />
            </mesh>
            <mesh position={[-side * 1.15, 2.42, 0]} rotation={[0, 0, side * 0.42]}>
              <boxGeometry args={[1.15, 0.06, 8.6]} />
              <meshStandardMaterial map={awnings[vi]} roughness={0.92} />
            </mesh>
            {[-2.8, 0, 2.8].map((dz) => (
              <mesh key={dz} position={[-side * 0.83, 1.05, dz]}>
                <boxGeometry args={[0.08, 2.1, 2.3]} />
                <meshStandardMaterial color={seeded(seed + i, dz) < 0.5 ? '#5a6068' : '#3c4654'}
                  normalMap={shutter.normalMap} normalScale={[0.7, 0.7]}
                  roughnessMap={shutter.roughnessMap} roughness={1}
                  metalness={0.4} envMapIntensity={0.5} />
              </mesh>
            ))}
          </group>
        );
      })}
      {/* v14: planters x 5.7 blocked the end shot; moved to 7.9.
          v16: 7.9 still sat between the side-tracking camera
          (x ~10.5, h 0.55, 3.4-5.2 s) and the car — ~4.5 s frame a
          big brown/green block ate the lower frame (v15 fault).
          Now x 9.9 against the shopfronts, smaller + lower
          (top ~0.44 m), sparser, so it reads as sidewalk dressing
          behind the camera line, not a foreground wipe. */}
      {Array.from({length: 10}, (_, i) => (
        <group key={`pl${i}`} position={[side * 9.9, 0, -6 + i * 6.2 + seeded(seed, i + 90) * 1.4]}>
          <RoundedBox castShadow receiveShadow args={[0.62, 0.26, 1.15]}
            radius={0.05} smoothness={3} position={[0, 0.13, 0]}>
            <meshStandardMaterial color="#6e6258" roughness={0.95} />
          </RoundedBox>
          <mesh castShadow position={[0, 0.32, 0]} scale={[0.24, 0.12, 0.38]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color={['#3f6b3a', '#4d7a42', '#35603a'][i % 3]}
              roughness={0.95} flatShading envMapIntensity={0.35} />
          </mesh>
          {[-0.4, 0, 0.4].map((dz) => (
            <mesh key={dz} position={[0.10, 0.43, dz]}>
              <sphereGeometry args={[0.045, 8, 8]} />
              <meshStandardMaterial color={['#e86a8a', '#f2c14e', '#e8e4da'][i % 3]}
                roughness={0.7} emissive="#5a2c14" emissiveIntensity={0.25} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  ))}</>
  );
};

// v28 decal planes: poster + awning stain shop wall par (polygonOffset,
// depthWrite off, wall se 0.02 aage — z-fight nahi). ~12 draw call.
const posterTexture = (variant: number) => canvasTexture((ctx, size) => {
  const cols = [['#c23b2e', '#f2c14e'], ['#1f6b8a', '#e8e4da'],
    ['#2e7a4a', '#ffd9a0'], ['#7a3b8a', '#f2c14e']][variant % 4];
  ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = cols[1]; ctx.fillRect(36, 36, size - 72, 150);
  ctx.fillStyle = cols[0];
  ctx.beginPath(); ctx.arc(size / 2, 111, 52, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.85)' : cols[1];
    ctx.fillRect(56, 230 + i * 52, (size - 112) * (0.55 + seeded(variant, i + 3) * 0.45), 26);
  }
  blotches(ctx, size, variant * 13 + 7, ['rgba(60,50,40,0.18)'], 22); // halka purana
}, [1, 1]);
const stainTexture = () => canvasTexture((ctx, size) => {
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 9; i++) {
    const x = seeded(i, 31) * size, len = size * (0.45 + seeded(i, 37) * 0.55);
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(52,48,42,0.42)'); g.addColorStop(1, 'rgba(52,48,42,0)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 8 + seeded(i, 41) * 26, len);
  }
}, [1, 1]);
const StreetDecals: React.FC<{seed: number}> = ({seed}) => {
  const posters = useMemo(() => [0, 1, 2, 3].map(posterTexture), []);
  const stain = useMemo(stainTexture, []);
  return <>{[-1, 1].map((side) => (
    <group key={side}>
      {Array.from({length: 3}, (_, i) => (
        <mesh key={`p${i}`} renderOrder={2}
          position={[side * 10.78, 1.45, -4 + i * 19 + seeded(seed + side, i + 800) * 6]}
          rotation={[0, -side * Math.PI / 2, (seeded(seed, i + 810) - 0.5) * 0.05]}>
          <planeGeometry args={[0.85, 1.25]} />
          <meshStandardMaterial map={posters[(i + (side > 0 ? 2 : 0)) % 4]}
            roughness={0.92} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
      {Array.from({length: 3}, (_, i) => (
        <mesh key={`s${i}`} renderOrder={2}
          position={[side * 10.77, 2.0, 2 + i * 19 + seeded(seed + side, i + 820) * 5]}
          rotation={[0, -side * Math.PI / 2, 0]}>
          <planeGeometry args={[2.6, 1.5]} />
          <meshStandardMaterial map={stain} transparent depthWrite={false}
            roughness={1} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
    </group>
  ))}</>;
};

const FarSkyline: React.FC<{seed: number}> = ({seed}) => {
  const variants = useMemo(() => [1, 3, 5].map(facadeTextures), []);
  // v31 tint pehle se thanda/geheraa neela: dusk ki garam roshni+fog ke
  // baad bhi skyline orange-brown na bane, blue-grey depth rahe.
  const rows: {z: number; tint: string; n: number; hMin: number; hVar: number}[] = [
    {z: 66, tint: '#9aa8c6', n: 8, hMin: 15, hVar: 13},
    {z: 54, tint: '#6d7fa8', n: 7, hMin: 10, hVar: 11},
  ];
  return (<>{rows.map((row, r) => {
    let x = -36;
    return Array.from({length: row.n}, (_, i) => {
      const w = 4.6 + seeded(seed + r * 31, i + 500) * 3.8;
      const hgt = row.hMin + seeded(seed + r * 31, i + 510) * row.hVar;
      const dep = 5 + seeded(seed + r * 31, i + 520) * 3;
      const cx = x + w / 2;
      x += w + 0.8 + seeded(seed + r * 31, i + 530) * 2.6;
      const tex = variants[(i + r) % 3];
      const setback = seeded(seed + r * 31, i + 540) < 0.45;
      return (
        <group key={`${r}-${i}`} position={[cx, 0, row.z + seeded(seed + r * 31, i + 550) * 5]}>
          <mesh position={[0, hgt / 2, 0]}>
            <boxGeometry args={[w, hgt, dep]} />
            <meshStandardMaterial color={row.tint} map={tex.map} fog={false}
              emissive="#ffb46b" emissiveMap={tex.emissiveMap}
              emissiveIntensity={r === 0 ? 0.5 : 0.8}
              roughness={0.95} envMapIntensity={0.18} />
          </mesh>
          {setback && (
            <mesh position={[(seeded(seed, i + 560) - 0.5) * w * 0.3, hgt + 1.1, 0]}>
              <boxGeometry args={[w * 0.55, 2.2, dep * 0.7]} />
              <meshStandardMaterial color={row.tint} map={tex.map} fog={false}
                emissive="#ffb46b" emissiveMap={tex.emissiveMap}
                emissiveIntensity={r === 0 ? 0.5 : 0.8}
                roughness={0.95} envMapIntensity={0.18} />
            </mesh>
          )}
          {/* v31 parapet rim + paani tank/antenna: flat slab silhouette toote */}
          <mesh position={[0, hgt + 0.14, 0]}>
            <boxGeometry args={[w + 0.24, 0.28, dep + 0.24]} />
            <meshStandardMaterial color={r === 0 ? '#55678f' : '#37466a'} fog={false}
              roughness={0.95} envMapIntensity={0.15} />
          </mesh>
          {seeded(seed + r * 31, i + 570) < 0.55 && (
            <mesh position={[(seeded(seed, i + 580) - 0.5) * w * 0.45,
              hgt + 0.95, (seeded(seed, i + 590) - 0.5) * dep * 0.4]}>
              <cylinderGeometry args={[0.55, 0.55, 1.1, 10]} />
              <meshStandardMaterial color="#232c44" roughness={0.9} />
            </mesh>
          )}
          {seeded(seed + r * 31, i + 600) < 0.4 && (
            <mesh position={[(seeded(seed, i + 610) - 0.5) * w * 0.6, hgt + 1.6, 0]}>
              <cylinderGeometry args={[0.035, 0.05, 3.0, 6]} />
              <meshStandardMaterial color="#1c2438" roughness={0.8} />
            </mesh>
          )}
        </group>
      );
    });
  })}</>);
};

// v13 Delhi elevated metro crossing + far skyline: twist shot looks
// along the road, which was empty sky/road in still review.
const MetroLine: React.FC<{seed: number}> = ({seed}) => (
  <>
    <group position={[0, 0, 37]}>
      {[-8.4, 8.4].map((x) => (
        <mesh key={x} castShadow position={[x, 3.1, 0]}>
          <cylinderGeometry args={[0.55, 0.7, 6.2, 12]} />
          <meshStandardMaterial color="#7d8288" roughness={0.9} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 6.45, 0]}>
        <boxGeometry args={[44, 0.7, 2.6]} />
        <meshStandardMaterial color="#8b9096" roughness={0.85} />
      </mesh>
      <mesh position={[0, 7.35, 0]}>
        <boxGeometry args={[44, 1.1, 2.2]} />
        <meshStandardMaterial color="#a83a44" roughness={0.6} metalness={0.3}
          emissive="#5a141c" emissiveIntensity={0.35} />
      </mesh>
      {/* v17 metro windows: split panes + mullions + dark/lit mix,
          v16 solid emissive slab tha */}
      {Array.from({length: 18}, (_, i) => {
        const lit = seeded(seed, i + 700) < 0.72;
        return (
          <group key={i} position={[-20.4 + i * 2.4, 7.45, -1.12]}>
            {[-0.44, 0.44].map((dx) => (
              <mesh key={dx} position={[dx, 0, 0]}>
                <boxGeometry args={[0.78, 0.52, 0.04]} />
                {lit ? (
                  <meshStandardMaterial color="#ffd9a0" emissive="#ffb46b"
                    emissiveIntensity={1.05} toneMapped={false} roughness={0.4} />
                ) : (
                  <meshStandardMaterial color="#2c3540" roughness={0.25}
                    metalness={0.3} envMapIntensity={0.8} />
                )}
              </mesh>
            ))}
            <mesh position={[0, 0, 0.01]}>
              <boxGeometry args={[0.07, 0.56, 0.05]} />
              <meshStandardMaterial color="#5a2028" roughness={0.6} />
            </mesh>
          </group>
        );
      })}
      {/* Door outlines + side stripe + roof AC + bogies */}
      {[-16.8, -7.2, 2.4, 12, 19.2].map((x) => (
        <mesh key={x} position={[x, 7.28, -1.12]}>
          <boxGeometry args={[1.15, 0.92, 0.03]} />
          <meshStandardMaterial color="#8c2f3a" roughness={0.55} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 6.92, -1.12]}>
        <boxGeometry args={[44, 0.14, 0.03]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.5} />
      </mesh>
      {[-14, -4, 6, 16].map((x) => (
        <mesh key={x} castShadow position={[x, 8.02, 0]}>
          <boxGeometry args={[3.2, 0.28, 1.5]} />
          <meshStandardMaterial color="#6e747a" roughness={0.8} />
        </mesh>
      ))}
      {[-18, -9, 0, 9, 18].map((x) => (
        <mesh key={x} position={[x, 6.02, 0]}>
          <boxGeometry args={[2.6, 0.5, 1.9]} />
          <meshStandardMaterial color="#24282c" roughness={0.9} />
        </mesh>
      ))}
    </group>
    {/* v30 door skyline: pehle 9 ek-jaisi pale box, fog me flat orange
        slab. Ab do depth row, alag chaudaai/unchai, lit-window facade,
        kuch par setback top; peeche wali row halki (haze depth). */}
    <FarSkyline seed={seed} />
  </>
);

const City: React.FC<{seed: number; t: number; lead: [number, number, number]}> = ({seed, t, lead}) => {
  const ground = useMemo(pavementPbr, []); // v28 pavement PBR
  const concrete = useMemo(() => concretePbr([1, 32]), []);
  const edgePaint = useMemo(() => { // v31 kinara line bhi ghisi hui
    const t = wornPaintTexture(7); t.repeat.set(1, 26); return t;
  }, []);
  return (
  <>
    <HdriGate intensity={LIGHTING.dusk.envIntensity} />
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 16]}>
      <planeGeometry args={[120, 110]} />
      <meshStandardMaterial color="#8f959e" map={ground.map}
        normalMap={ground.normalMap} normalScale={[0.5, 0.5]}
        roughnessMap={ground.roughnessMap} roughness={1} envMapIntensity={0.55} />
    </mesh>
    <Road color="#545d66" track="#40484f" width={6.4} dashes wet />
    {/* Road edge lines: leading lines through the foreground. */}
    {[-3.02, 3.02].map((x) => (
      <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.05, 14]}>
        <planeGeometry args={[0.13, 64]} />
        <meshStandardMaterial color="#b3ab96" map={edgePaint} roughness={0.9}
          transparent opacity={0.92} depthWrite={false} />
      </mesh>
    ))}
    {[-3.75, 3.75].map((x) => (
      <group key={x}>
        <RoundedBox receiveShadow args={[1.1, 0.14, 64]}
          radius={0.03} smoothness={2} position={[x, 0.07, 14]}>
          <meshStandardMaterial color="#878e97" roughness={0.95}
            envMapIntensity={0.45} />
        </RoundedBox>
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.145, 14]}>
          <planeGeometry args={[1.06, 64]} />
          <meshStandardMaterial color="#9298a0" map={concrete.map}
            normalMap={concrete.normalMap} normalScale={[0.45, 0.45]}
            roughnessMap={concrete.roughnessMap} roughness={1}
            envMapIntensity={0.45} />
        </mesh>
      </group>
    ))}
    <FacadeBuildings seed={seed} />
    <Shopfronts seed={seed} />
    <StreetDecals seed={seed} />
    <MetroLine seed={seed} />
    <GlbScatter asset="apartment" seed={seed + 21} count={4} minX={25} spreadX={9}
      zMin={-6} zMax={48} sMin={9} sMax={12} yFactor={0.95} amp={0} tintJitter tintColor="#7d94b8" />
    <GlbScatter asset="indian-apartment" seed={seed + 33} count={3} minX={26} spreadX={9}
      zMin={-2} zMax={50} sMin={8.5} sMax={11} yFactor={0.95} amp={0} tintJitter tintColor="#7d94b8" />
    
    <Puddles seed={seed} />
    {Array.from({length: 5}, (_, i) => (
      <StreetLight key={i} leadZ={lead[2]}
        position={[i % 2 === 0 ? -7.4 : 7.4, 0, 3 + i * 14]} />
    ))}
    <CityForeground seed={seed} />
    {/* v12: signal prop the narration twists on — red, amber, green at
        6.3 s exactly when the caption says "signal hara". */}
    <TrafficSignal position={[4.2, 0, 14]} t={t} />
    {/* v17: dusra signal left side — v16 end shot me right foreground
        me kala block ban raha tha (camera x+5.8 ke saamne) */}
    <TrafficSignal position={[-4.2, 0, 27]} t={t} />
    {/* v29 city haze halki: v28 me orange wash zyada thi. Tint kam
        saturated, opacity aadhi se kam, bank upar (y 1.8) taaki depth
        layer bane, foreground road par wash na pade. */}
    <FogBanks seed={seed + 53} t={t} tint="#d8c2ae" y={1.8}
      opacityScale={0.45} count={9} />
    <Clouds seed={seed + 11} t={t} tint="#c9a58e" />
  </>
  );
};

export const Environment: React.FC<{kind: string; seed: number; t: number;
  lead: [number, number, number]}> = ({kind, seed, t, lead}) => {
  if (kind === 'river') return <River seed={seed} t={t} lead={lead} />;
  if (kind === 'city') return <City seed={seed} t={t} lead={lead} />;
  return <Mountain seed={seed} t={t} />;
};

// Deterministic particles with soft round sprite (no square snow).
// Snow has two depth layers and a gentle wind drift.
export const Particles: React.FC<{kind: string | null; seed: number; t: number}> =
({kind, seed, t}) => {
  const layers = useMemo(() => {
    if (!kind) return [];
    const make = (count: number, fall: number, seedOff: number) => {
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = (seeded(seed, i + 21 + seedOff) - 0.5) * 28
          + Math.sin(t * 0.9 + i) * 0.35 - t * 0.4;
        arr[i * 3 + 1] = 10.5 - ((seeded(seed, i + seedOff) * 10.5
          + t * fall * (0.7 + seeded(seed, i + 9 + seedOff) * 0.6)) % 10.5);
        arr[i * 3 + 2] = -6 + seeded(seed, i + 41 + seedOff) * 44;
      }
      return arr;
    };
    if (kind === 'snow') {
      // v17: near layer chhota — v16 camera ke paas bada safed orb
      return [
        {positions: make(220, 1.15, 0), size: 0.062, opacity: 0.85},
        {positions: make(1200, 0.95, 5000), size: 0.04, opacity: 0.6},
      ];
    }
    return [{positions: make(420, 0.35, 0), size: 0.05, opacity: 0.7}];
  }, [kind, seed, t]);
  if (!kind) return null;
  return (
    <>{layers.map((layer, i) => (
      <points key={i}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[layer.positions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#ffffff" size={layer.size} map={softDotTexture()}
          transparent opacity={layer.opacity} depthWrite={false} sizeAttenuation />
      </points>
    ))}</>
  );
};
