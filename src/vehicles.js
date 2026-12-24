// Veículos: modelos simples (uma malha com cor por vértice) e o comportamento de cada um.
// Todos apontam para +X; Y para cima; origem no chão, no centro.
import * as THREE from 'three';
import { Model, Path, SkidMarks, spawnModel, spawnFleet } from './movers.js';

const _p = new THREE.Vector3(), _d = new THREE.Vector3();
const TIRE = '#17171a', RIM = '#b9bec6', GLASS = '#1b2730';

const wheel = (m, x, y, z, r, w) => m.cyl(TIRE, x, y, z, r, r, w, { rx: Math.PI / 2, seg: 14 }).cyl(RIM, x, y, z, r * 0.6, r * 0.6, w + 0.02, { rx: Math.PI / 2, seg: 7 });

/** Cupê esportivo rebaixado, com aerofólio (4,4 × 1,8 m). Rodas da frente separadas (esterçam). */
export function sportsCar(color, { wing = true, stripe = null } = {}) {
  const m = new Model();
  m.profile(color, [[-2.15, 0.28], [2.12, 0.24], [2.2, 0.42], [2.1, 0.62], [1.0, 0.8], [0.7, 0.84], [-1.5, 0.9], [-2.1, 0.88], [-2.2, 0.6]], 1.78, { bevel: 0.07 });
  m.profile(GLASS, [[-1.55, 0.86], [0.95, 0.8], [0.2, 1.22], [-0.75, 1.25]], 1.46, { bevel: 0.1 });
  m.profile(color, [[-0.8, 1.215], [0.18, 1.19], [0.1, 1.255], [-0.72, 1.29]], 1.24, { bevel: 0.03 });
  if (stripe) { m.box(stripe, 1.45, 0.735, 0, 1.25, 0.02, 0.5, { rz: -0.17 }); m.box(stripe, -0.32, 1.285, 0, 0.8, 0.02, 0.46, { rz: -0.035 }); }
  m.box('#0d0d10', 0, 0.2, 0, 4.1, 0.14, 1.66);                                  // assoalho / saias
  m.box('#0d0d10', 2.18, 0.33, 0, 0.1, 0.17, 1.3);
  for (const s of [-1, 1]) {
    m.box('!#fff6dc', 2.08, 0.585, s * 0.62, 0.16, 0.1, 0.36, { rz: -0.1 });
    m.box('!#ff2a1c', -2.16, 0.7, s * 0.58, 0.08, 0.1, 0.46);
    m.box(color, 0.62, 0.95, s * 0.94, 0.2, 0.12, 0.2);
    m.cyl('#77797e', -2.2, 0.3, s * 0.45, 0.05, 0.05, 0.16, { rz: Math.PI / 2, seg: 8 });
    for (const x of [-1.32, 1.36]) m.cyl('#0d0d10', x, 0.36, s * 0.8, 0.42, 0.42, 0.19, { rx: Math.PI / 2, seg: 14 }); // caixa de roda
    wheel(m, -1.32, 0.33, s * 0.8, 0.33, 0.27);
  }
  if (wing) { m.box('#121215', -1.98, 1.22, 0, 0.36, 0.04, 1.62, { rz: 0.12 }); for (const s of [-1, 1]) { m.box('#121215', -1.95, 1.04, s * 0.55, 0.1, 0.34, 0.04); m.box('#121215', -1.98, 1.22, s * 0.82, 0.42, 0.18, 0.03); } }
  return m.build();
}
const frontWheel = () => { const m = new Model(); wheel(m, 0, 0, 0, 0.33, 0.25); return m.build(); };

/** Carro comum para o trânsito: sedã, hatch, SUV, táxi, furgão. Pinte com tints (carroceria clara). */
export function trafficCar(kind = 'sedan', { lights = false } = {}) {
  const m = new Model(), body = '#ffffff';
  const dims = { sedan: [4.4, 0.92, 1.42], hatch: [3.8, 0.95, 1.5], suv: [4.6, 1.1, 1.78], van: [5.2, 1.2, 2.2] }[kind];
  const [L, belt, top] = dims, h = L / 2, W = kind === 'van' ? 1.9 : 1.76;
  m.profile(body, [[-h + 0.05, 0.34], [h - 0.05, 0.32], [h, 0.62], [h - 0.15, belt * 0.8], [h - (kind === 'van' ? 0.7 : 1.15), belt], [-h + 0.08, belt + 0.02], [-h, 0.6]], W, { bevel: 0.06 });
  const front = h - (kind === 'van' ? 0.7 : 1.15), back = kind === 'sedan' ? -h + 0.75 : -h + 0.1;
  m.profile(GLASS, [[back, belt - 0.02], [front, belt - 0.02], [front - (kind === 'van' ? 0.5 : 0.75), top - 0.06], [back + (kind === 'sedan' ? 0.5 : 0.18), top - 0.06]], W - 0.2, { bevel: 0.05 });
  m.profile(body, [[back + (kind === 'sedan' ? 0.42 : 0.1), top - 0.1], [front - (kind === 'van' ? 0.42 : 0.7), top - 0.1], [front - (kind === 'van' ? 0.55 : 0.85), top], [back + (kind === 'sedan' ? 0.6 : 0.2), top]], W - 0.24, { bevel: 0.03 });
  if (kind === 'van') m.box(body, -0.55, 1.45, 0, L - 1.7, 1.35, W - 0.12);
  m.box('#101014', 0, 0.3, 0, L - 0.3, 0.12, W - 0.1);
  for (const s of [-1, 1]) {
    m.box(lights ? '!#fff3cf' : '#f3efe2', h - 0.04, 0.68, s * W * 0.34, 0.1, 0.14, 0.34);
    m.box(lights ? '!#ff2a1c' : '#a81a12', -h + 0.02, 0.74, s * W * 0.36, 0.08, 0.16, 0.26);
    for (const x of [-h + 0.85, h - 0.85]) wheel(m, x, 0.33, s * (W / 2 - 0.1), 0.33, 0.22);
  }
  return m.build();
}

