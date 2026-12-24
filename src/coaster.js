// Montanha-russa: trilho tubular com loops e curvas inclinadas, colunas, e um trem que anda na
// velocidade que a física manda (devagar na subida, rápido embaixo).
import * as THREE from 'three';
import { Path, Model, spawnModel } from './movers.js';
import { person } from './vehicles.js';

const Y = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Pontos de um loop vertical: entra em (x,y,z) andando para dir (±1 em X), raio r, sai deslocado em z. */
export function loopPoints(x, y, z, dir, r, shift, n = 14) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, tall = 1.12; // um pouco mais alto que largo (clotoide simplificada)
    out.push({ p: V(x + dir * Math.sin(a) * r, y + (1 - Math.cos(a)) * r * tall, z + shift * i / n), c: V(x, y + r * tall, z + shift * i / n) });
  }
  return out;
}

export class Coaster {
  /** nodes: [x,y,z] ou { p, c } (c = centro do loop, para onde o "para cima" aponta). */
  constructor(nodes, { top = 48, lift = [0, 0], liftSpeed = 7, station = [0, 0], step = 1.4 } = {}) {
    const N = nodes.map(n => (Array.isArray(n) ? { p: V(...n) } : n));
    const path = this.path = new Path(N.map(n => n.p), { step });
    const n = path.n, P = path.pts, L = path.length;
    // centro do loop mais próximo de cada amostra (se estiver dentro de um)
    const loops = N.filter(q => q.c);
    this.up = []; this.v = [];
    const inLift = s => s > lift[0] && s < lift[1], inStation = s => s < station[1] || s > L + station[0];
    for (let i = 0; i <= n; i++) {
      const s = i / n * L, p = P[i % n];
      let v = Math.sqrt(Math.max(30, 2 * 9.8 * (top - p.y) * 0.82));
      if (inLift(s)) v = liftSpeed; if (inStation(s)) v = 4.5;
      this.v.push(v);
    }
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) this.v[i] = (this.v[(i - 1 + n) % n] + this.v[i] * 2 + this.v[(i + 1) % n]) / 4; // sem trancos
    for (let i = 0; i <= n; i++) {
      const a = P[(i - 2 + n) % n], b = P[i % n], c = P[(i + 2) % n];
      const t = c.clone().sub(a).normalize(), h = b.distanceTo(c);
      let u = null;
      for (const q of loops) if (q.p.distanceTo(b) < 3.4) { u = q.c.clone().sub(b); break; }
      if (!u) {
        // aceleração lateral: a pista inclina para dentro da curva
        const acc = c.clone().add(a).sub(b.clone().multiplyScalar(2)).divideScalar(h * h).multiplyScalar(this.v[i] ** 2 * 0.85);
        acc.y = 0; if (acc.length() > 22) acc.setLength(22);
        u = V(0, 9.8, 0).add(acc);
      }
      this.up.push(u.addScaledVector(t, -u.dot(t)).normalize());
    }
    for (let k = 0; k < 5; k++) this.up = this.up.map((u, i) => { const t = P[(i + 1) % n].clone().sub(P[(i - 1 + n) % n]).normalize(), m = u.clone().multiplyScalar(2).add(this.up[(i - 1 + n) % n]).add(this.up[(i + 1) % n]); return m.addScaledVector(t, -m.dot(t)).normalize(); });
    this.lift = lift; this.station = station;
  }

  upAt(s, out) { const f = this.path.wrap(s) / this.path.length * this.path.n, i = Math.floor(f), k = f - i; return out.copy(this.up[i % this.path.n]).lerp(this.up[(i + 1) % this.path.n], k).normalize(); }
  speedAt(s) { return this.v[Math.round(this.path.wrap(s) / this.path.length * this.path.n) % this.path.n]; }

  /** Trilhos, espinha e dormentes numa malha por material; a mesma malha vira colisão. */
  build(kit, { rail = 'canvasRed', spine = 'hullWhite', support = 'steelBlue', ground = () => 0, clear = () => true } = {}) {
    const P = this.path.pts, n = this.path.n, T = V(0, 0, 0), S = V(0, 0, 0), id = new THREE.Matrix4();
    const tube = (key, off, r, seg) => {
      const pos = [], nor = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const p = P[i % n], u = this.up[i % n];
        T.copy(P[(i + 1) % n]).sub(P[(i - 1 + n) % n]).normalize(); S.crossVectors(T, u).normalize();
        for (let j = 0; j <= seg; j++) {
          const a = j / seg * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), nx = S.clone().multiplyScalar(c).addScaledVector(u, q);
          pos.push(p.x + S.x * off[0] + u.x * off[1] + nx.x * r, p.y + S.y * off[0] + u.y * off[1] + nx.y * r, p.z + S.z * off[0] + u.z * off[1] + nx.z * r); nor.push(nx.x, nx.y, nx.z); uv.push(j / seg, i * 0.5);
        }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      kit.addGeometry(key, g, id);
      kit.collider({ type: 'tris', geometry: g }, 0, 0, 0, null);
    };
    tube(rail, [-0.62, 0], 0.09, 5); tube(rail, [0.62, 0], 0.09, 5); tube(spine, [0, -0.62], 0.24, 6);
    for (let i = 0; i < n; i += 2) {
      const p = P[i], u = this.up[i];
      T.copy(P[(i + 1) % n]).sub(P[(i - 1 + n) % n]).normalize(); S.crossVectors(T, u).normalize();
      const c = p.clone().addScaledVector(u, -0.6);
      for (const s of [-1, 1]) kit.beam(spine, c, p.clone().addScaledVector(S, s * 0.62), 0.05, { seg: 4, collide: false });
    }
    // colunas: onde não há trilho passando embaixo
    for (let i = 4, last = -99; i < n; i++) {
      const p = P[i], u = this.up[i], g = ground(p.x, p.z), h = p.y - g;
      if (i - last < 9 || h < 2.2 || u.y < 0.35 || !clear(p.x, p.z)) continue;
      const foot = p.clone().addScaledVector(u, -0.85), side = foot.clone(); if (u.y < 0.93) { side.x -= u.x * 3.2; side.z -= u.z * 3.2; }
      let ok = true;
      for (let k = 0; k < n && ok; k++) { const q = P[k]; if (q.y < p.y - 1.8) { const t = THREE.MathUtils.clamp((p.y - q.y) / h, 0, 1), dx = q.x - THREE.MathUtils.lerp(foot.x, side.x, t), dz = q.z - THREE.MathUtils.lerp(foot.z, side.z, t); if (dx * dx + dz * dz < 6.5) ok = false; } }
      if (!ok) continue;
      last = i;
      kit.beam(support, V(side.x, g - 0.3, side.z), foot, h > 20 ? 0.34 : 0.24, { seg: 8 });
      kit.cyl('concrete', side.x, g + 0.15, side.z, 0.8, 0.9, 0.4, { seg: 10 });
      if (h > 16) { const w = h * 0.2, b = foot.clone().lerp(V(side.x, g, side.z), 0.18); T.copy(P[(i + 1) % n]).sub(P[(i - 1 + n) % n]).setY(0).normalize(); for (const s of [-1, 1]) { const q = V(side.x - T.z * s * w, g - 0.3, side.z + T.x * s * w); if (P.every(r => r.y > p.y - 1.8 || Math.hypot(r.x - (q.x + b.x) / 2, r.z - (q.z + b.z) / 2) > 3.2)) kit.beam(support, q, b, 0.2, { seg: 6 }); } }
    }
  }

  /** Trem de n carrinhos com gente de braços para cima. Devolve os objetos (o do meio é bom alvo). */
  train(kit, { n = 6, color = '#ffb52e', color2 = '#d8262c', offset = 0 } = {}) {
    const len = 2.5, objs = [], t = V(0, 0, 0), u = V(0, 0, 0), s0 = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), m = new THREE.Matrix4();
    let s = offset, v = 5;
    const src = { pos: null, kind: 'noise', level: 0, freq: 900, range: 120 };
    for (let i = 0; i < n; i++) {
      const M = new Model(), c = i % 2 ? color2 : color;
      M.box('#26272b', 0, 0.12, 0, 2.2, 0.16, 1.3).box(c, 0, 0.42, 0, 2.3, 0.5, 1.5);
      if (i === 0) M.profile(c, [[1.15, 0.1], [2.1, 0.25], [1.9, 0.6], [1.15, 0.95]], 1.4).box('!#fff4c8', 1.95, 0.45, 0, 0.12, 0.16, 0.9);
      for (const x of [-0.55, 0.5]) { M.box('#26272b', x - 0.36, 0.95, 0, 0.14, 0.9, 1.3); for (const z of [-0.34, 0.34]) person(M, x, 0.55, z, ['#2f6fb0', '#e8b22a', '#3a9a50', '#d8433a', '#f0f0ec', '#7a4a9a'][(i * 3 + (z > 0) + (x > 0) * 2) % 6], true, { cheer: true }); }
      for (const x of [-0.8, 0.8]) for (const z of [-0.62, 0.62]) M.cyl('#111113', x, 0.02, z, 0.13, 0.13, 0.12, { rx: Math.PI / 2, seg: 8 });
      const o = spawnModel(kit, M.build()); objs.push(o);
      kit.movers.add({ obj: o, boxes: [[1.15, 0.42, 0.75, 0, 0.35, 0], [0.8, 0.45, 0.6, 0, 1.1, 0]], update: dt => {
        if (i === 0) { v += (this.speedAt(s - n * len / 2) - v) * Math.min(1, dt * 2.5); s = this.path.wrap(s + v * dt); src.level = Math.min(0.75, v / 32); src.freq = 900; }
        const at = s - i * (len + 0.25);
        this.path.at(at + 0.8, a); this.path.at(at - 0.8, b);
        t.copy(a).sub(b).normalize(); this.upAt(at, u); u.addScaledVector(t, -u.dot(t)).normalize(); s0.crossVectors(t, u);
        o.quaternion.setFromRotationMatrix(m.makeBasis(t, u, s0));
        o.position.copy(a).add(b).multiplyScalar(0.5).addScaledVector(u, 0.12);
      } });
    }
    src.pos = objs[0].position; kit.sounds.push(src);
    return objs;
  }
}
