// Cenário: Pedreira — cava em bancadas com lago no fundo, britador elevado, esteiras
// transportadoras longas (passe por baixo), pilhas de brita, silos, caminhões e escavadeira.
import * as THREE from 'three';
import { fbm } from '../kit.js';
import { V, smooth, scatter } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { cruise, dumpTruck, dustTrail } from '../vehicles.js';
import { birds, people, smoke } from '../life.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';

const PIT_R = 150;     // raio da borda da cava
const BENCH = 18;      // largura de cada degrau (face + piso)
const DROP = 9;        // altura de cada degrau
const LEVELS = 5;
const PLANT = { x: 205, z: 20 };
const TOWERS = [[-250, -80, 95], [-238, 62, 88]]; // x, z, altura

export function buildQuarry(kit, settings) {
  const veg = settings.get('graphics.vegetation');
  const R = kit.rand;

  const pitR = (x, z) => PIT_R + fbm(x / 70, z / 70, 2, 3) * 18; // borda irregular
  const height = (x, z) => {
    const r = Math.hypot(x, z * 1.15);
    const rr = pitR(x, z);
    const outside = 2 + fbm(x / 160, z / 160, 3, 7) * 9 * smooth(rr + 20, rr + 160, r);
    if (r >= rr) return outside;
    // degraus: cada um tem uma face íngreme (4 m) e um piso quase plano
    // borda de cada bancada ondulada e irregular (rocha de verdade não é um círculo perfeito)
    const depth = rr - r + fbm(x / 22, z / 22, 3, 13) * 5;
    const lvl = Math.min(LEVELS, depth / BENCH);
    const k = Math.floor(lvl), f = lvl - k;
    const step = k + smooth(0, 0.55, f); // face larga (~10 m): sem serrilhado na malha
    let h = outside * (1 - smooth(0, 0.6, lvl)) - Math.min(step, LEVELS) * DROP;
    h -= smooth(0, 45, depth - LEVELS * BENCH) * 7;   // fundo em bacia (lago com margem natural)
    h += fbm(x / 9, z / 9, 2, 9) * 0.5;
    return h;
  };
  const splat = (x, z) => {
    const slope = Math.abs(height(x + 1.5, z) - height(x - 1.5, z)) + Math.abs(height(x, z + 1.5) - height(x, z - 1.5));
    return Math.min(1, smooth(2.2, 0.9, slope) * 0.9 + 0.1); // pisos = terra, faces = rocha
  };
  const tint = (x, z) => 0.88 + 0.16 * fbm(x / 40, z / 40, 2, 5);
  kit.terrain({ size: 760, res: 300, height, splat, tint, texA: 'quarry', texB: 'mudDry' });
  const H = kit.heightAt;
  const bottom = -LEVELS * DROP;

  // lago verde no fundo da cava
  kit.water({ x: 0, z: 0, w: 280, d: 250, y: bottom - 2.5, color: '#3f7a5e', opacity: 0.92, ripple: 6, speed: 0.6 });

  // ---------------------------------------------------------------- usina: britador, peneira, silos
  const P = PLANT, gy = H(P.x, P.z);
  // britador primário sobre pernas (prédio de chapa enferrujada)
  for (const [sx, sz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) kit.box('steelRust', P.x + sx, gy + 6, P.z + sz, 0.6, 12, 0.6);
  kit.box('corrugatedRust', P.x, gy + 18, P.z, 13, 12, 13);
  kit.box('steelRust', P.x, gy + 12.2, P.z, 13.4, 0.4, 13.4);
  kit.cyl('steel', P.x, gy + 9.5, P.z, 2.4, 0.8, 5, { seg: 10 });            // funil
  kit.box('corrugatedRust', P.x, gy + 25, P.z + 2, 6, 3, 6);
  // peneira vibratória e torre
  const S = { x: P.x - 10, z: P.z + 55 };
  for (const [sx, sz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) kit.box('steelRust', S.x + sx, H(S.x, S.z) + 5, S.z + sz, 0.4, 10, 0.4);
  kit.box('corrugated', S.x, H(S.x, S.z) + 12, S.z, 8, 4, 8);
  // silos
  for (let i = 0; i < 3; i++) {
    const x = P.x + 30, z = P.z - 22 + i * 11, g = H(x, z);
    for (const a of [0, 1.57, 3.14, 4.71]) kit.cyl('steel', x + Math.cos(a) * 3.6, g + 3, z + Math.sin(a) * 3.6, 0.2, 0.2, 6, { seg: 5 });
    kit.cyl('corrugated', x, g + 13, z, 4, 4, 14, { seg: 16 });
    kit.cyl('steel', x, g + 5.0, z, 0.6, 4, 2.2, { seg: 16 });
    kit.cyl('steel', x, g + 20.6, z, 0.5, 4.1, 1.2, { seg: 16 });
  }
  // escritório de contêineres e tanque de diesel
  for (let i = 0; i < 3; i++) kit.box(i % 2 ? 'containerBlue' : 'containerOrange', P.x + 45 + i * 0.2, H(P.x + 45, P.z + 30) + 1.3 + (i === 2 ? 2.6 : 0), P.z + 30 + (i % 2) * 2.6, 6.06, 2.59, 2.44);
  kit.cyl('paintWhite', P.x + 52, H(P.x + 52, P.z - 30) + 1.8, P.z - 30, 1.6, 1.6, 6, { rz: Math.PI / 2, seg: 14 });

  // ---------------------------------------------------------------- esteiras transportadoras
  const conveyor = (a, b, w = 1.2) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    const pitch = Math.asin(dir.y / len);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    // treliça: duas longarinas + esteira
    const side = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(w / 2 + 0.1);
    for (const sgn of [-1, 1]) kit.beam('steelRust', a.clone().addScaledVector(side, sgn), b.clone().addScaledVector(side, sgn), 0.12, { square: true });
    kit.box('belt', mid.x, mid.y + 0.15, mid.z, len, 0.12, w, { ry: yaw, rz: pitch, collide: true });
    // telhadinho e pernas a cada 12 m
    const n = Math.floor(len / 12);
    for (let i = 1; i < n; i++) {
      const p = a.clone().lerp(b, i / n);
      const g = H(p.x, p.z);
      if (p.y - g > 1.5) for (const sgn of [-1, 1]) kit.beam('steelRust', V(p.x + side.x * sgn, g, p.z + side.z * sgn), V(p.x + side.x * sgn, p.y, p.z + side.z * sgn), 0.1, { square: true });
      kit.beam('steelRust', p.clone().addScaledVector(side, -1), p.clone().addScaledVector(side, 1), 0.06, { square: true, collide: false });
    }
  };
  // do fundo da cava até o britador (longa, passa sobre as bancadas)
  conveyor(V(-20, bottom + 4, 30), V(P.x - 7, gy + 14, P.z));
  // do britador até a peneira e às pilhas
  conveyor(V(P.x, gy + 13, P.z + 6), V(S.x, H(S.x, S.z) + 13, S.z - 3));
  const piles = [[S.x - 30, S.z + 25, 12], [S.x + 5, S.z + 45, 14], [S.x + 35, S.z + 22, 10]];
  for (const [x, z, h] of piles) {
    conveyor(V(S.x, H(S.x, S.z) + 12, S.z), V(x, H(x, z) + h + 1, z), 0.9);
    kit.cyl('gravel', x, H(x, z) + h / 2 - 0.3, z, 0.4, h * 1.25, h, { seg: 16 });
  }

  // ---------------------------------------------------------------- máquinas
  const truck = (x, z, ry) => {
    const g = H(x, z);
    const c = Math.cos(ry), s = Math.sin(ry);
    const off = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
    kit.box('paintYellow', x, g + 2.2, z, 9, 1.4, 4.4, { ry });                       // chassi
    const [bx, bz] = off(-1.2, 0);
    kit.box('paintYellow', bx, g + 3.7, bz, 6.4, 1.8, 4.6, { ry, rz: 0.06 });          // caçamba
    const [cx, cz] = off(3.4, -1.2);
    kit.box('paintYellow', cx, g + 3.6, cz, 1.8, 1.6, 1.8, { ry });                    // cabine
    kit.box('glass', cx + c * 0.1, g + 3.9, cz - s * 0.1, 1.9, 0.7, 1.6, { ry, collide: false });
    for (const [lx, lz] of [[3, 2.1], [3, -2.1], [-2.6, 2.1], [-2.6, -2.1]]) {
      const [wx, wz] = off(lx, lz);
      kit.cyl('rubber', wx, g + 1.35, wz, 1.35, 1.35, 1.1, { rx: Math.PI / 2, ry, seg: 12 });
    }
  };
  truck(-60, 95, 0.6);
  truck(70, -60, 2.4);
  truck(P.x - 25, P.z - 30, 1.2);
  // escavadeira na bancada: gira e mexe a lança, carregando o caminhão parado
  {
    const x = -95, z = -40, g = H(x, z), Y = '#d8a520';
    for (const sz of [-1.6, 1.6]) kit.box('black', x, g + 0.6, z + sz, 5.5, 1.2, 1.0);
    const base = new Model();
    base.box(Y, -0.4, 0.9, 0, 4.6, 1.6, 3.4).box(Y, 1.0, 2.2, -1.0, 1.6, 1.6, 1.4).box('#1f3038', 1.1, 2.4, -1.0, 1.65, 0.9, 1.3).box('#2a2a2c', -2.4, 1.0, 0, 0.8, 1.5, 3.3);
    const arm = new Model();
    arm.beam(Y, [0, 0, 0], [5, 4, 0], 0.36).beam(Y, [5, 4, 0], [7.8, -0.8, 0], 0.28).box('#55565a', 7.9, -1.4, 0, 1.4, 1.2, 1.6);
    const o = spawnModel(kit, base.build()), ar = spawnModel(kit, arm.build(), { parent: o });
    o.position.set(x, g + 1.2, z); ar.position.set(1.3, 1.2, 0.3);
    kit.movers.add({ obj: o, boxes: [[2.6, 1.2, 1.7, -0.4, 1.1, 0]], update(dt, t) { o.rotation.y = Math.sin(t * 0.32) * 1.25; } });
    kit.movers.add({ obj: ar, boxes: [[2.8, 0.4, 0.4, 2.6, 2.2, 0], [0.8, 0.7, 0.8, 7.9, -1.4, 0]], update(dt, t) { ar.rotation.z = -0.08 + Math.sin(t * 0.64 + 1) * 0.2; } });
  }
  // perfuratriz
  {
    const x = 40, z = 120, g = H(x, z);
    kit.box('steelBlue', x, g + 1.4, z, 5, 2, 2.6);
    kit.box('steelBlue', x + 2.6, g + 7.5, z, 0.5, 13, 0.5);
  }
  // blocos de rocha espalhados nas bancadas
  for (const p of scatter(R, 60, -170, -170, 170, 170, (x, z) => { const r = Math.hypot(x, z * 1.15); return r < pitR(x, z) - 6 && r > 40; })) {
    const s = 1.2 + R() * 3.5;
    kit.rock('boulder', p.x, H(p.x, p.z) + s * 0.25, p.z, s * 1.3, s * 0.9, s, { rough: 0.18 });
  }

  // ---------------------------------------------------------------- torres de resfriamento
  // perfil hiperbólico de usina, mas mais esbeltas; ocas, abertas em cima e com vão entre os
  // pilares da base: dá para entrar voando por baixo e sair pelo topo
  for (const [x, z, h] of TOWERS) coolingTower(kit, x, z, { height: h });

  // ---------------------------------------------------------------- postes e vegetação ao redor
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
    const x = Math.cos(a) * 200, z = Math.sin(a) * 175, g = H(x, z);
    kit.cyl('wood', x, g + 5, z, 0.12, 0.16, 10, { seg: 6 });
    kit.box('lampOn', x - Math.cos(a) * 0.8, g + 9.6, z - Math.sin(a) * 0.8, 0.6, 0.3, 0.6, { collide: false });
  }
  const trees = [];
  for (const p of scatter(R, Math.round(240 * veg), -370, -370, 370, 370, (x, z) => Math.hypot(x, z * 1.15) > pitR(x, z) + 42 && Math.hypot(x - P.x, z - P.z - 30) > 90 && TOWERS.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 42))) {
    trees.push({ ...p, s: 0.8 + R() * 0.7, type: R() < 0.55 ? 'pine' : R() < 0.7 ? 'oak' : 'bush' });
  }
  kit.trees(trees);
  if (settings.get('graphics.grass')) {
    kit.grass(scatter(R, Math.round(2500 * veg), -260, -260, 260, 260, (x, z) => Math.hypot(x, z * 1.15) > pitR(x, z) + 25).map(p => ({ ...p, s: 0.5 + R() * 0.5 })), { dry: 0.7 });
  }

  // ---------------------------------------------------------------- caminhões rodando na borda da cava
  const rim = [];
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, x = Math.cos(a) * 187, z = Math.sin(a) * 163; rim.push(V(x, 0, z)); }
  const rimPath = new Path(rim, { step: 2, y: H }), trucks = [];
  for (let i = 0; i < 3; i++) {
    const tr = cruise(kit, dumpTruck(i !== 1), { path: rimPath, speed: 9.5, offset: rimPath.length * i / 3 + 30, boxes: [[4.4, 1.5, 2.1, 0, 2.5, 0], [3.8, 0.6, 2.2, -1, 4.2, 0]], onMove: dustTrail(kit, { back: 4.5, width: 4.5, rate: 14, size: 2, color: [0.46, 0.36, 0.25], a: 0.4, near: 260 }) });
    trucks.push(tr.position);
    if (i === 0) kit.sounds.push({ pos: tr.position, kind: 'engine', level: 0.7, pitch: 0.12, slip: 0, range: 120 });
  }
  // detonação na bancada de tempos em tempos: coluna de poeira e estrondo
  {
    const bx = -20, bz = -92, by = H(bx, bz), boom = { pos: V(bx, by + 4, bz), kind: 'noise', level: 0, freq: 160, range: 420 };
    kit.sounds.push(boom);
    let next = 14, age = 99;
    kit.updaters.push(dt => {
      next -= dt; age += dt;
      boom.level = age < 3.5 ? Math.exp(-age * 1.6) * 2.4 : 0;
      if (next > 0) return;
      next = 32; age = 0;
      for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, v = Math.random() * 7, up = 5 + Math.random() * 17; kit.particles.emit({ x: bx + (Math.random() - 0.5) * 26, y: by + 0.5, z: bz + (Math.random() - 0.5) * 6, vx: Math.cos(a) * v, vy: up, vz: Math.sin(a) * v, life: 3 + Math.random() * 4, size: 2.4, grow: 2.2, r: 0.5, g: 0.41, b: 0.3, a: 0.55, drag: 1.1, gr: 0.6 }); }
    });
  }
  smoke(kit, { x: P.x, y: gy + 13, z: P.z, rate: 5, size: 2, grow: 1.4, vy: 0.5, a: 0.2, color: [0.75, 0.7, 0.6] }); // pó do britador
  people(kit, [[P.x + 40, P.z + 26], [P.x + 41.5, P.z + 27], [P.x - 16, P.z - 24], [-88, -52], [36, 122]].map(([x, z]) => ({ x, z })));
  birds(kit, { x: 0, y: 32, z: 0, r: 55, n: 10, size: 1.8, speed: 8, color: '#2a2622', tip: '#0f0e0d', flap: 3 });
  const goal = chase(settings, { key: 'quarry', targets: trucks, name: tk('CAMINHÃO'), near: 9, mid: 16, far: 28, lift: 3 });

  // pad de decolagem na borda, olhando para a cava
  const sx = 175, sz = -35, sg = H(sx, sz);
  kit.box('concrete', sx, sg + 0.02, sz, 2.4, 0.12, 2.4);
  return {
    update: goal.update, onRespawn: goal.onRespawn,
    spawn: { pos: V(sx, sg + 0.25, sz), yaw: Math.atan2(sx, sz) },
    pilot: V(sx + 3, 0, sz - 3),
    orbit: 120,
  };
}