export function bus(color = '#d8412f', { lights = false } = {}) {
  const m = new Model();
  m.box(color, 0, 1.65, 0, 11, 2.7, 2.5).box(GLASS, 0, 2.1, 0, 10.4, 1.0, 2.54).box(GLASS, 5.42, 1.9, 0, 0.2, 1.5, 2.3).box('#efefef', 0, 3.02, 0, 10.6, 0.12, 2.3);
  for (const s of [-1, 1]) { for (const x of [-3.4, 3.6]) wheel(m, x, 0.5, s * 1.12, 0.5, 0.3); m.box(lights ? '!#fff3cf' : '#f3efe2', 5.52, 0.75, s * 0.9, 0.06, 0.2, 0.4).box(lights ? '!#ff2a1c' : '#a81a12', -5.52, 0.9, s * 1.0, 0.06, 0.4, 0.2); }
  return m.build();
}

/** Caminhão fora de estrada da pedreira (9 m). */
export function dumpTruck(load = true) {
  const m = new Model(), Y = '#d8a520';
  m.box('#2a2a2c', 0, 1.7, 0, 8.4, 0.7, 2.4).box(Y, 3.3, 2.7, 0, 1.9, 1.5, 4.2).box(Y, 3.9, 3.3, -1.1, 1.6, 1.5, 1.7).box(GLASS, 4.0, 3.6, -1.1, 1.65, 0.7, 1.5).box('#1c1c1e', 4.27, 2.5, 0.2, 0.1, 1.1, 2.4);
  m.profile(Y, [[-4.6, 3.2], [-3.4, 2.3], [2.0, 2.5], [2.5, 4.4], [4.6, 4.7], [4.6, 4.95], [2.3, 4.9], [-4.4, 4.3]], 4.5);
  if (load) for (const [x, z, r] of [[-2, -0.6, 1.5], [-0.4, 0.7, 1.7], [1.2, -0.3, 1.5]]) m.geo('#8f7a5e', new THREE.IcosahedronGeometry(r, 0), x, 4.3, z, { ry: x * 3, sy: 0.7 });
  for (const s of [-1, 1]) { wheel(m, 3, 1.35, s * 1.95, 1.35, 1.0); wheel(m, -2.4, 1.35, s * 1.85, 1.35, 1.5); m.box('!#fff0c0', 4.3, 1.9, s * 1.6, 0.1, 0.3, 0.45); }
  return m.build();
}

export function tractor() {
  const m = new Model(), G = '#2f7a34';
  m.box(G, 0.9, 1.25, 0, 2.2, 0.8, 0.9).box('#1d1d1f', 0.6, 0.85, 0, 2.8, 0.35, 0.6).box(G, -0.75, 1.35, 0, 1.2, 0.35, 1.7);
  m.box(GLASS, -0.7, 2.1, 0, 1.2, 1.1, 1.3).box('#e8e4d8', -0.7, 2.72, 0, 1.45, 0.14, 1.55).cyl('#1d1d1f', 1.3, 2.1, 0.25, 0.06, 0.06, 1.1, { seg: 6 });
  for (const s of [-1, 1]) { m.cyl(TIRE, -0.9, 0.9, s * 0.95, 0.9, 0.9, 0.5, { rx: Math.PI / 2, seg: 16 }).cyl('#e0b020', -0.9, 0.9, s * 0.95, 0.5, 0.5, 0.52, { rx: Math.PI / 2, seg: 10 }); m.cyl(TIRE, 1.6, 0.5, s * 0.75, 0.5, 0.5, 0.35, { rx: Math.PI / 2, seg: 14 }).cyl('#e0b020', 1.6, 0.5, s * 0.75, 0.28, 0.28, 0.37, { rx: Math.PI / 2, seg: 8 }); }
  // grade de arar atrás
  m.box('#a8322a', -2.6, 0.75, 0, 0.2, 0.2, 3.4).box('#a8322a', -1.9, 0.75, 0, 1.4, 0.14, 0.14);
  for (let i = -4; i <= 4; i++) m.box('#55565a', -2.7, 0.35, i * 0.4, 0.08, 0.8, 0.08, { rz: 0.35 });
  return m.build();
}

export function speedBoat(color = '#e9ecef', stripe = '#c8402e') {
  const m = new Model();
  m.geo(color, new THREE.CylinderGeometry(1.15, 0.45, 6, 4, 1).rotateY(Math.PI / 4), -0.4, 0.45, 0, { rz: -Math.PI / 2, sx: 0.8 });
  m.geo(color, new THREE.ConeGeometry(1.15, 2.4, 4).rotateY(Math.PI / 4), 3.0, 0.62, 0, { rz: -Math.PI / 2, sx: 0.62 });
  m.box(color, -0.4, 0.75, 0, 5.8, 0.4, 1.9).box(stripe, -0.4, 0.8, 0, 5.82, 0.12, 1.93).box('#c9a878', -1.1, 0.97, 0, 3.4, 0.04, 1.4);
  m.box(GLASS, 0.9, 1.25, 0, 0.08, 0.6, 1.5, { rz: 0.5 }).box('#8a3a2e', -0.2, 1.15, 0, 0.5, 0.45, 1.3).box('#1d1d1f', -3.35, 0.85, 0, 0.5, 0.9, 0.5);
  person(m, -0.1, 1.05, 0.35, '#e0b020', true);
  return m.build();
}

export function jetSki(color = '#e8b22a') {
  const m = new Model();
  m.profile(color, [[-1.4, 0.1], [0.9, 0.05], [1.6, 0.5], [0.9, 0.7], [-0.2, 0.55], [-1.4, 0.5]], 0.8, { bevel: 0.08 });
  m.box('#1d1d1f', -0.5, 0.72, 0, 1.2, 0.2, 0.36).box('#1d1d1f', 0.5, 0.95, 0, 0.08, 0.08, 0.8);
  person(m, -0.35, 0.8, 0, '#2f6fb0', true);
  return m.build();
}

