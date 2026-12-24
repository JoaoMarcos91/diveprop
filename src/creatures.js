// Bichos grandes: dragão (corpo articulado que ondula pelo caminho e cospe fogo), cavalo com
// cavaleiro, pterossauro e dinossauros que andam.
import * as THREE from 'three';
import { Model, spawnModel } from './movers.js';
import { person } from './vehicles.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const V3 = p => new THREE.Vector3(...p);

/** Triângulos/quadriláteros visíveis dos dois lados (membranas de asa). */
export function membrane(m, color, polys) {
  for (const pts of polys) {
    const P = pts.map(V3), n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize(), pos = [], nor = [], idx = [];
    for (const s of [1, -1]) { const b = pos.length / 3; for (const p of P) { pos.push(p.x, p.y, p.z); nor.push(n.x * s, n.y * s, n.z * s); } for (let i = 1; i < P.length - 1; i++) s > 0 ? idx.push(b, b + i, b + i + 1) : idx.push(b, b + i + 1, b + i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    m.geo(color, g);
  }
  return m;
}

/** Asa em duas partes (braço e mão), para bater de forma natural. side = ±1 (direita/esquerda). */
function wing(kit, parent, side, { bone, skin, skin2, a, b, chord, x = 0, y = 0, z = 0 }) {
  const s = side, inner = new Model(), outer = new Model();
  inner.beam(bone, [0, 0, 0], [0.9, 0.15, s * a], 0.16, 6);
  membrane(inner, skin, [[[0, 0, 0], [0.9, 0.15, s * a], [-chord * 0.86, 0, s * a * 0.86], [-chord * 0.7, 0, s * 0.3]]]);
  for (const [px, pz] of [[-chord, b * 0.16], [-chord * 0.72, b * 0.62], [-chord * 0.2, b]]) outer.beam(bone, [0, 0, 0], [px, 0, s * pz], 0.07, 5);
  membrane(outer, skin2, [[[0, 0, 0], [-chord * 0.86 - 0.9, -0.15, -s * a * 0.14], [-chord, 0, s * b * 0.16]], [[0, 0, 0], [-chord, 0, s * b * 0.16], [-chord * 0.72, 0, s * b * 0.62]], [[0, 0, 0], [-chord * 0.72, 0, s * b * 0.62], [-chord * 0.2, 0, s * b]]]);
  outer.geo(bone, new THREE.ConeGeometry(0.09, 0.6, 5), 0.3, 0, 0, { rz: -Math.PI / 2 });
  const i = spawnModel(kit, inner.build(), { parent }), o = spawnModel(kit, outer.build(), { parent: i });
  i.position.set(x, y, z * s); o.position.set(0.9, 0.15, s * a);
  return (t, amp, glide) => { i.rotation.x = -s * (Math.sin(t) * amp + 0.12 + glide * 0.12); o.rotation.x = -s * (Math.sin(t - 1.0) * amp * 0.9 - glide * 0.1); };
}

/** Dragão voando por um caminho. Devolve { head, body } (posições, para a perseguição). */
export function dragon(kit, { path, speed = 13, color = '#8e1f1c', belly = '#d9a45a', skin = '#c4481e', skin2 = '#a8361a', scale: S = 1 }) {
  const K = '#2a1a18', segs = [], root = spawnModel(kit, {}), add = (off, m, wob = 1) => { const o = spawnModel(kit, m.build(), { parent: root }); segs.push({ o, off: off * S, wob }); o.scale.setScalar(S); return o; };
  const spike = (m, x, y, h) => m.geo(K, new THREE.ConeGeometry(0.13 * h, 0.75 * h, 5), x, y, 0, { rz: 0.5 });
  const H = new Model();
  H.box(color, 0.1, 0.1, 0, 1.5, 0.85, 1.05).profile(color, [[0.7, -0.15], [2.3, -0.12], [2.45, 0.12], [1.9, 0.42], [0.7, 0.52]], 0.78).box(color, 0.55, 0.55, 0.36, 0.7, 0.2, 0.24).box(color, 0.55, 0.55, -0.36, 0.7, 0.2, 0.24);
  for (const s of [-1, 1]) { H.box('!#ffd21e', 0.75, 0.38, s * 0.45, 0.26, 0.16, 0.1).beam(K, [-0.3, 0.4, s * 0.35], [-1.5, 1.15, s * 0.7], 0.12, 6).beam(K, [-1.5, 1.15, s * 0.7], [-2.1, 1.0, s * 0.75], 0.06, 5).box(K, 2.3, 0.16, s * 0.2, 0.14, 0.12, 0.14); for (let i = 0; i < 4; i++) H.geo('#f4f0e0', new THREE.ConeGeometry(0.06, 0.24, 4), 1.1 + i * 0.36, -0.22, s * 0.32, { rx: Math.PI }); }
  const head = add(0, H, 0.6);
  const J = new Model(); J.profile(color, [[0, -0.2], [1.6, -0.12], [1.55, 0.02], [0, 0.06]], 0.66).box('#c23a3a', 0.8, 0.05, 0, 1.2, 0.05, 0.3); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) J.geo('#f4f0e0', new THREE.ConeGeometry(0.05, 0.2, 4), 0.5 + i * 0.4, 0.12, s * 0.27);
  const jaw = spawnModel(kit, J.build(), { parent: head }); jaw.position.set(0.55, -0.2, 0);
  [[1.5, 0.62], [2.8, 0.7], [4.1, 0.8], [5.5, 0.98]].forEach(([off, r]) => { const m = new Model(); m.ball(color, 0, 0, 0, r, { sx: 1.55, seg: 9, rows: 7 }).ball(belly, 0, -r * 0.26, 0, r * 0.86, { sx: 1.5, seg: 8, rows: 6 }); spike(m, 0, r * 1.15, 1); add(off, m); });
  const B = new Model();
  B.ball(color, 0, 0, 0, 1.75, { sx: 1.95, sy: 0.95, seg: 14, rows: 10 }).ball(belly, 0, -0.42, 0, 1.5, { sx: 1.95, sy: 0.9, seg: 12, rows: 8 });
  for (let i = -2; i <= 2; i++) spike(B, i * 1.2, 1.75 - Math.abs(i) * 0.18, 1.35);
  for (const s of [-1, 1]) for (const [x, l] of [[1.6, 0.9], [-2.0, 1.2]]) { B.ball(color, x, -0.8, s * 1.05, 0.62, { sx: 1.4, seg: 8, rows: 6 }).beam(color, [x, -1, s * 1.1], [x - 1.2 * l, -1.75, s * 1.15], 0.24, 6).beam(K, [x - 1.2 * l, -1.75, s * 1.15], [x - 0.75 * l, -2.1, s * 1.15], 0.13, 5); }
  const body = add(8.2, B, 0.9);
  [[11.6, 1.18], [13.1, 0.98], [14.5, 0.8], [15.8, 0.64], [17.0, 0.5], [18.1, 0.38], [19.1, 0.28]].forEach(([off, r]) => { const m = new Model(); m.ball(color, 0, 0, 0, r, { sx: 1.75, seg: 8, rows: 6 }).ball(belly, 0, -r * 0.24, 0, r * 0.84, { sx: 1.7, seg: 7, rows: 5 }); spike(m, 0, r * 1.1, 0.5 + r * 0.7); add(off, m, 1.3); });
  const T = new Model(); membrane(T, skin, [[[0.6, 0, 0], [-0.4, 0, 0.75], [-1.7, 0, 0], [-0.4, 0, -0.75]]]); T.beam(K, [0.6, 0, 0], [-1.7, 0, 0], 0.09, 5); add(20.0, T, 1.6);
  const W = [1, -1].map(s => wing(kit, body, s, { bone: K, skin, skin2, a: 4.6, b: 6.2, chord: 3.8, x: 1.3, y: 0.95, z: 1.0 }));

  const src = { pos: body.position, kind: 'noise', level: 0.3, freq: 420, range: 95 }, roar = { pos: head.position, kind: 'noise', level: 0, freq: 1100, range: 130 }, growl = { pos: head.position, kind: 'engine', level: 0, pitch: 0.05, slip: 0, range: 130 };
  kit.sounds.push(src, roar, growl);
  let s = 0, fl = 0, bank = 0, fire = 6, acc = 0;
  const update = (dt, t) => {
    s = path.wrap(s + speed * dt);
    const climb = path.at(s, _a, _d) && _d.y;
    fl += dt * (3.4 + Math.max(-1.6, climb * 6)); // sobe batendo forte, desce planando
    bank += (Math.max(-0.75, Math.min(0.75, path.curv(s) * speed * speed * 0.075)) - bank) * (1 - Math.exp(-dt * 2));
    for (const g of segs) {
      path.at(s - g.off + 0.7, _a); path.at(s - g.off - 0.7, _b);
      const w = Math.sin(t * 2.4 - g.off * 0.34) * 0.32 * g.wob * S;
      g.o.position.copy(_a).add(_b).multiplyScalar(0.5); g.o.position.y += w;
      _d.copy(_a).sub(_b).normalize();
      g.o.rotation.set(-bank, Math.atan2(-_d.z, _d.x), Math.asin(_d.y) + Math.cos(t * 2.4 - g.off * 0.34) * 0.1 * g.wob, 'YZX');
    }
    const glide = Math.max(0, -climb * 2);
    for (const w of W) w(fl, 0.62 * (1 - Math.min(0.7, glide)), glide);
    src.level = 0.12 + 0.4 * Math.max(0, -Math.cos(fl));
    // fogo a cada ~9 s
    if ((fire -= dt) < 0) fire = 9 + Math.random() * 3;
    const on = fire < 2.4 && fire > 0.2; jaw.rotation.z = -(on ? 0.55 : fire < 3.2 ? 0.35 : 0.08 + 0.05 * Math.sin(t * 2));
    roar.level = on ? 0.95 : 0; growl.level = fire < 3.4 && fire > 2.0 ? 0.9 : 0; growl.pitch = 0.03 + 0.05 * Math.sin(t * 9);
    if (!on || (kit.camPos && kit.camPos.distanceToSquared(head.position) > 240 * 240)) return;
    acc += dt * 75; path.at(s + 1, _a, _d); _d.y -= 0.12;
    while (acc > 1) { acc--; const v = speed + 17 + Math.random() * 6, j = () => (Math.random() - 0.5) * 3.2; kit.particles.emit({ x: head.position.x + _d.x * 2.4 * S, y: head.position.y - 0.15, z: head.position.z + _d.z * 2.4 * S, vx: _d.x * v + j(), vy: _d.y * v + j(), vz: _d.z * v + j(), life: 0.55 + Math.random() * 0.5, size: 0.5, grow: 3.4, r: 2.7, g: 1.0 + Math.random() * 0.7, b: 0.18, a: 0.75, drag: 1.5, gr: -3 }); }
  };
  // colisão: cabeça e corpo (a cauda e as asas deixam passar)
  kit.movers.add({ obj: head, boxes: [[1.6 * S, 0.6 * S, 0.6 * S, 0.8 * S, 0.1 * S, 0]], update });
  kit.movers.add({ obj: body, boxes: [[3.1 * S, 1.4 * S, 1.4 * S, 0, 0, 0]] });
  return { head: head.position, body: body.position };
}

/** Cavalo com cavaleiro (nariz em +X). */
export function knight(color = '#f0ece4', cloth = '#b8262c') {
  const m = new Model();
  m.box(color, 0, 1.25, 0, 1.7, 0.75, 0.6).box(color, 0.95, 1.85, 0, 0.45, 1.0, 0.36, { rz: -0.5 }).box(color, 1.35, 2.25, 0, 0.75, 0.32, 0.3, { rz: -0.25 }).box('#2a2018', 0.75, 2.05, 0, 0.18, 0.9, 0.12, { rz: -0.5 }).beam('#2a2018', [-0.85, 1.5, 0], [-1.25, 0.8, 0], 0.09, 5);
  m.box(cloth, -0.05, 1.2, 0, 1.3, 0.92, 0.66).box('#e8b22a', -0.05, 0.78, 0, 1.32, 0.12, 0.68);
  for (const [x, f] of [[0.65, 0.35], [-0.65, -0.35]]) for (const s of [-1, 1]) m.box(color, x + f * s, 0.45, s * 0.2, 0.16, 0.95, 0.16, { rz: f * s });
  m.box('#a8b0ba', -0.05, 2.05, 0, 0.34, 0.75, 0.5).ball('#c8d0da', -0.05, 2.62, 0, 0.2, { seg: 8, rows: 6 }).box(cloth, -0.18, 2.88, 0, 0.3, 0.14, 0.08).box(cloth, 0.12, 1.95, 0.42, 0.08, 0.7, 0.5);
  m.beam('#c89a5a', [-0.8, 1.9, -0.36], [2.6, 2.1, -0.3], 0.05, 5);
  return m.build();
}

// ---------------------------------------------------------------------------------- dinossauros
/** Bicho que anda por um caminho: corpo + pernas com balanço. legs: [{ o, ph, amp, knee? }] */
function walkPath(kit, root, legs, { path, speed, offset = 0, ground, stride, bob = 0.1, boxes, onMove }) {
  let s = offset;
  kit.movers.add({ obj: root, boxes, update(dt, t, drone) {
    s = path.wrap(s + speed * dt);
    path.at(s, _a, _d);
    const ph = s / stride * Math.PI * 2, yaw = Math.atan2(-_d.z, _d.x);
    const L = 2.2, f = ground(_a.x + _d.x * L, _a.z + _d.z * L), b = ground(_a.x - _d.x * L, _a.z - _d.z * L);
    root.position.set(_a.x, Math.min(ground(_a.x, _a.z), (f + b) / 2 + 0.3) + Math.abs(Math.sin(ph)) * bob, _a.z);
    root.rotation.set(Math.sin(ph) * 0.03, yaw, Math.atan2(f - b, L * 2) * 0.7, 'YZX');
    for (const g of legs) { const w = Math.sin(ph + g.ph); g.o.rotation.z = w * g.amp + (g.rest || 0); if (g.knee) g.knee.rotation.z = -Math.max(0, Math.cos(ph + g.ph)) * g.amp * 1.5 + (g.kneeRest || 0); }
    onMove?.(dt, t, root, ph, drone);
  } });
}

/** Braquiossauro: ~20 m, dá para passar voando por baixo da barriga. */
export function brachio(kit, { path, speed = 1.6, offset = 0, ground, color = '#6f7f5a', belly = '#a8a884', scale: S = 1 }) {
  const m = new Model();
  m.ball(color, 0, 6.3, 0, 2.3, { sx: 1.75, sz: 0.92, seg: 14, rows: 10 }).ball(belly, 0, 5.75, 0, 2.05, { sx: 1.6, sz: 0.85, seg: 12, rows: 8 });
  [[-3.9, 6.5, 1.5], [-5.4, 6.2, 1.12], [-6.9, 5.6, 0.82], [-8.3, 4.8, 0.58], [-9.6, 4.1, 0.4], [-10.8, 3.6, 0.26]].forEach(([x, y, r]) => m.ball(color, x, y, 0, r, { sx: 1.35, seg: 9, rows: 7 }));
  const root = spawnModel(kit, m.build()); root.scale.setScalar(S);
  const N = new Model(); [[0, 0, 1.35], [0.9, 1.1, 1.1], [1.7, 2.4, 0.9], [2.4, 3.8, 0.76], [3.0, 5.2, 0.66], [3.5, 6.6, 0.58], [4.0, 7.9, 0.52]].forEach(([x, y, r]) => N.ball(color, x, y, 0, r, { sy: 1.35, seg: 9, rows: 7 }));
  N.ball(color, 4.75, 8.6, 0, 0.62, { sx: 1.55, seg: 9, rows: 7 }).ball(color, 4.6, 9.05, 0, 0.34, { seg: 7, rows: 5 }).box('#2a2a20', 5.55, 8.4, 0, 0.3, 0.06, 0.6); for (const s of [-1, 1]) N.ball('#101010', 4.95, 8.85, s * 0.46, 0.1, { seg: 6, rows: 5 });
  const neck = spawnModel(kit, N.build(), { parent: root }); neck.position.set(3.2, 7.0, 0);
  const lg = new Model(); lg.cyl(color, 0, -2.4, 0, 0.78, 0.56, 5.4, { seg: 9 }).cyl('#4a5040', 0, -5.1, 0, 0.6, 0.74, 0.6, { seg: 9 }); const lgeo = lg.build();
  const legs = [[2.1, 1.25, 0], [2.1, -1.25, Math.PI], [-2.2, 1.25, Math.PI * 1.5], [-2.2, -1.25, Math.PI / 2]].map(([x, z, ph]) => { const o = spawnModel(kit, lgeo, { parent: root }); o.position.set(x, 5.5, z); return { o, ph, amp: 0.26 }; });
  walkPath(kit, root, legs, { path, speed, offset, ground, stride: 6.5 * S, bob: 0.12, boxes: [[3.9, 1.7, 1.9, 0, 6.2, 0], [3.4, 0.7, 0.7, -7.2, 5.4, 0], [1.2, 2.4, 0.8, 4.6, 9.4, 0], [1.1, 2.2, 0.7, 6.4, 13.6, 0], [1.1, 0.6, 0.6, 7.9, 15.6, 0], ...[[2.1, 1.25], [2.1, -1.25], [-2.2, 1.25], [-2.2, -1.25]].map(([x, z]) => [0.6, 2.4, 0.6, x, 2.6, z])].map(b => b.map(v => v * S)), onMove: (dt, t) => { neck.rotation.z = Math.sin(t * 0.31 + offset) * 0.22 - 0.1; neck.rotation.y = Math.sin(t * 0.23 + offset) * 0.3; } });
  return root;
}

/** Tiranossauro correndo, com a boca abrindo. */
export function trex(kit, { path, speed = 9, offset = 0, ground, color = '#6a4f32', belly = '#b89a6a', scale: S = 1.35 }) {
  const m = new Model(), K = '#3a2a1c';
  m.ball(color, 0, 3.5, 0, 1.15, { sx: 1.75, seg: 12, rows: 9 }).ball(belly, 0.3, 3.2, 0, 1.0, { sx: 1.6, seg: 10, rows: 7 }).ball(color, 1.7, 4.2, 0, 0.85, { sx: 1.25, sy: 1.1, seg: 10, rows: 7 });
  [[-1.9, 3.6, 0.88], [-3.0, 3.65, 0.66], [-4.0, 3.7, 0.48], [-4.9, 3.72, 0.33], [-5.8, 3.72, 0.2]].forEach(([x, y, r]) => m.ball(color, x, y, 0, r, { sx: 1.6, seg: 9, rows: 6 }));
  for (let i = 0; i < 6; i++) m.box(K, 1.5 - i * 0.75, 4.85 - Math.abs(i - 1.5) * 0.12, 0, 0.45, 0.16, 0.5);
  for (const s of [-1, 1]) m.beam(color, [1.7, 3.6, s * 0.65], [2.3, 3.1, s * 0.75], 0.13, 5).beam(K, [2.3, 3.1, s * 0.75], [2.55, 3.2, s * 0.7], 0.07, 4);
  const root = spawnModel(kit, m.build()); root.scale.setScalar(S);
  const H = new Model(); H.ball(color, 0.1, 0.1, 0, 0.72, { sx: 1.2, seg: 10, rows: 7 }).profile(color, [[0.2, -0.1], [2.1, -0.05], [2.2, 0.35], [1.4, 0.72], [0.2, 0.75]], 0.95).box(K, 0.95, 0.75, 0.38, 0.5, 0.16, 0.2).box(K, 0.95, 0.75, -0.38, 0.5, 0.16, 0.2);
  for (const s of [-1, 1]) { H.box('!#ffd21e', 0.95, 0.55, s * 0.49, 0.2, 0.15, 0.06); for (let i = 0; i < 6; i++) H.geo('#f4f0e0', new THREE.ConeGeometry(0.06, 0.26, 4), 0.75 + i * 0.25, -0.18, s * 0.4, { rx: Math.PI }); }
  const head = spawnModel(kit, H.build(), { parent: root }); head.position.set(2.7, 4.75, 0);
  const J = new Model(); J.profile(color, [[0, -0.32], [1.75, -0.2], [1.75, 0], [0, 0.05]], 0.8).box('#b83a3a', 0.9, 0.04, 0, 1.4, 0.05, 0.5); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) J.geo('#f4f0e0', new THREE.ConeGeometry(0.05, 0.2, 4), 0.6 + i * 0.26, 0.12, s * 0.32);
  const jaw = spawnModel(kit, J.build(), { parent: head }); jaw.position.set(0.3, -0.12, 0);
  const T = new Model(); T.ball(color, 0, -0.55, 0, 0.62, { sy: 1.6, sz: 0.75, seg: 9, rows: 7 }); const tg = T.build();
  const F = new Model(); F.beam(color, [0, 0, 0], [-0.45, -1.25, 0], 0.24, 7).beam(color, [-0.45, -1.25, 0], [0.05, -1.75, 0], 0.17, 6); for (const z of [-0.2, 0, 0.2]) F.beam(K, [0, -1.75, 0], [0.75, -1.85, z * 1.8], 0.1, 5); const fg = F.build();
  const legs = [[0.72, 0], [-0.72, Math.PI]].map(([z, ph]) => { const o = spawnModel(kit, tg, { parent: root }), k = spawnModel(kit, fg, { parent: o }); o.position.set(-0.1, 3.2, z); k.position.set(0.25, -1.35, 0); return { o, ph, amp: 0.62, knee: k, rest: 0.12 }; });
  const roar = { pos: root.position, kind: 'engine', level: 0, pitch: 0.06, slip: 0, range: 120 }, step = { pos: root.position, kind: 'noise', level: 0, freq: 140, range: 90 };
  kit.sounds.push(roar, step);
  let wait = 5;
  walkPath(kit, root, legs, { path, speed, offset, ground, stride: 5.6 * S, bob: 0.3, boxes: [[2.0, 1.1, 1.0, 0.4, 3.7, 0], [1.4, 0.7, 0.55, 3.8, 4.95, 0], [2.0, 0.45, 0.45, -3.6, 3.7, 0], [0.45, 1.4, 0.95, 0, 1.4, 0]].map(b => b.map(v => v * S)), onMove: (dt, t, o, ph) => {
    if ((wait -= dt) < 0) wait = 8 + Math.random() * 5;
    const on = wait < 1.8; jaw.rotation.z = -(on ? 0.7 : 0.14 + 0.1 * Math.sin(ph)); head.rotation.z = on ? 0.25 : Math.sin(ph * 2) * 0.05;
    roar.level = on ? 1 : 0; roar.pitch = 0.02 + 0.12 * Math.max(0, wait / 1.8) + 0.03 * Math.sin(t * 40); step.level = Math.max(0, Math.sin(ph * 2) - 0.7) * 3;
  } });
  return root;
}

