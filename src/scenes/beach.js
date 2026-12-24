// Cenário: Praia — enseada com mar animado, espuma na beira, coqueiros, dunas, píer de
// madeira (voe entre os pilares), farol num promontório de pedras, barcos e quiosques.
import * as THREE from 'three';
import { fbm } from '../kit.js';
import { V, smooth, scatter, gableEnd } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { driftCar, driftMarks, cruise, jetSki, speedBoat, cone, placeStill, person } from '../vehicles.js';
import { birds, people, walkers, flags } from '../life.js';
import { chase } from '../chase.js';

const shoreZ = x => -20 + 14 * Math.sin(x / 95) + 6 * Math.sin(x / 31);
// pista de drift na areia: fica livre de guarda-sóis, pedras e coqueiros
const inDrift = (x, dz) => x > -34 && x < 112 && dz > 3 && dz < 42;
const HEAD = { x: 210, z: -40 }; // promontório do farol

export function buildBeach(kit, settings) {
  const veg = settings.get('graphics.vegetation');
  const R = kit.rand;

  const height = (x, z) => {
    const dz = z - shoreZ(x);
    let h;
    if (dz < 0) h = Math.max(-9, dz * 0.07);                       // fundo do mar
    else h = dz * 0.035 + smooth(45, 90, dz) * (2 + 2.5 * fbm(x / 40, z / 40, 3, 5))  // praia e dunas
      + smooth(90, 220, dz) * (10 + fbm(x / 150, z / 150, 4, 9) * 22);            // morros atrás
    // promontório rochoso entrando no mar
    const hd = Math.hypot(x - HEAD.x, (z - HEAD.z) * 1.3);
    h = Math.max(h, 24 * Math.exp(-(hd * hd) / (2 * 48 * 48)) + fbm(x / 12, z / 12, 2, 4) * 2 * smooth(70, 30, hd) - 2.5);
    return h;
  };
  const splat = (x, z) => {
    const dz = z - shoreZ(x);
    const hd = Math.hypot(x - HEAD.x, (z - HEAD.z) * 1.3);
    return Math.max(smooth(60, 100, dz) * (0.75 + 0.25 * fbm(x / 20, z / 20, 2, 7)), smooth(60, 35, hd) * 0.9);
  };
  const tint = (x, z) => {
    const dz = z - shoreZ(x);
    return 0.78 + 0.22 * smooth(-1, 7, dz) + 0.08 * fbm(x / 30, z / 30, 2, 3); // areia molhada mais escura
  };
  kit.terrain({ size: 1300, res: 210, height, splat, tint, texA: 'sand', texB: 'grass' });
  const H = kit.heightAt;

  // ---------------------------------------------------------------- mar + espuma
  kit.water({ w: 3200, d: 3200, y: 0, color: '#1e7d8c', opacity: 0.86, ripple: 9, speed: 1.2 });
  {
    // fita de espuma acompanhando a linha d'água, indo e voltando como onda
    const N = 260, x0 = -520, x1 = 520;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const x = x0 + (x1 - x0) * i / N;
      const zc = shoreZ(x);
      pos.push(x, 0.04, zc - 1.6, x, 0.04, zc + 1.1);
      uv.push(i / 4, 0, i / 4, 1);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const foamTex = foamTexture();
    const mat = new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.75, depthWrite: false, color: 0xffffff });
    const foam = new THREE.Mesh(geo, mat);
    kit.scene.add(foam);
    kit.meshes.push(foam);
    kit.materials.set('__foam', mat);
    let t = 0;
    kit.updaters.push(dt => { t += dt; foam.position.z = Math.sin(t * 0.7) * 0.9 - 0.3; foamTex.offset.x += dt * 0.05; mat.opacity = 0.55 + 0.25 * Math.sin(t * 0.7 + 1); });
  }

  // ---------------------------------------------------------------- píer de madeira
  {
    const px = -70, z0 = shoreZ(px) + 14, len = 95, deckY = 2.2;
    for (let i = 0; i < len; i += 4) {
      const z = z0 - i;
      kit.box('wood', px, deckY, z - 2, 4.2, 0.18, 4.05);
      for (const sx of [-1.9, 1.9]) {
        const gy = Math.min(H(px + sx, z - 2), 0.2);
        kit.cyl('wood', px + sx, (deckY + gy) / 2 - 0.1, z - 2, 0.16, 0.18, deckY - gy, { seg: 7 });
      }
      if (i % 8 === 0) for (const sx of [-2.05, 2.05]) kit.box('wood', px + sx, deckY + 0.55, z - 2, 0.08, 0.9, 0.1, { collide: false });
    }
    for (const sx of [-2.05, 2.05]) kit.box('wood', px + sx, deckY + 1.0, z0 - len / 2, 0.1, 0.08, len, { collide: true });
    // quiosque na ponta do píer
    const ez = z0 - len - 2;
    kit.box('wood', px, deckY, ez, 9, 0.2, 7);
    for (const [sx, sz] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) kit.cyl('wood', px + sx, deckY - 1.5, ez + sz, 0.2, 0.22, 3.4, { seg: 7 });
    for (const [sx, sz] of [[-3.8, -2.8], [3.8, -2.8], [-3.8, 2.8], [3.8, 2.8]]) kit.cyl('wood', px + sx, deckY + 1.3, ez + sz, 0.08, 0.08, 2.4, { seg: 6 });
    kit.box('roofTiles', px, deckY + 2.65, ez, 9.4, 0.25, 7.4);
    kit.box('wood', px, deckY + 0.55, ez - 2.5, 5, 1, 0.6);
  }

  // ---------------------------------------------------------------- farol no promontório
  {
    const lx = HEAD.x + 6, lz = HEAD.z - 12, gy = H(lx, lz);
    kit.box('concrete', lx, gy + 0.5, lz, 7, 1.6, 7);
    for (let k = 0; k < 5; k++) {
      const y0 = gy + 1.2 + k * 4, r0 = 2.5 - k * 0.22, r1 = 2.5 - (k + 1) * 0.22;
      kit.cyl(k % 2 ? 'canvasRed' : 'paintWhite', lx, y0 + 2, lz, r1, r0, 4, { seg: 16 });
    }
    const top = gy + 21.2;
    kit.cyl('steel', lx, top + 0.15, lz, 2.4, 2.4, 0.3, { seg: 16 });
    kit.cyl('windowGlow', lx, top + 1.4, lz, 1.2, 1.2, 2.2, { seg: 12 });
    kit.cyl('canvasRed', lx, top + 3.0, lz, 0.2, 1.5, 1.2, { seg: 12 });
    for (let a = 0; a < 12; a++) {
      const ang = a / 12 * Math.PI * 2;
      kit.box('steel', lx + Math.cos(ang) * 2.25, top + 0.85, lz + Math.sin(ang) * 2.25, 0.05, 1.1, 0.05, { collide: false });
    }
    kit.cyl('steel', lx, top + 1.35, lz, 2.3, 2.3, 0.06, { seg: 16, open: true, collide: false });
  }
  // pedras na base do promontório e espalhadas na praia
  for (let i = 0; i < 46; i++) {
    const a = R() * Math.PI * 2, d = 40 + R() * 38;
    const x = HEAD.x + Math.cos(a) * d, z = HEAD.z + Math.sin(a) * d / 1.3;
    const s = 2 + R() * 6;
    kit.rock('rockGray', x, H(x, z) + s * 0.15, z, s * (1 + R() * 0.6), s * (0.6 + R() * 0.5), s * (0.8 + R() * 0.6));
  }
  for (const p of scatter(R, 14, -300, -60, 150, 30, (x, z) => { const dz = z - shoreZ(x); return dz > -6 && dz < 6 && Math.abs(x + 70) > 12 && !inDrift(x, dz); })) {
    const s = 0.8 + R() * 2;
    kit.rock('rockGray', p.x, H(p.x, p.z) + s * 0.1, p.z, s * 1.4, s, s * 1.2);
  }

  // ---------------------------------------------------------------- barcos ancorados
  for (const [bx, dz, ry, hull] of [[-150, -70, 0.4, 'hullWhite'], [-20, -95, -0.3, 'hullBlue'], [80, -60, 1.2, 'hullRed'], [140, -110, 0.1, 'hullWhite']]) {
    const bz = shoreZ(bx) + dz;
    kit.box(hull, bx, 0.35, bz, 7, 1.3, 2.4, { ry });
    kit.box('hullWhite', bx - Math.cos(ry) * 0.6, 1.3, bz + Math.sin(ry) * 0.6, 2.4, 0.9, 1.8, { ry });
    kit.cyl('steel', bx + Math.cos(ry) * 0.8, 5.3, bz - Math.sin(ry) * 0.8, 0.06, 0.08, 9.0, { seg: 6 });
    gableEnd(kit, 'hullWhite', bx + Math.cos(ry) * 0.8 - Math.cos(ry) * 1.6, bz - Math.sin(ry) * 0.8 + Math.sin(ry) * 1.6, 3.2, 1.6, 7.5, { t: 0.04, ry });
  }

  // ---------------------------------------------------------------- vida de praia
  const beachSpot = (x, dzMin, dzMax) => { const z = shoreZ(x) + dzMin + R() * (dzMax - dzMin); return V(x, H(x, z), z); };
  // guarda-sóis e cadeiras
  for (let i = 0; i < 22; i++) {
    const x = -260 + R() * 222;
    if (Math.abs(x + 70) < 10) continue;
    const p = beachSpot(x, 10, 34);
    kit.cyl('steel', p.x, p.y + 1.1, p.z, 0.03, 0.03, 2.2, { seg: 5, collide: false });
    kit.cyl(R() < 0.5 ? 'canvasRed' : (R() < 0.5 ? 'canvasYellow' : 'canvasBlue'), p.x, p.y + 2.25, p.z, 0.05, 1.35, 0.45, { seg: 10 });
    if (R() < 0.7) kit.box('hullWhite', p.x + 1.2, p.y + 0.25, p.z + 0.4, 0.7, 0.12, 1.8, { ry: R() * 0.5, rx: -0.15 });
  }
  // posto de salva-vidas
  {
    const p = beachSpot(25, 26, 26);
    for (const [sx, sz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) kit.cyl('wood', p.x + sx, p.y + 1.6, p.z + sz, 0.1, 0.1, 3.2, { seg: 6 });
    kit.box('wood', p.x, p.y + 3.25, p.z, 3, 0.15, 3);
    kit.box('canvasRed', p.x, p.y + 4.3, p.z + 0.4, 2.8, 2, 2.2);
    kit.box('canvasYellow', p.x, p.y + 5.4, p.z + 0.4, 3.2, 0.2, 2.6);
    for (let k = 0; k < 6; k++) kit.box('wood', p.x, p.y + 0.4 + k * 0.5, p.z - 2.0 - k * 0.15, 1, 0.06, 0.3, { collide: false });
  }
  // rede de vôlei
  {
    const p = beachSpot(-30, 22, 22);
    for (const s of [-4.5, 4.5]) kit.cyl('steel', p.x + s, p.y + 1.25, p.z, 0.05, 0.05, 2.5, { seg: 6 });
    kit.box('hullWhite', p.x, p.y + 2.1, p.z, 9, 0.9, 0.03);
  }
  // quiosques
  for (const x of [-200, -120, 60, 120]) {
    const p = beachSpot(x, 44, 44);
    kit.box('wood', p.x, p.y + 1.2, p.z, 4, 2.4, 3);
    kit.box('roofTiles', p.x, p.y + 2.6, p.z, 5, 0.25, 4, { rx: 0.08 });
    kit.box('canvasYellow', p.x, p.y + 1.6, p.z - 1.6, 3.8, 0.4, 0.2, { collide: false });
  }
  // calçadão com postes
  for (let x = -300; x <= 170; x += 4) {
    const z = shoreZ(x) + 52;
    kit.box('concrete', x + 2, H(x + 2, z) + 0.05, z, 4.05, 0.2, 6);
    if (x % 24 === 0) { const gy = H(x, z - 3); kit.cyl('steel', x, gy + 3, z - 3, 0.06, 0.08, 6, { seg: 6 }); kit.box('lampOn', x, gy + 6, z - 3.4, 0.3, 0.15, 0.8, { collide: false }); }
  }

  // ---------------------------------------------------------------- vegetação
  const trees = [];
  for (const p of scatter(R, Math.round(190 * veg), -500, -60, 420, 140, (x, z) => { const dz = z - shoreZ(x); return dz > 22 && dz < 85 && !inDrift(x, dz) && Math.abs(x + 70) > 8 && Math.hypot(x - HEAD.x, (z - HEAD.z) * 1.3) > 55; })) {
    trees.push({ ...p, s: 0.85 + R() * 0.45, type: 'palm' });
  }
  for (const p of scatter(R, Math.round(120 * veg), -550, -50, 550, 160, (x, z) => { const dz = z - shoreZ(x); return dz > 55 && dz < 110; })) trees.push({ ...p, s: 0.6 + R() * 0.7, type: 'bush' });
  for (const p of scatter(R, Math.round(260 * veg), -600, 0, 600, 600, (x, z) => z - shoreZ(x) > 105)) trees.push({ ...p, s: 0.9 + R() * 0.6, type: R() < 0.7 ? 'oak' : 'palm' });
  // coqueiros no promontório
  for (let i = 0; i < 8; i++) { const a = R() * 6.28, d = 8 + R() * 18; trees.push({ x: HEAD.x + Math.cos(a) * d, z: HEAD.z + 15 + Math.sin(a) * d * 0.6, s: 0.8 + R() * 0.3, type: 'palm' }); }
  kit.trees(trees);
  if (settings.get('graphics.grass')) {
    kit.grass(scatter(R, Math.round(4000 * veg), -320, -40, 200, 120, (x, z) => { const dz = z - shoreZ(x); return dz > 46 && dz < 100; }).map(p => ({ ...p, s: 0.6 + R() * 0.5 })), { dry: 0.4 });
  }

  // ---------------------------------------------------------------- drift na areia
  const P = (x, dz) => V(x, 0, shoreZ(x) + dz);
  const path = new Path([[-20, 15], [-6, 9], [14, 10], [34, 7], [56, 11], [78, 8], [96, 14], [102, 26], [90, 36], [73, 32], [62, 20], [46, 16], [38, 24], [35, 35], [23, 39], [12, 33], [11, 22], [2, 19], [-7, 28], [-20, 31], [-28, 23]].map(p => P(...p)), { y: H });
  const marks = driftMarks(kit, { len: 260, width: 0.26, color: [0.30, 0.22, 0.13], alpha: 0.5 });
  const drift = driftCar(kit, { path, color: '#e8541e', stripe: '#f4f4f0', ground: H, marks, dust: [1.0, 0.88, 0.67], dustSize: 1.15, dustAlpha: 0.62, loose: 0.45, vmin: 8.5, vmax: 19, grip: 9, angle: 0.9 });
  placeStill(kit, cone(), [[-25, 9], [108, 20], [105, 33], [68, 25], [48, 25], [18, 14], [-14, 21]].map(p => { const v = P(...p); return { x: v.x, z: v.z, s: 1.5 }; }));
  // plateia atrás da corda, barracas e bandeiras
  const crowd = [];
  for (let i = 0; i < 26; i++) { const x = 6 + i * 2.6 + R(), z = shoreZ(x) + 41.6 + R() * 1.6; if (Math.abs(x - 60) > 3.2) crowd.push({ x, z, ry: Math.PI / 2 + (R() - 0.5) * 0.7 }); }
  people(kit, crowd, { jump: 0.22 });
  for (let i = 0; i < 9; i++) { const a = P(4 + i * 9, 40.6), b = P(13 + i * 9, 40.6); if (i < 8) kit.beam('canvasRed', V(a.x, H(a.x, a.z) + 0.9, a.z), V(b.x, H(b.x, b.z) + 0.9, b.z), 0.02, { seg: 4, collide: false }); kit.cyl('paintWhite', a.x, H(a.x, a.z) + 0.5, a.z, 0.04, 0.05, 1, { seg: 6 }); }
  const fl = [];
  for (const [x, dz, color, color2] of [[-34, 38, '#e8541e', '#f4f4f0'], [0, 41, '#e8b22a'], [40, 42, '#2f6fb0', '#f4f4f0'], [82, 41, '#d8433a'], [112, 36, '#e8541e', '#f4f4f0'], [25, 24.5, '#d8433a', '#e8b22a']]) {
    const p = P(x, dz), y = H(p.x, p.z), h = x === 25 ? 8.4 : 5;
    kit.cyl('steel', p.x, y + h / 2, p.z, 0.04, 0.06, h, { seg: 6 });
    fl.push({ x: p.x, y: y + h, z: p.z, w: 2.2, h: 1.2, color, color2, ry: 0.5 });
  }
  flags(kit, fl);

  // ---------------------------------------------------------------- mar: jet skis, lancha com banana boat, navio
  const sea = (pts) => new Path(pts.map(([x, off]) => V(x, 0, shoreZ(x) - off)), { step: 1.5 });
  const ski = [[1.25, 0.4, 0.4, 0, 0.35, 0], [0.3, 0.45, 0.3, -0.35, 1.1, 0]];
  const wk = { rate: 22, back: 1.6, spread: 1.5, size: 0.45, up: 2.4 };
  cruise(kit, jetSki(), { path: sea([[-30, 24], [0, 34], [22, 20], [48, 36], [82, 26], [92, 48], [50, 56], [10, 48], [-26, 52]]), speed: 13, y: 0.05, bob: 0.13, lean: 1.3, pitch: 0.1, boxes: ski, wake: wk });
  cruise(kit, jetSki('#d8433a'), { path: sea([[-190, 30], [-150, 40], [-118, 26], [-104, 50], [-140, 66], [-186, 56]]), speed: 11, offset: 30, y: 0.05, bob: 0.13, lean: 1.3, pitch: 0.1, boxes: ski, wake: wk });
  const loop = sea([[-240, 90], [-120, 118], [0, 108], [110, 96], [150, 130], [90, 170], [-60, 176], [-220, 150]]);
  const boat = [[3.4, 0.6, 1.0, -0.2, 0.6, 0]];
  cruise(kit, speedBoat(), { path: loop, speed: 10, offset: 14, y: 0.1, bob: 0.16, lean: 0.6, pitch: 0.06, boxes: boat, wake: { rate: 26, back: 3.4, spread: 2.2, size: 0.8, up: 1.6 } });
  {
    const m = new Model();
    m.geo('#f2c81e', new THREE.CapsuleGeometry(0.42, 4.6, 4, 10), 0, 0.35, 0, { rz: Math.PI / 2 });
    ['#d8433a', '#2f6fb0', '#3a9a50', '#e8e8e4'].forEach((c, i) => person(m, 1.5 - i * 1.1, 0.72, 0, c, true, { cheer: i % 2 === 0 }));
    m.box('#d8d8d0', 6.6, 0.45, 0, 8.2, 0.03, 0.03);
    cruise(kit, m.build(), { path: loop, speed: 10, offset: 0, y: 0.05, bob: 0.2, lean: 1.4, boxes: [[2.7, 0.6, 0.45, 0, 0.7, 0]], wake: { rate: 8, back: 2.6, spread: 1, size: 0.4 } });
  }
  {
    // cargueiro passando devagar no horizonte
    const m = new Model();
    m.profile('#26364a', [[-62, 0], [60, 0], [72, 11], [-64, 9]], 20, { bevel: 1.5 }).box('#8a2f28', 0, 0.6, 0, 122, 2.6, 19.2).box('#e8e6e0', -48, 16, 0, 14, 16, 17).box('#1b2730', -40.8, 21, 0, 0.6, 2.4, 15).cyl('#c8402e', -54, 28, 0, 2.4, 2.8, 8);
    const C = ['#b04432', '#3d6b9e', '#5d7f48', '#c7782e', '#8a8f94', '#d8d4c8'];
    for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) for (let j = 0; j < 2 + (i * 7 + k * 3) % 3; j++) m.box(C[(i * 5 + k * 3 + j * 2) % 6], -32 + i * 11.6, 11.3 + j * 2.6, (k - 1) * 5.6, 11, 2.5, 5.2);
    const ship = spawnModel(kit, m.build(), { shadow: false });
    kit.movers.add({ obj: ship, update(dt, t) { ship.position.set(((t * 3.2 + 420) % 1100) - 550, Math.sin(t * 0.4) * 0.25 - 0.8, -330); ship.rotation.x = Math.sin(t * 0.33) * 0.006; } });
  }

  // ---------------------------------------------------------------- gente, gaivotas e pipa
  const folks = [];
  for (let i = 0; i < 26; i++) { const x = -250 + R() * 205; if (Math.abs(x + 70) < 5) continue; const p = beachSpot(x, 4, 34); folks.push({ x: p.x, z: p.z }); }
  for (const s of [-2.4, 2.4]) for (const d of [-3, 2.6]) { const x = -30 + s, z = shoreZ(-30) + 22 + d; folks.push({ x, z, ry: d < 0 ? -Math.PI / 2 : Math.PI / 2 }); }
  people(kit, folks);
  walkers(kit, Array.from({ length: 9 }, (_, i) => { const x = -290 + i * 48 + R() * 20, off = 50 + (i % 3) * 2, a = V(x, 0, shoreZ(x) + off), b = V(x + 26, 0, shoreZ(x + 26) + off); return { a, b, v: i % 4 === 0 ? 2.9 : 1.2 + R() * 0.4 }; }), { ground: (x, z) => H(x, z) + 0.12 });
  birds(kit, { x: -30, y: 14, z: shoreZ(-30) - 25, r: 26, n: 14, speed: 8 });
  birds(kit, { x: 190, y: 40, z: -50, r: 32, n: 12, speed: 9 });
  {
    const m = new Model();
    m.geo('#d8433a', new THREE.OctahedronGeometry(1, 0), 0, 0, 0, { sx: 0.8, sy: 1.15, sz: 0.06 }).geo('#e8b22a', new THREE.OctahedronGeometry(0.6, 0), 0, 0, 0, { sx: 0.8, sy: 1.15, sz: 0.14 });
    for (let i = 1; i < 6; i++) m.box(i % 2 ? '#e8b22a' : '#2f6fb0', Math.sin(i) * 0.12, -1.1 - i * 0.42, 0, 0.3, 0.12, 0.03, { rz: i });
    const kite = spawnModel(kit, m.build()), hand = P(-105, 30);
    kit.movers.add({ obj: kite, update(dt, t) { kite.position.set(hand.x + 9 + Math.sin(t * 0.5) * 5, 21 + Math.sin(t * 0.83) * 3, hand.z - 9 + Math.sin(t * 0.37) * 3); kite.rotation.set(-0.5, 0.4 + Math.sin(t * 0.5) * 0.3, Math.sin(t * 1.7) * 0.25); } });
  }

  const goal = chase(settings, { key: 'beach', targets: [drift.pos] });
  const sx = -55, sz = shoreZ(-55) + 22;
  return {
    update: goal.update, onRespawn: goal.onRespawn,
    spawn: { pos: V(sx, H(sx, sz) + 0.25, sz), yaw: -1.2 },
    pilot: V(sx + 3, 0, sz + 4),
    orbit: 60,
  };
}

/** Espuma: manchas brancas suaves, repetível na horizontal. */
function foamTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.4)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 64);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.6})`;
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 64, 2 + Math.random() * 7, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