/** Pessoa low-poly dentro de um modelo (pés em y). sit = sentada. */
export function person(m, x, y, z, shirt, sit = false, o = {}) {
  const skin = o.skin || '#c68a62', pants = o.pants || '#2c3a52', h = sit ? 0.12 : 0.82, ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, ly, lz) => [x + c * lx + s * lz, y + ly, z - s * lx + c * lz];
  for (const k of [-1, 1]) {
    if (sit) m.box(pants, ...P(0.22, 0.1, k * 0.11), 0.5, 0.15, 0.15, { ry });
    else m.box(pants, ...P(0, 0.41, k * 0.1), 0.16, 0.82, 0.15, { ry });
    m.box(shirt, ...P(o.cheer ? 0 : 0.03, h + (o.cheer ? 0.78 : 0.36), k * 0.27), 0.11, 0.5, 0.11, { ry, rx: k * (o.cheer ? -0.35 : 0.12) });
  }
  m.box(shirt, ...P(0, h + 0.32, 0), 0.24, 0.62, 0.42, { ry });
  m.ball(skin, ...P(0, h + 0.80, 0), 0.155, { seg: 7, rows: 5 });
  m.box(o.hair || '#2a1c14', ...P(-0.05, h + 0.925, 0), 0.23, 0.08, 0.24, { ry });
  return m;
}

// ---------------------------------------------------------------------------------- drift
/**
 * Carro fazendo drift num traçado fechado: entra de lado nas curvas, contraesterça, troca de lado
 * nos "S", levanta fumaça/areia e deixa marcas de pneu. Devolve { pos, vel, slip } para a perseguição.
 */
export function driftCar(kit, { path, color = '#d8262c', stripe = null, ground = () => 0, marks = null, dust = [0.93, 0.93, 0.95], dustSize = 0.8, dustAlpha = 0.42, offset = 0, vmin = 8, vmax = 21, grip = 6.5, angle = 0.72, side = 0, scale: S = 1, sound = true, loose = 0 }) {
  const car = spawnModel(kit, sportsCar(color, { stripe }));
  const fw = [-1, 1].map(s => { const w = spawnModel(kit, FW ??= frontWheel(), { parent: car }); w.position.set(1.36, 0.33, s * 0.8); return w; });
  car.scale.setScalar(S);
  const st = { s: offset, v: vmin, beta: 0, steer: 0, roll: 0, pos: car.position, vel: new THREE.Vector3(), slip: 0, emit: 0, obj: car };
  const src = sound ? { pos: car.position, kind: 'engine', level: 0.5, pitch: 0.3, slip: 0, range: 80 * Math.sqrt(S) } : null;
  if (src) kit.sounds.push(src);
  const euler = new THREE.Euler(0, 0, 0, 'YZX');
  kit.movers.add({
    obj: car, boxes: [[2.15, 0.36, 0.89, 0, 0.55, 0], [0.8, 0.22, 0.65, -0.35, 1.05, 0]].map(b => b.map(v => v * S)),
    update(dt, t, drone) {
      if (dt <= 0) return;
      // freia antes da curva (olha à frente) e acelera na saída
      let kMax = 0;
      for (let a = 2; a <= 16; a += 3.5) kMax = Math.max(kMax, Math.abs(path.curv(st.s + a * S)));
      const want = Math.min(vmax, Math.max(vmin, Math.sqrt(grip / Math.max(kMax, 0.004))));
      st.v += Math.max(-9 * dt, Math.min(6 * dt, want - st.v));
      st.s = path.wrap(st.s + st.v * dt);
      const px = car.position.x, pz = car.position.z;
      path.at(st.s, _p, _d);
      const head = Math.atan2(-_d.z, _d.x);
      if (side) { _p.x += -_d.z * side; _p.z += _d.x * side; }
      // ângulo de drift pela curvatura um pouco à frente: o carro entra de lado ANTES da curva
      const k = path.curv(st.s + 3 * S + st.v * 0.28);
      const target = Math.sign(k) * Math.min(angle, Math.abs(k) * 20 * S) * Math.min(1, st.v / vmin);
      st.beta += (target - st.beta) * (1 - Math.exp(-dt * 3.4));
      const yaw = head + st.beta;
      const y = ground(_p.x, _p.z);
      const cy = Math.cos(yaw) * S, sy = Math.sin(yaw) * S, f = ground(_p.x + cy * 1.3, _p.z - sy * 1.3), r = ground(_p.x - cy * 1.3, _p.z + sy * 1.3);
      const lf = ground(_p.x + sy * 0.8, _p.z + cy * 0.8), rt = ground(_p.x - sy * 0.8, _p.z - cy * 0.8);
      st.roll += (Math.max(-0.07, Math.min(0.07, k * st.v * st.v * 0.006)) - st.roll) * (1 - Math.exp(-dt * 5));
      euler.set(Math.atan2(rt - lf, 1.6 * S) + st.roll, yaw, Math.atan2(f - r, 2.6 * S));
      car.position.set(_p.x, Math.max(y, (f + r) / 2), _p.z);
      car.rotation.copy(euler);
      st.vel.set((car.position.x - px) / dt, 0, (car.position.z - pz) / dt);
      st.steer += (Math.max(-0.75, Math.min(0.75, -st.beta * 1.05)) - st.steer) * (1 - Math.exp(-dt * 10));
      for (const w of fw) { w.rotation.set(0, st.steer, 0); }
      st.slip = Math.min(1, Math.max(0, Math.abs(st.beta) - 0.07) * 2.6);
      if (src) { src.pitch = 0.22 + 0.5 * (st.v / vmax) + 0.25 * st.slip + 0.03 * Math.sin(t * 31); src.level = 0.4 + 0.45 * st.slip; src.slip = st.slip * (dustSize > 1 ? 0.25 : 0.6); }
      // rodas traseiras: marcas e fumaça
      const far = !drone ? 0 : drone.distanceTo(car.position);
      for (let i = 0; i < 2; i++) {
        const z = i ? 0.8 : -0.8, wx = _p.x - cy * 1.32 + sy * z, wz = _p.z + sy * 1.32 + cy * z;
        marks?.add(i, wx, ground(wx, wz) + 0.025, wz, st.slip);
        marks?.add(i + 2, _p.x + cy * 1.36 + sy * z, ground(_p.x + cy * 1.36 + sy * z, _p.z - sy * 1.36 + cy * z) + 0.025, _p.z - sy * 1.36 + cy * z, st.slip * 0.45);
      }
      // chão solto (areia, terra) levanta poeira até em linha reta
      st.emit += dt * Math.max(st.slip, loose * st.v / vmax) * (far < 120 ? 62 : 22);
      while (st.emit > 1) {
        st.emit--;
        const z = Math.random() < 0.5 ? 0.8 : -0.8, wx = _p.x - cy * 1.5 + sy * z, wz = _p.z + sy * 1.5 + cy * z, j = () => (Math.random() - 0.5) * 1.2;
        kit.particles.emit({ x: wx, y: y + 0.25 * S, z: wz, vx: st.vel.x * 0.18 - cy * 2 + j() * S, vy: (0.7 + Math.random() * 0.9) * S, vz: st.vel.z * 0.18 + sy * 2 + j() * S, life: 1.2 + Math.random() * 1.5, size: dustSize, grow: dustSize * 2.1, r: dust[0], g: dust[1], b: dust[2], a: dustAlpha, drag: 1.3 });
      }
    },
  });
  return st;
}
let FW = null;