/**
 * Torre de resfriamento oca: casca de concreto (externa + interna), borda no topo, base sobre
 * pilares em V com vãos de ~3,5 m, plinto de concreto e um tanque d'água no fundo.
 */
function coolingTower(kit, cx, cz, { height = 95, rBase = 26, rThroat = 14, t = 0.6, lift = 9 } = {}) {
  const H = height, y0 = 0.72 * H;
  const c = y0 / Math.sqrt((rBase / rThroat) ** 2 - 1);
  const rAt = y => rThroat * Math.sqrt(1 + ((y - y0) / c) ** 2);
  // chão sob a torre: plinto nivelado na altura mais alta do terreno
  let gMin = Infinity, gMax = -Infinity;
  for (let a = 0; a < 16; a++) for (const rr of [0, rBase * 0.5, rBase + 2]) {
    const g = kit.heightAt(cx + Math.cos(a / 16 * Math.PI * 2) * rr, cz + Math.sin(a / 16 * Math.PI * 2) * rr);
    gMin = Math.min(gMin, g); gMax = Math.max(gMax, g);
  }
  const base = gMax + 0.4;
  kit.cyl('concrete', cx, (base + gMin - 1) / 2, cz, rBase + 3, rBase + 3.5, base - gMin + 1, { seg: 32 });
  // tanque d'água no fundo
  kit.cyl('concrete', cx, base + 0.6, cz, rBase - 1.5, rBase - 1.5, 1.2, { seg: 48, open: true, collide: false });
  kit.water({ x: cx, z: cz, y: base + 0.9, radius: rBase - 1.6, color: '#4a6f6a', opacity: 0.93, ripple: 6, speed: 0.4 });

  // casca: perfil de baixo para cima (normais para fora) e o inverso por dentro
  const N = 26, seg = 56, yb = base + lift;
  const outer = [], inner = [];
  for (let i = 0; i <= N; i++) { const y = H * i / N; outer.push(new THREE.Vector2(rAt(y), y)); }
  for (let i = N; i >= 0; i--) { const y = H * i / N; inner.push(new THREE.Vector2(rAt(y) - t, y)); }
  const k = 1 / kit.lib.tile('concreteForm');
  const m = new THREE.Matrix4().makeTranslation(cx, yb, cz);
  for (const pts of [outer, inner]) {
    const g = new THREE.LatheGeometry(pts, seg);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * rBase * 0.8 * k, uv.getY(i) * H * k);
    kit.addGeometry('concreteForm', g, m);
    kit.collider({ type: 'tris', geometry: g }, cx, yb, cz, null);
  }
  // bordas de cima e de baixo
  const top = new THREE.RingGeometry(rAt(H) - t, rAt(H) + 0.05, seg).rotateX(-Math.PI / 2).translate(0, H, 0);
  const bot = new THREE.RingGeometry(rAt(0) - t, rAt(0) + 0.05, seg).rotateX(Math.PI / 2);
  for (const g of [top, bot]) { kit.addGeometry('concrete', g, m); kit.collider({ type: 'tris', geometry: g }, cx, yb, cz, null); }
  // pilares em V
  const nCol = 40;
  for (let i = 0; i < nCol; i++) {
    const a = i / nCol * Math.PI * 2, da = (i % 2 ? 1 : -1) * (Math.PI / nCol);
    const foot = V(cx + Math.cos(a) * (rBase + 0.4), base, cz + Math.sin(a) * (rBase + 0.4));
    const head = V(cx + Math.cos(a + da) * (rBase - 0.3), yb + 0.2, cz + Math.sin(a + da) * (rBase - 0.3));
    kit.beam('concreteForm', foot, head, 0.28, { square: true });
  }
  // luzes de sinalização no topo e uma escada de serviço por fora
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + 0.4;
    kit.box('lampRed', cx + Math.cos(a) * (rAt(H) + 0.15), yb + H + 0.25, cz + Math.sin(a) * (rAt(H) + 0.15), 0.5, 0.5, 0.5, { collide: false });
  }
  for (let i = 0; i < 18; i++) {
    const y = H * (i + 0.5) / 18, a = 2.2;
    const r = rAt(y) + 0.35;
    kit.box('steelRust', cx + Math.cos(a) * r, yb + y, cz + Math.sin(a) * r, 0.08, H / 18 - 0.3, 0.9, { ry: -a, collide: false });
  }
}
