// Cenário: Base Lunar — gravidade 1/6, céu preto com a Terra, cúpulas ocas com jardim, corredor de
// tubos para atravessar, foguete que decola e pousa, antena gigante, rovers pulando nas crateras,
// chuva de meteoros e um disco voador (o alvo da perseguição).
import * as THREE from 'three';
import { fbm, noise2 } from '../kit.js';
import { V, smooth, scatter, panel } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { cruise, placeStill } from '../vehicles.js';
import { glows, flags } from '../life.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';

const CRATERS = [[95, -70, 46, 13], [-120, 40, 38, 10], [30, 120, 26, 7], [-60, -120, 34, 10], [150, 60, 30, 8], [-20, 78, 9, 2.4], [62, 38, 11, 3], [-74, -36, 12, 3], [-190, -90, 60, 18], [190, -170, 70, 22], [40, 210, 55, 16], [-170, 190, 60, 18]];
const PAD = { x: -62, z: 40 }, DOME = { x: 0, z: -34, r: 19 }, TELE = { x: 95, z: -70 };

function astronaut(color = '#f0f2f5', band = '#e8641e') {
  const m = new Model();
  for (const s of [-1, 1]) m.box(color, 0, 0.42, s * 0.13, 0.24, 0.84, 0.22).box(color, 0.06, 1.2, s * 0.37, 0.2, 0.62, 0.18, { rx: s * 0.2 }).box(band, 0, 0.72, s * 0.13, 0.25, 0.08, 0.23);
  m.box(color, 0, 1.18, 0, 0.4, 0.72, 0.54).box('#c4c8ce', -0.32, 1.25, 0, 0.26, 0.78, 0.5).ball(color, 0.02, 1.76, 0, 0.27, { seg: 10, rows: 8 }).ball('#e8b030', 0.11, 1.77, 0, 0.215, { seg: 10, rows: 8 }).box(band, 0.21, 1.3, 0, 0.02, 0.12, 0.3);
  return m.build();
}
function rover(color = '#f0f2f5') {
  const m = new Model(), D = '#33363c';
  m.box(color, 0, 1.0, 0, 3.6, 0.35, 1.9).box('#d8a838', -1.2, 1.45, 0, 1.0, 0.6, 1.6).box(D, 0.4, 1.5, 0.45, 0.6, 0.7, 0.6).box(D, 0.4, 1.5, -0.45, 0.6, 0.7, 0.6).cyl(D, -1.6, 2.4, 0.6, 0.03, 0.03, 1.6, { seg: 4 }).geo('#e8ecf0', new THREE.SphereGeometry(0.6, 12, 5, 0, 6.3, 0, 1.0), -1.6, 2.75, 0.6, { rz: 2.4 }).box('!#ffffff', 1.82, 1.05, 0.6, 0.06, 0.2, 0.3).box('!#ffffff', 1.82, 1.05, -0.6, 0.06, 0.2, 0.3).box('!#ff3020', -1.82, 1.05, 0, 0.06, 0.14, 1.4);
  for (const s of [-1, 1]) for (const x of [-1.35, 0, 1.35]) m.cyl('#8a8d94', x, 0.55, s * 1.12, 0.55, 0.55, 0.42, { rx: Math.PI / 2, seg: 12 }).cyl(D, x, 0.55, s * 1.12, 0.3, 0.3, 0.46, { rx: Math.PI / 2, seg: 8 });
  m.box(color, 0.4, 2.1, 0.45, 0.4, 0.6, 0.5).ball(color, 0.45, 2.6, 0.45, 0.27, { seg: 9, rows: 7 }).ball('#e8b030', 0.54, 2.61, 0.45, 0.21, { seg: 8, rows: 6 });
  return m.build();
}
function saucer() {
  const m = new Model();
  m.geo('#b8c0cc', new THREE.LatheGeometry([[0.01, -0.7], [1.6, -0.62], [3.6, -0.12], [4.1, 0.05], [3.6, 0.24], [1.7, 0.6], [1.3, 0.62]].map(p => new THREE.Vector2(...p)), 28)).geo('!#7affc8', new THREE.SphereGeometry(1.35, 16, 8, 0, 6.3, 0, 1.57), 0, 0.55, 0, { sy: 0.85 }).ball('#2a4a34', 0.1, 1.05, 0, 0.36, { sx: 0.8, sy: 1.1, seg: 9, rows: 7 }).geo('!#40ffb0', new THREE.CylinderGeometry(1.2, 0.8, 0.2, 18), 0, -0.72, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; m.ball(i % 2 ? '!#ff4fd8' : '!#40e0ff', Math.cos(a) * 3.3, 0.02, Math.sin(a) * 3.3, 0.2, { seg: 6, rows: 5 }); }
  return m.build();
}

