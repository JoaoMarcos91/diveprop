// Texturas geradas por código (folhagem com transparência e reservas para assets ausentes).
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/**
 * Cadeia de mipmaps feita à mão para folhagem com alpha-test: a cada nível o alfa é reforçado,
 * senão as copas "somem" à distância (a média do alfa cai abaixo do limiar de corte).
 */
function foliageMips(c) {
  const mips = [c];
  let prev = c, level = 0;
  while (prev.width > 1 || prev.height > 1) {
    level++;
    const w = Math.max(1, prev.width >> 1), h = Math.max(1, prev.height >> 1);
    const n = document.createElement('canvas');
    n.width = w; n.height = h;
    const g = n.getContext('2d');
    g.drawImage(prev, 0, 0, w, h);
    try {
      const img = g.getImageData(0, 0, w, h);
      const d = img.data;
      const boost = 1 + 0.45 * level;
      for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * boost);
      g.putImageData(img, 0, 0);
    } catch { /* sem acesso aos pixels: usa o mip simples */ }
    mips.push(n);
    prev = n;
  }
  return mips;
}

function toTexture(c, { srgb = true, repeat = true, foliage = false } = {}) {
  if (foliage) {
    const t = new THREE.Texture();
    t.image = c;
    t.mipmaps = foliageMips(c);
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Aglomerado de folhas (árvore frondosa) com canal alfa. */
export function leafClusterTexture(seed = 7, hue = 0.27) {
  const S = 256;
  const c = canvas(S, S), g = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 420; i++) {
    const ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * S * 0.44;
    const x = S / 2 + Math.cos(ang) * rad, y = S / 2 + Math.sin(ang) * rad;
    const depth = 1 - rad / (S * 0.5);
    const l = 0.16 + 0.22 * r() + 0.12 * depth;
    g.fillStyle = `hsl(${(hue + (r() - 0.5) * 0.06) * 360}, ${45 + r() * 25}%, ${l * 100}%)`;
    g.save();
    g.translate(x, y);
    g.rotate(r() * Math.PI * 2);
    g.beginPath();
    g.ellipse(0, 0, 4 + r() * 6, 2 + r() * 3, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // galhinhos
  g.strokeStyle = 'rgba(60,45,30,0.8)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    g.beginPath(); g.moveTo(S / 2, S / 2);
    g.lineTo(S / 2 + (r() - 0.5) * S * 0.7, S / 2 + (r() - 0.5) * S * 0.7); g.stroke();
  }
  return toTexture(c, { repeat: false, foliage: true });
}

/** Galhos de pinheiro (agulhas) para os cones. */
export function pineTexture(seed = 3) {
  const W = 256, H = 256;
  const c = canvas(W, H), g = c.getContext('2d');
  const r = rng(seed);
  for (let row = 0; row < 9; row++) {
    const y0 = (row + 0.5) * H / 9;
    for (let k = 0; k < 7; k++) {
      const x0 = (k + r() * 0.5) * W / 7;
      g.strokeStyle = 'rgba(70,50,35,0.9)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y0 - 10); g.lineTo(x0 + (r() - 0.5) * 8, y0 + 14); g.stroke();
      for (let n = 0; n < 80; n++) {
        const t = r();
        const px = x0 + (r() - 0.5) * 6, py = y0 - 10 + t * 24;
        const a = (r() - 0.5) * 2.4 + Math.PI / 2;
        const len = 8 + r() * 12;
        g.strokeStyle = `hsl(${120 + r() * 30}, ${30 + r() * 25}%, ${14 + r() * 18}%)`;
        g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len * 0.6); g.stroke();
      }
    }
  }
  return toTexture(c, { foliage: true });
}

/** Tufo de grama (lâminas) com alfa. */
export function grassTuftTexture(seed = 11, dry = 0) {
  const W = 128, H = 128;
  const c = canvas(W, H), g = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 70; i++) {
    const x = 8 + r() * (W - 16);
    const h = H * (0.35 + r() * 0.6);
    const bend = (r() - 0.5) * 30;
    const hue = 72 + r() * 24 - dry * 26;
    g.strokeStyle = `hsl(${hue}, ${28 + r() * 18 - dry * 10}%, ${22 + r() * 16 + dry * 10}%)`;
    g.lineWidth = 1.2 + r() * 1.6;
    g.beginPath();
    g.moveTo(x, H);
    g.quadraticCurveTo(x + bend * 0.3, H - h * 0.6, x + bend, H - h);
    g.stroke();
  }
  return toTexture(c, { repeat: false, foliage: true });
}