/** Marcas de 4 pneus para um carro de drift. */
export const driftMarks = (kit, o = {}) => new SkidMarks(kit, { tracks: 4, ...o });

// ---------------------------------------------------------------------------------- trânsito
/** Carros seguindo um caminho fechado, com distância entre eles. Poucos desenhos, muita vida. */
export function traffic(kit, { path, n = 10, speed = 11, kinds = ['sedan', 'hatch', 'suv', 'van'], colors = ['#8e1b1b', '#c9ccd0', '#23262b', '#1d3a6b', '#e8e8e4', '#6b7178', '#d8a520'], lights = false, ground = null, collide = true, geos = null }) {
  if (geos) kinds = geos.map((_, i) => 'g' + i);
  const per = Math.ceil(n / kinds.length), gap = path.length / n;
  const cars = [];
  kinds.forEach((kind, k) => {
    const c = Math.min(per, n - k * per);
    if (c <= 0) return;
    const ghosts = spawnFleet(kit, geos ? geos[k] : trafficCar(kind, { lights }), c, { tints: colors.map((_, i) => colors[(i * 3 + k * 2) % colors.length]) });
    ghosts.forEach((g, i) => cars.push({ g, kind, slot: i * kinds.length + k }));
  });
  for (const c of cars) {
    let s = c.slot * gap + kit.rand() * gap * 0.35;
    const h = c.kind === 'van' ? 1.05 : 0.7;
    kit.movers.add({
      obj: c.g, boxes: collide ? [[2.2, h, 0.9, 0, h + 0.1, 0]] : null,
      update(dt) {
        s += speed * dt;
        path.at(s, _p, _d);
        c.g.position.copy(_p);
        if (ground) c.g.position.y = ground(_p.x, _p.z);
        c.g.rotation.set(0, Math.atan2(-_d.z, _d.x), Math.asin(Math.max(-0.5, Math.min(0.5, _d.y))), 'YZX');
      },
    });
  }
  return cars;
}

export { Path };

/**
 * Segue um caminho em velocidade constante (barco, jet ski, avião…): inclina nas curvas, balança e
 * deixa esteira. boxes = colisão no espaço do objeto.
 */
export function cruise(kit, geos, { path, speed = 8, offset = 0, y = 0, bob = 0, lean = 0, pitch = 0, boxes = null, wake = null, onMove = null }) {
  const obj = geos.isObject3D ? geos : spawnModel(kit, geos);
  let s = offset, roll = 0, acc = 0;
  const vel = new THREE.Vector3();
  kit.movers.add({ obj, boxes, update(dt, t, drone) {
    s = path.wrap(s + speed * dt);
    path.at(s, _p, _d);
    roll += (Math.max(-0.7, Math.min(0.7, path.curv(s) * speed * speed * 0.1 * lean)) - roll) * (1 - Math.exp(-dt * 3));
    const yaw = Math.atan2(-_d.z, _d.x);
    if (dt > 0) vel.set(_p.x - obj.position.x, 0, _p.z - obj.position.z).divideScalar(dt);
    obj.position.set(_p.x, _p.y + y + (bob ? Math.sin(t * 2.1 + offset) * bob + Math.sin(t * 5.3 + offset) * bob * 0.4 : 0), _p.z);
    obj.rotation.set(-roll, yaw, pitch + (bob ? Math.sin(t * 2.1 + offset + 0.8) * bob * 0.35 : 0) + Math.asin(Math.max(-0.9, Math.min(0.9, _d.y))), 'YZX');
    onMove?.(dt, t, obj, s);
    if (wake && (!drone || drone.distanceToSquared(obj.position) < 200 * 200)) {
      acc += dt * (wake.rate || 16);
      while (acc > 1) {
        acc--;
        const side = Math.random() < 0.5 ? -1 : 1, j = () => (Math.random() - 0.5);
        kit.particles.emit({ x: _p.x - _d.x * wake.back + j() * 0.6, y: _p.y + 0.15, z: _p.z - _d.z * wake.back + j() * 0.6, vx: -_d.z * side * wake.spread + vel.x * 0.12 + j(), vy: (wake.up || 1.6) * Math.random(), vz: _d.x * side * wake.spread + vel.z * 0.12 + j(), life: 0.8 + Math.random() * 0.7, size: wake.size || 0.5, grow: 1.1, r: 0.94, g: 0.98, b: 1, a: 0.5, drag: 1.4, gr: 1.6 });
      }
    }
  } });
  return obj;
}

