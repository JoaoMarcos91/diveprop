// Cenário: Cânion — desfiladeiro de rocha vermelha em camadas, arcos naturais, agulhas, rio no
// fundo, ferrovia que cruza o cânion em duas pontes de madeira com um trem a vapor, vila de
// faroeste e uma torre de mina.
import * as THREE from 'three';
import { fbm, noise2 } from '../kit.js';
import { V, smooth, scatter, wall } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { train, locomotive, railCar, RAIL_BOXES, placeStill, cruise, paraglider } from '../vehicles.js';
import { birds, people, balloon, smoke } from '../life.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';

const TOP = 62;                                             // altura do platô e do trilho
const RAIL = { x: 20, z: 0, hx: 135, hz: 150, r: 60 };      // ferrovia: retângulo arredondado
const TOWN = { x: 20, z: 112 };
const canyonZ = x => -22 + 58 * Math.sin(x / 150) + 20 * Math.sin(x / 57 + 1);
const halfW = x => 21 + 8 * Math.sin(x / 88 + 2) + 5 * Math.sin(x / 31); // meia largura do fundo

/** Distância até o eixo da ferrovia (retângulo de cantos redondos). */
const railDist = (x, z) => {
  const qx = Math.abs(x - RAIL.x) - RAIL.hx + RAIL.r, qz = Math.abs(z - RAIL.z) - RAIL.hz + RAIL.r;
  return Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RAIL.r);
};