export function triceratops(color = '#7a6a4e') {
  const m = new Model(), K = '#4a3e2c';
  m.ball(color, 0, 1.55, 0, 1.05, { sx: 1.65, seg: 11, rows: 8 }).ball(color, -1.9, 1.3, 0, 0.5, { sx: 1.9, seg: 8, rows: 6 }).ball(color, 1.75, 1.45, 0, 0.62, { sx: 1.35, seg: 9, rows: 7 }).geo(K, new THREE.CylinderGeometry(1.05, 0.7, 0.16, 12), 1.35, 1.95, 0, { rz: Math.PI / 2 - 0.45 });
  for (const s of [-1, 1]) { m.beam('#f0e8d0', [1.7, 1.95, s * 0.35], [2.9, 2.5, s * 0.45], 0.1, 6); for (const x of [0.9, -0.9]) m.cyl(color, x, 0.55, s * 0.6, 0.26, 0.3, 1.1, { seg: 7 }); }
  m.beam('#f0e8d0', [2.35, 1.6, 0], [2.75, 2.05, 0], 0.09, 5).geo(K, new THREE.ConeGeometry(0.24, 0.45, 6), 2.55, 1.2, 0, { rz: -2 });
  return m.build();
}

/** Pterossauro voando em volta de um ponto. */
export function pterosaur(kit, { path, speed = 11, offset = 0, color = '#8a6a4a', skin = '#c08a54', scale: S = 1 }) {
  const m = new Model();
  m.ball(color, 0, 0, 0, 0.42, { sx: 2.1, seg: 9, rows: 6 }).beam(color, [0.8, 0.1, 0], [1.5, 0.35, 0], 0.17, 6).ball(color, 1.65, 0.42, 0, 0.27, { sx: 1.3, seg: 8, rows: 6 }).geo('#e0b060', new THREE.ConeGeometry(0.16, 1.5, 5), 2.6, 0.36, 0, { rz: -Math.PI / 2 }).geo('#c8402a', new THREE.ConeGeometry(0.13, 1.2, 4), 1.05, 0.82, 0, { rz: 1.05 }).beam(color, [-0.8, 0, 0.12], [-1.6, -0.1, 0.25], 0.06, 4).beam(color, [-0.8, 0, -0.12], [-1.6, -0.1, -0.25], 0.06, 4);
  const o = spawnModel(kit, m.build()); o.scale.setScalar(S);
  const W = [1, -1].map(s => wing(kit, o, s, { bone: color, skin, skin2: skin, a: 1.7, b: 2.9, chord: 1.25, x: 0.35, y: 0.18, z: 0.2 }));
  let s = offset, bank = 0, fl = offset;
  kit.movers.add({ obj: o, boxes: [[1.6 * S, 0.4 * S, 0.45 * S, 0.4 * S, 0.1 * S, 0]], update(dt, t) {
    s = path.wrap(s + speed * dt); path.at(s, _a, _d);
    const gl = Math.max(0, Math.sin(t * 0.5 + offset)) * 0.8;
    fl += dt * 6 * (1 - gl * 0.8);
    bank += (Math.max(-0.8, Math.min(0.8, path.curv(s) * speed * speed * 0.09)) - bank) * (1 - Math.exp(-dt * 2));
    o.position.copy(_a); o.rotation.set(-bank, Math.atan2(-_d.z, _d.x), Math.asin(_d.y), 'YZX');
    for (const w of W) w(fl, 0.6 * (1 - gl), gl * 0.5);
  } });
  return o;
}

