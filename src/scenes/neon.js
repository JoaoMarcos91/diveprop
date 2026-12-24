// Cenário: Cidade Neon — metrópole à noite: arranha-céus acesos, letreiros, monotrilho, aerotáxis,
// roda-gigante, torre oca para dive, passarelas entre prédios e um estacionamento aberto.
import * as THREE from 'three';
import { V, scatter } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { traffic, streetLoop, train, monorailCar, hoverCar, trafficCar, placeStill, cruise } from '../vehicles.js';
import { people, walkers, glows, smoke } from '../life.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';
import { neonSigns } from '../procTex.js';

const B = 60, HALF = 22;              // distância entre quarteirões e meia largura da calçada
const SIGNS = [
  ['RAMEN', '#ff5a3c', '#ffd23c'], ['HOTEL', '#ff3dc8', '#30e0ff'], ['DIVEPROP', '#30e0ff', '#ff3dc8'], ['FPV', '#4dff9a', '#30e0ff'],
  ['KARAOKÊ', '#ff4fd8'], ['24H', '#ffd23c', '#ff5a3c'], ['ラーメン', '#ff5a3c'], ['SUSHI', '#30e0ff', '#ff5a3c'],
  ['ARCADE', '#b07aff', '#4dff9a'], ['BAR', '#ff3d6a'], ['CINEMA', '#ffd23c', '#ff3dc8'], ['DRONES', '#4dff9a'],
  ['夜', '#ff3dc8'], ['PIZZA', '#ffb038', '#4dff9a'], ['LIVE', '#ff3d3d', '#ffffff'], ['酒場', '#ffd23c', '#ff3dc8'],
  ['TURBO', '#30e0ff'], ['MOTEL', '#4dff9a', '#ff3dc8'], ['5" PROPS', '#ffb038'], ['NEON', '#ff3dc8', '#30e0ff'],
];