export function buildMoon(kit, settings) {
  const R = kit.rand, halos = [], pools = [];
  kit.particleLight.setRGB(0.8, 0.8, 0.85);
  const height = (x, z) => {
    const d = Math.hypot(x, z);
    let h = fbm(x / 70, z / 70, 4, 21) * 7 + fbm(x / 14, z / 14, 2, 8) * 0.5 + smooth(230, 420, d) * (14 + Math.max(0, fbm(x / 110, z / 110, 3, 5) + 0.2) * 150);
    h *= smooth(26, 90, Math.min(d, Math.hypot(x - PAD.x, z - PAD.z) + 6));
    for (const [cx, cz, r, dep] of CRATERS) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1.7) h += q < 1 ? -dep * (1 - q * q) + dep * 0.32 * q ** 6 : dep * 0.32 * (1 - smooth(1, 1.7, q)); }
    for (let i = 0; i < 1; i++) { const gx = Math.floor(x / 34), gz = Math.floor(z / 34); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = Math.abs(Math.sin((gx + a) * 127.1 + (gz + b) * 311.7) * 43758.5) % 1, k2 = (k * 57.3) % 1, k3 = (k * 191.7) % 1; if (d < 46 || k > 0.62) continue; const q = Math.hypot(x - (gx + a + k2) * 34, z - (gz + b + k3) * 34) / (3 + k * 9); if (q < 1.6) h += q < 1 ? -(1.2 + k * 2) * (1 - q * q) + 0.4 * q ** 6 : 0.4 * (1 - smooth(1, 1.6, q)); } }
    return h;
  };
  kit.terrain({ size: 1000, res: 330, height, splat: (x, z) => Math.max(0, fbm(x / 30, z / 30, 2, 6) + 0.1) * 0.8, tint: (x, z) => { const k = 0.8 + 0.34 * fbm(x / 60, z / 60, 3, 13); return [k, k, k * 1.02]; }, texA: 'moonDust', texB: 'moonRock' });
  const H = kit.heightAt;

  // ---------------------------------------------------------------- cúpula-jardim: treliça geodésica com vãos abertos
  const dome = (x, z, r, { open = 0.2, garden = false, y = H(x, z) } = {}) => {
    const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position, seen = new Set(), key = v => v.toArray().map(q => Math.round(q * 20)).join();
    const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), pos = [], nor = [], idx = [];
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2);
      if (Math.max(A.y, B.y, C.y) < 0.5) continue;
      const T = [A.clone(), B.clone(), C.clone()].map(v => v.setY(Math.max(v.y, 0)));
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [key(T[a]), key(T[b])].sort().join('|'); if (seen.has(k)) continue; seen.add(k); if (T[a].distanceTo(T[b]) > 0.4) kit.beam('hullWhite', T[a].clone().add(V(x, y, z)), T[b].clone().add(V(x, y, z)), 0.16, { seg: 5 }); }
      const mid = T[0].clone().add(T[1]).add(T[2]).divideScalar(3), door = mid.y < 5.4 && Math.abs(mid.x) < 4.4; // portas nos dois lados (±z)
      if (door || R() < open) continue;
      const b = pos.length / 3; for (const v of T) { pos.push(v.x, v.y, v.z); const n = v.clone().normalize(); nor.push(n.x, n.y, n.z); } idx.push(b, b + 1, b + 2);
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); gg.setIndex(idx);
    const mat = kit.materials.get('__domeGlass') || new THREE.MeshLambertMaterial({ color: '#9fd8ff', emissive: '#16303c', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }); kit.materials.set('__domeGlass', mat);
    const m = new THREE.Mesh(gg, mat); m.position.set(x, y, z); m.renderOrder = 3; kit.scene.add(m); kit.meshes.push(m); kit.collider({ type: 'tris', geometry: gg }, x, y, z, null);
    kit.cyl('steelBlue', x, y - 0.4, z, r + 0.6, r + 1.2, 1.1, { seg: 30 });
    halos.push({ x, y: y + r * 0.45, z, r: r * 1.1, color: garden ? '#8affb0' : '#a0d0ff', k: 0.16 }); pools.push({ x, y: y + 0.2, z, r: r * 0.95, color: garden ? '#b0ffc0' : '#c0dcff', k: 0.4 });
  };
  dome(DOME.x, DOME.z, DOME.r, { garden: true, open: 0.16 });
  { const y = H(DOME.x, DOME.z) + 0.16; kit.cyl('grass', DOME.x, y, DOME.z, 17.4, 17.4, 0.12, { seg: 26 }); kit.trees([[-9, -6, 0.9, 'oak'], [8, -8, 0.8, 'oak'], [-10, 6, 0.75, 'palm'], [10, 5, 0.8, 'palm'], [-5, -12, 0.7, 'bush'], [6, 10, 0.8, 'bush'], [12, -2, 0.7, 'bush'], [-13, 0, 0.8, 'bush'], [5, -13, 0.6, 'bush']].map(([x, z, s, type]) => ({ x: DOME.x + x, z: DOME.z + z, y, s, type }))); kit.cyl('hullWhite', DOME.x, y + 0.4, DOME.z, 2.6, 2.8, 0.8, { seg: 16 }); kit.cyl('neonCyan', DOME.x, y + 0.86, DOME.z, 2.3, 2.3, 0.1, { seg: 16, collide: false }); }
  dome(46, -16, 11, { open: 0.3 }); dome(-44, -26, 12, { open: 0.3 });
  for (const [x, z] of [[46, -16], [-44, -26]]) { const y = H(x, z); for (let i = 0; i < 6; i++) { const a = i * 1.05; kit.box('hullWhite', x + Math.cos(a) * 6.5, y + 0.9, z + Math.sin(a) * 6.5, 1.4, 1.6, 2.4, { ry: -a }); kit.box(i % 2 ? 'neonCyan' : 'neonGreen', x + Math.cos(a) * 5.76, y + 1.2, z + Math.sin(a) * 5.76, 0.06, 0.5, 1.6, { ry: -a, collide: false }); } }

  // ---------------------------------------------------------------- corredor de tubos: anéis de luz por dentro, algumas janelas
  const tube = (pts, r = 3) => {
    const path = new Path(pts, { closed: false, step: 3.4 }), Q = 12, a = V(0, 0, 0), b = V(0, 0, 0), pos = [], nor = [], uv = [], idx = [], rings = [];
    for (let i = 0; i <= path.n; i++) {
      path.at(path.length * i / path.n, a, b); const side = V(-b.z, 0, b.x).normalize(), up = V(0, 1, 0);
      const base = pos.length / 3; for (const [q, s] of [[r + 0.18, 1], [r, -1]]) for (let j = 0; j <= Q; j++) { const w = j / Q * 6.2832, n = side.clone().multiplyScalar(Math.cos(w)).addScaledVector(up, Math.sin(w)); pos.push(a.x + n.x * q, a.y + n.y * q, a.z + n.z * q); nor.push(n.x * s, n.y * s, n.z * s); uv.push(j / Q * 6, i * 1.1); }
      rings.push({ p: a.clone(), side });
      if (i) for (let j = 0; j < Q; j++) { if (i % 4 === 2 && (j === 1 || j === 2 || j === 3 || j === 4)) continue; const o = base - (Q + 1) * 2 + j, u = base + j, i0 = o + Q + 1, i1 = u + Q + 1; idx.push(o, o + 1, u, u, o + 1, u + 1, i0, i1, i0 + 1, i1, i1 + 1, i0 + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); kit.addGeometry('hullWhite', g, new THREE.Matrix4()); kit.collider({ type: 'tris', geometry: g }, 0, 0, 0, null);
    rings.forEach(({ p, side }, i) => { if (i % 2) return; const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(side.z, 0, -side.x)); const t = new THREE.TorusGeometry(r - 0.06, 0.07, 4, 18), end = i === 0 || i >= rings.length - 2; kit.addGeometry(end ? 'neonGold' : i % 4 ? 'neonCyan' : 'neonPink', t, new THREE.Matrix4().compose(p, q, V(1, 1, 1))); halos.push({ x: p.x, y: p.y, z: p.z, r: 3.4, color: end ? '#ffb030' : i % 4 ? '#30d0ff' : '#ff50d0', k: 0.2 }); const y = H(p.x, p.z); if (p.y - r - y > 0.5) kit.cyl('steelBlue', p.x, (p.y - r + y) / 2, p.z, 0.3, 0.5, p.y - r - y + 0.3, { seg: 8 }); });
  };
  const hy = (x, z, q = 3.4) => V(x, H(x, z) + q, z);
  tube([hy(16, 6), hy(28, 2, 3.8), hy(42, 8, 4.6), hy(52, 22, 6), hy(50, 40, 7), hy(36, 52, 6), hy(18, 54, 4)]);
  tube([hy(-30, -50), hy(-26, -66, 4), hy(-10, -76, 5), hy(12, -76, 6), hy(30, -68, 6), hy(38, -52, 4.4)], 2.7);

  // ---------------------------------------------------------------- foguete: decola, some e volta a pousar
  {
    const { x, z } = PAD, y = H(x, z); kit.cyl('concreteForm', x, y + 0.2, z, 13, 14, 0.9, { seg: 28 }); kit.cyl('canvasYellow', x, y + 0.67, z, 6.2, 6.2, 0.04, { seg: 28, collide: false }); kit.cyl('concreteForm', x, y + 0.7, z, 5.6, 5.6, 0.05, { seg: 28, collide: false });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; kit.cyl('lampRed', x + Math.cos(a) * 12.6, y + 0.8, z + Math.sin(a) * 12.6, 0.2, 0.25, 0.4, { seg: 6, collide: false }); halos.push({ x: x + Math.cos(a) * 12.6, y: y + 1, z: z + Math.sin(a) * 12.6, r: 1.6, color: '#ff3020', k: 0.6 }); }
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.beam('canvasRed', V(x - 9.5 + a * 1.4, y, z + b * 1.4), V(x - 9.5 + a * 1.4, y + 34, z + b * 1.4), 0.16, { square: true }); for (let h = 2; h < 34; h += 4) for (const s of [-1, 1]) { kit.beam('canvasRed', V(x - 10.9, y + h, z + s * 1.4), V(x - 8.1, y + h + 4, z + s * 1.4), 0.09, { square: true, collide: false }); kit.beam('canvasRed', V(x - 9.5 + s * 1.4, y + h, z - 1.4), V(x - 9.5 + s * 1.4, y + h + 4, z + 1.4), 0.09, { square: true, collide: false }); }
    for (const h of [12, 22, 30]) kit.box('canvasRed', x - 6.2, y + h, z, 4.4, 0.4, 1.2);
    const m = new Model(); m.cyl('#f0f2f5', 0, 15, 0, 2, 2.2, 20, { seg: 18 }).geo('#d8303a', new THREE.LatheGeometry([[2, 0], [1.75, 2.4], [1.1, 4.8], [0.01, 6.6]].map(p => new THREE.Vector2(...p)), 18), 0, 25, 0).cyl('#26282e', 0, 4.4, 0, 1.4, 1.9, 1.4, { seg: 16 }).cyl('#d8303a', 0, 12, 0, 2.18, 2.2, 1.2, { seg: 18 }).cyl('#26282e', 0, 20, 0, 2.05, 2.06, 0.8, { seg: 18 }).box('#30b0ff', 2.0, 22.5, 0, 0.3, 1.1, 1.1);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78, c = Math.cos(a), s = Math.sin(a); m.geo('#d8303a', new THREE.BoxGeometry(2.8, 4.2, 0.24), c * 3.1, 6.6, s * 3.1, { ry: -a }).beam('#8a8d94', [c * 1.9, 6, s * 1.9], [c * 4.4, 0.1, s * 4.4], 0.22, 6).cyl('#8a8d94', c * 4.4, 0.12, s * 4.4, 0.7, 0.8, 0.24, { seg: 8 }); }
    const o = spawnModel(kit, m.build()), src = { pos: o.position, kind: 'noise', level: 0, freq: 380, range: 260 }; kit.sounds.push(src); let acc = 0;
    kit.movers.add({ obj: o, boxes: [[2.1, 13.5, 2.1, 0, 17, 0], [3.4, 0.4, 3.4, 0, 0.6, 0]], update(dt, t) {
      const c = (t + 8) % 70; let up = 0, on = 0; // 0–22 parado · 22–38 sobe · 48–64 desce
      if (c > 22 && c < 38) { up = 0.62 * (c - 22) ** 2.3; on = 1; } else if (c >= 38 && c < 48) up = 900; else if (c >= 48 && c < 64) { up = 0.62 * (64 - c) ** 2.3; on = c > 50 ? 1 : 0; } else if (c > 20.5 && c <= 22) on = 0.5;
      o.position.set(x, y + 0.7 + up, z); src.level = on && up < 700 ? 0.95 * on : 0;
      if (!on || up > 330) return; acc += dt * 52; while (acc > 1) { acc--; const j = () => (Math.random() - 0.5) * 1.6; kit.particles.emit({ x: x + j(), y: y + 4 + up, z: z + j(), vx: j() * 2, vy: -26, vz: j() * 2, life: 0.35 + Math.random() * 0.25, size: 2.2, grow: 1.5, r: 2.6, g: 1.7, b: 0.8, a: 0.85, drag: 0.3 }); if (up < 34) { const a = Math.random() * 6.28, v = 12 + Math.random() * 12; kit.particles.emit({ x: x + Math.cos(a) * 3, y: y + 1, z: z + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: 1 + Math.random() * 3, vz: Math.sin(a) * v, life: 2 + Math.random() * 1.4, size: 1.8, grow: 3, r: 0.62, g: 0.62, b: 0.65, a: 0.36, drag: 0.7 }); } }
    } });
  }

  // ---------------------------------------------------------------- radiotelescópio na cratera grande, com antena girando
  {
    const { x, z } = TELE, y = H(x, z), hub = y + 15;
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.2832 + 0.4; kit.beam('hullWhite', V(x + Math.cos(a) * 8, H(x + Math.cos(a) * 8, z + Math.sin(a) * 8) - 0.5, z + Math.sin(a) * 8), V(x, hub, z), 0.5, { seg: 8 }); }
    const m = new Model(), r = 17, prof = Array.from({ length: 9 }, (_, i) => { const q = 1.6 + (r - 1.6) * i / 8; return new THREE.Vector2(q, q * q / 34); }); const g = new THREE.LatheGeometry(prof, 32), g2 = new THREE.LatheGeometry([...prof].reverse(), 32);
    m.geo('#e4e8ee', g, 0, 1, 0).geo('#c0c6d0', g2, 0, 0.8, 0).cyl('#33363c', 0, 0, 0, 2, 1.6, 2, { seg: 12 }); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.2832; m.beam('#c0c6d0', [Math.cos(a) * r * 0.9, 1 + (r * 0.9) ** 2 / 34, Math.sin(a) * r * 0.9], [0, 14, 0], 0.16, 5); } m.cyl('#d8303a', 0, 14, 0, 0.9, 0.5, 1.6, { seg: 10 }).ball('!#ff3020', 0, 15.2, 0, 0.3);
    const o = spawnModel(kit, m.build()); o.position.set(x, hub + 1.5, z); o.rotation.order = 'YXZ';
    const seg = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; seg.push([3.4, 0.5, 3.4, Math.cos(a) * 11.5, 5.2, Math.sin(a) * 11.5]); } kit.movers.add({ obj: o, boxes: [[5, 0.5, 5, 0, 1.5, 0], ...seg, [0.8, 1, 0.8, 0, 14, 0]], update(dt, t) { o.rotation.set(0.75 + Math.sin(t * 0.05) * 0.18, t * 0.06, 0); } });
  }

  // ---------------------------------------------------------------- módulo de pouso, bandeira, painéis solares, tanques, astronautas
  { const x = 26, z = 30, y = H(x, z); kit.cyl('foil', x, y + 2.6, z, 2.4, 2.4, 1.6, { seg: 8 }); kit.cyl('hullWhite', x, y + 4.5, z, 1.5, 2.1, 2.3, { seg: 8 }); kit.box('glass', x + 1.6, y + 4.9, z, 0.5, 0.8, 1.2); kit.cyl('steel', x, y + 1.5, z, 0.5, 0.9, 0.9, { seg: 10 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785, c = Math.cos(a), s = Math.sin(a); kit.beam('foil', V(x + c * 2.2, y + 3, z + s * 2.2), V(x + c * 4.4, y + 0.2, z + s * 4.4), 0.12); kit.cyl('foil', x + c * 4.4, y + 0.15, z + s * 4.4, 0.7, 0.7, 0.12, { seg: 10 }); } kit.cyl('steel', x + 8, y + 1.9, z + 3, 0.04, 0.04, 3.8, { seg: 5 }); flags(kit, [{ x: x + 8, y: y + 3.7, z: z + 3, w: 1.9, h: 1.2, color: '#1f8a4a', color2: '#ffd21e' }]); }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const x = 74 + i * 9, z = 6 + j * 8, y = H(x, z); if (Math.hypot(x - 62, z - 38) < 13) continue; kit.cyl('steel', x, y + 1.5, z, 0.1, 0.14, 3, { seg: 6 }); kit.box('steelBlue', x, y + 3.1, z, 7, 0.12, 4.6, { rz: 0.5 }); kit.box('canvasBlue', x - 0.04, y + 3.19, z, 6.6, 0.06, 4.2, { rz: 0.5, collide: false }); }
  for (const [x, z] of [[-24, 22], [-24, 30], [-16, 26]]) { const y = H(x, z); kit.cyl('hullWhite', x, y + 3, z, 2.6, 2.6, 5, { seg: 16 }); kit.cyl('canvasRed', x, y + 5.7, z, 0.8, 2.6, 0.9, { seg: 16 }); kit.cyl('neonGreen', x, y + 1.4, z, 2.63, 2.63, 0.16, { seg: 16, open: true, collide: false }); }
  const people = scatter(R, 16, -50, -10, 60, 66, (x, z) => Math.hypot(x - 26, z - 30) > 6 && Math.hypot(x - PAD.x, z - PAD.z) > 16 && Math.hypot(x + 20, z - 26) > 9);
  { const g = [astronaut(), astronaut('#f0f2f5', '#30b0ff')]; people.forEach((p, i) => { if (i < 8) { const o = spawnModel(kit, g[i % 2]), a0 = R() * 6.28; let a = a0; kit.movers.add({ obj: o, boxes: [[0.3, 0.95, 0.35, 0, 0.95, 0]], update(dt, t) { const ph = (t * 0.42 + i * 0.37) % 1; a += dt * 0.13; const r = 4 + (i % 3) * 1.5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; o.position.set(x, H(x, z) + Math.sin(ph * Math.PI) * 1.3, z); o.rotation.set(0, -a - Math.PI / 2, 0); } }); } }); placeStill(kit, g[0], people.slice(8).map(p => ({ ...p, ry: R() * 6 }))); }

  // ---------------------------------------------------------------- rovers saltando nas crateras (gravidade 1/6: voam longe)
  const race = new Path([[-20, 100], [24, 128], [66, 104], [112, 92], [150, 62], [158, 10], [120, -24], [60, -110], [0, -120], [-54, -124], [-104, -70], [-92, -10], [-118, 40], [-96, 88]].map(([x, z]) => V(x, 0, z)), { step: 2 });
  for (const [c, off] of [['#f0f2f5', 0], ['#ffb02e', 36], ['#4ac3ff', 74]]) {
    let y = null, vy = 0, acc = 0;
    cruise(kit, rover(c), { path: race, speed: 15, offset: off, lean: -0.1, boxes: [[1.9, 0.8, 1.2, 0, 1.1, 0]], onMove: (dt, t, o) => {
      const p = o.position, g = H(p.x, p.z); if (y == null) y = g; vy -= 1.62 * dt; y += vy * dt; let land = false;
      if (y <= g) { const s = (g - y) / Math.max(dt, 1e-3); land = vy < -1.2; vy = Math.min(5, Math.max(0, s * 0.42)); y = g; }
      p.y = y; const c2 = Math.cos(o.rotation.y), s2 = -Math.sin(o.rotation.y), f = H(p.x + c2 * 1.6, p.z + s2 * 1.6), b = H(p.x - c2 * 1.6, p.z - s2 * 1.6); o.rotation.z += ((y - g < 0.3 ? Math.atan2(f - b, 3.2) : vy * 0.05) - o.rotation.z) * 1;
      if (y - g > 0.4 || (kit.camPos && kit.camPos.distanceToSquared(p) > 200 * 200)) return; acc += dt * (land ? 400 : 14); while (acc > 1) { acc--; const j = () => Math.random() - 0.5; kit.particles.emit({ x: p.x - c2 * 1.8 + j(), y: g + 0.3, z: p.z - s2 * 1.8 + j(), vx: -c2 * 3 + j() * 3, vy: 1.6 + Math.random() * 2.4, vz: -s2 * 3 + j() * 3, life: 2.2, size: 0.5, grow: 0.7, r: 0.6, g: 0.6, b: 0.63, a: 0.42, drag: 0.1, gr: 1.6 }); }
    } });
  }

  // ---------------------------------------------------------------- disco voador, monólito, disco caído e chuva de meteoros
  const ufoPath = new Path([[0, 16, 30], [36, 22, 10], [70, 14, -30], [96, 34, -72], [60, 24, -112], [6, 12, -92], [-30, 9, -58], [-70, 20, -60], [-112, 14, -10], [-118, 8, 42], [-84, 26, 70], [-62, 46, 40], [-34, 22, 14], [-20, 12, 60], [14, 10, 84], [44, 16, 70], [40, 22, 44]].map(p => V(...p)), { step: 1.5, y: null });
  const ufo = cruise(kit, saucer(), { path: ufoPath, speed: 15, lean: 0.8, boxes: [[3.6, 0.45, 3.6, 0, 0, 0], [1.2, 0.8, 1.2, 0, 1, 0]], onMove: (dt, t, o) => { o.position.y += Math.sin(t * 1.7) * 0.8; o.rotation.x *= 1.0; } });
  const hum = { pos: ufo.position, kind: 'engine', level: 0.4, pitch: 0.7, slip: 0, range: 80 }; kit.sounds.push(hum); kit.movers.add({ obj: new THREE.Object3D(), update(dt, t) { hum.pitch = 0.65 + 0.25 * Math.sin(t * 5) * Math.sin(t * 0.9); } });
  { const x = -60, z = -120, y = H(x, z); kit.box('black', x, y + 6, z, 1.4, 12.6, 5.4, { ry: 0.5 }); halos.push({ x, y: y + 6, z, r: 11, color: '#7090ff', k: 0.3 }); const w = spawnModel(kit, saucer()); const wx = -120, wz = 40; w.position.set(wx, H(wx, wz) + 1.6, wz); w.rotation.set(0.3, 0.4, 0.5); w.scale.setScalar(2.2); kit.collider({ type: 'cylinder', hh: 1, r: 8, seg: 12 }, wx, H(wx, wz) + 1.6, wz, new THREE.Quaternion().setFromEuler(w.rotation)); halos.push({ x: wx, y: H(wx, wz) + 4, z: wz, r: 10, color: '#40ffb0', k: 0.4 }); }
  { const met = Array.from({ length: 3 }, (_, i) => ({ t: 6 + i * 5, on: false, p: V(0, 0, 0), v: V(0, 0, 0) })); let tr = 0;
    kit.updaters.push((dt, cam) => { tr += dt; const puff = tr > 0.03; if (puff) tr = 0; for (const b of met) { if (!b.on) { if ((b.t -= dt) < 0) { const a = Math.random() * 6.28, d = 70 + Math.random() * 150; b.v.set(-26 - Math.random() * 18, -46, 14); b.end = V(Math.cos(a) * d, 0, Math.sin(a) * d); b.end.y = H(b.end.x, b.end.z); b.p.copy(b.end).addScaledVector(b.v, -3.2); b.on = true; } continue; } b.p.addScaledVector(b.v, dt); if (puff) kit.particles.emit({ x: b.p.x, y: b.p.y, z: b.p.z, life: 0.8, size: 1.7, grow: -1.4, r: 2.4, g: 1.5, b: 0.7, a: 0.9, drag: 0.1 }); if (b.p.y < b.end.y) { b.on = false; b.t = 7 + Math.random() * 10; for (let k = 0; k < 40; k++) { const q = Math.random() * 6.28, s = 3 + Math.random() * 9; kit.particles.emit({ x: b.end.x, y: b.end.y + 0.5, z: b.end.z, vx: Math.cos(q) * s, vy: 4 + Math.random() * 10, vz: Math.sin(q) * s, life: 3 + Math.random() * 2, size: 1, grow: 1.4, r: 0.6, g: 0.6, b: 0.64, a: 0.5, drag: 0.1, gr: 1.6 }); } } } }); }

  // ---------------------------------------------------------------- pedras, arcos de rocha, postes de luz
  for (const [x, z, s] of [[-30, 118, 1], [122, -20, 1.3], [-104, -84, 1.2]]) { const y = H(x, z); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; kit.rock('moonRock', x + Math.cos(a) * 11 * s, y + Math.sin(a) * 11 * s, z + noise2(i, x) * 1.5, 5.4 * s, 4.8 * s, 5 * s, { rough: 0.3 }); } }
  for (const p of scatter(R, 130, -300, -300, 300, 300, (x, z) => Math.hypot(x, z) > 60 && Math.hypot(x - PAD.x, z - PAD.z) > 18)) { const s = 0.6 + R() * R() * 7; kit.rock('moonRock', p.x, H(p.x, p.z) + s * 0.12, p.z, s * 1.3, s, s * 1.2, { rough: 0.4 }); }
  for (const [x, z] of [[12, 14], [-12, 14], [-34, 2], [34, -8], [8, 44], [-40, 48], [20, -56], [-20, -56], [60, 0], [-62, -20]]) { const y = H(x, z); kit.cyl('steel', x, y + 2.6, z, 0.07, 0.1, 5.2, { seg: 6 }); kit.box('lampOn', x, y + 5.2, z, 0.7, 0.16, 0.7, { collide: false }); halos.push({ x, y: y + 5.2, z, r: 2.8, color: '#e0ecff', k: 0.7 }); pools.push({ x, y: y + 0.12, z, r: 9, color: '#c0d4ff', k: 0.4 }); }
  glows(kit, halos); glows(kit, pools, { flat: true });

  const goal = chase(settings, { key: 'moon', targets: [ufo.position], name: tk('DISCO VOADOR'), near: 7, mid: 13, far: 24, lift: 0 });
  const sy = H(0, 16);
  kit.cyl('neonCyan', 0, sy + 0.06, 16, 1.6, 1.6, 0.1, { seg: 20, collide: false }); kit.cyl('hullWhite', 0, sy + 0.04, 16, 1.45, 1.45, 0.16, { seg: 20 });
  return { update: goal.update, onRespawn: goal.onRespawn, spawn: { pos: V(0, sy + 0.4, 16), yaw: 0 }, pilot: V(4, 0, 19), orbit: 90 };
}