/** Cone de trânsito (modelo para frota parada). */
export function cone() { const m = new Model(); m.box('#d8531a', 0, 0.03, 0, 0.36, 0.05, 0.36).cyl('#e8641e', 0, 0.3, 0, 0.04, 0.14, 0.5, { seg: 8 }).cyl('#f4f4f0', 0, 0.34, 0, 0.08, 0.105, 0.12, { seg: 8 }); return m.build(); }

export function placeStill(kit, geos, spots, o = {}) {
  const g = spawnFleet(kit, geos, spots.length, { still: true, ...o });
  spots.forEach((p, i) => { g[i].position.set(p.x, p.y ?? kit.heightAt(p.x, p.z), p.z); g[i].rotation.y = p.ry ?? 0; if (p.s) g[i].scale.setScalar(p.s); });
  return g;
}

export function helicopter(color = '#c8302a') {
  const m = new Model();
  m.ball(color, 0.6, 1.7, 0, 1.25, { sx: 1.7, sz: 0.95, seg: 12, rows: 9 }).ball(GLASS, 1.35, 1.75, 0, 1.12, { sx: 1.35, sz: 0.9, seg: 12, rows: 9 });
  m.cyl(color, -3.6, 2.0, 0, 0.16, 0.42, 5.4, { rz: Math.PI / 2, seg: 8 }).box(color, -6.1, 2.7, 0, 0.8, 1.7, 0.12, { rz: 0.35 }).box('#f0f0ec', -5.6, 2.1, 0, 0.5, 0.08, 1.9).box('#f0f0ec', -0.4, 1.7, 0, 1.6, 0.28, 2.36);
  m.cyl('#33363a', 0, 3.1, 0, 0.12, 0.2, 0.7, { seg: 8 });
  for (const s of [-1, 1]) { m.beam('#33363a', [-1.4, 0.12, s * 1.0], [2.0, 0.12, s * 1.0], 0.06); for (const x of [-0.6, 1.2]) m.beam('#33363a', [x, 0.12, s * 1.0], [x, 0.9, s * 0.6], 0.05); }
  m.box('!#ff3020', -6.35, 3.45, 0, 0.16, 0.16, 0.16).box('!#ffffff', 2.4, 0.95, 0, 0.25, 0.2, 0.25);
  return m.build();
}
/** Helicóptero em volta de um ponto, com rotores girando e som. */
export function flyHelicopter(kit, { path, speed = 16, color }) {
  const h = spawnModel(kit, helicopter(color));
  const rm = new Model(); rm.box('#2a2c30', 0, 0, 0, 11, 0.04, 0.32).box('#2a2c30', 0, 0, 0, 0.32, 0.04, 11);
  const rotor = spawnModel(kit, rm.build(), { parent: h, shadow: false }); rotor.position.y = 3.45;
  const tm = new Model(); tm.box('#2a2c30', 0, 0, 0, 1.9, 0.16, 0.03);
  const tail = spawnModel(kit, tm.build(), { parent: h, shadow: false }); tail.position.set(-6.2, 2.9, 0.16);
  const src = { pos: h.position, kind: 'engine', level: 0.55, pitch: 0.12, slip: 0, range: 110 };
  kit.sounds.push(src);
  cruise(kit, h, { path, speed, lean: 0.35, pitch: -0.09, boxes: [[2.2, 1.2, 1.2, 0.5, 1.7, 0], [2.8, 0.3, 0.3, -3.8, 2.1, 0], [5.3, 0.12, 5.3, 0, 3.45, 0]], onMove: (dt, t) => { rotor.rotation.y = (t * 31) % 6.283; tail.rotation.z = (t * 47) % 6.283; src.level = 0.45 + 0.2 * Math.sin(t * 70); } });
  return h;
}

/** Parapente com piloto. */
export function paraglider(color = '#e8541e', color2 = '#f4f4f0') {
  const m = new Model();
  for (let i = -6; i <= 6; i++) { const a = i / 6 * 0.95; m.box(i % 2 ? color2 : color, 0, 6.6 * Math.cos(a), 6.6 * Math.sin(a), 1.9 - Math.abs(i) * 0.12, 0.14, 0.86, { rx: a }); if (i % 3 === 0) m.beam('#303030', [0.2, 6.5 * Math.cos(a), 6.5 * Math.sin(a)], [0, 0.6, i > 0 ? 0.2 : -0.2], 0.015, 3); }
  person(m, 0, 0, 0, '#2f6fb0', true);
  return m.build();
}

/** Drone adversário (maior que o seu, para dar para ver), com LEDs. */
export function rivalModel(color = '#ff3df0') {
  const m = new Model();
  m.box('#1a1a1c', 0, 0, 0, 0.13, 0.03, 0.06).box('#2b2b30', 0, 0.035, 0, 0.09, 0.035, 0.04).box('!' + color, -0.075, 0.02, 0, 0.012, 0.04, 0.08).box('!#ffffff', 0.07, 0.015, 0, 0.012, 0.02, 0.03);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.beam('#1a1a1c', [0, 0, 0], [sx * 0.08, 0, sz * 0.08], 0.008).cyl('#8a8f99', sx * 0.08, 0.012, sz * 0.08, 0.013, 0.013, 0.02, { seg: 8 }).cyl('!' + color, sx * 0.08, 0.028, sz * 0.08, 0.06, 0.06, 0.003, { seg: 14 }); }
  return m.build();
}