export function buildCanyon(kit, settings) {
  const veg = settings.get('graphics.vegetation');
  const R = kit.rand;

  const height = (x, z) => {
    const d = Math.abs(z - canyonZ(x)) + fbm(x / 34, z / 34, 3, 5) * 15, w = halfW(x);
    let top = TOP + fbm(x / 120, z / 120, 3, 9) * 9 + Math.max(0, fbm(x / 210, z / 210, 2, 31)) * 60 * smooth(190, 300, Math.hypot(x - 20, z));
    const flat = Math.min(railDist(x, z) - 5, Math.max(Math.abs(x - TOWN.x) - 58, Math.abs(z - TOWN.z) - 26));
    top = THREE.MathUtils.lerp(TOP, top, smooth(0, 16, flat));
    // parede em degraus: três paredões com patamares estreitos
    const u = Math.min(1, Math.max(0, (d - w) / 34));
    const steps = 0.36 * smooth(0, 0.2, u) + 0.34 * smooth(0.36, 0.56, u) + 0.30 * smooth(0.76, 0.97, u);
    const floor = 1.6 + fbm(x / 30, z / 30, 2, 3) * 1.2 - 3.4 * smooth(10, 3.5, Math.abs(z - canyonZ(x)));
    return THREE.MathUtils.lerp(floor, top, steps);
  };
  kit.terrain({
    size: 900, res: 300, height,
    splat: (x, z) => 0.35 + 0.4 * fbm(x / 40, z / 40, 2, 6),
    tint: (x, z) => { const k = 0.9 + 0.2 * fbm(x / 50, z / 50, 2, 13); return [k, k * 0.95, k * 0.9]; },
    texA: 'redDirt', texB: 'redRock', strata: ['0.80, 0.54, 0.42', '1.10, 0.84, 0.66', '1.30, 1.14, 0.96'],
  });
  const H = kit.heightAt;
  kit.water({ w: 900, d: 420, y: 0.5, color: '#4a7f72', opacity: 0.9, ripple: 6, speed: 2.2, depth: 6 });

  // ---------------------------------------------------------------- arcos naturais e agulhas
  const arch = (x, z, ry, span, rise, thick) => {
    // tubo em arco com ruído: mais grosso nos pés
    const N = 26, M = 10, pos = [], uv = [], idx = [], y0 = Math.min(H(x + Math.cos(ry) * span, z - Math.sin(ry) * span), H(x - Math.cos(ry) * span, z + Math.sin(ry) * span)) - 5;
    for (let i = 0; i <= N; i++) {
      const a = Math.PI * i / N, cx = Math.cos(a) * span, cy = Math.max(0, Math.sin(a)) ** 0.8 * rise, t = thick * (1 + 0.9 * Math.pow(Math.abs(Math.cos(a)), 3));
      const nx = Math.cos(a) * rise, ny = Math.sin(a) * span, nl = Math.hypot(nx, ny);
      for (let j = 0; j <= M; j++) {
        const b = j / M * Math.PI * 2, k = t * (1 + 0.34 * noise2(i * 0.42 + x, Math.cos(b) * 1.4 + z) + 0.18 * noise2(i * 1.1, Math.sin(b) * 2.6 + x)), o = Math.cos(b) * k, s = Math.sin(b) * k * 1.25;
        pos.push(cx + nx / nl * o, cy + ny / nl * o, s); uv.push((cx + s) * 0.17, (cy + o) * 0.17);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry);
    kit.addGeometry('redRock', g, new THREE.Matrix4().compose(V(x, y0, z), q, V(1, 1, 1)));
    kit.collider({ type: 'tris', geometry: g }, x, y0, z, q);
  };
  const across = x => Math.PI / 2 + Math.atan2(-(canyonZ(x + 4) - canyonZ(x - 4)), 8); // atravessado no cânion
  arch(-18, canyonZ(-18), across(-18), 33, 46, 5);
  arch(92, canyonZ(92), across(92), 22, 24, 3.2);
  arch(-215, canyonZ(-215), across(-215), 28, 34, 4.2);
  arch(75, -78, 0.5, 13, 15, 2.6);
  arch(-52, 70, 1.2, 10, 12, 2.2);
  const spire = (x, z, h, r) => {
    const g = H(x, z);
    for (let y = -2, k = 0; y < h; k++) { const t = y / h, s = r * (1.25 - t * 0.55 + (k % 2 ? 0.22 : -0.12)) * 2; kit.rock('redRock', x + (R() - 0.5) * r * 0.3, g + y, z + (R() - 0.5) * r * 0.3, s, r * 2.1, s, { rough: 0.22 }); y += r * 0.78; }
    kit.rock('redRock', x, g + h + r * 0.3, z, r * 2.5, r * 1.1, r * 2.3, { rough: 0.2 }); // chapéu de pedra
  };
  for (const [x, z, h, r] of [[62, 4, 26, 3], [70, 16, 18, 2.4], [54, 18, 13, 2], [-60, -8, 24, 3], [-250, -30, 30, 4]]) spire(x, canyonZ(x) + (z > 0 ? 1 : -1) * Math.min(Math.abs(z), 12), h, r);
  for (const [x, z, h, r] of [[95, -98, 20, 3], [108, -88, 15, 2.4], [84, -108, 12, 2.2], [-70, 95, 17, 2.8], [250, -90, 34, 5], [-230, 120, 30, 5], [230, 130, 26, 4]]) spire(x, z, h, r);
  for (let i = 0; i < 46; i++) { const x = -330 + R() * 660, z = canyonZ(x) + (R() < 0.5 ? -1 : 1) * (6 + R() * (halfW(x) - 6)), s = 1 + R() * 4; kit.rock('redRock', x, H(x, z) + s * 0.15, z, s * 1.4, s, s * 1.2); }

  // ---------------------------------------------------------------- ferrovia
  const pts = [], c = RAIL;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const first = sx === sz, ox = c.x + sx * (c.hx - c.r), oz = c.z + sz * (c.hz - c.r), a0 = { '1,1': 0.5, '1,-1': 0, '-1,-1': -0.5, '-1,1': -1 }[sx + ',' + sz] * Math.PI;
    for (let i = 0; i <= 6; i++) { const a = a0 - i / 6 * Math.PI / 2; pts.push(V(ox + Math.cos(a) * c.r, 0, oz + Math.sin(a) * c.r)); }
    const L = (first ? c.hz : c.hx) * 2 - c.r * 2;
    for (let i = 1; i < Math.round(L / 15); i++) { const u = L * i / Math.round(L / 15); pts.push(first ? V(c.x + sx * c.hx, 0, oz - sz * u) : V(ox - sx * u, 0, c.z + sz * c.hz)); }
  }
  const RY = TOP + 0.55, rail = new Path(pts, { step: 2, y: () => RY });
  {
    const a = V(0, 0, 0), b = V(0, 0, 0), d = V(0, 0, 0), n = Math.round(rail.length / 5);
    for (let i = 0; i < n; i++) {
      rail.at(rail.length * i / n, a, d); rail.at(rail.length * (i + 1) / n, b);
      const L = a.distanceTo(b), ry = Math.atan2(-(b.z - a.z), b.x - a.x), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, sx = Math.sin(ry), sz = Math.cos(ry), over = TOP - H(mx, mz);
      for (const s of [-0.9, 0.9]) kit.box('steelRust', mx + sx * s, RY - 0.08, mz + sz * s, L + 0.1, 0.16, 0.1, { ry, collide: false });
      for (let k = 0; k < 3; k++) { const p = a.clone().lerp(b, (k + 0.5) / 3); kit.box('wood', p.x, RY - 0.26, p.z, 0.34, 0.2, 3, { ry, collide: false }); }
      if (over < 1.2) { kit.box('gravel', mx, TOP - 0.05, mz, L + 0.4, 0.5, 4.2, { ry }); continue; }
      // ponte de cavaletes
      for (const s of [-1.1, 1.1]) kit.box('barnWood', mx + sx * s, RY - 0.75, mz + sz * s, L + 0.2, 0.8, 0.4, { ry });
      kit.box('wood', mx, RY - 0.4, mz, L + 0.1, 0.1, 3.4, { ry });
      if (i % 2) continue;
      const g = H(a.x, a.z), h = RY - 1.1 - g, nx = Math.sin(ry), nz = Math.cos(ry);
      if (h < 2) continue;
      const foot = s => { const w = 1.3 + h * 0.13; return V(a.x + nx * s * w, g - 1, a.z + nz * s * w); }, head = s => V(a.x + nx * s * 1.2, RY - 1.1, a.z + nz * s * 1.2);
      for (const s of [-1, 1]) kit.beam('wood', foot(s), head(s), 0.24, { square: true });
      if (h > 14) kit.beam('wood', V(a.x, g - 1, a.z), V(a.x, RY - 1.1, a.z), 0.22, { square: true });
      for (let y = 7; y < h; y += 8.5) {
        const p = s => foot(s).lerp(head(s), (y + 1) / (h + 1)), q = s => foot(s).lerp(head(s), Math.min(1, (y - 6) / (h + 1)));
        kit.beam('wood', p(-1), p(1), 0.15, { square: true });
        kit.beam('wood', q(-1), p(1), 0.1, { square: true, collide: false }); kit.beam('wood', q(1), p(-1), 0.1, { square: true, collide: false });
      }
    }
  }
  const cars = [['loco', 10, locomotive()], ['tender', 6, railCar('tender')], ['pass', 11, railCar('pass')], ['box', 11, railCar('box')], ['logs', 11, railCar('logs')], ['box', 11, railCar('box')], ['coal', 11, railCar('coal')]];
  let puff = 0, whistle = 20;
  const horn = { pos: V(0, 0, 0), kind: 'noise', level: 0, freq: 1500, range: 260 }, steam = { pos: V(0, 0, 0), kind: 'noise', level: 0.4, freq: 300, range: 130 };
  const wagons = train(kit, {
    path: rail, speed: 12.5, offset: rail.length * 0.93, gap: 0.7, cars: cars.map(([k, len, geos]) => ({ geos, len, boxes: RAIL_BOXES[k] })),
    onMove(dt, t, o) {
      const cy = Math.cos(o.rotation.y), sy = Math.sin(o.rotation.y);
      horn.pos.copy(o.position); steam.pos.copy(o.position);
      steam.level = 0.25 + 0.3 * Math.max(0, Math.sin(t * 17)); // "tchu-tchu"
      whistle -= dt; if (whistle < 0) whistle = 38;
      horn.level = whistle < 1.6 || (whistle > 2.1 && whistle < 2.6) ? 1.1 : 0;
      if (kit.camPos && kit.camPos.distanceToSquared(o.position) > 340 * 340) return;
      puff += dt * 15;
      while (puff > 1) { puff--; const j = () => Math.random() - 0.5; kit.particles.emit({ x: o.position.x + cy * 3.6 + j() * 0.3, y: o.position.y + 4.9, z: o.position.z - sy * 3.6 + j() * 0.3, vx: cy * 5 + j(), vy: 4.5 + Math.random() * 2, vz: -sy * 5 + j(), life: 2.6 + Math.random() * 1.6, size: 1.1, grow: 2.1, r: 0.36, g: 0.35, b: 0.35, a: 0.45, drag: 1.1, gr: -0.5 }); }
    },
  });
  kit.sounds.push(horn, steam);

  // ---------------------------------------------------------------- vila de faroeste (casas ocas) e estação
  {
    const house = (x, z, w, d, h, ry0, mat, roof = 'corrugatedRust') => { // ry0: 1 = frente para +z, -1 = frente para -z
      const y0 = TOP, f = z + ry0 * d / 2, b = z - ry0 * d / 2, o = { y0, h, t: 0.2, bay: w / 3, pillar: 0.6, windows: [[1, 2.2]], winWidth: 0.6 };
      kit.box('wood', x, TOP + 0.02, z, w, 0.3, d);
      wall(kit, mat, V(x - w / 2, 0, f), V(x + w / 2, 0, f), { ...o, h: h + 1.6, door: { bays: [1], h: 2.5 } });
      wall(kit, mat, V(x - w / 2, 0, b), V(x + w / 2, 0, b), { ...o, door: { bays: [1], h: 2.5 } });
      for (const s of [-1, 1]) wall(kit, mat, V(x + s * w / 2, 0, z - d / 2), V(x + s * w / 2, 0, z + d / 2), { ...o, bay: d / 2 });
      kit.box(roof, x, TOP + h + 0.1, z, w + 0.2, 0.16, d + 0.2);
      kit.box('wood', x, TOP + 0.12, f + ry0 * 1.3, w, 0.24, 2.6); kit.box(roof, x, TOP + 3.1, f + ry0 * 1.4, w, 0.1, 2.9, { rx: ry0 * 0.12 });
      for (const s of [-1, 0, 1]) kit.cyl('wood', x + s * (w / 2 - 0.3), TOP + 1.6, f + ry0 * 2.5, 0.09, 0.09, 3, { seg: 6 });
    };
    const row = [[-34, 11, 8, 4.4], [-20, 9, 8, 3.8], [-7, 12, 9, 5.4], [9, 9, 8, 4], [22, 11, 9, 4.8], [36, 9, 8, 3.8]];
    row.forEach(([x, w, d, h], i) => { house(TOWN.x + x, TOWN.z - 12, w, d, h, 1, i % 2 ? 'barnWood' : 'wood'); if (i !== 2) house(TOWN.x + x + 2, TOWN.z + 12, w, d, h * 0.95, -1, i % 3 ? 'wood' : 'barnWood'); });
    // estação ao lado do trilho
    kit.box('wood', TOWN.x, TOP + 0.35, RAIL.hz - 4.6, 34, 0.9, 4.6); for (const s of [-1, 1]) kit.box('corrugatedRust', TOWN.x, TOP + 5, RAIL.hz - 4.8 + s * 1.4, 28, 0.14, 3.1, { rx: s * 0.42 });
    for (const s of [-12, -6, 0, 6, 12]) for (const e of [-6.6, -3]) kit.cyl('wood', TOWN.x + s, TOP + 2.5, RAIL.hz + e, 0.12, 0.12, 3.9, { seg: 6 });
    // caixa d'água
    const wx = TOWN.x + 52, wz = TOWN.z + 22;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.beam('wood', V(wx + sx * 2.6, TOP, wz + sz * 2.6), V(wx + sx * 1.8, TOP + 9, wz + sz * 1.8), 0.2, { square: true });
    kit.cyl('barnWood', wx, TOP + 11.2, wz, 2.9, 2.9, 4.4, { seg: 14 }); kit.cyl('corrugatedRust', wx, TOP + 14.3, wz, 0.2, 3.2, 1.8, { seg: 14 });
    // cata-vento girando
    const mx = TOWN.x - 48, mz = TOWN.z + 6, my = TOP + 13;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.beam('steelRust', V(mx + sx * 1.8, TOP, mz + sz * 1.8), V(mx, my, mz), 0.09, { square: true });
    const m = new Model();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.box('#b8b4a8', Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0, 1.9, 0.5, 0.04, { rz: a, rx: 0.4 }); }
    m.cyl('#8a3a2a', 0, 0, 0, 0.35, 0.35, 0.3, { rx: Math.PI / 2, seg: 10 });
    const fan = spawnModel(kit, m.build()); fan.position.set(mx, my, mz + 1);
    kit.box('canvasRed', mx, my, mz - 2, 0.06, 1.3, 2.2, { collide: false });
    kit.movers.add({ obj: fan, boxes: [[2.8, 2.8, 0.08, 0, 0, 0]], update(dt, t) { fan.rotation.z = t * 1.7; } });
    people(kit, [[-30, -2], [-18, 3], [-6, -3], [-4, -2], [10, 2], [25, -2], [38, 3]].map(([x, z]) => ({ x: TOWN.x + x, z: TOWN.z + z })).concat([-10, -4, 3, 9].map(x => ({ x: TOWN.x + x, y: TOP + 0.8, z: RAIL.hz - 4, ry: -Math.PI / 2 }))));
    smoke(kit, { x: TOWN.x - 7, y: TOP + 6.4, z: TOWN.z - 13, rate: 3, size: 0.7, a: 0.2 });
  }

  // ---------------------------------------------------------------- torre da mina na beira, com caçamba subindo e descendo
  {
    const x = -20, z = canyonZ(-20) - 78, y = H(x, z), T = y + 21;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.beam('wood', V(x + sx * 4, y - 1, z + sz * 4), V(x + sx * 1.6, T, z + sz * 1.6), 0.28, { square: true });
    for (const h of [6, 12, 18]) { const w = 4 - h * 0.115; for (const s of [-1, 1]) { kit.beam('wood', V(x - w, y + h, z + s * w), V(x + w, y + h, z + s * w), 0.16, { square: true }); kit.beam('wood', V(x + s * w, y + h, z - w), V(x + s * w, y + h, z + w), 0.16, { square: true }); } }
    kit.box('wood', x, T, z, 4.6, 0.3, 4.6);
    const w = new Model(); w.cyl('#5a3a2a', 0, 0, 0, 1.5, 1.5, 0.3, { rx: Math.PI / 2, seg: 18 }).cyl('#2a2420', 0, 0, 0, 0.3, 0.3, 0.8, { rx: Math.PI / 2 }).box('#c89a3c', 0, 0, 0, 2.6, 0.2, 0.36).box('#c89a3c', 0, 0, 0, 0.2, 2.6, 0.36);
    const wheel = spawnModel(kit, w.build()); wheel.position.set(x, T + 1.8, z);
    const b = new Model(); b.cyl('#6a4a34', 0, -0.8, 0, 0.9, 0.7, 1.6, { seg: 10 }).beam('#1c1c1e', [0, 0, 0], [0, 1.4, 0], 0.03);
    const bucket = spawnModel(kit, b.build());
    kit.movers.add({ obj: wheel, update(dt, t) { wheel.rotation.z = Math.sin(t * 0.35) * 9; } });
    kit.movers.add({ obj: bucket, boxes: [[0.75, 0.8, 0.75, 0, -0.8, 0]], update(dt, t) { bucket.position.set(x, y + 11 + Math.sin(t * 0.35) * 8, z); } });
    kit.cyl('gravel', x + 14, H(x + 14, z) + 1.8, z - 4, 0.4, 6, 4.4, { seg: 12 });
    wall(kit, 'barnWood', V(x - 14, 0, z - 8), V(x - 6, 0, z - 8), { y0: H(x - 10, z - 8) - 0.3, h: 4, t: 0.2, bay: 4, pillar: 0.6, door: { bays: [0], h: 2.6 } });
  }

  // ---------------------------------------------------------------- cactos, vegetação seca, bolas de feno rolando
  const okTop = (x, z) => railDist(x, z) > 7 && Math.abs(z - canyonZ(x)) > halfW(x) + 48 && !(Math.abs(x - TOWN.x) < 60 && Math.abs(z - TOWN.z) < 30);
  const cactus = tall => { const m = new Model(), G = '#4f7a3c', h = tall ? 4.4 : 2.6; m.cyl(G, 0, h / 2, 0, 0.26, 0.3, h, { seg: 8 }).ball(G, 0, h, 0, 0.26, { seg: 8 }); for (const [s, y, l] of tall ? [[1, 1.9, 1.5], [-1, 2.4, 1.1]] : [[1, 1.2, 0.8]]) m.cyl(G, s * 0.5, y, 0, 0.17, 0.17, 0.9, { rz: Math.PI / 2, seg: 7 }).cyl(G, s * 0.9, y + l / 2, 0, 0.17, 0.18, l, { seg: 7 }).ball(G, s * 0.9, y + l, 0, 0.17, { seg: 7 }); return m.build(); };
  const spots = scatter(R, Math.round(150 * veg) + 40, -330, -300, 340, 300, okTop).map(p => ({ ...p, ry: R() * 6, s: 0.8 + R() * 0.6 }));
  placeStill(kit, cactus(true), spots.filter((_, i) => i % 2)); placeStill(kit, cactus(false), spots.filter((_, i) => !(i % 2)));
  for (const p of spots) kit.collider({ type: 'cylinder', hh: 1.7, r: 0.3 }, p.x, H(p.x, p.z) + 1.7, p.z, null);
  kit.trees(scatter(R, Math.round(170 * veg), -340, -300, 340, 300, (x, z) => okTop(x, z) || (Math.abs(z - canyonZ(x)) > 9 && Math.abs(z - canyonZ(x)) < halfW(x) - 4)).map(p => ({ ...p, s: 0.4 + R() * 0.6, type: 'bush' })));
  if (settings.get('graphics.grass')) kit.grass(scatter(R, Math.round(1700 * veg), -200, -190, 230, 190, okTop).map(p => ({ ...p, s: 0.5 + R() * 0.5 })), { dry: 1 });
  {
    const m = new Model();
    for (let i = 0; i < 16; i++) m.geo(i % 2 ? '#8a6a3c' : '#a8864e', new THREE.TorusGeometry(0.55 + (i % 3) * 0.06, 0.025, 3, 12), 0, 0, 0, { rx: i * 1.3, ry: i * 2.1 });
    const g = m.build();
    for (let i = 0; i < 6; i++) { const o = spawnModel(kit, g), z = TOWN.z - 4 + (i % 3) * 4 - (i > 2 ? 190 : 0), v = 3 + R() * 2.5, x0 = R() * 160; kit.movers.add({ obj: o, update(dt, t) { const s = (x0 + t * v) % 170, x = TOWN.x - 85 + s; o.position.set(x, H(x, z) + 0.55 + Math.abs(Math.sin(t * v * 0.55 + i)) * 0.7, z + Math.sin(t * 0.4 + i) * 1.5); o.rotation.set(0, 0, -t * v * 1.6); } }); }
  }
  // redemoinho de poeira
  {
    let acc = 0, T = 0;
    kit.updaters.push((dt, cam) => {
      T += dt; const x = 60 + Math.sin(T * 0.06) * 70, z = 175 + Math.cos(T * 0.05) * 14;
      if (!cam || Math.hypot(cam.x - x, cam.z - z) > 260) return;
      acc += dt * 26;
      while (acc > 1) { acc--; const h = Math.random() * 14, a = T * 7 + h * 0.6 + Math.random(), r = 0.8 + h * 0.22; kit.particles.emit({ x: x + Math.cos(a) * r, y: H(x, z) + h, z: z + Math.sin(a) * r, vx: -Math.sin(a) * 6, vy: 2, vz: Math.cos(a) * 6, life: 0.9, size: 0.7 + h * 0.06, grow: 0.8, r: 0.6, g: 0.42, b: 0.28, a: 0.3, drag: 0.6 }); }
    });
  }
  birds(kit, { x: -10, y: 92, z: 0, r: 55, n: 8, size: 2.3, speed: 8, color: '#2a201a', tip: '#0f0c0a', flap: 2 });
  birds(kit, { x: 130, y: 20, z: canyonZ(130), r: 14, n: 14, size: 0.6, speed: 9, color: '#4a3a30', tip: '#2a201a' });
  balloon(kit, { x: -120, y: 128, z: 40, r: 9, colors: ['#d8433a', '#f0c23a', '#e8641e'] });
  balloon(kit, { x: 190, y: 120, z: -60, r: 8, colors: ['#30a0c8', '#f4f4f0'] });
  cruise(kit, paraglider('#30a0c8', '#f0c23a'), { path: new Path([[-60, 100, -40], [10, 112, -90], [90, 104, -50], [80, 96, 30], [0, 92, 40]].map(p => V(...p)), { step: 3 }), speed: 8, lean: 1.4, boxes: [[0.9, 0.5, 3.6, 0, 6.2, 0], [0.4, 0.6, 0.3, 0, 0.5, 0]] });

  const goal = chase(settings, { key: 'canyon', targets: wagons.map(w => w.position), name: tk('TREM'), near: 7, mid: 13, far: 24, lift: 3 });
  const sx = 20, sz = canyonZ(20) + halfW(20) + 47, sy = H(sx, sz);
  kit.box('concrete', sx, sy + 0.02, sz, 2.4, 0.16, 2.4);
  return {
    update: goal.update, onRespawn: goal.onRespawn,
    spawn: { pos: V(sx, sy + 0.3, sz), yaw: 0 },
    pilot: V(sx + 3, 0, sz + 3),
    orbit: 110,
  };
}
