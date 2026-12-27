import * as THREE from 'three';

/* Every surface in the plant is painted here in code, so the page downloads no texture files */

const N = 512;
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* Cloudy noise that repeats without a seam */
function cloud(base, octaves, seed) {
  const out = new Float32Array(N * N);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o += 1) {
    const f = base << o, cell = N / f;
    for (let y = 0; y < N; y += 1) {
      const gy = y / cell, y0 = Math.floor(gy), ty = gy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % f;
      for (let x = 0; x < N; x += 1) {
        const gx = x / cell, x0 = Math.floor(gx), tx = gx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % f;
        const a = hash(x0, y0, seed + o), b = hash(x1, y0, seed + o), c = hash(x0, y1, seed + o), d = hash(x1, y1, seed + o);
        out[y * N + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    sum += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i += 1) out[i] /= sum;
  return out;
}

const clamp = (v) => Math.max(0, Math.min(255, v));
const finish = (canvas, srgb, metres, aniso) => {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (metres) t.repeat.set(1 / metres, 1 / metres);
  return t;
};
const blank = (w = N, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const paint = (fn) => {
  const c = blank(), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i += 1) {
    const [r, gg, b] = fn(i % N, (i / N) | 0, i);
    d[i * 4] = clamp(r); d[i * 4 + 1] = clamp(gg); d[i * 4 + 2] = clamp(b); d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
};
const bump = (h, k) => paint((x, y) => {
  const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * k;
  const dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k;
  const l = Math.hypot(dx, dy, 1);
  return [(-dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128];
});
const height = (fn) => { const h = new Float32Array(N * N); for (let i = 0; i < h.length; i += 1) h[i] = fn(i % N, (i / N) | 0, i); return h; };
const near = (v, period, half) => { const d = Math.abs(((v % period) + period) % period - period / 2); return Math.max(0, 1 - (period / 2 - d) / half); };

export async function makeTextures(aniso, breathe) {
  const soft = cloud(4, 6, 3), fine = cloud(32, 4, 11), blotch = cloud(3, 3, 29);
  await breathe();
  const streak = height((x, y) => fine[((y >> 4) * N + x)]);
  const grain = (i) => hash(i, 7, 1) - 0.5;
  const tex = {};
  const set = (name, metres, color, normal) => { tex[name] = { map: finish(color, true, metres, aniso), normalMap: normal && finish(normal, false, metres, aniso) }; };

  await breathe();
  // One soft noise, read by the shaders for large-scale fading and stains
  tex.noise = finish(paint((x, y, i) => { const v = soft[i] * 255; return [v, blotch[i] * 255, fine[i] * 255]; }), false, 0, aniso);

  set('concrete', 6, paint((x, y, i) => { const joint = Math.max(near(x, 256, 2.2), near(y, 256, 2.2)); const v = 212 + (soft[i] - 0.5) * 70 + (fine[i] - 0.5) * 34 + grain(i) * 20 - joint * 62; return [v, v * 0.985, v * 0.955]; }),
    bump(height((x, y, i) => fine[i] * 0.5 - Math.max(near(x, 256, 3), near(y, 256, 3))), 1.2));
  await breathe();
  set('plaster', 5, paint((x, y, i) => { const v = 226 + (soft[i] - 0.5) * 46 + (streak[i] - 0.5) * 16 + grain(i) * 10; return [v, v * 0.985, v * 0.95]; }), bump(fine, 0.8));
  await breathe();
  set('asphalt', 5, paint((x, y, i) => { const v = 205 + (soft[i] - 0.5) * 60 + (hash(x, y, 5) - 0.5) * 92 + (hash(x, y, 9) > 0.985 ? 60 : 0); return [v, v, v]; }), bump(height((x, y, i) => hash(x, y, 5) * 0.5 + fine[i]), 1));

  await breathe();
  // Profiled roof and wall sheet: four ribs in two metres, with rain streaks
  const rib = height((x) => { const u = (x % 128) / 128; return u < 0.12 ? u / 0.12 : u < 0.3 ? 1 : u < 0.42 ? 1 - (u - 0.3) / 0.12 : u > 0.68 && u < 0.74 ? 0.22 : 0; });
  set('sheet', 2, paint((x, y, i) => { const u = (x % 128) / 128, side = u > 0.3 && u < 0.46 ? 38 : 0; const v = 224 + rib[i] * 14 - side + (soft[i] - 0.5) * 22 + (streak[i] - 0.5) * 22; return [v, v, v]; }), bump(rib, 9));

  await breathe();
  // Bolted tank panels, two by two in a tile, joints staggered
  const seam = (x, y) => { const row = (y >> 8) & 1; return Math.max(near(x + 128 * row, 256, 5), near(y, 256, 5)); };
  const bolt = (x, y) => { const row = (y >> 8) & 1, bx = (x + 128 * row) % 256, by = y % 256; const hit = (a, b) => { const dx = (a % 21.33) - 10.66, dy = b; return dx * dx + dy * dy < 9 ? 1 : 0; }; return Math.max(hit(bx, by - 13), hit(bx, by - 243), hit(by, bx - 13), hit(by, bx - 243)); };
  set('panel', 0, paint((x, y, i) => { const p = hash((x + 128 * ((y >> 8) & 1)) >> 8, y >> 8, 4); const v = 214 + (p - 0.5) * 26 + (streak[i] - 0.5) * 26 + (soft[i] - 0.5) * 16 - seam(x, y) * 105 + bolt(x, y) * 34; return [v, v, v]; }),
    bump(height((x, y) => bolt(x, y) * 1.2 - seam(x, y)), 2.4));

  // Membrane: welded strips
  await breathe();
  set('membrane', 0, paint((x, y, i) => { const w = Math.max(near(x, 512, 11), near(y, 512, 5) * 0.8); const v = 240 + (soft[i] - 0.5) * 15 + (streak[i] - 0.5) * 11 - w * 25; return [v, v, v * 0.985]; }),
    bump(height((x, y, i) => near(x, 512, 13) + near(y, 512, 7) * 0.7 + blotch[i] * 0.9), 1.5));

  await breathe();
  set('metal', 2, paint((x, y, i) => { const v = 222 + (fine[i] - 0.5) * 46 + (soft[i] - 0.5) * 26 + grain(i) * 9; return [v, v, v]; }));
  set('louver', 1.4, paint((x, y) => { const u = (y % 32) / 32; const v = u < 0.3 ? 120 : 190 + u * 55; return [v, v, v]; }), bump(height((x, y) => (y % 32) / 32), 5));

  await breathe();
  // Straw and grass are drawn as strokes
  const strokes = (bg, count, len, wide, tone) => {
    const c = blank(), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, N, N);
    for (let i = 0; i < count; i += 1) {
      const x = hash(i, 1, 2) * N, y = hash(i, 2, 2) * N, a = hash(i, 3, 2) * Math.PI * 2, l = len * (0.4 + hash(i, 4, 2));
      g.strokeStyle = tone(hash(i, 5, 2), hash(i, 6, 2)); g.lineWidth = wide * (0.5 + hash(i, 7, 2));
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        if (x + ox < -len * 2 || x + ox > N + len * 2 || y + oy < -len * 2 || y + oy > N + len * 2) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
      }
    }
    return c;
  };
  set('straw', 2.2, strokes('#b3a57f', 5200, 34, 2, (a, b) => `hsl(${40 + a * 8},${20 + b * 16}%,${44 + a * 38}%)`));
  await breathe();
  set('grass', 7, strokes('#a9ad94', 15000, 13, 1.7, (a, b) => `hsl(${58 + a * 22},${8 + b * 14}%,${50 + b * 34}%)`));

  await breathe();
  // A spray of leaves, cut out
  {
    const c = blank(256), g = c.getContext('2d');
    for (let i = 0; i < 330; i += 1) {
      const r = Math.sqrt(hash(i, 1, 8)) * 108, a = hash(i, 2, 8) * 6.283, l = 9 + hash(i, 3, 8) * 9;
      g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(a + (hash(i, 4, 8) - 0.5) * 2.4);
      g.fillStyle = `hsl(${74 + hash(i, 5, 8) * 26},${32 + hash(i, 6, 8) * 18}%,${(22 + (i / 330) * 24 + hash(i, 7, 8) * 9).toFixed(1)}%)`;
      g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill(); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tex.leaf = t;
  }
  return tex;
}

/* Winter fields around Meerut, seen from above: wheat, mustard, cane and ploughed soil */
export function makeFields(size) {
  const c = blank(size), g = c.getContext('2d');
  g.fillStyle = '#76804b'; g.fillRect(0, 0, size, size);
  const tones = ['#6b7449', '#747c4e', '#626d45', '#7e8455', '#877a5e', '#8f8264', '#98905a', '#70794d', '#666f49'];
  g.translate(size / 2, size / 2); g.rotate(0.1); g.translate(-size / 2, -size / 2);
  let id = 0;
  const cut = (x, y, w, h, d) => {
    id += 1; const r = hash(id, d, 6);
    if (d < 3 || ((w > size / 9 || h > size / 9) && d < 9)) {
      const k = 0.32 + r * 0.36;
      if (w * (0.75 + hash(id, 3, 6) * 0.5) > h) { cut(x, y, w * k, h, d + 1); cut(x + w * k, y, w * (1 - k), h, d + 1); } else { cut(x, y, w, h * k, d + 1); cut(x, y + h * k, w, h * (1 - k), d + 1); }
      return;
    }
    g.fillStyle = tones[(hash(id, 9, 6) * tones.length) | 0]; g.fillRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4);
    g.save(); g.beginPath(); g.rect(x + 1.2, y + 1.2, w - 2.4, h - 2.4); g.clip(); g.globalAlpha = 0.12; g.strokeStyle = r > 0.5 ? '#fff' : '#2c2a12'; g.lineWidth = 1.3;
    const along = hash(id, 11, 6) > 0.5, step = 4 + r * 3;
    for (let s = 0; s < (along ? w : h); s += step) { g.beginPath(); if (along) { g.moveTo(x + s, y); g.lineTo(x + s, y + h); } else { g.moveTo(x, y + s); g.lineTo(x + w, y + s); } g.stroke(); }
    g.restore();
  };
  cut(-size * 0.1, -size * 0.1, size * 1.2, size * 1.2, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