/** Avião agrícola (biplano), nariz em +X; a hélice é outro objeto. */
export function cropDuster(color = '#e8b22a') {
  const m = new Model(), D = '#26272b';
  m.cyl(color, -0.4, 0, 0, 0.62, 0.22, 6.2, { rz: Math.PI / 2, seg: 10 }).cyl(D, 2.95, 0, 0, 0.5, 0.64, 0.7, { rz: -Math.PI / 2, seg: 10 });
  m.box(GLASS, 0.1, 0.72, 0, 1.1, 0.5, 0.7).box(color, 0.9, -0.42, 0, 1.4, 0.14, 9.6).box(color, 1.1, 1.35, 0, 1.4, 0.14, 10.2);
  for (const s of [-1, 1]) { m.box('#f4f4f0', 0.9, -0.42, s * 4.4, 1.42, 0.16, 0.8).box('#f4f4f0', 1.1, 1.35, s * 4.7, 1.42, 0.16, 0.8); for (const x of [0.5, 1.4]) m.beam(D, [x, -0.4, s * 3.4], [x + 0.1, 1.3, s * 3.6], 0.045); m.beam(D, [0.9, 0.4, s * 0.4], [1.1, 1.3, s * 0.8], 0.045); m.cyl(D, 1.3, -1.25, s * 1.1, 0.34, 0.34, 0.18, { rx: Math.PI / 2, seg: 10 }).beam(D, [1.0, -0.4, s * 0.6], [1.3, -1.2, s * 1.05], 0.05); }
  m.box(color, -3.2, 0.1, 0, 0.9, 0.1, 3.2).box('#f4f4f0', -3.3, 0.7, 0, 0.9, 1.3, 0.1, { rz: 0.25 });
  return m.build();
}
export function flyPlane(kit, { path, speed = 22, color, spray = null }) {
  const p = spawnModel(kit, cropDuster(color));
  const pm = new Model(); pm.box('#1c1c1e', 0, 0, 0, 0.06, 2.5, 0.2).box('#1c1c1e', 0, 0, 0, 0.06, 0.2, 2.5);
  const prop = spawnModel(kit, pm.build(), { parent: p, shadow: false }); prop.position.x = 3.36;
  kit.sounds.push({ pos: p.position, kind: 'engine', level: 0.6, pitch: 0.42, slip: 0, range: 120 });
  let acc = 0;
  cruise(kit, p, { path, speed, lean: 0.24, boxes: [[3.3, 0.6, 0.6, -0.2, 0.1, 0], [0.8, 0.1, 4.8, 0.9, -0.42, 0], [0.8, 0.1, 5.1, 1.1, 1.35, 0]], onMove: (dt, t, o) => {
    prop.rotation.x = (t * 60) % 6.283;
    if (!spray?.(o.position)) return;
    acc += dt * 34;
    while (acc > 1) { acc--; kit.particles.emit({ x: o.position.x, y: o.position.y - 0.7, z: o.position.z + (Math.random() - 0.5) * 9, vx: 0, vy: -1.2, vz: (Math.random() - 0.5) * 1.5, life: 2.2, size: 0.9, grow: 1.1, r: 0.95, g: 0.97, b: 0.95, a: 0.26, drag: 1.2 }); }
  } });
  return p;
}

export function cow(color = '#f0ece4', spot = '#2a2422') {
  const m = new Model();
  m.box(color, 0, 1.05, 0, 1.7, 0.75, 0.66).box(spot, 0.25, 1.12, 0, 0.6, 0.64, 0.68).box(spot, -0.62, 1.2, 0, 0.35, 0.46, 0.68).box(color, 1.05, 0.95, 0, 0.5, 0.4, 0.34, { rz: -0.7 }).box(spot, 1.32, 0.62, 0, 0.55, 0.3, 0.3, { rz: -0.9 }).box('#e0a8a0', -0.35, 0.68, 0, 0.35, 0.16, 0.3).box(spot, -0.9, 0.95, 0, 0.05, 0.7, 0.06);
  for (const x of [-0.65, 0.65]) for (const s of [-1, 1]) m.box(color, x, 0.36, s * 0.22, 0.17, 0.72, 0.17);
  return m.build();
}

export function forklift(color = '#e8a01e') {
  const m = new Model(), D = '#26272b';
  m.box(color, -0.2, 0.75, 0, 1.9, 0.7, 1.1).box(D, -1.0, 0.8, 0, 0.5, 0.9, 1.12).box(D, 0, 2.15, 0, 1.3, 0.07, 1.1);
  for (const s of [-1, 1]) { for (const x of [-0.6, 0.6]) m.beam(D, [x, 1.0, s * 0.5], [x, 2.15, s * 0.5], 0.04); m.box(D, 0.95, 1.4, s * 0.35, 0.1, 2.5, 0.1).box('#8a8d92', 1.55, 0.32, s * 0.28, 1.1, 0.06, 0.13); wheel(m, 0.6, 0.33, s * 0.5, 0.33, 0.22); wheel(m, -0.75, 0.28, s * 0.48, 0.28, 0.2); }
  m.box('#8a5a30', 1.55, 0.42, 0, 1.1, 0.13, 1.1).box('#b08850', 1.5, 0.95, 0, 0.9, 0.9, 0.9);
  person(m, -0.2, 1.05, 0, '#e8641e', true);
  return m.build();
}

/** Poeira atrás de um veículo: use como onMove do cruise. */
export function dustTrail(kit, { back = 3, y = 0.4, width = 2, rate = 9, size = 1.2, color = [0.66, 0.56, 0.42], a = 0.3, near = 170 } = {}) {
  let acc = 0;
  return (dt, t, o) => {
    if (kit.camPos && kit.camPos.distanceToSquared(o.position) > near * near) return;
    acc += dt * rate;
    const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y);
    while (acc > 1) { acc--; const w = (Math.random() - 0.5) * width; kit.particles.emit({ x: o.position.x - c * back + s * w, y: o.position.y + y, z: o.position.z + s * back + c * w, vx: (Math.random() - 0.5) + 0.6, vy: 0.5 + Math.random() * 0.6, vz: (Math.random() - 0.5) + 0.3, life: 1.8 + Math.random() * 1.6, size, grow: 1.3, r: color[0], g: color[1], b: color[2], a, drag: 0.8 }); }
  };
}

