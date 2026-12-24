// Cenário: Ilha dos Dinossauros — vulcão oco (entre pela cratera, saia por um túnel de lava), T-Rex
// correndo atrás de um jipe (o alvo da perseguição), braquiossauros para passar por baixo,
// pterossauros, pirâmide com corredores, cachoeira, portão gigante e ponte de corda.
import * as THREE from 'three';
import { fbm, noise2 } from '../kit.js';
import { V, smooth, scatter, rubble } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { cruise, placeStill, dustTrail } from '../vehicles.js';
import { people, birds, glows, smoke, flags } from '../life.js';
import { brachio, trex, triceratops, pterosaur, jeep } from '../creatures.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';
import { lavaTexture, waterfallTexture } from '../procTex.js';

const VC = { x: 0, z: -80, h: 104, r0: 92, r1: 17 };       // vulcão
const LAG = { x: 128, z: 66, r: 27 };                       // lagoa
const TEMPLE = { x: -42, z: 82 };
const TUN = [Math.PI / 2 - 0.35, Math.PI * 1.12];           // direção dos dois túneis

export function buildDino(kit, settings) {
  const R = kit.rand, veg = settings.get('graphics.vegetation'), halos = [], pools = [];
  const height = (x, z) => {
    const d = Math.hypot(x * 0.92, z + 5) + fbm(x / 60, z / 60, 3, 7) * 46;
    let h = 2.6 + fbm(x / 55, z / 55, 3, 11) * 5 + smooth(120, 190, d) * 3 * fbm(x / 30, z / 30, 2, 2);
    // platô da cachoeira, a leste da lagoa
    h += 27 * smooth(15, 22, x - LAG.x - 8 + fbm(z / 20, x / 20, 2, 4) * 6) * smooth(68, 40, Math.abs(z - LAG.z)) * smooth(232, 200, d);
    h = THREE.MathUtils.lerp(-4, h, smooth(LAG.r - 9, LAG.r + 5, Math.hypot(x - LAG.x, z - LAG.z)));
    h = THREE.MathUtils.lerp(2.2, h, smooth(VC.r0 - 6, VC.r0 + 14, Math.hypot(x - VC.x, z - VC.z)));
    h = THREE.MathUtils.lerp(2.4, h, smooth(24, 34, Math.max(Math.abs(x - TEMPLE.x), Math.abs(z - TEMPLE.z))));
    return THREE.MathUtils.lerp(Math.max(h, 0.7), -9, smooth(196, 236, d)) - (h < 0 && d < 190 ? 0.7 - h : 0);
  };
  const sandy = (x, z) => smooth(3.6, 1.6, height(x, z));
  kit.terrain({ size: 1100, res: 270, height, splat: (x, z) => Math.max(sandy(x, z), Math.max(0, fbm(x / 18, z / 18, 2, 6) - 0.34) * 1.4), tint: (x, z) => { const k = 0.86 + 0.24 * fbm(x / 40, z / 40, 2, 13), s = sandy(x, z); return [k * (1 + 0.15 * s), k * (1 + 0.08 * s), k * (1 - 0.1 * s)]; }, texA: 'grass', texB: 'sandCoarse', strata: ['0.85, 0.76, 0.66', '1.15, 1.04, 0.90', '1.4, 1.3, 1.15'] });
  const H = kit.heightAt;
  kit.water({ w: 2600, d: 2600, y: 0, color: '#1c7f86', opacity: 0.88, ripple: 9, speed: 1.2 });

  // ---------------------------------------------------------------- lava (material animado)
  const ltex = lavaTexture(); ltex.repeat.set(1, 1);
  const lava = new THREE.MeshBasicMaterial({ map: ltex, color: new THREE.Color(1.7, 1.45, 1.3), side: THREE.DoubleSide });
  kit.materials.set('__lava', lava); kit.updaters.push(dt => { ltex.offset.y -= dt * 0.035; ltex.offset.x += dt * 0.006; });
  const lavaMesh = (pos, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, lava); kit.scene.add(m); kit.meshes.push(m); return m; };

  // ---------------------------------------------------------------- vulcão oco
  {
    const { x: cx, z: cz, h, r0, r1 } = VC, N = 72, base = 2.3;
    const ang = i => i / N * Math.PI * 2;
    const rough = (a, y) => 1 + 0.09 * noise2(Math.cos(a) * 3.1 + 5, Math.sin(a) * 3.1 + y * 0.012) + 0.035 * noise2(Math.cos(a) * 11, Math.sin(a) * 11 + y * 0.09);
    const rOut = (a, y) => (r1 + (r0 - r1) * Math.pow(1 - y / h, 1.75)) * rough(a, y);
    const rIn = (a, y) => { const k = y / h; return (k < 0.28 ? 27 - 6 * Math.sin(k / 0.28 * Math.PI / 2) * 1 : 21 - (21 - r1 + 3) * (k - 0.28) / 0.72) * (1 + 0.07 * noise2(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + y * 0.05)); };
    const rim = a => h + noise2(Math.cos(a) * 2 + 3, Math.sin(a) * 2) * 6 - 7 * Math.exp(-((((a - 0.9 + 9.42) % 6.283) - 3.1416) ** 2) * 14);
    const near = (a, t) => { let d = Math.abs(((a - t + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d; };
    const surf = (key, rf, sign, ys, hole) => {
      const pos = [], uv = [], idx = [], M = ys.length - 1;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = ang(i % N), y = Math.min(ys[j], rim(a)), r = rf(a, Math.min(y, h - 0.01)); pos.push(cx + Math.cos(a) * r, base + y, cz + Math.sin(a) * r); uv.push(i / N * 44, y / 7); }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        if (hole(ang(i + 0.5), ys[j], ys[j + 1])) continue;
        const a = i * (M + 1) + j, b = a + M + 1; sign > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      kit.addGeometry(key, g, new THREE.Matrix4()); kit.collider({ type: 'tris', geometry: g }, 0, 0, 0, null);
    };
    const hole = half => (a, y0, y1) => y1 < 13.5 && TUN.some(t => near(a, t) < half);
    surf('lavaRock', rOut, 1, [0, 4, 8.5, 13, 20, 28, 37, 47, 58, 69, 80, 90, 98, 112], hole(0.085));
    surf('lavaRockHot', rIn, -1, [0, 4, 8.5, 13, 20, 30, 42, 55, 68, 80, 91, 100, 112], hole(0.24));
    // boca: anel entre a casca de fora e a de dentro
    { const pos = [], uv = [], idx = []; for (let i = 0; i <= N; i++) { const a = ang(i % N), y = rim(a); for (const r of [rOut(a, h - 0.01), rIn(a, h - 0.01)]) { pos.push(cx + Math.cos(a) * r, base + y, cz + Math.sin(a) * r); uv.push(i * 0.5, r * 0.2); } } for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); kit.addGeometry('lavaRock', g, new THREE.Matrix4()); kit.collider({ type: 'tris', geometry: g }, 0, 0, 0, null); }
    // túneis de lava: tubo de rocha visto por dentro, do pé do vulcão até a caverna
    for (const t of TUN) {
      const c = Math.cos(t), s = Math.sin(t), L0 = r0 * 1.02, L1 = 21, K = 22, Q = 12, pos = [], uv = [], idx = [];
      for (let k = 0; k <= K; k++) { const d = L0 + (L1 - L0) * k / K, sway = Math.sin(k / K * Math.PI) * 5, px = cx + c * d - s * sway, pz = cz + s * d + c * sway; for (let q = 0; q <= Q; q++) { const a = q / Q * Math.PI * 2, r = (6.2 + 0.9 * noise2(k * 0.7, Math.cos(a) * 2 + t * 5) + 0.5 * noise2(k * 1.7, Math.sin(a) * 3)) * (k === 0 ? 1.25 : k === K ? 2.0 : k === K - 1 ? 1.25 : 1), ly = Math.sin(a) * r * 0.86 + 5.0, lz = Math.cos(a) * r; pos.push(px - s * lz, base + Math.max(0.1, ly), pz + c * lz); uv.push(q / Q * 5, k * 0.6); } }
      for (let k = 0; k < K; k++) for (let q = 0; q < Q; q++) { const a = k * (Q + 1) + q, b = a + Q + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      // a normal precisa olhar para dentro do tubo
      const cg = g.clone(), n = g.attributes.normal, mid = V(cx + c * 58 - s * 5, 5.6, cz + s * 58 + c * 5), p0 = V(0, 0, 0).fromBufferAttribute(g.attributes.position, 11 * (Q + 1) + 3), n0 = V(0, 0, 0).fromBufferAttribute(n, 11 * (Q + 1) + 3);
      if (n0.dot(mid.sub(p0)) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const w = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = w; } g.computeVertexNormals(); }
      kit.addGeometry('lavaRockHot', g, new THREE.Matrix4()); kit.collider({ type: 'tris', geometry: cg }, 0, 0, 0, null);
      // rochas em volta da boca escondem a emenda; rio de lava fino no canto do chão
      for (let i = 0; i < 9; i++) { const a = -0.15 + i / 8 * (Math.PI + 0.3), q = 8.6, d = L0 - 3 + Math.sin(a) * -5; kit.rock('lavaRock', cx + c * d - s * Math.cos(a) * q, base + 4.2 + Math.sin(a) * 7.4, cz + s * d + c * Math.cos(a) * q, 6.5, 5.4, 6.5, { rough: 0.3 }); }
      const p = [], u = [], ii = []; for (let k = 0; k <= K; k++) { const d = L0 + 4 + (L1 - L0 - 6) * k / K, sway = Math.sin(Math.min(1, Math.max(0, (L0 - d) / (L0 - L1))) * Math.PI) * 5 + 3.1; for (const w of [-0.9, 0.9]) { const o = sway + w * (1 + 0.3 * Math.sin(k * 1.3)); p.push(cx + c * d - s * o, base + 0.42, cz + s * d + c * o); u.push(w * 0.12 + 0.5, k * 0.22); } if (k) { const b = k * 2; ii.push(b - 2, b - 1, b, b, b - 1, b + 1); } }
      lavaMesh(p, u, ii);
      for (let k = 1; k < 6; k++) { const d = 24 + k * 11; halos.push({ x: cx + c * d - s * 6, y: 2.4, z: cz + s * d + c * 6, r: 6, color: '#ff6a1a', k: 0.35 }); }
    }
    // lago de lava na caverna (com ilhotas) e luz vermelha subindo pelo poço
    { const p = [cx, base + 0.75, cz], u = [0.5, 0.5], ii = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832; p.push(cx + Math.cos(a) * 19, base + 0.75, cz + Math.sin(a) * 19); u.push(0.5 + Math.cos(a) * 1.4, 0.5 + Math.sin(a) * 1.4); if (i) ii.push(0, i, i + 1); } lavaMesh(p, u, ii); }
    kit.cyl('lavaRockHot', cx, base + 0.2, cz, 28, 28, 0.6, { seg: 28 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 7 + (i % 4) * 3.6; kit.rock('lavaRock', cx + Math.cos(a) * d, base + 0.7, cz + Math.sin(a) * d, 2.6, 1.6, 2.4); }
    for (const [y, r, k] of [[5, 20, 0.5], [20, 20, 0.28], [40, 18, 0.2], [62, 17, 0.16], [84, 16, 0.14], [104, 26, kit.dark ? 0.6 : 0.3]]) halos.push({ x: cx, y, z: cz, r, color: '#ff4a10', k });
    // rios de lava descendo por fora, a partir do lado mais baixo da borda
    for (const [a0, w0] of [[0.9, 3.4], [2.55, 2.2], [4.3, 2.4]]) {
      const p = [], u = [], ii = [], K = 46; let a = a0;
      for (let k = 0; k <= K; k++) { const y = Math.max(0.2, (rim(a) - 1) * (1 - k / K)); a += (noise2(k * 0.21, a0 * 9) * 0.02) * (k > 3 ? 1 : 0); const r = rOut(a, Math.min(y, h - 0.02)) + 0.5, w = w0 * (1 + k / K * 1.2 + 0.3 * Math.sin(k)) / r / 2; for (const s of [-1, 0, 1]) { const q = a + w * s, rr = rOut(q, Math.min(y, h - 0.02)) + (s ? 0.35 : 0.95); p.push(cx + Math.cos(q) * rr, base + y + 0.15, cz + Math.sin(q) * rr); u.push(0.5 + s * w0 * 0.07, k * 0.16); } if (k) { const b = k * 3; for (const s of [0, 1]) ii.push(b - 3 + s, b - 2 + s, b + s, b + s, b - 2 + s, b + 1 + s); } if (k % 6 === 3) halos.push({ x: cx + Math.cos(a) * (r + 1), y: base + y + 1, z: cz + Math.sin(a) * (r + 1), r: 8, color: '#ff5a14', k: kit.dark ? 0.4 : 0.16 }); }
      lavaMesh(p, u, ii);
    }
    // fumaça constante, erupção de tempos em tempos com pedras incandescentes de verdade
    const rum = { pos: V(cx, h, cz), kind: 'noise', level: 0.3, freq: 160, range: 260 }; kit.sounds.push(rum);
    const rm = new Model(); rm.geo('!#ff7a1a', new THREE.IcosahedronGeometry(1.1, 0), 0, 0, 0).geo('#2a1a14', new THREE.IcosahedronGeometry(1.0, 1), 0.2, 0.25, 0.1); const rg = rm.build();
    const bombs = Array.from({ length: 5 }, () => { const o = spawnModel(kit, rg), b = { o, v: V(0, 0, 0), on: false }; o.position.set(cx, -30, cz); kit.movers.add({ obj: o, boxes: [[0.8, 0.8, 0.8, 0, 0, 0]] }); return b; });
    let acc = 0, wait = 9, n = 0, tr = 0;
    kit.movers.add({ obj: new THREE.Object3D(), update(dt) {
      const boom = wait < 2.6; rum.level = boom ? 1 : 0.22;
      // quem está mergulhando na cratera precisa enxergar: a coluna de fumaça dá um tempo
      const c = kit.camPos, inside = c && Math.hypot(c.x - cx, c.z - cz) < 34 && c.y < h + 40;
      acc += dt * (boom ? 30 : inside ? 0 : 3.6);
      while (acc > 1) { acc--; const a = Math.random() * 6.28, q = Math.random() * 9; kit.particles.emit({ x: cx + Math.cos(a) * q, y: h + 5, z: cz + Math.sin(a) * q, vx: 2 + Math.random(), vy: (boom ? 17 : 7) + Math.random() * 4, vz: 1, life: 6 + Math.random() * 3, size: 7, grow: 3.4, r: boom ? 0.34 : 0.3, g: 0.27, b: 0.26, a: 0.42, drag: 0.22, gr: -0.4 }); if (boom) kit.particles.emit({ x: cx + Math.cos(a) * q * 0.7, y: h - 8, z: cz + Math.sin(a) * q * 0.7, vx: Math.cos(a) * 9, vy: 26 + Math.random() * 14, vz: Math.sin(a) * 9, life: 2.4, size: 1.6, grow: -0.4, r: 2.7, g: 0.9, b: 0.2, a: 0.95, drag: 0.15, gr: 12 }); }
      const before = wait; wait -= dt; if (wait < 0) wait = 24;
      if (before >= 2.4 && wait < 2.4) { n = 0; for (const b of bombs) { const a = Math.random() * 6.28, v = 13 + Math.random() * 17; b.o.position.set(cx, h + 2, cz); b.v.set(Math.cos(a) * v, 27 + Math.random() * 10, Math.sin(a) * v); b.on = true; } }
      tr += dt * 20; const puff = tr > 1; if (puff) tr = 0;
      for (const b of bombs) {
        if (!b.on) continue;
        b.v.y -= 9.8 * dt; b.o.position.addScaledVector(b.v, dt); b.o.rotation.x += dt * 4; b.o.rotation.y += dt * 3;
        const p = b.o.position, d = Math.hypot(p.x - cx, p.z - cz), a = Math.atan2(p.z - cz, p.x - cx);
        let g = Math.max(0, H(p.x, p.z)); if (d < r0) for (let y = h - 1; y > 0; y -= 5) if (rOut((a + 6.2832) % 6.2832, y) > d) { g = Math.max(g, base + y); break; }
        if (puff) kit.particles.emit({ x: p.x, y: p.y, z: p.z, life: 1.4, size: 1.3, grow: 1.5, r: 0.32, g: 0.28, b: 0.27, a: 0.5, drag: 0.5 });
        if (b.v.y < 0 && p.y < g + 0.6) { b.on = false; for (let k = 0; k < 24; k++) { const q = Math.random() * 6.28, s = 3 + Math.random() * 7; kit.particles.emit({ x: p.x, y: g + 0.6, z: p.z, vx: Math.cos(q) * s, vy: 3 + Math.random() * 7, vz: Math.sin(q) * s, life: 0.8 + Math.random() * 0.7, size: 0.8, grow: 0.4, r: k % 3 ? 2.6 : 0.4, g: k % 3 ? 0.9 : 0.36, b: 0.2, a: 0.85, drag: 0.7, gr: 9 }); } p.y = -30; }
      }
    } });
  }

  // ---------------------------------------------------------------- pirâmide com corredores em cruz e poço até o topo
  {
    const { x, z } = TEMPLE, y = 2.2, W = 5.4, Q = 'plaster';
    const ring = (s, y0, h, hole, cross) => { // andar quadrado de meio-lado s com poço no meio (e corredores em cruz nos de baixo)
      const w = hole / 2;
      if (cross) for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box(Q, x + a * (s + w) / 2, y0 + h / 2, z + b * (s + w) / 2, s - w, h, s - w);
      else { for (const a of [-1, 1]) { kit.box(Q, x + a * (s + w) / 2, y0 + h / 2, z, s - w, h, s * 2); kit.box(Q, x, y0 + h / 2, z + a * (s + w) / 2, hole, h, s - w); } }
    };
    ring(19, y, 3, W, true); ring(16.4, y + 3, 2.6, W, true); ring(13.8, y + 5.6, 2.8, W, false); ring(11.2, y + 8.4, 2.8, W, false); ring(8.6, y + 11.2, 2.8, W, false); ring(6.2, y + 14, 2, W, false);
    for (const a of [0, 1, 2, 3]) { const c = Math.cos(a * Math.PI / 2), s = Math.sin(a * Math.PI / 2); for (const e of [-1, 1]) { kit.box(Q, x + c * 13 - s * e * 4.6, y + 7.4, z + s * 13 + c * e * 4.6, a % 2 ? 1.2 : 15, 0.8, a % 2 ? 15 : 1.2, { rz: a % 2 ? 0 : -c * 0.85, rx: a % 2 ? s * 0.85 : 0, collide: false }); } kit.box('neonGold', x + c * 19.1, y + 5.9, z + s * 19.1, a % 2 ? 6 : 0.12, 0.3, a % 2 ? 0.12 : 6, { collide: false }); halos.push({ x: x + c * 9, y: y + 3, z: z + s * 9, r: 5, color: '#ff9a40', k: 0.35 }); }
    // templo no topo: quatro pilares e telhado
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box(Q, x + a * 4.4, y + 18, z + b * 4.4, 1.5, 4, 1.5); kit.box(Q, x, y + 20.6, z, 11.4, 1.2, 11.4); kit.box(Q, x, y + 21.8, z, 8, 1.2, 8); kit.box(Q, x, y + 23.6, z, 2, 2.6, 2);
    rubble(kit, x + 25, z + 8, 5, 18, H, [Q]); halos.push({ x, y: y + 10, z, r: 6, color: '#ffc060', k: 0.25 }); pools.push({ x, y: y + 0.36, z, r: 9, color: '#ff9a40', k: 0.35 });
  }

  // ---------------------------------------------------------------- cachoeira na lagoa
  {
    const tex = waterfallTexture(8); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2.4);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    let ex = LAG.x + 12; while (H(ex, LAG.z) < 23 && ex < LAG.x + 60) ex++;
    const top = V(ex + 1, H(ex + 2, LAG.z) + 0.4, LAG.z), bot = V(ex - 6, 0.1, LAG.z), len = top.distanceTo(bot);
    const g = new THREE.PlaneGeometry(9, len, 1, 8).rotateY(-Math.PI / 2).rotateZ(-Math.atan2(top.x - bot.x, top.y - bot.y));
    const m = new THREE.Mesh(g, mat); m.position.copy(top).add(bot).multiplyScalar(0.5); m.position.x -= 1.2; kit.scene.add(m); kit.meshes.push(m); kit.materials.set('__wfall', mat);
    kit.updaters.push(dt => { tex.offset.y += dt * 0.9; });
    smoke(kit, { x: bot.x - 1, y: 0.8, z: bot.z, rate: 16, size: 3, grow: 2.6, vy: 1.4, wind: [-1.4, 0], life: 1.8, color: [0.93, 0.97, 1], a: 0.26, near: 220 });
    kit.sounds.push({ pos: V(bot.x, 6, bot.z), kind: 'noise', level: 0.8, freq: 1300, range: 90 });
  }

  // ---------------------------------------------------------------- estrada, jipe e T-Rex
  const loop = new Path([[-122, 52], [-84, 36], [-34, 42], [8, 34], [48, 46], [70, 74], [58, 108], [20, 122], [-20, 114], [-62, 124], [-104, 116], [-130, 86]].map(([x, z]) => V(x, 0, z)), { step: 1.5, y: H });
  {
    const pos = [], uv = [], nor = [], idx = []; // faixa de terra acompanhando o chão
    for (let i = 0; i <= loop.n; i++) { const p = loop.pt(i), q = loop.pt(i + 1), d = q.clone().sub(loop.pt(i - 1)).setY(0).normalize(); for (const w of [-2.6, 0, 2.6]) { const x = p.x - d.z * w, z = p.z + d.x * w; pos.push(x, H(x, z) + 0.07, z); nor.push(0, 1, 0); uv.push(w * 0.2, i * 0.3); } if (i) { const b = i * 3; for (const s of [0, 1]) idx.push(b - 3 + s, b - 2 + s, b + s, b + s, b - 2 + s, b + 1 + s); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); kit.addGeometry('dirt', g, new THREE.Matrix4());
  }
  const dust = dustTrail(kit, { rate: 16, size: 1.1, a: 0.34 });
  const jp = cruise(kit, jeep(), { path: loop, speed: 9.4, offset: 30, lean: -0.12, boxes: [[2, 0.6, 0.95, 0, 0.95, 0], [0.6, 0.5, 0.75, -1.1, 1.9, 0]], onMove: (dt, t, o) => { o.position.y += Math.abs(Math.sin(t * 9)) * 0.06; dust(dt, t, o); } });
  kit.sounds.push({ pos: jp.position, kind: 'engine', level: 0.45, pitch: 0.42, slip: 0, range: 80 });
  const rex = trex(kit, { path: loop, speed: 9.4, offset: 14, ground: H });
  // manada, braquiossauros, pterossauros
  const circ = (x, z, rx, rz, n = 10) => new Path(Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832; return V(x + Math.cos(a) * rx, 0, z + Math.sin(a) * rz); }), { step: 2 });
  brachio(kit, { path: circ(112, 24, 26, 14), ground: H, speed: 1.7, scale: 1.05 }); brachio(kit, { path: circ(108, 26, 34, 20), ground: H, speed: 1.5, offset: 70, color: '#7a7458', scale: 0.92 }); brachio(kit, { path: circ(-120, -10, 22, 26), ground: H, speed: 1.6, offset: 20, color: '#5f7466' });
  placeStill(kit, triceratops(), [[-4, 78, 0.4], [6, 86, 2.6], [14, 74, 1.3], [24, 92, 4.4], [-2, 94, 5.6], [30, 78, 3.4]].map(([x, z, ry]) => ({ x, z, ry, y: H(x, z) - 0.05, s: 1.15 })));
  for (const [x, z] of [[-4, 78], [6, 86], [14, 74], [24, 92], [-2, 94], [30, 78]]) kit.collider({ type: 'cuboid', hx: 1.6, hy: 1.2, hz: 1.4 }, x, H(x, z) + 1.4, z, null);
  const air = (r, y, k) => new Path(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 6.2832 * k; return V(VC.x + Math.cos(a) * (r + 9 * Math.sin(i * 2.1)), y + 9 * Math.sin(i * 1.7), VC.z + Math.sin(a) * (r + 9 * Math.cos(i * 1.3)) + 14); }), { step: 2 });
  pterosaur(kit, { path: air(58, 82, 1), offset: 0, scale: 1.7 }); pterosaur(kit, { path: air(66, 74, 1), offset: 60, scale: 1.4, color: '#5a6a72', skin: '#86a0a8' }); pterosaur(kit, { path: air(74, 60, -1), offset: 120, scale: 1.6, color: '#7a3a2c', skin: '#c46a44' }); pterosaur(kit, { path: air(52, 96, -1), offset: 200, scale: 1.3 }); pterosaur(kit, { path: circ(60, 90, 70, 50), offset: 0, scale: 1.4 }).userData = {};

  // ---------------------------------------------------------------- portão gigante, cerca elétrica, torre de vigia, base
  {
    const z = 142, y = H(0, z) - 0.4;
    for (const s of [-1, 1]) { kit.box('concreteForm', s * 7.5, y + 7, z, 3.2, 14, 3.2); kit.box('wood', s * 5.2, y + 5.2, z - 3, 0.5, 9.6, 5.4, { ry: s * 0.5 }); kit.cyl('concreteForm', s * 7.5, y + 15, z, 1.2, 1.9, 2, { seg: 4, ry: Math.PI / 4 }); smoke(kit, { x: s * 7.5, y: y + 16.4, z, rate: 9, size: 0.8, vy: 2, life: 1.2, fire: true, a: 0.2, near: 160 }); halos.push({ x: s * 7.5, y: y + 16.8, z, r: 5, color: '#ff8a30', k: 0.6 }); kit.cyl('neonGold', s * 7.5, y + 16.2, z, 0.5, 0.9, 0.5, { seg: 8, collide: false }); }
    kit.box('wood', 0, y + 12.4, z, 12.4, 2.6, 0.7); kit.box('hullWhite', 0, y + 12.4, z + 0.42, 9, 0.24, 0.06, { collide: false });
    const sk = new Model(); sk.ball('#f0ead8', 0, 0, 0, 0.9, { sx: 1.3, seg: 9, rows: 7 }).box('#f0ead8', 1.3, -0.2, 0, 1.7, 0.6, 0.8).ball('#2a2018', 0.35, 0.15, 0.62, 0.24).ball('#2a2018', 0.35, 0.15, -0.62, 0.24); const so = spawnModel(kit, sk.build()); so.position.set(0, y + 14.6, z + 0.3); so.rotation.y = -Math.PI / 2;
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const x = s * (13 + i * 7.5), g = H(x, z - i * 1.2), x2 = s * (13 + (i + 1) * 7.5), zz = z - i * 1.2, g2 = H(x2, zz - 1.2); if (g < 0.4) break; kit.cyl('steel', x, g + 2.6, zz, 0.14, 0.18, 6, { seg: 6 }); kit.box('lampRed', x, g + 5.8, zz, 0.2, 0.2, 0.2, { collide: false }); if (i < 8 && g2 > 0.4) for (const h of [1.2, 2.6, 4, 5.2]) kit.beam('steel', V(x, g + h, zz), V(x2, g2 + h, zz - 1.2), 0.03, { seg: 3 }); }
    const tx = 34, tz = 134, ty = H(tx, tz); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { kit.beam('wood', V(tx + a * 2.8, ty - 1, tz + b * 2.8), V(tx + a * 2, ty + 15, tz + b * 2), 0.2, { square: true }); kit.beam('wood', V(tx + a * 2, ty + 15, tz + b * 2), V(tx + a * 2, ty + 18.4, tz + b * 2), 0.12); } kit.box('wood', tx, ty + 15, tz, 5.4, 0.3, 5.4); kit.cyl('corrugatedRust', tx, ty + 19.2, tz, 0.2, 4.2, 1.8, { seg: 4, ry: Math.PI / 4 }); people(kit, [{ x: tx, y: ty + 15.2, z: tz, ry: 1.5 }]);
    for (const [x, zz, c] of [[-26, 150, 'containerGreen'], [-38, 148, 'containerOrange']]) { const g = H(x, zz); kit.box(c, x, g + 1.7, zz, 9, 3.2, 4.4, { ry: 0.1 }); kit.box('corrugated', x, g + 3.6, zz, 10, 0.2, 5.6, { ry: 0.1 }); }
    people(kit, [[-20, 150], [-30, 154], [4, 156], [-6, 152], [22, 148]].map(([x, zz]) => ({ x, z: zz }))); flags(kit, [{ x: -16, y: H(-16, 148) + 9, z: 148, w: 2.6, h: 1.6, color: '#c8402a', color2: '#f0c23a' }]); kit.cyl('steel', -16, H(-16, 148) + 4.6, 148, 0.05, 0.07, 9.2, { seg: 5 });
  }
  // ponte de corda sobre a lagoa
  {
    const a = V(LAG.x - 4, 0, LAG.z - 36), b = V(LAG.x - 10, 0, LAG.z + 36); a.y = H(a.x, a.z) + 6; b.y = H(b.x, b.z) + 6; let p = null; const n = 40, d = b.clone().sub(a).setY(0).normalize(), ry = Math.atan2(-d.z, d.x);
    for (const e of [a, b]) for (const s of [-1, 1]) kit.cyl('wood', e.x - d.z * s * 1.1, e.y - 2.6, e.z + d.x * s * 1.1, 0.22, 0.26, 8, { seg: 7 });
    for (let i = 0; i <= n; i++) { const q = a.clone().lerp(b, i / n); q.y -= Math.sin(i / n * Math.PI) * 4.5; kit.box('wood', q.x, q.y, q.z, 0.9, 0.08, 2, { ry }); if (p) for (const s of [-1, 1]) { const o = V(-d.z * s, 0, d.x * s); kit.beam('wood', p.clone().add(o).setY(p.y + 1.1), q.clone().add(o).setY(q.y + 1.1), 0.05, { seg: 4 }); kit.beam('wood', p.clone().add(o), q.clone().add(o), 0.06, { seg: 4, collide: false }); if (i % 4 === 0) kit.beam('wood', q.clone().add(o), q.clone().add(o).setY(q.y + 1.1), 0.03, { seg: 3, collide: false }); } p = q; }
  }
  // esqueleto gigante: costelas para atravessar
  {
    const x = -96, z = 78, y = H(x, z); for (let i = 0; i < 9; i++) { const r = 3.6 * Math.sin((i + 1.5) / 11 * Math.PI) + 0.8, px = x + i * 2.5; let p = null; for (let k = 0; k <= 9; k++) { const a = -0.35 + k / 9 * (Math.PI + 0.7), q = V(px + Math.sin(a) * 0.5, y + 1.2 + Math.sin(a) * r * 1.15, z + Math.cos(a) * r); if (p) kit.beam('hullWhite', p, q, 0.17 - Math.abs(k - 5) * 0.012, { seg: 5 }); p = q; } if (i) kit.beam('hullWhite', V(px - 2.5, y + 1.4 + 1.15 * (3.6 * Math.sin((i + 0.5) / 11 * Math.PI) + 0.8), z), V(px, y + 1.4 + r * 1.15, z), 0.32, { seg: 6 }); }
    kit.rock('hullWhite', x - 5, y + 1.6, z, 5.5, 3.4, 3, { rough: 0.2, ry: 0 });
  }

  // ---------------------------------------------------------------- selva
  const roadD = (x, z) => { let m = 1e9; for (let i = 0; i < loop.n; i += 4) { const p = loop.pts[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const ok = (x, z) => H(x, z) > 1.3 && Math.hypot(x - VC.x, z - VC.z) > VC.r0 + 10 && Math.max(Math.abs(x - TEMPLE.x), Math.abs(z - TEMPLE.z)) > 25 && roadD(x, z) > 6.5 && !(Math.abs(x) < 14 && z > 122) && !(x > -16 && x < 42 && z > 62 && z < 102) && Math.abs(z - LAG.z) + Math.abs(x - LAG.x - 18) > 16 && !(Math.hypot(x - 112, z - 24) < 32) && !(Math.hypot(x + 120, z + 10) < 28) && !(x > -104 && x < -70 && Math.abs(z - 78) < 8) && !(z > 126 && Math.abs(x) < 46);
  kit.trees(scatter(R, Math.round(430 * veg) + 60, -210, -230, 220, 200, ok).map(p => { const low = H(p.x, p.z) < 3.4; return { ...p, s: low ? 0.8 + R() * 0.5 : 0.8 + R() * 0.9, type: low || R() < 0.42 ? 'palm' : 'oak' }; }).concat(scatter(R, Math.round(300 * veg), -200, -220, 210, 190, ok).map(p => ({ ...p, s: 0.7 + R() * 1.1, type: 'bush' }))));
  if (settings.get('graphics.grass')) kit.grass(scatter(R, Math.round(2800 * veg), -150, 10, 170, 150, (x, z) => H(x, z) > 2.2 && roadD(x, z) > 3.4 && Math.max(Math.abs(x - TEMPLE.x), Math.abs(z - TEMPLE.z)) > 20).map(p => ({ ...p, s: 0.8 + R() * 0.8 })));
  for (let i = 0; i < 46; i++) { const a = R() * 6.28, d = VC.r0 + 2 + R() * 26, x = VC.x + Math.cos(a) * d, z = VC.z + Math.sin(a) * d, s = 1 + R() * 3.4; if (H(x, z) > 0 && TUN.every(t => Math.hypot(x - VC.x - Math.cos(t) * d, z - VC.z - Math.sin(t) * d) > 12)) kit.rock('lavaRock', x, H(x, z) + s * 0.15, z, s * 1.4, s, s * 1.2); }
  birds(kit, { x: 60, y: 34, z: 100, r: 40, n: 12, size: 0.8, color: '#e8482a', tip: '#2a6fd0' });
  glows(kit, halos); glows(kit, pools, { flat: true });

  const goal = chase(settings, { key: 'dino', targets: [rex.position, jp.position], name: tk('T-REX'), near: 8, mid: 14, far: 26, lift: 3 });
  const sz = 154, sy = H(0, sz);
  kit.box('wood', 0, sy + 0.05, sz, 2.4, 0.16, 2.4);
  const inLava = p => p.y < 3.6 && Math.hypot(p.x - VC.x, p.z - VC.z) < 19.2;
  return { lava: inLava, update: goal.update, onRespawn: goal.onRespawn, spawn: { pos: V(0, sy + 0.4, sz), yaw: 0 }, pilot: V(4, 0, sz + 3), orbit: 120 };
}