export function buildNeon(kit, settings) {
  const R = kit.rand;
  kit.particleLight.setRGB(0.3, 0.28, 0.4);
  kit.terrain({ size: 1300, res: 40, height: () => -0.12, splat: () => 1, tint: () => 0.35, texA: 'dirt', texB: 'dirt' });
  kit.box('asphalt', 0, -0.1, 0, 330, 0.2, 330);

  const halos = [], pools = [], signs = [];
  // letreiro: face virada para (nx, nz); dois lados quando "fin" (placa perpendicular à fachada)
  const sign = (i, x, y, z, ry, w, h, fin = false) => {
    signs.push({ i, x, y, z, ry, w, h });
    if (fin) signs.push({ i, x, y, z, ry: ry + Math.PI, w, h });
    kit.box('nightWall', x - (fin ? 0 : Math.sin(ry) * 0.16), y, z - (fin ? 0 : Math.cos(ry) * 0.16), w + 0.3, h + 0.3, 0.24, { ry });
    halos.push({ x: x + Math.sin(ry) * 0.5, y, z: z + Math.cos(ry) * 0.5, r: Math.max(w, h) * 1.05, color: SIGNS[i][1], k: 0.2 });
  };
  const MATS = ['nightA', 'nightB', 'nightC', 'nightD'], NEON = ['neonPink', 'neonCyan', 'neonGold', 'neonGreen'];
  const NC = { neonPink: '#ff2bc8', neonCyan: '#12d4ff', neonGold: '#ff9a18', neonGreen: '#22ff80' };

  /** Prédio: corpo, coroa com friso de neon, casa de máquinas, antena com luz vermelha. */
  const tower = (x, z, w, d, h, { mat = MATS[Math.floor(R() * 4)], neon = NEON[Math.floor(R() * 4)], top = true, y0 = 0.15 } = {}) => {
    kit.box('nightWall', x, y0 + 2.4, z, w + 0.5, 4.8, d + 0.5);
    kit.box(mat, x, y0 + h / 2, z, w, h, d);
    if (!top) return;
    const Y = y0 + h;
    for (const s of [-1, 1]) { kit.box(neon, x, Y + 0.25, z + s * (d / 2 + 0.06), w + 0.3, 0.3, 0.16, { collide: false }); kit.box(neon, x + s * (w / 2 + 0.06), Y + 0.25, z, 0.16, 0.3, d + 0.3, { collide: false }); }
    kit.box('nightWall', x, Y + 0.05, z, w - 0.2, 0.3, d - 0.2);
    const ox = (R() - 0.5) * w * 0.4, oz = (R() - 0.5) * d * 0.4;
    kit.box('nightWall', x + ox, Y + 1.6, z + oz, w * 0.34, 3.2, d * 0.3);
    if (h > 48 || R() < 0.4) {
      const ah = 6 + R() * 10;
      kit.cyl('steel', x + ox, Y + 3.2 + ah / 2, z + oz, 0.07, 0.16, ah, { seg: 6 });
      kit.box('lampRed', x + ox, Y + 3.3 + ah, z + oz, 0.4, 0.4, 0.4, { collide: false });
      halos.push({ x: x + ox, y: Y + 3.3 + ah, z: z + oz, r: 3, color: '#ff2414', k: 0.7 });
    } else kit.cyl('steel', x - ox, Y + 1.6, z - oz, 1.3, 1.3, 2.6, { seg: 10 });
  };
  // letreiros nas fachadas voltadas para as ruas de um quarteirão
  const dress = (x, z, w, d, h, n = 2) => {
    for (let k = 0; k < n; k++) {
      const side = Math.floor(R() * 4), i = Math.floor(R() * SIGNS.length), big = R() < 0.35, sw = big ? 9 : 5.2, sh = sw / 2, y = 7 + R() * Math.min(26, h - 14);
      const nx = [0, 1, 0, -1][side], nz = [1, 0, -1, 0][side], ry = Math.atan2(nx, nz), along = (R() - 0.5) * ((nx ? d : w) - sw);
      if (big || R() < 0.5) sign(i, x + nx * (w / 2 + 0.34) + nz * along, y, z + nz * (d / 2 + 0.34) + nx * along, ry, Math.min(sw, (nx ? d : w) - 1), sh);
      else sign(i, x + nx * (w / 2 + 1.9) + nz * along, y, z + nz * (d / 2 + 1.9) + nx * along, ry + Math.PI / 2, 3.4, 1.7, true);
    }
  };

  // ---------------------------------------------------------------- quarteirões
  const special = new Set(['0,0', '1,0', '-1,0', '0,-1', '0,1']);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const cx = i * B, cz = j * B;
    kit.box('concrete', cx, 0.0, cz, HALF * 2, 0.3, HALF * 2);
    if (special.has(i + ',' + j)) continue;
    const far = Math.max(Math.abs(i), Math.abs(j)), kind = R();
    if (kind < 0.36) { // torre única com degraus
      const h = 58 + R() * 50, w = 30 + R() * 6;
      tower(cx, cz, w, w, h * 0.55, { top: false }); tower(cx, cz, w * 0.68, w * 0.68, h); dress(cx, cz, w, w, h * 0.5, 4);
    } else if (kind < 0.7) { // duas torres com beco
      const h1 = 34 + R() * 48, h2 = 26 + R() * 50, g = 4.5;
      tower(cx - 9.5 - g / 2, cz, 17, 35, h1); tower(cx + 9.5 + g / 2, cz, 17, 35, h2); dress(cx - 9.5 - g / 2, cz, 17, 35, h1, 3); dress(cx + 9.5 + g / 2, cz, 17, 35, h2, 3);
    } else { // quatro prédios menores
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const h = 18 + R() * (far === 2 ? 46 : 30); tower(cx + sx * 10, cz + sz * 10, 15.5, 15.5, h); dress(cx + sx * 10, cz + sz * 10, 15.5, 15.5, h, 2); }
    }
  }
  // horizonte: anel de prédios ao redor
  for (let k = 0; k < 64; k++) {
    const a = k / 64 * Math.PI * 2, r = 215 + (k % 3) * 34 + R() * 14, w = 22 + R() * 16, h = 26 + R() * R() * 120;
    const x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r * 1.05;
    kit.box(MATS[k % 4], x, h / 2, z, w, h, w);
    if (h > 70) { kit.box('lampRed', x, h + 0.4, z, 0.7, 0.7, 0.7, { collide: false }); halos.push({ x, y: h + 1, z, r: 5, color: '#ff2414', k: 0.6 }); }
  }

  // ---------------------------------------------------------------- torre oca: entra pelo topo, sai pela base
  {
    const cx = B, cz = 0, W = 34, A = 13, y0 = 7.5, h = 86, wall = (W - A) / 2;
    for (const s of [-1, 1]) {
      kit.box('nightC', cx, y0 + h / 2, cz + s * (A + wall) / 2, W, h, wall);
      kit.box('nightC', cx + s * (A + wall) / 2, y0 + h / 2, cz, wall, h, A);
    }
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) if (sx || sz) kit.box('nightWall', cx + sx * 14.5, y0 / 2, cz + sz * 14.5, 2.2, y0, 2.2);
    // anéis de neon por dentro (dão a noção de velocidade no dive) e na boca
    for (let y = y0 + 2, n = 0; y < y0 + h; y += 9, n++) {
      const m = NEON[n % 2 ? 0 : 1];
      for (const s of [-1, 1]) { kit.box(m, cx, y, cz + s * (A / 2 - 0.08), A, 0.35, 0.16, { collide: false }); kit.box(m, cx + s * (A / 2 - 0.08), y, cz, 0.16, 0.35, A, { collide: false }); }
      if (n % 2) halos.push({ x: cx, y, z: cz, r: 7, color: NC[m], k: 0.1 });
    }
    const T = y0 + h;
    for (const s of [-1, 1]) { kit.box('nightWall', cx, T + 0.04, cz + s * (A + wall) / 2, W, 0.1, wall); kit.box('nightWall', cx + s * (A + wall) / 2, T + 0.04, cz, wall, 0.1, A); }
    for (const [q, m] of [[A / 2 + 0.3, 'neonGold'], [W / 2 + 0.1, 'neonCyan']]) for (const s of [-1, 1]) { kit.box(m, cx, T + 0.2, cz + s * q, q * 2, 0.4, 0.3, { collide: false }); kit.box(m, cx + s * q, T + 0.2, cz, 0.3, 0.4, q * 2, { collide: false }); }
    pools.push({ x: cx, y: 0.17, z: cz, r: 13, color: '#30d0ff', k: 0.5 });
    dress(cx, cz, W, W, 40, 4);
  }
  // ---------------------------------------------------------------- torres gêmeas com passarelas
  {
    const cx = -B;
    tower(cx - 13, 0, 13, 34, 78, { mat: 'nightA', neon: 'neonPink' }); tower(cx + 13, 0, 13, 34, 78, { mat: 'nightA', neon: 'neonCyan' });
    for (const [y, z, m] of [[22, 9, 'neonCyan'], [38, -8, 'neonPink'], [55, 5, 'neonGold']]) {
      kit.box('glass', cx, y, z, 13.2, 3.2, 4);
      for (const s of [-1.72, 1.72]) kit.box(m, cx, y + s, z, 13.2, 0.22, 4.1, { collide: false });
      halos.push({ x: cx, y, z, r: 8, color: NC[m], k: 0.22 });
    }
    sign(2, cx + 13, 66, 17.4, 0, 11, 5.5); sign(2, cx - 13, 66, -17.4, Math.PI, 11, 5.5);
    pools.push({ x: cx, y: 0.17, z: 0, r: 12, color: '#ff3dc8', k: 0.35 });
  }
  // ---------------------------------------------------------------- estacionamento aberto de 6 andares
  {
    const cz = -B, W = 36, FH = 4.2, spots = [];
    for (let f = 0; f <= 6; f++) {
      const y = 0.2 + f * FH;
      if (f) {
        // laje com vão central (dá para subir por dentro)
        kit.box('concreteForm', 0, y, cz - 12.5, W, 0.3, 11); kit.box('concreteForm', 0, y, cz + 12.5, W, 0.3, 11);
        kit.box('concreteForm', -12.5, y, cz, 11, 0.3, 14); kit.box('concreteForm', 12.5, y, cz, 11, 0.3, 14);
        for (const s of [-1, 1]) { kit.box('concreteForm', 0, y + 0.55, cz + s * (W / 2 - 0.1), W, 0.8, 0.2); kit.box('concreteForm', s * (W / 2 - 0.1), y + 0.55, cz, 0.2, 0.8, W); kit.box(f % 2 ? 'neonCyan' : 'neonPink', 0, y - 0.1, cz + s * (W / 2 + 0.06), W, 0.14, 0.1, { collide: false }); }
      }
      if (f < 6) {
        for (const x of [-17, -7.4, 7.4, 17]) for (const z of [-17, -7.4, 7.4, 17]) kit.box('concreteForm', x, y + FH / 2, cz + z, 0.6, FH - 0.2, 0.6);
        for (const s of [-1, 1]) { kit.box('lampOn', s * 12, y + FH - 0.3, cz, 0.2, 0.08, 9, { collide: false }); kit.box('lampOn', 0, y + FH - 0.3, cz + s * 12, 9, 0.08, 0.2, { collide: false }); }
      }
      for (let k = 0; k < 7; k++) if (R() < 0.6) spots.push({ x: -14 + k * 4.6, y: y + 0.15, z: cz + (R() < 0.5 ? -13.6 : 13.6), ry: Math.PI / 2 });
    }
    ['sedan', 'hatch', 'suv'].forEach((k, i) => placeStill(kit, trafficCar(k), spots.filter((_, n) => n % 3 === i), { tints: ['#8e1b1b', '#c9ccd0', '#1d3a6b', '#d8a520', '#2a2d33'] }));
    for (const p of spots) kit.collider({ type: 'cuboid', hx: 0.9, hy: 0.6, hz: 2.1 }, p.x, p.y + 0.7, p.z, null);
    pools.push({ x: 0, y: 0.17, z: cz, r: 20, color: '#ffe2b0', k: 0.3 });
    sign(16, 0, 28.4, cz + 18.3, 0, 10, 5);
  }
  // ---------------------------------------------------------------- mercado: ruelas com lanternas
  {
    const cz = B, stalls = [];
    for (const row of [-14, -4.7, 4.7, 14]) for (let k = 0; k < 5; k++) {
      const x = -16 + k * 8, h = 4 + R() * 4.5, w = 6.6;
      kit.box('nightWall', x, 0.15 + h / 2, cz + row, w, h, 4.6);
      kit.box(['canvasRed', 'canvasBlue', 'canvasYellow'][Math.floor(R() * 3)], x, 3.1, cz + row + 2.9, w, 0.1, 1.4, { rx: 0.3 });
      kit.box('lampOn', x, 2.0, cz + row + 2.33, w - 1.6, 1.5, 0.06, { collide: false });
      halos.push({ x, y: 2, z: cz + row + 2.8, r: 3.4, color: '#ffb050', k: 0.28 });
      if (R() < 0.75) sign(Math.floor(R() * SIGNS.length), x, 4.6 + R() * 0.8, cz + row + 2.52, 0, 4, 2);
      if (k % 2) stalls.push({ x: x + 1, z: cz + row + 3 });
    }
    for (const z of [-9.4, 0, 9.4, 18.8]) for (let k = 0; k < 11; k++) {
      const x = -19 + k * 3.8, y = 5.4 - Math.sin((k % 5.5) / 5.5 * Math.PI) * 0.7;
      kit.cyl('neonGold', x, y, cz + z, 0.2, 0.2, 0.44, { seg: 8, collide: false });
      halos.push({ x, y, z: cz + z, r: 1.5, color: k % 2 ? '#ff6a28' : '#ffb038', k: 0.55 });
    }
    for (const z of [-9.4, 0, 9.4]) pools.push({ x: 0, y: 0.17, z: cz + z, r: 9, color: '#ff9a40', k: 0.35 }, { x: -13, y: 0.17, z: cz + z, r: 8, color: '#ff8a40', k: 0.3 }, { x: 13, y: 0.17, z: cz + z, r: 8, color: '#ff8a40', k: 0.3 });
    for (const p of stalls.slice(0, 6)) smoke(kit, { ...p, y: 2.6, rate: 2.5, size: 0.5, vy: 1.3, a: 0.2, near: 90, color: [0.8, 0.75, 0.8] });
    people(kit, scatter(R, 30, -18, cz - 11, 18, cz + 20, (x, z) => [-9.4, 0, 9.4, 18.6].some(q => Math.abs(z - cz - q) < 1.3)).map(p => ({ ...p, y: 0.15 })));
  }

  // ---------------------------------------------------------------- praça da roda-gigante
  {
    const hy = 18.5, r = 14.5, N = 12, z0 = -7, C = ['#ff3dc8', '#30e0ff', '#ffb038', '#4dff9a'];
    for (const s of [-1, 1]) for (const e of [-1, 1]) kit.beam('paintWhite', V(e * 7.5, 0, z0 + s * 3.4), V(0, hy, z0 + s * 1.9), 0.28, { square: true });
    const m = new Model();
    for (const s of [-1.1, 1.1]) for (let i = 0; i < 24; i++) {
      const p = a => [Math.cos(a) * r, Math.sin(a) * r, s], a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2;
      m.beam('!' + C[Math.floor(i / 2) % 4], p(a), p(b), 0.11, 5);
      if (i % 2 === 0) m.beam('#d8dce4', [0, 0, s], p(a), 0.07, 4);
    }
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; m.beam('#d8dce4', [Math.cos(a) * r, Math.sin(a) * r, -1.1], [Math.cos(a) * r, Math.sin(a) * r, 1.1], 0.09, 4); }
    m.cyl('!#ffffff', 0, 0, 0, 1.0, 1.0, 3.2, { rx: Math.PI / 2, seg: 14 });
    const wheel = spawnModel(kit, m.build(), { shadow: false });
    wheel.position.set(0, hy, z0);
    // só o cubo e as cabines colidem: entre os raios dá para passar
    kit.movers.add({ obj: wheel, boxes: [[1, 1, 1.6, 0, 0, 0]], update(dt, t) { wheel.rotation.z = t * 0.12; } });
    const cab = i => { const q = new Model(); q.box(C[i % 4], 0, -1.35, 0, 1.7, 0.9, 1.6).box('#1f3038', 0, -0.6, 0, 1.6, 0.7, 1.5).box(C[i % 4], 0, -0.2, 0, 1.8, 0.14, 1.7).box('!#fff0d0', 0, -0.32, 0, 1.2, 0.1, 1.1).beam('#d8dce4', [0, 0, -1], [0, 0, 1], 0.06); return q.build(); };
    for (let i = 0; i < N; i++) { const o = spawnModel(kit, cab(i)), a0 = i / N * Math.PI * 2; kit.movers.add({ obj: o, boxes: [[0.9, 0.85, 0.85, 0, -0.98, 0]], update(dt, t) { const a = a0 + t * 0.12; o.position.set(Math.cos(a) * r, hy + Math.sin(a) * r, z0); o.rotation.z = Math.sin(t * 1.1 + i) * 0.05; } }); }
    halos.push({ x: 0, y: hy, z: z0, r: 21, color: '#8a5aff', k: 0.1 });
    pools.push({ x: 0, y: 0.17, z: z0, r: 17, color: '#b060ff', k: 0.4 });
    kit.box('nightWall', 0, 0.5, z0, 9, 0.7, 6);
    // arco de entrada da praça e canteiros
    for (const s of [-1, 1]) { kit.box('neonPink', s * 5, 3.4, 20.4, 0.5, 6.8, 0.5); kit.box('neonCyan', s * 5.6, 3, 20.4, 0.2, 6, 0.2, { collide: false }); }
    kit.box('neonPink', 0, 7, 20.4, 13, 0.6, 0.6); kit.box('neonCyan', 0, 6, 20.4, 10.6, 0.3, 0.3);
    halos.push({ x: 0, y: 5, z: 20.4, r: 10, color: '#ff2bc8', k: 0.2 });
    sign(3, 0, 8.7, 20.4, 0, 5, 2.5, true);
    people(kit, scatter(R, 16, -20, -20, 20, 19, (x, z) => (Math.abs(x) > 9 || z > 8) && Math.hypot(x, z - 13) > 5).map(p => ({ ...p, y: 0.15 })));
    kit.trees([[-18, 16], [18, 16], [-18, -18], [18, -18], [-18, 0], [18, 0]].map(([x, z]) => ({ x, z, y: 0.15, s: 0.8, type: 'oak' })));
  }

  // ---------------------------------------------------------------- ruas: faixas, postes, trânsito
  for (const q of [-90, -30, 30, 90]) for (let a = -146; a <= 146; a += 7.3) {
    if ([-90, -30, 30, 90].some(c => Math.abs(a - c) < 9)) continue;
    kit.box('paintWhite', q, 0.012, a, 0.14, 0.016, 2.6, { collide: false }); kit.box('paintWhite', a, 0.012, q, 2.6, 0.016, 0.14, { collide: false });
  }
  for (const q of [-90, -30, 30, 90]) for (const a of [-132, -108, -72, -48, -12, 12, 48, 72, 108, 132]) for (const [x, z, dx, dz] of [[q + 8.6, a, -1, 0], [a, q - 8.6, 0, 1]]) {
    if (Math.abs(x) < 22 && Math.abs(z) < 22) continue;
    kit.cyl('steel', x, 3.6, z, 0.07, 0.11, 7.2, { seg: 5 });
    kit.box('lampOn', x + dx * 1.1, 7.2, z + dz * 1.1, dx ? 1.6 : 0.3, 0.12, dz ? 1.6 : 0.3, { collide: false });
    halos.push({ x: x + dx * 1.3, y: 7.0, z: z + dz * 1.3, r: 2.2, color: '#ffd8a0', k: 0.55 });
    pools.push({ x: x + dx * 2.6, y: 0.03, z: z + dz * 2.6, r: 8, color: '#ffc27a', k: 0.34 });
  }
  const cars = { lights: true };
  traffic(kit, { path: streetLoop(32.6, 32.6), n: 8, speed: 10, ...cars });
  traffic(kit, { path: streetLoop(27.4, 27.4, { cw: true, r: 5 }), n: 6, speed: 8, kinds: ['sedan', 'van', 'hatch'], ...cars });
  traffic(kit, { path: streetLoop(94, 94), n: 15, speed: 13, ...cars });
  traffic(kit, { path: streetLoop(86, 86, { cw: true }), n: 13, speed: 12, ...cars });
  walkers(kit, Array.from({ length: 12 }, (_, i) => { const q = [-50, -10, 38, 70][i % 4], s = i % 2 ? 20.9 : -20.9, r = [0, B, -B][i % 3]; return { a: V(q, 0, r + s), b: V(q + 16, 0, r + s), y: 0.15, v: 1.2 }; }).filter(w => Math.floor((w.a.x + 30) / 60) === Math.floor((w.b.x + 30) / 60)));

  // ---------------------------------------------------------------- monotrilho
  {
    const y = 11, path = streetLoop(90, 90, { r: 26, y, step: 2 });
    const n = Math.round(path.length / 7), a = V(0, 0, 0), b = V(0, 0, 0);
    for (let i = 0; i < n; i++) {
      path.at(path.length * i / n, a); path.at(path.length * (i + 1) / n, b);
      const L = a.distanceTo(b), ry = Math.atan2(-(b.z - a.z), b.x - a.x), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      kit.box('concreteForm', mx, y - 0.55, mz, L + 0.25, 1.1, 1.0, { ry });
      kit.box('neonCyan', mx, y - 1.15, mz, L + 0.2, 0.08, 0.5, { ry, collide: false });
      if (i % 4 === 0) { kit.cyl('concreteForm', a.x, (y - 1.1) / 2, a.z, 0.65, 0.85, y - 1.1, { seg: 10 }); kit.box('concreteForm', a.x, y - 1.5, a.z, 1.5, 0.9, 2.6, { ry }); }
    }
    const box = [[6, 1.4, 1.3, 0, 1.7, 0]];
    const head = train(kit, { path, y: -0.1, speed: 17, gap: 0.5, cars: [1, 0, 0, -1].map(h => ({ geos: monorailCar('#e4e8f2', '#20d8ff', h), len: 12, boxes: box })) })[0];
    kit.sounds.push({ pos: head.position, kind: 'noise', level: 0.5, freq: 520, range: 70 });
  }

  // ---------------------------------------------------------------- aerotáxis e carros voadores (o alvo da perseguição)
  const taxi = traffic(kit, { path: streetLoop(30, 30, { r: 11, y: 24 }), n: 2, speed: 11, colors: ['#ffffff'], geos: [hoverCar('#e8b22a', '#ffd23c', true)] });
  traffic(kit, { path: streetLoop(90, 30, { cw: true, r: 11, y: 36 }), n: 6, speed: 16, colors: ['#ffffff'], geos: [hoverCar('#8a1c3a', '#ff3dc8'), hoverCar('#23262f', '#30e0ff')] });
  traffic(kit, { path: streetLoop(30, 90, { r: 11, y: 47 }), n: 6, speed: 18, colors: ['#ffffff'], geos: [hoverCar('#d8dce4', '#4dff9a'), hoverCar('#1d3a6b', '#30e0ff')] });
  for (const t of taxi) kit.sounds.push({ pos: t.g.position, kind: 'engine', level: 0.35, pitch: 0.7, slip: 0, range: 60 });

  // ---------------------------------------------------------------- dirigível com letreiro e holofotes
  const signMat = neonSigns(SIGNS), tex = signMat.tex;
  const smat = new THREE.MeshBasicMaterial({ map: tex });
  smat.userData.own = [tex];
  kit.materials.set('__signs', smat);
  const quads = list => {
    const pos = [], uv = [], idx = [], nor = [];
    for (const { i, x, y, z, ry, w, h } of list) {
      const [u0, v0, u1, v1] = signMat.uv(i), c = Math.cos(ry) * w / 2, s = Math.sin(ry) * w / 2, b = pos.length / 3;
      pos.push(x - c, y - h / 2, z + s, x + c, y - h / 2, z - s, x + c, y + h / 2, z - s, x - c, y + h / 2, z + s);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      for (let k = 0; k < 4; k++) nor.push(Math.sin(ry), 0, Math.cos(ry));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, smat);
    kit.meshes.push(mesh);
    return mesh;
  };
  kit.scene.add(quads(signs.map(s => ({ ...s, x: s.x + Math.sin(s.ry) * 0.14, z: s.z + Math.cos(s.ry) * 0.14 }))));
  {
    const m = new Model();
    m.ball('#3a3f52', 0, 0, 0, 1, { sx: 19, sy: 5.4, sz: 5.4, seg: 20, rows: 14 }).box('#2a2d38', 1, -5.8, 0, 6, 1.6, 2).box('!#ffe0a0', 1, -5.7, 0, 5, 0.5, 2.04);
    for (const a of [0, 1, 2, 3]) m.box('#ff3dc8', -16.5, Math.cos(a * Math.PI / 2) * 3.8, Math.sin(a * Math.PI / 2) * 3.8, 4, 3.6, 0.2, { rx: a * Math.PI / 2 });
    m.box('!#ff2414', -19.2, 0, 0, 0.5, 0.5, 0.5).box('#15161c', 1, 0, 5.3, 16.6, 6.2, 0.4).box('#15161c', 1, 0, -5.3, 16.6, 6.2, 0.4);
    const blimp = spawnModel(kit, m.build(), { shadow: false });
    blimp.add(quads([{ i: 2, x: 1, y: 0, z: 5.55, ry: 0, w: 16, h: 6 }, { i: 2, x: 1, y: 0, z: -5.55, ry: Math.PI, w: 16, h: 6 }]));
    const pts = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; pts.push(V(Math.cos(a) * 95, 116, Math.sin(a) * 78)); }
    cruise(kit, blimp, { path: new Path(pts, { step: 3 }), speed: 5, lean: 0.4, boxes: [[17, 3.4, 3.4, 0, 0, 0], [11, 5, 5, 0, 0, 0], [3, 0.9, 1, 1, -5.8, 0]] });
  }
  {
    const g = new THREE.CylinderGeometry(9, 0.8, 150, 14, 1, true).translate(0, 75, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#8fb4ff') } },
      vertexShader: 'varying float h; varying float f; void main() { h = position.y / 150.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); f = pow(abs(dot(n, normalize(-mv.xyz))), 1.5); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 c; varying float h; varying float f; void main() { gl_FragColor = vec4(c * f * 0.16 * pow(1.0 - h, 1.6), 1.0); }',
    });
    kit.materials.set('__beam', mat);
    [[-B * 2, B * 2], [B * 2, -B * 2], [0, -B]].forEach(([x, z], i) => {
      const o = new THREE.Mesh(g, mat);
      o.position.set(x, i === 2 ? 26 : 60, z); o.renderOrder = 3;
      kit.scene.add(o); kit.meshes.push(o);
      kit.movers.add({ obj: o, update(dt, t) { o.rotation.set(Math.sin(t * 0.23 + i * 2) * 0.5, 0, Math.cos(t * 0.19 + i) * 0.5); } });
    });
  }
  // vapor nos bueiros
  for (const [x, z] of [[30, 12], [-30, -14], [8, 30], [-12, -30], [88, 40]]) smoke(kit, { x, y: 0.1, z, rate: 3, size: 0.9, vy: 1.4, life: 3, a: 0.16, near: 110, color: [0.8, 0.8, 0.95] });

  glows(kit, halos);
  glows(kit, pools, { flat: true });
  const goal = chase(settings, { key: 'neon', targets: taxi.map(t => t.g.position), name: tk('AEROTÁXI'), near: 6, mid: 12, far: 22, lift: 0.8 });

  kit.box('neonCyan', 0, 0.16, 14, 2.6, 0.06, 2.6, { collide: false }); kit.box('nightWall', 0, 0.13, 14, 2.3, 0.14, 2.3);
  return {
    update: goal.update, onRespawn: goal.onRespawn,
    spawn: { pos: V(0, 0.4, 14), yaw: 0 },
    pilot: V(4, 0.15, 17),
    orbit: 75,
  };
}