/** Volta fechada pelas ruas de um quarteirão (retângulo ±hx, ±hz com esquinas arredondadas). */
export function streetLoop(hx, hz, { cw = false, r = 7, y = 0.07, cx = 0, cz = 0, step = 1 } = {}) {
  const pts = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const ax = sx * hx, az = sz * hz, first = sx === sz;
    pts.push(new THREE.Vector3(cx + ax - (first ? sx * r : 0), y, cz + az - (first ? 0 : sz * r)), new THREE.Vector3(cx + ax - sx * r * 0.3, y, cz + az - sz * r * 0.3), new THREE.Vector3(cx + ax - (first ? 0 : sx * r), y, cz + az - (first ? sz * r : 0)));
    const L = first ? 2 * hz : 2 * hx, k = Math.max(2, Math.floor(L / 14));
    for (let i = 1; i < k; i++) { const u = r + (L - 2 * r) * i / k; pts.push(first ? new THREE.Vector3(cx + ax, y, cz + az - sz * u) : new THREE.Vector3(cx + ax - sx * u, y, cz + az)); }
  }
  return new Path(cw ? pts.reverse() : pts, { step });
}

/** Composição sobre trilhos: cars = [{ geos, len, boxes }]; cada vagão se apoia em dois pontos do trilho. */
export function train(kit, { path, cars, speed = 12, gap = 0.8, y = 0, offset = 0, onMove = null }) {
  const objs = cars.map(c => spawnModel(kit, c.geos)), a = new THREE.Vector3(), b = new THREE.Vector3();
  let s = offset, back = 0;
  cars.forEach((c, i) => {
    const o = objs[i], at = back + c.len / 2;
    back += c.len + gap;
    kit.movers.add({ obj: o, boxes: c.boxes, update(dt, t) {
      if (i === 0) s = path.wrap(s + speed * dt);
      path.at(s - at + c.len * 0.34, a); path.at(s - at - c.len * 0.34, b);
      o.position.copy(a).add(b).multiplyScalar(0.5); o.position.y += y;
      _d.copy(a).sub(b).normalize();
      o.rotation.set(0, Math.atan2(-_d.z, _d.x), Math.asin(_d.y), 'YZX');
      if (i === 0) onMove?.(dt, t, o);
    } });
  });
  return objs;
}

export function monorailCar(color = '#e8ecf4', glow = '#20d8ff', head = 0) {
  const m = new Model(), L = 12;
  m.box(color, 0, 1.75, 0, L, 2.6, 2.5).box('!#ffe9b8', 0, 2.05, 0, L - 1.4, 0.95, 2.54).box('!' + glow, 0, 0.75, 0, L, 0.14, 2.56).box('#2a2c34', 0, 0.35, 0, L - 0.6, 0.6, 1.7).box('#c4c8d0', 0, 3.1, 0, L - 0.5, 0.14, 2.1);
  for (let x = -4; x <= 4; x += 2) m.box(color, x, 2.05, 0, 0.22, 1.0, 2.58);
  if (head) m.profile(color, [[head * 6, 0.5], [head * 7.9, 0.8], [head * 7.3, 2.0], [head * 6.2, 3.05], [head * 6, 3.05]], 2.4).box('!#ffffff', head * 7.6, 1.0, 0.75, 0.3, 0.2, 0.4).box('!#ffffff', head * 7.6, 1.0, -0.75, 0.3, 0.2, 0.4);
  return m.build();
}

export function hoverCar(color = '#e8b22a', glow = '#20d8ff', taxi = false) {
  const m = new Model();
  m.profile(color, [[-2.3, 0.45], [2.0, 0.35], [2.5, 0.6], [1.5, 0.95], [-2.2, 1.05]], 1.9, { bevel: 0.08 }).profile(GLASS, [[-1.7, 0.98], [1.2, 0.9], [0.4, 1.5], [-1.1, 1.52]], 1.55, { bevel: 0.06 });
  m.box('!' + glow, 0, 0.3, 0, 3.6, 0.07, 1.5).box('!#ffffff', 2.35, 0.62, 0.6, 0.14, 0.12, 0.42).box('!#ffffff', 2.35, 0.62, -0.6, 0.14, 0.12, 0.42).box('!#ff2a3c', -2.3, 0.8, 0, 0.1, 0.12, 1.7);
  for (const s of [-1, 1]) for (const x of [-1.5, 1.4]) m.cyl('#26272b', x, 0.42, s * 1.15, 0.5, 0.42, 0.26, { seg: 10 }).cyl('!' + glow, x, 0.28, s * 1.15, 0.36, 0.36, 0.04, { seg: 10 });
  if (taxi) m.box('!#ffd23c', -0.4, 1.68, 0, 0.8, 0.26, 0.4);
  return m.build();
}