/** Ruído simples como reserva para texturas que não foram baixadas. */
export function noiseTexture(base = '#888888', variance = 30, seed = 1, scale = 4) {
  const S = 256;
  const c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  const r = rng(seed);
  for (let o = 0; o < 4; o++) {
    const n = 300 * (o + 1) * scale;
    const sz = (S / (4 << o));
    for (let i = 0; i < n; i++) {
      const v = (r() - 0.5) * variance;
      g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
      g.fillRect(r() * S, r() * S, sz * r() + 1, sz * r() + 1);
    }
  }
  return toTexture(c);
}

/** Bandeira/padding listrado para os portões de corrida. */
export function stripeTexture(c1, c2) {
  const c = canvas(64, 64), g = c.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 64, 64);
  g.fillStyle = c2;
  for (let i = -64; i < 64; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 80, 64); g.lineTo(i + 64, 64); g.fill(); }
  return toTexture(c);
}

/** Fachada de janelas (prédios vizinhos), barata: 1 textura em vez de milhares de caixas. */
export function windowFacadeTexture(seed = 5, lit = 0.15) {
  const W = 256, H = 256;
  const c = canvas(W, H), g = c.getContext('2d');
  const r = rng(seed);
  g.fillStyle = '#9a958c'; g.fillRect(0, 0, W, H);
  // 4 colunas x 4 andares por tile
  for (let fy = 0; fy < 4; fy++) {
    for (let fx = 0; fx < 4; fx++) {
      const x = fx * 64 + 12, y = fy * 64 + 14;
      const on = r() < lit;
      g.fillStyle = on ? `hsl(45, 70%, ${55 + r() * 20}%)` : `hsl(210, 15%, ${12 + r() * 14}%)`;
      g.fillRect(x, y, 40, 36);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(x, y, 40, 4);
      g.fillStyle = '#6d6a64';
      g.fillRect(x + 19, y, 2, 36);
      g.fillStyle = '#b5b0a6';
      g.fillRect(x - 3, y + 36, 46, 4);
    }
  }
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.05})`;
    g.fillRect(r() * W, r() * H, 3, 3);
  }
  return toTexture(c);
}

/** Folha de coqueiro: nervura central + folíolos inclinados, com alfa. */
export function palmFrondTexture(seed = 13) {
  const W = 128, H = 512;
  const c = canvas(W, H), g = c.getContext('2d');
  const r = rng(seed);
  for (let y = 10; y < H - 4; y += 5) {
    const t = y / H;
    const len = (W / 2 - 4) * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (0.75 + r() * 0.25);
    for (const side of [-1, 1]) {
      g.strokeStyle = `hsl(${92 + r() * 22}, ${42 + r() * 20}%, ${20 + r() * 18}%)`;
      g.lineWidth = 2 + r() * 1.5;
      g.beginPath();
      g.moveTo(W / 2, y);
      g.quadraticCurveTo(W / 2 + side * len * 0.5, y + 6, W / 2 + side * len, y + 18 + r() * 8);
      g.stroke();
    }
  }
  g.strokeStyle = '#6b6a3a';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  return toTexture(c, { repeat: false, foliage: true });
}

/** Mapa de normais de ondulação (água), repetível. */
export function rippleNormalTexture(seed = 3) {
  const S = 256;
  const c = canvas(S, S), g = c.getContext('2d');
  const r = rng(seed);
  const waves = Array.from({ length: 14 }, () => ({ kx: Math.round((r() - 0.5) * 12), ky: Math.round((r() - 0.5) * 12), a: 0.4 + r(), p: r() * 6.28 }));
  const hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let h = 0;
    for (const w of waves) h += w.a * Math.sin((w.kx * x + w.ky * y) / S * Math.PI * 2 + w.p);
    hgt[y * S + x] = h;
  }
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = hgt[y * S + (x + 1) % S] - hgt[y * S + (x - 1 + S) % S];
    const dy = hgt[((y + 1) % S) * S + x] - hgt[((y - 1 + S) % S) * S + x];
    const nx = -dx * 0.35, ny = -dy * 0.35, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const i = (y * S + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTexture(c, { srgb: false });
}

/** Faixas de água caindo (cachoeira), com alfa, para rolar na vertical. */
export function waterfallTexture(seed = 8) {
  const W = 128, H = 256;
  const c = canvas(W, H), g = c.getContext('2d');
  const r = rng(seed);
  const edge = g.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, 'rgba(210,230,240,0)');
  edge.addColorStop(0.18, 'rgba(210,230,240,0.55)');
  edge.addColorStop(0.82, 'rgba(210,230,240,0.55)');
  edge.addColorStop(1, 'rgba(210,230,240,0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const x = W * 0.12 + r() * W * 0.76, y = r() * H, len = 20 + r() * 80;
    g.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.6})`;
    g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + len); g.stroke();
  }
  return toTexture(c);
}

