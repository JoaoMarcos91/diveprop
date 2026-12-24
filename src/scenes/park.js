// Cenário: Parque de Diversões — montanha-russa com dois loops (o alvo da perseguição), roda-gigante,
// torre de queda, barco viking, chapéu mexicano, carrossel, circo com argola de fogo e castelo na
// entrada. À noite tudo acende e tem fogos.
import * as THREE from 'three';
import { fbm } from '../kit.js';
import { V, smooth, scatter, panel, fireworks } from './common.js';
import { Model, spawnModel } from '../movers.js';
import { Coaster, loopPoints } from '../coaster.js';
import { placeStill } from '../vehicles.js';
import { people, walkers, flags, balloon, birds, glows, tubeMen, smoke } from '../life.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';

export function buildPark(kit, settings) {
  const R = kit.rand, veg = settings.get('graphics.vegetation'), dark = kit.dark, halos = [], pools = [];
  const height = (x, z) => fbm(x / 130, z / 130, 3, 12) * 26 * smooth(140, 250, Math.hypot(x, z * 0.9 + 10)) - 0.06;
  const paved = (x, z) => Math.min(Math.abs(x) - 7, z > 84 ? 99 : 0) < 0 && z > 6 && z < 86 || Math.hypot((x) / 1.0, z - 40) < 26 || (Math.abs(z - 40) < 5 && Math.abs(x) < 84) || (Math.abs(z - 10) < 5 && Math.abs(x) < 78);
  kit.terrain({ size: 800, res: 200, height, splat: (x, z) => (paved(x, z) ? 0 : Math.max(0, fbm(x / 20, z / 20, 2, 4) - 0.3)), tint: (x, z) => 0.95 + 0.2 * fbm(x / 40, z / 40, 2, 7), texA: 'grass', texB: 'dirt' });
  // calçadas (placas finas por cima da grama)
  const path = (x, z, w, d) => kit.box('sandCoarse', x, 0.02, z, w, 0.12, d);
  path(0, 45, 14, 82); path(0, 40, 168, 9); path(0, 9, 156, 8); kit.cyl('sandCoarse', 0, 0.03, 40, 25, 25, 0.14, { seg: 32 });

  // ---------------------------------------------------------------- montanha-russa
  const L1 = loopPoints(30, 3, -44, -1, 11, -6), L2 = loopPoints(4, 4, -103, 1, 8.5, 6);
  const nodes = [[-22, 3, -19], [-6, 3, -19], [10, 3.2, -19], [22, 5, -19], [36, 14.5, -19], [50, 24.5, -19], [64, 34.5, -19], [78, 44, -19.5], [88, 48, -23], [94.5, 48.2, -31], [92, 46.5, -39.5], [84, 38, -43], [74, 24, -44], [62, 10, -44], [50, 4, -44], [40, 3, -44],
    ...L1, [20, 3.2, -50], [8, 7, -51], [-8, 18.5, -52], [-24, 19, -53], [-39, 8.5, -55], [-52, 5.5, -58], [-68, 9, -64], [-79, 14.5, -74], [-79, 16, -88], [-68, 12, -99], [-54, 6, -103], [-40, 11, -103], [-29, 14, -103], [-18, 8.5, -103], [-7, 4.3, -103],
    ...L2, [14, 5, -97], [28, 13, -97], [44, 15, -97], [60, 9, -94], [72, 6, -84], [76, 5.5, -68], [77, 5.5, -52], [77, 5.5, -36], [77, 5.5, -20], [74, 5.2, -7], [64, 5, 0], [48, 6.5, 1], [32, 4.4, 1], [14, 5.6, 1], [-6, 4.4, 1], [-28, 4.8, 0], [-45, 4.6, -4], [-51, 4, -11], [-46, 3.4, -17.5], [-36, 3, -19]];
  const rc = new Coaster(nodes, { top: 50, lift: [30, 116], station: [-22, 20] });
  rc.build(kit, { rail: 'canvasRed', spine: 'hullWhite', support: 'steelBlue', clear: (x, z) => !(Math.abs(x + 14) < 18 && Math.abs(z + 19) < 5) && !(Math.abs(x) < 10 && z > -4) });
  const train = rc.train(kit, { n: 7, offset: 24 });
  // estação com teto
  kit.box('concreteForm', -14, 1.1, -22.6, 32, 2.2, 4.4); kit.box('concreteForm', -14, 1.1, -15.4, 32, 2.2, 4.4);
  for (const x of [-28, -18.6, -9.3, 0]) for (const z of [-24, -14]) kit.cyl('paintWhite', x, 4.8, z, 0.16, 0.16, 5.4, { seg: 6 });
  for (const s of [-1, 1]) kit.box(s > 0 ? 'canvasRed' : 'canvasYellow', -14, 8.1, -19 + s * 3.1, 34, 0.16, 6.8, { rx: s * 0.2 });
  people(kit, scatter(R, 22, -29, -24.4, 1, -13.6, (x, z) => Math.abs(z + 19) > 2.4).map(p => ({ ...p, y: 2.2 })), { jump: 0.1 });

  // ---------------------------------------------------------------- roda-gigante
  const CC = ['#ff3d6a', '#ffb02e', '#30b0ff', '#3fcf6a'];
  {
    const cx = -72, cz = 42, hy = 25, r = 21, N = 16;
    for (const s of [-1, 1]) for (const e of [-1, 1]) kit.beam('paintWhite', V(cx + e * 9, 0, cz + s * 4), V(cx, hy, cz + s * 2.2), 0.4, { square: true });
    kit.box('concreteForm', cx, 0.6, cz, 18, 1.1, 9);
    const m = new Model(), g = dark ? '!' : '';
    for (const s of [-1.3, 1.3]) for (let i = 0; i < 32; i++) {
      const p = (a, q = r) => [Math.cos(a) * q, Math.sin(a) * q, s], a = i / 32 * Math.PI * 2, b = (i + 1) / 32 * Math.PI * 2;
      m.beam(g + CC[Math.floor(i / 2) % 4], p(a), p(b), 0.16, 5).beam('#e8ecf0', p(a, r * 0.55), p(b, r * 0.55), 0.08, 4);
      if (i % 2 === 0) m.beam('#e8ecf0', [0, 0, s], p(a), 0.08, 4);
    }
    m.cyl(g + '#ffffff', 0, 0, 0, 1.4, 1.4, 4.4, { rx: Math.PI / 2, seg: 14 });
    const wheel = spawnModel(kit, m.build()); wheel.position.set(cx, hy, cz);
    kit.movers.add({ obj: wheel, boxes: [[1.4, 1.4, 2.2, 0, 0, 0]], update(dt, t) { wheel.rotation.z = t * 0.1; } });
    const cab = c => { const q = new Model(); q.cyl(c, 0, -1.7, 0, 1.15, 0.8, 1.1, { seg: 10 }).cyl(c, 0, 0.1, 0, 0.1, 1.35, 0.6, { seg: 10 }).box('!#fff0d0', 0, -0.25, 0, 0.5, 0.1, 0.5).beam('#e8ecf0', [0, 0, -1.3], [0, 0, 1.3], 0.07); for (const s of [-1, 1]) for (const e of [-1, 1]) q.beam('#e8ecf0', [s * 0.7, -1.2, e * 0.7], [s * 0.7, -0.1, e * 0.7], 0.04); return q.build(); };
    const geos = CC.map(cab);
    for (let i = 0; i < N; i++) { const o = spawnModel(kit, geos[i % 4]), a0 = i / N * Math.PI * 2; kit.movers.add({ obj: o, boxes: [[1, 1.1, 1, 0, -1.1, 0]], update(dt, t) { const a = a0 + t * 0.1; o.position.set(cx + Math.cos(a) * r, hy + Math.sin(a) * r, cz); o.rotation.z = Math.sin(t * 1.1 + i) * 0.06; } }); }
    if (dark) { halos.push({ x: cx, y: hy, z: cz, r: 28, color: '#ff8ad0', k: 0.12 }); pools.push({ x: cx, y: 0.12, z: cz, r: 22, color: '#ff6ab0', k: 0.35 }); }
  }
  // ---------------------------------------------------------------- torre de queda (oca: dá para descer por dentro da treliça)
  {
    const cx = 64, cz = 44, h = 62, w = 2.6, cols = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [a, b] of cols) kit.beam('canvasBlue', V(cx + a * w, 0, cz + b * w), V(cx + a * w, h, cz + b * w), 0.22, { square: true });
    for (let y = 9; y <= h; y += 6) for (let i = 0; i < 4; i++) { const [a, b] = cols[i], [c, d] = cols[(i + 1) % 4], p = V(cx + a * w, y, cz + b * w), q = V(cx + c * w, y, cz + d * w); kit.beam('paintWhite', p, q, 0.1, { square: true }); kit.beam('paintWhite', V(p.x, y - 6, p.z), q, 0.07, { square: true }); }
    kit.cyl('canvasRed', cx, h + 0.4, cz, 0.4, 3.2, 0.2, { seg: 4, ry: Math.PI / 4, collide: false });
    for (const s of [-1, 1]) { kit.box('canvasYellow', cx, h + 0.2, cz + s * w, w * 2 + 1.4, 0.7, 0.8); kit.box('canvasYellow', cx + s * w, h + 0.2, cz, 0.8, 0.7, w * 2 + 1.4); }
    const m = new Model();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); m.box('#ffb02e', c * 3.7, 0, s * 3.7, 1.0, 0.9, 8.4, { ry: -a }); for (let k = -3; k <= 3; k += 2) { m.box('#d8262c', c * 4.35 - s * k, 0.75, s * 4.35 + c * k, 0.5, 1.5, 1.2, { ry: -a }); m.ball('#d9a57e', c * 4.7 - s * k, 1.1, s * 4.7 + c * k, 0.18, { seg: 6, rows: 5 }).box('#2f6fb0', c * 4.75 - s * k, 0.5, s * 4.75 + c * k, 0.35, 0.8, 0.5, { ry: -a }); } }
    const gond = spawnModel(kit, m.build()), src = { pos: gond.position, kind: 'noise', level: 0, freq: 1400, range: 90 };
    kit.sounds.push(src);
    const y0 = 3, y1 = h - 6;
    kit.movers.add({ obj: gond, boxes: [[0.9, 0.9, 4.6, 4, 0.4, 0], [0.9, 0.9, 4.6, -4, 0.4, 0], [4.6, 0.9, 0.9, 0, 0.4, 4], [4.6, 0.9, 0.9, 0, 0.4, -4]], update(dt, t) {
      const c = t % 24; let y;
      if (c < 4) y = y0; else if (c < 15) y = y0 + (y1 - y0) * smooth(4, 15, c); else if (c < 17.5) y = y1; else { const f = c - 17.5; y = Math.max(y0 + (f > 2.7 ? Math.exp(-(f - 2.7) * 1.6) * Math.abs(Math.sin((f - 2.7) * 3)) * 5 : 0), y1 - 5.2 * f * f); }
      src.level = c > 17.5 && c < 20.6 ? 0.8 : 0.05;
      gond.position.set(cx, y, cz);
    } });
    if (dark) { for (let y = 6; y < h; y += 8) halos.push({ x: cx, y, z: cz, r: 4, color: y % 16 < 8 ? '#30b0ff' : '#ff3d6a', k: 0.3 }); pools.push({ x: cx, y: 0.12, z: cz, r: 14, color: '#4aa0ff', k: 0.4 }); }
  }
  // ---------------------------------------------------------------- barco viking
  {
    const cx = 38, cz = 62, hy = 14;
    for (const s of [-1, 1]) for (const e of [-1, 1]) kit.beam('steelBlue', V(cx + e * 7, 0, cz + s * 3.4), V(cx, hy, cz + s * 3), 0.3, { square: true });
    kit.beam('steelBlue', V(cx, hy, cz - 3), V(cx, hy, cz + 3), 0.3);
    const m = new Model();
    m.profile('#8a4a24', [[-7.6, -9.4], [-5, -11.6], [5, -11.6], [7.6, -9.4], [6.6, -9.4], [-6.6, -9.4]], 3).box('#c89a3c', 0, -10.0, 1.55, 13, 0.4, 0.12).box('#c89a3c', 0, -10.0, -1.55, 13, 0.4, 0.12);
    for (const s of [-1, 1]) { m.beam('#e8ecf0', [s * 5, -9.6, 1.3], [0, 0, 1.6], 0.09).beam('#e8ecf0', [s * 5, -9.6, -1.3], [0, 0, -1.6], 0.09).beam('#8a4a24', [s * 7.3, -9.6, 0], [s * 8.6, -6.6, 0], 0.32, 6).ball('#c89a3c', s * 8.8, -6.2, 0, 0.6); }
    for (let i = -5; i <= 5; i++) for (const z of [-0.7, 0.7]) m.box(['#d8433a', '#2f6fb0', '#e8b22a', '#3a9a50'][(i + 6 + (z > 0)) % 4], i * 1.05, -9.2, z, 0.35, 0.7, 0.5).ball('#d9a57e', i * 1.05, -8.7, z, 0.17, { seg: 6, rows: 5 });
    const ship = spawnModel(kit, m.build()); ship.position.set(cx, hy, cz);
    kit.movers.add({ obj: ship, boxes: [[6.6, 1.2, 1.55, 0, -10.2, 0]], update(dt, t) { ship.rotation.z = Math.sin(t * 0.85) * (0.75 + 0.35 * Math.sin(t * 0.07)); } });
  }
  // ---------------------------------------------------------------- chapéu mexicano (cadeiras voadoras)
  {
    const cx = -36, cz = 64, m = new Model();
    kit.cyl('canvasRed', cx, 0.5, cz, 6, 6.5, 1, { seg: 20 }); kit.cyl('canvasYellow', cx, 5.5, cz, 0.7, 1.1, 10, { seg: 12 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); m.geo(i % 2 ? '#f4f4f0' : '#d8262c', new THREE.CylinderGeometry(0.4, 7.4, 1.6, 1, 1, true, a, Math.PI / 8), 0, 0.6, 0).geo(i % 2 ? '#e8b22a' : '#d8262c', new THREE.CylinderGeometry(7.4, 7.4, 0.7, 1, 1, true, a, Math.PI / 8), 0, -0.4, 0);
      m.beam('#c8ccd2', [s * 6.8, -0.4, c * 6.8], [s * 9.6, -5.6, c * 9.6], 0.03, 3).box(CC[i % 4], s * 9.7, -5.9, c * 9.7, 0.6, 0.12, 0.6, { ry: a }).ball('#d9a57e', s * 9.7, -5.0, c * 9.7, 0.16, { seg: 6, rows: 5 }).box(CC[(i + 1) % 4], s * 9.7, -5.5, c * 9.7, 0.4, 0.7, 0.4, { ry: a }); if (dark) m.ball('!#fff0c0', s * 7.45, -0.4, c * 7.45, 0.14, { seg: 5, rows: 4 }); }
    const o = spawnModel(kit, m.build()); o.position.set(cx, 11, cz);
    kit.movers.add({ obj: o, boxes: [[5.2, 0.8, 5.2, 0, 0.2, 0]], update(dt, t) { o.rotation.set(Math.sin(t * 0.4) * 0.1, t * 0.95, Math.cos(t * 0.4) * 0.1); o.position.y = 11 + Math.sin(t * 0.21) * 1.6; } });
    if (dark) { halos.push({ x: cx, y: 11, z: cz, r: 14, color: '#ffc050', k: 0.2 }); pools.push({ x: cx, y: 0.12, z: cz, r: 14, color: '#ffb040', k: 0.45 }); }
  }
  // ---------------------------------------------------------------- carrossel no meio da praça
  {
    const cx = 0, cz = 40, m = new Model();
    kit.cyl('canvasYellow', cx, 0.35, cz, 8.2, 8.4, 0.6, { seg: 28 });
    m.cyl('#e8b22a', 0, 2.6, 0, 1.6, 1.8, 4, { seg: 12 });
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; m.geo(i % 2 ? '#f4f4f0' : '#c8304a', new THREE.CylinderGeometry(0.2, 8.4, 2.6, 1, 1, true, a, Math.PI / 10), 0, 6.3, 0).geo(i % 2 ? '#c8304a' : '#e8b22a', new THREE.CylinderGeometry(8.4, 8.4, 0.8, 1, 1, true, a, Math.PI / 10), 0, 4.6, 0); if (dark) m.ball('!#fff0c0', Math.sin(a) * 8.45, 4.6, Math.cos(a) * 8.45, 0.13, { seg: 5, rows: 4 }); }
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, r = i % 2 ? 6.8 : 4.6, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 1.6 + (i % 3) * 0.35, ry = -a - Math.PI / 2, C = ['#f4f0e8', '#5a3a28', '#2a2422', '#d8b88a'][i % 4], q = (lx, ly, lz) => [x + Math.cos(ry) * lx + Math.sin(ry) * lz, y + ly, z - Math.sin(ry) * lx + Math.cos(ry) * lz];
      m.box(C, ...q(0, 0, 0), 1.4, 0.55, 0.45, { ry }).box(C, ...q(0.8, 0.5, 0), 0.4, 0.9, 0.3, { ry }).box(C, ...q(1.1, 0.85, 0), 0.6, 0.3, 0.26, { ry }).box(CC[i % 4], ...q(-0.05, 0.32, 0), 0.6, 0.14, 0.5, { ry }).cyl('#ffd860', x, 2.9, z, 0.05, 0.05, 4.4, { seg: 5 });
      for (const e of [-0.5, 0.5]) for (const s of [-0.15, 0.15]) m.box(C, ...q(e, -0.55, s), 0.13, 0.6, 0.12, { ry });
    }
    m.ball('#ffd860', 0, 7.8, 0, 0.4);
    const o = spawnModel(kit, m.build()); o.position.set(cx, 0.5, cz);
    kit.movers.add({ obj: o, boxes: [[1.7, 2.2, 1.7, 0, 2.6, 0], [5.8, 0.6, 5.8, 0, 5.2, 0], [2.5, 0.8, 2.5, 0, 6.6, 0]], update(dt, t) { o.rotation.y = t * 0.45; } });
    if (dark) { halos.push({ x: cx, y: 3.5, z: cz, r: 12, color: '#ffd080', k: 0.3 }); pools.push({ x: cx, y: 0.13, z: cz, r: 17, color: '#ffc060', k: 0.5 }); }
  }
  // ---------------------------------------------------------------- circo: tenda oca com argola de fogo no picadeiro
  {
    const cx = -66, cz = 6, r = 18, wh = 6, ph = 19, N = 24, at = (a, q, y) => V(cx + Math.cos(a) * q, y, cz + Math.sin(a) * q);
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, c = i % 2 ? 'canvasRed' : 'paintWhite', door = [0, 11, 12, 23].includes(i);
      if (door) panel(kit, c, at(b, r, 4.6), at(a, r, 4.6), at(a, r, wh), at(b, r, wh)); else panel(kit, c, at(b, r, 0), at(a, r, 0), at(a, r, wh), at(b, r, wh));
      panel(kit, c, at(b, r + 0.8, wh - 0.3), at(a, r + 0.8, wh - 0.3), at(a, r * 0.42, 13), at(b, r * 0.42, 13)); panel(kit, c, at(b, r * 0.42, 13), at(a, r * 0.42, 13), at(a, 1.6, ph), at(b, 1.6, ph));
    }
    for (const a of [0.8, 2.36, 3.94, 5.5]) kit.cyl('wood', cx + Math.cos(a) * 7, 6.6, cz + Math.sin(a) * 7, 0.16, 0.2, 13.2, { seg: 6 });
    kit.cyl('sand', cx, 0.1, cz, 7, 7, 0.16, { seg: 24 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; if (Math.abs(Math.sin(a)) > 0.3) kit.box('canvasBlue', cx + Math.cos(a) * 7.3, 0.35, cz + Math.sin(a) * 7.3, 0.4, 0.6, 2.5, { ry: -a }); }
    const seats = []; for (let q = 0; q < 3; q++) for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (Math.abs(Math.sin(a)) > 0.42) seats.push({ x: cx + Math.cos(a) * (10.5 + q * 2), y: 0.5 + q * 0.6, z: cz + Math.sin(a) * (10.5 + q * 2), ry: Math.PI - a }); }
    for (let q = 0; q < 3; q++) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = s * (0.62 + i * 0.32); kit.box('wood', cx + Math.cos(a) * (10.5 + q * 2), 0.25 + q * 0.3, cz + Math.sin(a) * (10.5 + q * 2), 1.7, 0.5 + q * 0.6, (10.5 + q * 2) * 0.33, { ry: -a }); }
    people(kit, seats.filter(() => R() < 0.8), { lite: true, collide: false, shadow: false, jump: 0.12 });
    // argola de fogo e trapézio
    const m = new Model(); m.geo('#ffb02e', new THREE.TorusGeometry(1.7, 0.12, 6, 24), 0, 0, 0, { ry: Math.PI / 2 });
    const ring = spawnModel(kit, m.build()); ring.position.set(cx, 4, cz); kit.cyl('steel', cx, 1.1, cz, 0.08, 0.12, 2.1, { seg: 6 });
    let acc = 0; kit.updaters.push((dt, cam) => { if (cam && Math.hypot(cam.x - cx, cam.z - cz) > 90) return; acc += dt * 55; while (acc > 1) { acc--; const a = Math.random() * 6.28; kit.particles.emit({ x: cx + (Math.random() - 0.5) * 0.15, y: 4 + Math.sin(a) * 1.75, z: cz + Math.cos(a) * 1.75, vy: 1.4, life: 0.3 + Math.random() * 0.3, size: 0.5, grow: -0.6, r: 2.6, g: 1.1, b: 0.2, a: 0.85, drag: 0.5 }); } });
    kit.sounds.push({ pos: V(cx, 4, cz), kind: 'noise', level: 0.35, freq: 900, range: 24 });
    halos.push({ x: cx, y: 4, z: cz, r: 7, color: '#ff8a30', k: 0.35 }, { x: cx, y: 11, z: cz, r: 9, color: '#ffe0a0', k: 0.25 });
    flags(kit, [{ x: cx, y: ph + 3.4, z: cz, w: 3, h: 1.6, color: '#ffb02e' }]); kit.cyl('wood', cx, ph + 1.6, cz, 0.08, 0.1, 3.6, { seg: 5 });
  }
  // ---------------------------------------------------------------- castelo-portal na entrada
  {
    const z = 86, W = 'plaster';
    for (const s of [-1, 1]) {
      kit.cyl('hullWhite', s * 11, 8, z, 3, 3.3, 16, { seg: 14 }); kit.cyl('canvasBlue', s * 11, 20, z, 0.1, 4, 8, { seg: 14 });
      kit.cyl('hullWhite', s * 5.6, 11, z, 1.5, 1.6, 22, { seg: 10 }); kit.cyl('canvasRed', s * 5.6, 24.5, z, 0.1, 2.1, 5, { seg: 10 });
      kit.box(W, s * 23, 3, z, 18, 6, 1.2); for (let i = 0; i < 8; i++) kit.box(W, s * (15 + i * 2.3), 6.5, z, 1.2, 1, 1.3);
      kit.cyl('hullWhite', s * 33, 5, z, 2, 2.2, 10, { seg: 10 }); kit.cyl('canvasBlue', s * 33, 12.4, z, 0.1, 2.7, 5, { seg: 10 });
      flags(kit, [{ x: s * 11, y: 27, z, w: 2.6, h: 1.4, color: '#ffb02e' }, { x: s * 5.6, y: 30, z, w: 2, h: 1.2, color: '#ff3d6a' }]); kit.cyl('steel', s * 11, 25.4, z, 0.05, 0.05, 3.4, { seg: 4 }); kit.cyl('steel', s * 5.6, 28.6, z, 0.05, 0.05, 3, { seg: 4 });
    }
    kit.box(W, 0, 13, z, 11, 5, 1.6); kit.box(W, 0, 16.4, z, 8, 2, 1.2); for (const s of [-1, 1]) kit.box(W, s * 3.4, 10.2, z, 1.6, 1.6, 1.5, { rz: s * 0.7 });
    if (dark) { for (const s of [-1, 1]) halos.push({ x: s * 11, y: 10, z: z + 4, r: 9, color: '#b080ff', k: 0.3 }); pools.push({ x: 0, y: 0.12, z: z - 4, r: 16, color: '#b090ff', k: 0.4 }); }
    tubeMen(kit, [{ x: -16, z: 74, color: '#ff7a1a' }, { x: 16, z: 74, color: '#30b0ff' }, { x: 26, z: 24, color: '#3fcf6a' }]);
  }
  // ---------------------------------------------------------------- barracas, guarda-sóis, postes com cordão de luzes, árvores
  for (const [x, z, c, ry] of [[-14, 62, 'canvasRed', 0], [14, 60, 'canvasBlue', 0], [-14, 22, 'canvasYellow', 0], [15, 21, 'canvasRed', 0], [30, 33, 'canvasYellow', 1], [-32, 34, 'canvasBlue', 1], [46, 34, 'canvasRed', 1], [-46, 50, 'canvasYellow', 1]]) {
    kit.box('wood', x, 0.55, z, 4.6, 1, 3.2, { ry: ry * Math.PI / 2 }); kit.box('paintWhite', x, 2.4, z, 4.4, 0.12, 3, { ry: ry * Math.PI / 2 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.cyl('paintWhite', x + a * (ry ? 1.4 : 2.1), 1.7, z + b * (ry ? 2.1 : 1.4), 0.06, 0.06, 2.4, { seg: 5 });
    kit.cyl(c, x, 3.2, z, 0.2, 3.4, 1.5, { seg: 4, ry: Math.PI / 4 });
    if (dark) { halos.push({ x, y: 2.1, z, r: 3.6, color: '#ffd090', k: 0.4 }); pools.push({ x, y: 0.12, z, r: 6, color: '#ffc070', k: 0.45 }); }
  }
  for (const [x, z] of [[-20, 40], [20, 42], [-8, 24], [9, 26], [22, 10], [-22, 11], [44, 10], [-40, 40]]) { kit.cyl('steel', x, 1.2, z, 0.05, 0.05, 2.4, { seg: 5 }); kit.cyl(['canvasRed', 'canvasBlue', 'canvasYellow'][Math.floor(R() * 3)], x, 2.6, z, 0.1, 1.7, 0.6, { seg: 8 }); kit.cyl('wood', x, 0.75, z, 0.7, 0.7, 0.08, { seg: 10 }); }
  const bulbs = new Model(), BC = ['#ffe0a0', '#ff6a8a', '#7ac8ff', '#9affa0'];
  const line = (a, b, sag = 1.2) => { let p = null; const n = Math.round(a.distanceTo(b) / 1.6); for (let i = 0; i <= n; i++) { const q = a.clone().lerp(b, i / n); q.y -= Math.sin(i / n * Math.PI) * sag; if (p) bulbs.beam('#26272b', p.toArray(), q.toArray(), 0.02, 3); bulbs.ball((dark ? '!' : '') + BC[i % 4], q.x, q.y - 0.12, q.z, 0.11, { seg: 5, rows: 4 }); if (dark && i % 3 === 0) halos.push({ x: q.x, y: q.y - 0.1, z: q.z, r: 1, color: BC[i % 4], k: 0.7 }); p = q; } };
  for (const z of [18, 30, 52, 66]) { for (const s of [-1, 1]) { kit.cyl('steel', s * 8, 3, z, 0.07, 0.1, 6, { seg: 6 }); kit.box('lampOn', s * 8, 6.1, z, 0.4, 0.4, 0.4, { collide: false }); if (dark) { halos.push({ x: s * 8, y: 6.1, z, r: 3, color: '#ffe0b0', k: 0.6 }); pools.push({ x: s * 7, y: 0.12, z, r: 8, color: '#ffd090', k: 0.4 }); } } line(V(-8, 5.8, z), V(8, 5.8, z)); }
  for (const s of [-1, 1]) for (const [a, b] of [[18, 30], [52, 66]]) line(V(s * 8, 5.8, a), V(s * 8, 5.8, b), 0.8);
  spawnModel(kit, bulbs.build(), { shadow: false });
  { const m = new Model(); [['#ff3d6a', 0, 0], ['#ffb02e', 0.3, 0.2], ['#30b0ff', -0.25, 0.25], ['#3fcf6a', 0.05, -0.3], ['#b060ff', -0.3, -0.15]].forEach(([c, x, z], i) => m.ball(c, x, 2.9 + (i % 3) * 0.3, z, 0.24, { seg: 8, rows: 6 }).beam('#d0d0d0', [0, 1.2, 0], [x, 2.7 + (i % 3) * 0.3, z], 0.01, 3)); placeStill(kit, m.build(), [[-4, 58], [5, 34], [-18, 46], [28, 41], [-52, 39], [50, 44]].map(([x, z]) => ({ x, z, y: 0.1 }))); }
  const free = (x, z) => !paved(x, z) && Math.hypot(x + 72, z - 42) > 26 && Math.hypot(x - 64, z - 44) > 11 && Math.hypot(x + 66, z - 6) > 23 && Math.hypot(x - 38, z - 62) > 13 && Math.hypot(x + 36, z - 64) > 14 && Math.abs(z - 86) > 6 && !(z < 6 && z > -112 && Math.abs(x) < 104);
  const spots = scatter(R, Math.round(80 * veg), -110, 8, 110, 140, free).map(p => ({ ...p, s: 0.6 + R() * 0.5, type: R() < 0.8 ? 'oak' : 'bush' })).concat(scatter(R, Math.round(420 * veg), -330, -330, 330, 330, (x, z) => Math.hypot(x, z) > 150).map(p => ({ ...p, s: 0.8 + R() * 0.7, type: R() < 0.55 ? 'oak' : 'pine' })), scatter(R, Math.round(40 * veg), -70, -92, 70, -58, (x, z) => rc.path.pts.every(q => Math.hypot(q.x - x, q.z - z) > 5)).map(p => ({ ...p, s: 0.5 + R() * 0.3, type: 'bush' })));
  kit.trees(spots);
  if (settings.get('graphics.grass')) kit.grass(scatter(R, Math.round(2600 * veg), -130, -130, 130, 130, (x, z) => !paved(x, z) && Math.hypot(x + 66, z - 6) > 19).map(p => ({ ...p, s: 0.6 + R() * 0.5 })));

  // ---------------------------------------------------------------- gente, balões, pássaros, fogos
  people(kit, scatter(R, 60, -60, 14, 60, 80, (x, z) => paved(x, z) && Math.hypot(x, z - 40) > 10.5 && Math.abs(x) > 1.6));
  walkers(kit, Array.from({ length: 14 }, (_, i) => (i % 2 ? { a: V(-5 + (i % 5) * 2.4, 0, 14 + i), b: V(-5 + (i % 5) * 2.4, 0, 60 + i), v: 1.2, y: 0.1 } : { a: V(-60 + i * 3, 0, 38 + (i % 4)), b: V(-14 - (i % 3), 0, 38 + (i % 4)), v: 1.1, y: 0.1 })));
  balloon(kit, { x: 110, y: 74, z: 90, r: 9, colors: ['#ff3d6a', '#f4f4f0', '#30b0ff'] }); balloon(kit, { x: -130, y: 82, z: -40, r: 8, colors: ['#ffb02e', '#b060ff'] });
  birds(kit, { x: 0, y: 46, z: -60, r: 60, n: 14 });
  for (const [x, z] of [[-14, 62], [15, 21]]) smoke(kit, { x, y: 3.9, z, rate: 2, size: 0.5, vy: 1.2, a: 0.18, near: 80, color: [0.85, 0.85, 0.85] });
  if (dark) fireworks(kit, [{ x: -20, z: 120 }, { x: 20, z: 124 }, { x: 0, z: 130 }, { x: -110, z: -20 }]);
  glows(kit, halos); glows(kit, pools, { flat: true });

  const goal = chase(settings, { key: 'park', targets: train.filter((_, i) => i % 2 === 0).map(o => o.position), name: tk('MONTANHA-RUSSA'), near: 6, mid: 12, far: 24, lift: 1 });
  kit.cyl('padBlue', 0, 0.12, 70, 1.5, 1.5, 0.12, { seg: 20 });
  return { update: goal.update, onRespawn: goal.onRespawn, spawn: { pos: V(0, 0.4, 70), yaw: 0 }, pilot: V(4, 0.1, 73), orbit: 95 };
}