// ---- trem a vapor (bitola larga de faroeste), nariz em +X
export function locomotive() {
  const m = new Model(), D = '#23252b', R = '#9a2a22', B = '#c89a3c';
  m.box(D, -0.4, 1.15, 0, 9, 0.5, 2.0).cyl(D, 1.4, 2.5, 0, 1.0, 1.0, 5.6, { rz: Math.PI / 2, seg: 16 }).cyl('#3a3d44', 4.35, 2.5, 0, 1.06, 1.06, 0.5, { rz: Math.PI / 2, seg: 16 });
  for (const x of [-0.8, 0.8, 2.4]) m.cyl(B, x, 2.5, 0, 1.03, 1.03, 0.12, { rz: Math.PI / 2, seg: 16 });
  m.cyl(D, 3.6, 3.9, 0, 0.62, 0.3, 1.5, { seg: 12 }).cyl(B, 3.6, 4.7, 0, 0.66, 0.66, 0.14, { seg: 12 }).ball(B, 1.6, 3.5, 0, 0.5).cyl(B, 0.2, 3.7, 0, 0.16, 0.2, 0.6, { seg: 8 });
  m.box(R, -2.9, 2.9, 0, 2.6, 2.6, 2.5).box(GLASS, -2.8, 3.3, 0, 1.2, 0.9, 2.54).box(D, -2.9, 4.3, 0, 3.3, 0.16, 3.0).box('!#ff8a30', -4.15, 2.3, 0, 0.1, 0.7, 0.8);
  m.box('!#fff0c0', 4.72, 3.5, 0, 0.3, 0.5, 0.5).box(D, 4.5, 3.5, 0, 0.4, 0.62, 0.62);
  for (let i = -3; i <= 3; i++) m.beam(R, [4.3, 1.1, i * 0.36], [5.7, 0.35, i * 0.2], 0.06);
  for (const s of [-1, 1]) { for (const x of [-2.6, -0.8, 1.0]) m.cyl(R, x, 0.82, s * 0.95, 0.8, 0.8, 0.16, { rx: Math.PI / 2, seg: 16 }).cyl(B, x, 0.82, s * 1.04, 0.16, 0.16, 0.12, { rx: Math.PI / 2, seg: 8 }); for (const x of [2.7, 3.7]) m.cyl(D, x, 0.45, s * 0.95, 0.45, 0.45, 0.16, { rx: Math.PI / 2, seg: 12 }); m.beam('#a8abb0', [-2.6, 0.7, s * 1.12], [1.0, 0.95, s * 1.12], 0.06).cyl(B, 2.9, 1.3, s * 1.1, 0.34, 0.34, 1.2, { rz: Math.PI / 2, seg: 10 }); }
  return m.build();
}
const bogies = (m, L) => { for (const x of [-L / 2 + 1.6, -L / 2 + 2.7, L / 2 - 2.7, L / 2 - 1.6]) for (const s of [-1, 1]) m.cyl('#3a3230', x, 0.45, s * 0.9, 0.45, 0.45, 0.16, { rx: Math.PI / 2, seg: 12 }); m.box('#2a2420', 0, 0.98, 0, L, 0.24, 2.2); return m; };
export function railCar(kind) {
  const m = new Model(), L = kind === 'tender' ? 6 : 11;
  bogies(m, L);
  if (kind === 'tender') m.box('#23252b', 0, 2.0, 0, 5.8, 1.9, 2.4).geo('#15151a', new THREE.IcosahedronGeometry(1.2, 0), 0.4, 2.9, 0, { sx: 1.9, sy: 0.6 });
  if (kind === 'box') { // vagão fechado com portas abertas dos dois lados: dá para atravessar voando
    const C = '#8a4a2a';
    m.box(C, 0, 1.2, 0, L, 0.16, 2.8).box('#6a3820', 0, 4.3, 0, L + 0.3, 0.2, 3.1).box(C, L / 2 - 0.08, 2.7, 0, 0.16, 3, 2.8).box(C, -L / 2 + 0.08, 2.7, 0, 0.16, 3, 2.8);
    for (const s of [-1, 1]) for (const e of [-1, 1]) m.box(C, e * 3.65, 2.7, s * 1.35, 3.6, 3, 0.12).box('#5a2e1a', e * 3.65, 2.7, s * 1.42, 3.4, 0.14, 0.05);
  }
  if (kind === 'logs') { for (const [y, z] of [[1.55, -0.8], [1.55, 0], [1.55, 0.8], [2.25, -0.4], [2.25, 0.4]]) m.cyl('#7a5a3a', 0, y, z, 0.4, 0.4, 9.6, { rz: Math.PI / 2, seg: 9 }); for (const x of [-3.6, 3.6]) for (const s of [-1, 1]) m.box('#2a2420', x, 1.9, s * 1.3, 0.14, 1.7, 0.14); }
  if (kind === 'coal') m.box('#4a4e55', 0, 2.0, 0, 10.6, 1.8, 2.6).geo('#17171b', new THREE.IcosahedronGeometry(1.2, 1), 0, 2.8, 0, { sx: 4, sy: 0.6 });
  if (kind === 'pass') { const C = '#2f6a4a'; m.box(C, 0, 1.95, 0, 9, 1.7, 2.7).box('#e8dcb8', 0, 3.0, 0, 9, 0.5, 2.7).box('!#ffd890', 0, 3.0, 0, 8.4, 0.42, 2.74).box('#23252b', 0, 3.5, 0, 11, 0.16, 3.0).box('#4a4038', 0, 3.72, 0, 8, 0.3, 1.5); for (let x = -4; x <= 4; x += 1.33) m.box(C, x, 3.0, 0, 0.2, 0.5, 2.78); for (const e of [-1, 1]) for (const s of [-1, 1]) m.beam('#23252b', [e * 5.3, 1.1, s * 1.2], [e * 5.3, 3.5, s * 1.2], 0.05); }
  return m.build();
}
export const RAIL_BOXES = {
  loco: [[2.9, 1.05, 1.05, 1.7, 2.5, 0], [1.5, 1.6, 1.4, -2.9, 2.9, 0], [0.5, 0.8, 0.5, 3.6, 4, 0]],
  tender: [[2.9, 1.1, 1.2, 0, 2, 0]], logs: [[5.2, 0.8, 1.25, 0, 1.9, 0]], coal: [[5.3, 1.1, 1.3, 0, 2.1, 0]], pass: [[5.4, 1.4, 1.4, 0, 2.3, 0]],
  box: [[5.5, 0.14, 1.4, 0, 1.16, 0], [5.6, 0.12, 1.55, 0, 4.3, 0], [0.1, 1.5, 1.4, 5.4, 2.7, 0], [0.1, 1.5, 1.4, -5.4, 2.7, 0], ...[-1, 1].flatMap(s => [-1, 1].map(e => [1.8, 1.5, 0.08, e * 3.65, 2.7, s * 1.35]))],
};