/** Fachada à noite: 8 × 8 janelas; userData.glow = mapa só com as luzes acesas (vira emissiveMap). */
export function nightFacadeTexture(seed, { lit = 0.4, wall = '#1a1c26', hues = [[42, 85], [200, 60]], strip = null } = {}) {
  const S = 512, C = S / 8, c = canvas(S, S), g = c.getContext('2d'), e = canvas(S, S), q = e.getContext('2d'), r = rng(seed);
  g.fillStyle = wall; g.fillRect(0, 0, S, S); q.fillStyle = '#000'; q.fillRect(0, 0, S, S);
  for (let y = 0; y < 8; y++) {
    const rowOn = r() < 0.14; // andar inteiro aceso (escritório)
    for (let x = 0; x < 8; x++) {
      const px = x * C + 8, py = y * C + 14, w = C - 16, h = C - 26, on = rowOn || r() < lit;
      g.fillStyle = '#0b0d14'; g.fillRect(px, py, w, h);
      if (!on) { g.fillStyle = 'rgba(120,140,200,0.10)'; g.fillRect(px, py, w, h * 0.3); continue; }
      const [hu, sa] = hues[Math.floor(r() * hues.length)], l = 34 + r() * 34;
      for (const k of [g, q]) {
        const grd = k.createLinearGradient(0, py, 0, py + h);
        grd.addColorStop(0, `hsl(${hu},${sa}%,${l}%)`); grd.addColorStop(1, `hsl(${hu},${sa}%,${l * 0.55}%)`);
        k.fillStyle = grd; k.fillRect(px, py, w, h);
        if (r() < 0.5) { k.fillStyle = 'rgba(0,0,0,0.55)'; k.fillRect(px + r() * w * 0.6, py + h * 0.35, w * 0.22, h * 0.65); }
      }
    }
  }
  if (strip) for (const k of [g, q]) { k.fillStyle = strip; k.fillRect(0, 0, 5, S); k.fillRect(S / 2 - 2, 0, 5, S); }
  const t = toTexture(c), t2 = toTexture(e);
  t.userData.glow = t2;
  return t;
}

/** Folha de letreiros de neon: 4 × 8 células de 256 × 128. Devolve { tex, uv(i) → [u0, v0, u1, v1] }. */
export function neonSigns(list) {
  const c = canvas(1024, 1024), g = c.getContext('2d');
  g.fillStyle = '#07060c'; g.fillRect(0, 0, 1024, 1024);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  list.forEach(([text, color, color2], i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 128;
    g.strokeStyle = color2 || color; g.lineWidth = 5; g.shadowColor = g.strokeStyle; g.shadowBlur = 16;
    g.strokeRect(x + 14, y + 14, 228, 100);
    let size = 66;
    do { g.font = `900 ${size}px "Arial Black", "Hiragino Sans", "Noto Sans JP", Impact, sans-serif`; size -= 3; } while (g.measureText(text).width > 196 && size > 16);
    g.shadowColor = color; g.shadowBlur = 20; g.fillStyle = color; g.fillText(text, x + 128, y + 68);
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.75)'; g.save(); g.beginPath(); g.rect(x + 20, y + 20, 216, 88); g.clip(); g.globalAlpha = 0.55; g.fillText(text, x + 128, y + 67); g.restore();
  });
  const tex = toTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return { tex, uv: i => { const x = (i % 4) / 4, y = 1 - (Math.floor(i / 4) + 1) / 8; return [x + 0.004, y + 0.004, x + 0.246, y + 0.121]; } };
}

/** Lava: crosta escura com rachaduras incandescentes (repete sem emenda). */
export function lavaTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S), P = [];
  let s = 57; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 34; i++) P.push([R() * S, R() * S]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 1e9, b = 1e9; // distância às duas células mais próximas: perto da divisa = rachadura
    const wx = x + Math.sin(y / S * 6.283 * 3) * 5, wy = y + Math.sin(x / S * 6.283 * 2) * 6;
    for (const [px, py] of P) { let dx = Math.abs(wx - px), dy = Math.abs(wy - py); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy); const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const k = Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) / 15), h = k * k, i = (y * S + x) * 4;
    im.data[i] = 70 + 185 * Math.min(1, h * 1.7 + 0.12); im.data[i + 1] = 14 + 190 * h * h + 40 * h; im.data[i + 2] = 6 + 70 * h * h * h; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