export function jeep(color = '#c8a020') {
  const m = new Model(), D = '#26272b';
  m.box(color, 0, 0.95, 0, 3.9, 0.55, 1.75).box(color, 1.3, 1.3, 0, 1.3, 0.3, 1.6).box('#3a8a3a', 0, 1.0, 0, 3.94, 0.16, 1.79).box(D, 0.55, 1.65, 0, 0.08, 0.7, 1.5, { rz: -0.25 }).box(D, 2.05, 0.75, 0, 0.2, 0.4, 1.9).box('!#fff4d0', 1.98, 1.2, 0.55, 0.08, 0.22, 0.24).box('!#fff4d0', 1.98, 1.2, -0.55, 0.08, 0.22, 0.24).box('!#ff2a1c', -1.97, 1.05, 0.7, 0.06, 0.16, 0.2).box('!#ff2a1c', -1.97, 1.05, -0.7, 0.06, 0.16, 0.2);
  for (const s of [-1, 1]) { m.beam(D, [-0.5, 1.2, s * 0.8], [-0.6, 2.3, s * 0.75], 0.06, 5).beam(D, [-1.8, 1.2, s * 0.8], [-1.7, 2.2, s * 0.75], 0.06, 5).beam(D, [-0.6, 2.3, s * 0.75], [-1.7, 2.2, s * 0.75], 0.06, 5); for (const x of [-1.25, 1.25]) m.cyl('#17171a', x, 0.45, s * 0.85, 0.45, 0.45, 0.32, { rx: Math.PI / 2, seg: 12 }).cyl('#b8bcc0', x, 0.45, s * 1.02, 0.22, 0.22, 0.04, { rx: Math.PI / 2, seg: 8 }); }
  m.beam(D, [-0.6, 2.3, -0.75], [-0.6, 2.3, 0.75], 0.06, 5); person(m, 0.05, 1.05, 0.4, '#e8d8a8', true); person(m, -1.2, 1.15, -0.2, '#4a6a3a', true, { cheer: true });
  return m.build();
}
