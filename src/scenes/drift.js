// Cenário: Pista de Drift — autódromo com três carros andando de lado em fila, zebras, muros de
// pneus, arquibancadas, boxes, telão, passarela sobre a pista, torres de luz e paddock.
import * as THREE from 'three';
import { fbm } from '../kit.js';
import { V, smooth, scatter } from './common.js';
import { Path } from '../movers.js';
import { driftCar, driftMarks, flyHelicopter, placeStill, trafficCar, sportsCar, bus, cone, traffic } from '../vehicles.js';
import { people, flags, balloon, birds, walkers, smoke, tubeMen } from '../life.js';
import { chase } from '../chase.js';

const W = 12; // largura da pista
// traçado: reta dos boxes embaixo (z = 70), curva alta, S, grampo e volta pelo miolo
const LINE = [[-70, 70], [-30, 70], [10, 70], [50, 69], [86, 60], [104, 36], [98, 8], [74, -6], [48, 2], [28, 20], [2, 24], [-20, 10], [-22, -16], [-2, -34], [28, -36], [58, -44], [72, -66], [56, -88], [24, -92], [-14, -84], [-46, -72], [-72, -48], [-60, -20], [-74, 6], [-100, 18], [-112, 42], [-98, 64]];

export function buildDrift(kit, settings) {
  const veg = settings.get('graphics.vegetation');
  const R = kit.rand;
  const height = (x, z) => fbm(x / 170, z / 170, 3, 17) * 22 * smooth(165, 300, Math.hypot(x, z)) + 4 * smooth(170, 215, Math.hypot(x, z));
  const track = new Path(LINE.map(([x, z]) => V(x, 0, z)), { step: 1.5, y: () => 0.05 });
  const near = (x, z, m) => { for (let i = 0; i < track.n; i += 3) { const p = track.pts[i]; if (Math.abs(p.x - x) < m && Math.abs(p.z - z) < m && Math.hypot(p.x - x, p.z - z) < m) return true; } return false; };
  kit.terrain({ size: 900, res: 150, height, splat: (x, z) => Math.max(0, fbm(x / 22, z / 22, 3, 6) - 0.28) * 1.3, tint: (x, z) => 0.92 + 0.14 * fbm(x / 60, z / 60, 2, 8), texA: 'grass', texB: 'dirt' });
  const H = kit.heightAt;
  for (const k of ['asphalt', 'canvasRed', 'canvasYellow', 'lampOn', 'lampRed', 'gateOrange']) kit.batch(k).cast = false;

  // ---------------------------------------------------------------- pista: fita de asfalto, faixas e zebras
  const at = (i, off, y) => { // ponto da pista, deslocado para o lado (off > 0 = direita de quem anda)
    const n = track.n, a = track.pt(i - 1), b = track.pt(i + 1), p = track.pt(i), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    return V(p.x - dz / l * off, y, p.z + dx / l * off);
  };
  const ribbon = (mat, o0, o1, y, from = 0, to = track.n, uvk = 0.2) => {
    const pos = [], nor = [], uv = [], idx = [], n = to - from;
    for (let i = 0; i <= n; i++) {
      const a = at(from + i, o0, y), b = at(from + i, o1, y);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z); nor.push(0, 1, 0, 0, 1, 0); uv.push(a.x * uvk, a.z * uvk, b.x * uvk, b.z * uvk);
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    // a fita precisa olhar para cima, seja qual for o sentido da pista
    const A = at(from, o0, 0), B = at(from + 1, o0, 0), C = at(from, o1, 0);
    if ((B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    g.setIndex(idx);
    kit.addGeometry(mat, g, new THREE.Matrix4());
  };
  ribbon('gravel', -W / 2 - 3.5, W / 2 + 3.5, 0.035);
  ribbon('asphalt', -W / 2, W / 2, 0.055);
  for (const s of [-1, 1]) ribbon('paintWhite', s * (W / 2 - 0.35), s * (W / 2 - 0.55), 0.068);
  for (let i = 0; i < track.n; i += 2) { // zebras onde a curva aperta, dos dois lados
    if (Math.abs(track.k[i]) < 0.018) continue;
    for (const s of [-1, 1]) ribbon((i / 2) % 2 ? 'canvasRed' : 'paintWhite', s * (W / 2 - 0.1), s * (W / 2 + 1.0), 0.075, i, i + 2);
  }
  // muros de pneus por fora das curvas fechadas
  for (let i = 0; i < track.n; i += 1) {
    const k = track.k[i]; if (Math.abs(k) < 0.026) continue;
    const p = at(i, (k > 0 ? 1 : -1) * (W / 2 + 6.5), 0); // k > 0 = curva à esquerda: o lado de fora é a direita
    if (near(p.x, p.z, W / 2 + 4)) continue;
    for (const y of [0.3, 0.86]) kit.cyl(i % 6 < 3 ? 'tireStack' : 'paintWhite', p.x, y, p.z, 0.62, 0.62, 0.54, { seg: 9 });
  }
  // área de drift ao lado do S e linha de largada
  kit.box('asphalt', -48, 0.0, 34, 26, 0.09, 26);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) kit.box((i + j) % 2 ? 'black' : 'paintWhite', -10 + j * 0.9, 0.075, 70 - W / 2 + 0.6 + i * 1.2, 0.9, 0.02, 1.2, { collide: false });

  // ---------------------------------------------------------------- boxes, telão, pórtico e passarela
  for (let i = 0; i < 9; i++) {
    const x = -62 + i * 11, z = 94;
    kit.box('concrete', x, 0.05, z, 10.9, 0.3, 14);
    for (const s of [-5.4, 5.4]) kit.box('paintWhite', x + s, 2.4, z, 0.25, 4.6, 13);
    kit.box('paintWhite', x, 2.4, z + 6.4, 10.8, 4.6, 0.25); kit.box('paintWhite', x, 4.8, z, 11, 0.3, 14.4);
    kit.box(['canvasRed', 'canvasBlue', 'canvasYellow'][i % 3], x, 4.4, z - 7.3, 10.8, 1.2, 0.2);
    if (i % 2 === 0) kit.box('lampOn', x, 4.55, z, 5, 0.08, 0.3, { collide: false });
  }
  kit.box('glass', -18, 6.6, 95, 60, 3, 10); kit.box('concrete', -18, 8.3, 95, 62, 0.4, 12); // sala VIP no 2º andar
  kit.box('concrete', -18, 0.55, 83.2, 96, 1.1, 0.4);
  const pitCars = [[-62, '#1a8cff'], [-40, '#2bb04a'], [-18, '#e8e8e4'], [4, '#8a3ad0'], [26, '#e8b22a']];
  placeStill(kit, sportsCar('#ffffff', { stripe: '#17181c' }), pitCars.map(([x]) => ({ x, z: 94, y: 0.2, ry: Math.PI / 2 + (R() - 0.5) * 0.3 })), { tints: pitCars.map(p => p[1]) });
  // pórtico de largada
  for (const s of [-1, 1]) kit.box('steel', -9, 4, 70 + s * 9.2, 0.6, 8, 0.6);
  kit.box('gateOrange', -9, 7.6, 70, 0.8, 1.4, 19); kit.box('black', -9, 5.9, 70, 0.4, 0.8, 7);
  for (let i = -2; i <= 2; i++) kit.box('lampRed', -9.25, 5.9, 70 + i * 1.3, 0.1, 0.55, 0.55, { collide: false });
  // passarela de pedestres na reta de cima
  {
    const x = 4, z = -87;
    for (const s of [-1, 1]) { kit.box('concreteForm', x, 3, z + s * 13, 3, 6, 1.2); for (let k = 0; k < 9; k++) kit.box('concrete', x + (s > 0 ? 1 : -1) * (2 + k * 0.7), 5.9 - k * 0.66, z + s * 13, 0.7, 0.2, 2.2); }
    kit.box('steelBlue', x, 6.1, z, 3, 0.3, 28); for (const s of [-1, 1]) { kit.box('steelBlue', x + s * 1.5, 7.3, z, 0.1, 0.12, 28); for (let k = -13; k <= 13; k += 2) kit.box('steelBlue', x + s * 1.5, 6.8, z + k, 0.08, 1, 0.08, { collide: false }); }
    kit.box('canvasYellow', x - 1.62, 6.7, z, 0.06, 1.1, 12, { collide: false }); kit.box('canvasRed', x + 1.62, 6.7, z, 0.06, 1.1, 12, { collide: false });
  }
  // telão
  for (const s of [-5, 5]) kit.box('steel', 6 + s, 5, -4, 0.5, 10, 0.5);
  kit.box('black', 6, 12, -4, 15, 7.4, 0.8); kit.box('courtBlue', 6, 12, -3.55, 14, 6.4, 0.1, { collide: false });
  for (let i = 0; i < 5; i++) kit.box(['gateOrange', 'paintWhite', 'lampRed', 'paintYellow', 'gateBlue'][i], 1 + i * 0.6, 14 - i * 1.1, -3.46, 7 - i * 0.9, 0.6, 0.06, { collide: false });

  // ---------------------------------------------------------------- arquibancadas cheias
  const crowd = [];
  const stand = (x, z, ry, w, rows, roof = true) => { // sobe para longe da pista (direção local +z)
    const c = Math.cos(ry), s = Math.sin(ry), P = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
    for (let r = 0; r < rows; r++) {
      const y = 0.9 + r * 0.55, [px, pz] = P(0, r * 0.95);
      kit.box('concrete', px, y / 2, pz, w, y, 0.95, { ry });
      kit.box(r % 2 ? 'canvasBlue' : 'canvasRed', px, y + 0.04, pz, w - 0.4, 0.08, 0.5, { ry, collide: false });
      for (let i = 0; i < w / 0.95; i++) if (R() < 0.66) { const [qx, qz] = P(-w / 2 + 0.6 + i * 0.95, r * 0.95); crowd.push({ x: qx, y: y + 0.06, z: qz, ry: ry + Math.PI / 2 + (R() - 0.5) * 0.5 }); }
    }
    if (!roof) return;
    const top = 0.9 + rows * 0.55, [bx, bz] = P(0, rows * 0.95 - 0.2), [mx, mz] = P(0, rows * 0.48);
    kit.box('concrete', bx, (top + 3.8) / 2, bz, w, top + 3.8, 0.3, { ry });
    kit.box('corrugated', mx, top + 4.1, mz, w + 1, 0.2, rows * 1.05 + 2, { ry, rx: -0.1 });
    for (const e of [-w / 2 + 0.4, 0, w / 2 - 0.4]) { const [qx, qz] = P(e, 0.4); kit.cyl('steel', qx, (top + 4) / 2, qz, 0.12, 0.12, top + 4, { seg: 6 }); }
  };
  stand(70, 86, 0, 34, 8);
  stand(122, 26, Math.PI / 2, 36, 9);
  stand(30, -106, Math.PI, 40, 8);
  stand(-92, -62, Math.PI + 0.72, 26, 7, false);
  stand(60, 26, -2.4, 16, 5, false);
  people(kit, crowd, { jump: 0.2, collide: false, shadow: false, lite: true });

  // ---------------------------------------------------------------- torres de luz, bandeiras, balões
  for (const [x, z] of [[-118, 78], [122, 74], [104, -92], [-104, -88], [-46, 48], [46, -18]]) {
    kit.cyl('steel', x, 13, z, 0.25, 0.5, 26, { seg: 8 });
    const ry = Math.atan2(-x, -z);
    kit.box('steel', x, 26, z, 5.4, 3, 0.3, { ry });
    for (let i = 0; i < 8; i++) { const lx = -2 + (i % 4) * 1.33; kit.box('lampOn', x + Math.cos(ry) * lx + Math.sin(ry) * 0.24, 25.4 + Math.floor(i / 4) * 1.3, z - Math.sin(ry) * lx + Math.cos(ry) * 0.24, 1, 0.9, 0.12, { ry, collide: false }); }
  }
  const fl = [];
  for (let i = 0; i < 12; i++) { const x = -66 + i * 9.5, C = ['#e8541e', '#f4f4f0', '#1a8cff', '#e8b22a']; kit.cyl('paintWhite', x, 4.4, 81.8, 0.04, 0.06, 6.6, { seg: 5 }); fl.push({ x, y: 7.7, z: 81.8, w: 2, h: 1.1, color: C[i % 4], color2: C[(i + 1) % 4], ry: 0.5 }); }
  for (const [x, z] of [[122, 48], [122, 4], [8, -112], [52, -112]]) { kit.cyl('paintWhite', x, 6, z, 0.05, 0.08, 12, { seg: 6 }); fl.push({ x, y: 12, z, w: 3.4, h: 2, color: '#e8541e', color2: '#17181c', ry: 0.5 }); }
  flags(kit, fl);
  balloon(kit, { x: -60, y: 62, z: -140, colors: ['#e8541e', '#f4f4f0'] });
  balloon(kit, { x: 160, y: 78, z: 80, colors: ['#1a8cff', '#f4f4f0', '#e8b22a'], r: 8 });
  // arco inflável e homem de vento balançando
  {
    const g = new THREE.TorusGeometry(9, 1.1, 10, 22, Math.PI), a = track.n * 0.5 | 0, p = track.pt(a), q0 = track.pt(a + 1), ry = Math.atan2(q0.x - p.x, q0.z - p.z), q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry);
    kit.addGeometry('gateOrange', g, new THREE.Matrix4().compose(V(p.x, 0, p.z), q, V(1, 1, 1))); kit.collider({ type: 'tris', geometry: g }, p.x, 0, p.z, q);
    tubeMen(kit, [{ x: -28, z: 56, color: '#e8541e' }, { x: 30, z: 56, color: '#1a8cff' }, { x: 86, z: -30, color: '#2bb04a' }, { x: 60, z: 78, color: '#e8b22a' }]);
  }

  // ---------------------------------------------------------------- paddock e estacionamento
  const park = [];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 16; i++) if (R() < 0.78) park.push({ x: -60 + i * 5.4, z: 118 + r * 8 + (r > 1 ? 4 : 0), y: 0.1, ry: Math.PI / 2 * (r % 2 ? 1 : -1) });
  kit.box('asphalt', -20, 0, 132, 96, 0.14, 40);
  ['sedan', 'hatch', 'suv', 'van'].forEach((k, i) => placeStill(kit, trafficCar(k), park.filter((_, n) => n % 4 === i), { tints: ['#8e1b1b', '#c9ccd0', '#23262b', '#1d3a6b', '#e8e8e4', '#d8a520'] }));
  for (const p of park) kit.collider({ type: 'cuboid', hx: 0.9, hy: 0.65, hz: 2.2 }, p.x, 0.75, p.z, null);
  placeStill(kit, bus('#d8412f'), [{ x: 44, z: 122, y: 0.05, ry: 0.1 }]); placeStill(kit, bus('#2f6fb0'), [{ x: 45, z: 128, y: 0.05, ry: 0.06 }]);
  for (const [z, ry] of [[122, 0.1], [128, 0.06]]) kit.collider({ type: 'cuboid', hx: 5.5, hy: 1.5, hz: 1.25 }, 44.5, 1.6, z, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry));
  placeStill(kit, cone(), scatter(R, 16, -59, 24, -37, 44).map(p => ({ ...p, y: 0.05, s: 1.3 })));
  // contêineres empilhados com vãos: para brincar entre uma volta e outra
  [[-128, -20, 0, 0], [-128, -20, 2.6, 0.3], [-122, -8, 0, 1.4], [-122, -8, 2.6, 1.4], [-125, -14, 5.2, 0.7]].forEach(([x, z, y, ry], i) => kit.box(['containerRed', 'containerBlue', 'containerGreen', 'containerOrange'][i % 4], x, y + 1.3, z, 6.06, 2.59, 2.44, { ry }));
  people(kit, pitCars.flatMap(([x]) => [[x - 1.8, 91], [x + 2, 95], [x + 1.4, 90]]).map(([x, z]) => ({ x, z, y: 0.2 })));
  walkers(kit, [[-60, 86], [-30, 85.4], [6, 86], [-50, 110], [-10, 111], [20, 110.5]].map(([x, z]) => ({ a: V(x, 0, z), b: V(x + 26, 0, z), y: 0.05, v: 1.3 })));
  smoke(kit, { x: 58, y: 2.4, z: 108, rate: 3, size: 0.6, a: 0.22 }); // churrasquinho atrás da arquibancada
  kit.box('canvasYellow', 58, 2.7, 108, 4, 0.14, 4); for (const [a, b] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) kit.cyl('steel', 58 + a, 1.35, 108 + b, 0.04, 0.04, 2.7, { seg: 5 });

  // ---------------------------------------------------------------- os carros: trio em fila (tandem)
  const marks = driftMarks(kit, { len: 420, width: 0.27, alpha: 0.6 });
  const trio = [['#e0262c', '#f4f4f0', 0, 0.4], ['#1a8cff', '#17181c', -9.5, -0.6], ['#f0c23a', '#17181c', -19, 0.3]].map(([color, stripe, off, side], i) => driftCar(kit, {
    path: track, color, stripe, offset: track.length * 0.06 + off, side, marks: i === 0 ? marks : driftMarks(kit, { len: 160, width: 0.27, alpha: 0.5 }), dustSize: 1.15, dustAlpha: 0.42, vmin: 11, vmax: 25, grip: 9, angle: 0.85, sound: i < 2,
  }));
  const heli = [[-90, 46, 90], [10, 38, 118], [120, 44, 70], [140, 52, -30], [50, 46, -130], [-80, 50, -110], [-135, 54, 0]];
  flyHelicopter(kit, { path: new Path(heli.map(p => V(...p)), { step: 3 }), speed: 15, color: '#1f5fc4' });
  birds(kit, { x: -140, y: 30, z: 40, r: 30, n: 10, color: '#2c2c30', tip: '#17171a' });
  // rodovia ao fundo
  {
    const pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; pts.push(V(Math.cos(a) * 192, 0, Math.sin(a) * 192)); }
    const road = new Path(pts, { step: 6, y: (x, z) => H(x, z) + 0.12 }), a = V(0, 0, 0), b = V(0, 0, 0), n = 150;
    for (let i = 0; i < n; i++) { road.at(road.length * i / n, a); road.at(road.length * (i + 1) / n, b); const L = a.distanceTo(b); kit.box('asphalt', (a.x + b.x) / 2, (a.y + b.y) / 2 - 0.12, (a.z + b.z) / 2, L + 0.5, 0.2, 8, { ry: Math.atan2(-(b.z - a.z), b.x - a.x), rz: Math.asin((b.y - a.y) / L), collide: false }); }
    traffic(kit, { path: road, n: 14, speed: 17 });
  }

  // ---------------------------------------------------------------- vegetação
  const free = (x, z) => Math.hypot(x, z) > 150 && Math.abs(Math.hypot(x, z) - 192) > 9 && !(Math.abs(x + 20) < 56 && z > 100 && z < 158);
  const trees = scatter(R, Math.round(420 * veg), -420, -420, 420, 420, free).map(p => ({ ...p, s: 0.8 + R() * 0.8, type: R() < 0.6 ? 'oak' : R() < 0.7 ? 'pine' : 'bush' }));
  for (const p of scatter(R, Math.round(26 * veg), -100, -80, 100, 60, (x, z) => !near(x, z, W / 2 + 9) && Math.hypot(x + 48, z - 34) > 20 && Math.hypot(x - 6, z + 4) > 12 && Math.hypot(x - 60, z - 26) > 12)) trees.push({ ...p, s: 0.6 + R() * 0.5, type: 'bush' });
  kit.trees(trees);
  if (settings.get('graphics.grass')) kit.grass(scatter(R, Math.round(3200 * veg), -130, -120, 130, 80, (x, z) => !near(x, z, W / 2 + 4.5)).map(p => ({ ...p, s: 0.5 + R() * 0.4 })));

  const goal = chase(settings, { key: 'drift', targets: trio.map(c => c.pos) });
  kit.box('concrete', -48, 0.06, 52, 2.4, 0.14, 2.4);
  return {
    update: goal.update, onRespawn: goal.onRespawn,
    spawn: { pos: V(-48, 0.35, 52), yaw: Math.PI },
    pilot: V(-44, 0, 50),
    orbit: 95,
  };
}
