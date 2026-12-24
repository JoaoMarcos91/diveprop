// Objetos que se mexem: carros, trens, barcos, guindastes, bichos. Cada um tem um Object3D e,
// se pedir, um corpo cinemático no Rapier (o drone bate nele de verdade). Os corpos longe do
// drone ficam desligados: o custo da física não cresce com o tamanho do cenário.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Quaternion(), _c = new THREE.Vector3();

export class Movers {
  constructor(kit) {
    this.kit = kit;
    this.list = [];
    this.fleets = [];
    this.models = [];     // modelos soltos: somem ao longe e só projetam sombra perto da câmera
    this.groups = [];     // frotas instanciadas: idem, pelo exemplar mais próximo
    this.t = 0;
  }

  /**
   * o: { obj, update(dt, t, drone, obj), boxes: [[hx,hy,hz, x,y,z], …] }
   * As caixas são de colisão, no espaço local do objeto.
   */
  add(o) {
    const m = { ...o, on: false, body: null, r: 0 };
    if (o.boxes) {
      m.body = this.kit.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased());
      for (const [hx, hy, hz, x = 0, y = 0, z = 0] of o.boxes) {
        this.kit.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z), m.body);
        m.r = Math.max(m.r, Math.hypot(Math.abs(x) + hx, Math.abs(y) + hy, Math.abs(z) + hz));
      }
      m.body.setEnabled(false);
    }
    this.list.push(m);
    return m;
  }

  /** Desenha só o que importa: longe demais some, e sombra só de quem está perto. */
  cull(cam, viewDist) {
    for (const m of this.models) {
      const e = m.g.matrixWorld.elements, d = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z) - m.r;
      if (m.root) m.g.visible = d < viewDist * 1.1;
      if (m.cast) for (const k of m.cast) k.castShadow = d < 60;
    }
    for (const f of this.groups) {
      let near = Infinity;
      for (const g of f.ghosts) near = Math.min(near, g.position.distanceToSquared(cam));
      const d = Math.sqrt(near) - f.r;
      for (const im of f.meshes) { im.visible = d < viewDist * 1.1; if (im.userData.cast) im.castShadow = d < 55; }
    }
  }

  /** dt = tempo do quadro; sim = tempo que a física vai andar neste quadro; drone = posição ou null (menu). */
  animate(dt, sim, drone) {
    this.t += dt;
    for (const m of this.list) {
      m.update?.(dt, this.t, drone, m.obj);
      if (!m.body) continue;
      m.obj.updateWorldMatrix(true, false);
      m.obj.matrixWorld.decompose(_p, _q, _s);
      const near = !!drone && _p.distanceTo(drone) < m.r + 25;
      if (near !== m.on) {
        m.on = near;
        m.body.setEnabled(near);
        if (near) { m.body.setTranslation(_p, true); m.body.setRotation(_q, true); }
      }
      if (!near) continue;
      const b = m.body.translation();
      _c.set(_p.x - b.x, _p.y - b.y, _p.z - b.z);
      if (sim <= 0) { m.body.setLinvel({ x: 0, y: 0, z: 0 }, true); m.body.setAngvel({ x: 0, y: 0, z: 0 }, true); continue; }
      if (_c.lengthSq() > 36) { m.body.setTranslation(_p, true); m.body.setRotation(_q, true); _c.set(0, 0, 0); }
      // velocidade que leva o corpo exatamente à pose nova no fim dos passos deste quadro
      m.body.setLinvel({ x: _c.x / sim, y: _c.y / sim, z: _c.z / sim }, true);
      const r = m.body.rotation();
      _d.set(r.x, r.y, r.z, r.w).invert().premultiply(_q);
      if (_d.w < 0) _d.set(-_d.x, -_d.y, -_d.z, -_d.w);
      const sn = Math.hypot(_d.x, _d.y, _d.z), k = sn > 1e-6 ? 2 * Math.atan2(sn, _d.w) / sn / sim : 0;
      m.body.setAngvel({ x: _d.x * k, y: _d.y * k, z: _d.z * k }, true);
    }
    for (const f of this.fleets) f();
  }
}

// ---------------------------------------------------------------------------------- caminhos
/** Curva suave pelos pontos, amostrada por comprimento: at(s, pos, dir) custa quase nada. */
export class Path {
  constructor(points, { closed = true, step = 1, tension = 0.5, y = null } = {}) {
    const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal', tension);
    curve.arcLengthDivisions = Math.max(400, points.length * 60);
    this.length = curve.getLength();
    this.closed = closed;
    const n = this.n = Math.max(8, Math.round(this.length / step));
    this.pts = [];
    for (let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n); if (y) p.y = y(p.x, p.z); this.pts.push(p); }
    // curvatura com sinal (esquerda +), suavizada: usada pelo drift e pela inclinação nas curvas
    this.k = this.pts.map((_, i) => {
      const w = Math.max(1, Math.round(2.5 / (this.length / n)));
      const a = this.pt(i - w), b = this.pts[i], c = this.pt(i + w);
      const h1 = Math.atan2(-(b.z - a.z), b.x - a.x), h2 = Math.atan2(-(c.z - b.z), c.x - b.x);
      let d = h2 - h1;
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      return d / Math.max(0.01, (a.distanceTo(b) + b.distanceTo(c)) / 2);
    });
  }

  pt(i) { const n = this.n; return this.closed ? this.pts[((i % n) + n) % n] : this.pts[Math.min(n, Math.max(0, i))]; }

  wrap(s) { return this.closed ? ((s % this.length) + this.length) % this.length : Math.min(this.length, Math.max(0, s)); }

  at(s, pos, dir) {
    const f = this.wrap(s) / this.length * this.n, i = Math.min(this.n - 1, Math.floor(f)), t = f - i;
    const a = this.pts[i], b = this.pts[i + 1];
    pos.copy(a).lerp(b, t);
    if (dir) { const c = this.pt(i - 1), d = this.pt(i + 2); dir.set(d.x - c.x, d.y - c.y, d.z - c.z).normalize(); }
    return pos;
  }

  curv(s) { return this.k[Math.min(this.n, Math.round(this.wrap(s) / this.length * this.n))]; }
}

// ---------------------------------------------------------------------------------- modelos
/**
 * Monta um modelo pequeno numa malha só, com cor por vértice (1 desenho por modelo).
 * Cor começando com "!" = peça acesa (farol, luz de freio): vai para uma malha sem sombra.
 */
export class Model {
  constructor() { this.parts = { paint: this.blank(), glow: this.blank() }; }

  blank() { return { pos: [], nor: [], col: [], idx: [] }; }

  geo(color, geo, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    const glow = color[0] === '!', b = this.parts[glow ? 'glow' : 'paint'], c = new THREE.Color(glow ? color.slice(1) : color);
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    const nm = new THREE.Matrix3().getNormalMatrix(m), pa = geo.attributes.position, na = geo.attributes.normal, base = b.pos.length / 3, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(m); b.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); b.nor.push(v.x, v.y, v.z);
      b.col.push(c.r, c.g, c.b);
    }
    const flip = sx * sy * sz < 0;
    const n = geo.index ? geo.index.count : pa.count, ix = i => base + (geo.index ? geo.index.getX(i) : i);
    for (let i = 0; i < n; i += 3) flip ? b.idx.push(ix(i), ix(i + 2), ix(i + 1)) : b.idx.push(ix(i), ix(i + 1), ix(i + 2));
    return this;
  }

  box(color, x, y, z, sx, sy, sz, o) { return this.geo(color, new THREE.BoxGeometry(sx, sy, sz), x, y, z, o); }

  cyl(color, x, y, z, r1, r2, h, o = {}) { return this.geo(color, new THREE.CylinderGeometry(r1, r2, h, o.seg || 10, 1, !!o.open), x, y, z, o); }

  ball(color, x, y, z, r, o = {}) { return this.geo(color, new THREE.SphereGeometry(r, o.seg || 10, o.rows || 7), x, y, z, o); }

  /** Barra reta entre dois pontos [x,y,z] (treliças, cabos). */
  beam(color, a, b, r, seg = 4) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L, seg, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.geo(color, g, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  }

  /** Perfil lateral [[x,y],…] (sentido anti-horário) com largura w ao longo de Z. */
  profile(color, pts, w, { z = 0, bevel = 0, ...o } = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -(w - bevel * 2) / 2 + z);
    return this.geo(color, g, 0, 0, 0, o);
  }

  build() {
    const out = {};
    for (const [k, b] of Object.entries(this.parts)) {
      if (!b.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      g.computeBoundingSphere();
      out[k] = g;
    }
    return out;
  }
}

/** Objeto (Group) com as malhas de um modelo. */
export function spawnModel(kit, geos, { parent = kit.scene, shadow = true } = {}) {
  const g = new THREE.Group();
  for (const [k, geo] of Object.entries(geos)) {
    const m = new THREE.Mesh(geo, kit.paintMat(k));
    m.castShadow = shadow && k === 'paint' && kit.settings.get('graphics.shadows') > 0;
    m.receiveShadow = m.castShadow;
    g.add(m);
    kit.meshes.push(m);
  }
  parent.add(g);
  let r = 0;
  for (const m of g.children) r = Math.max(r, m.geometry.boundingSphere.center.length() + m.geometry.boundingSphere.radius);
  const cast = g.children.filter(m => m.castShadow);
  kit.movers.models.push({ g, r, root: parent === kit.scene, cast: cast.length ? cast : null });
  return g;
}

/**
 * Várias cópias do mesmo modelo num desenho só. Devolve n Object3D "fantasmas": mexa neles e a
 * frota copia as posições para a placa de vídeo a cada quadro. tints pinta cada cópia.
 */
export function spawnFleet(kit, geos, n, { tints = null, shadow = true, still = false } = {}) {
  const ghosts = Array.from({ length: n }, () => new THREE.Object3D());
  const meshes = Object.entries(geos).map(([k, geo]) => {
    const im = new THREE.InstancedMesh(geo, kit.paintMat(k), n);
    im.frustumCulled = false;
    im.castShadow = im.userData.cast = shadow && k === 'paint' && kit.settings.get('graphics.shadows') > 0;
    if (tints && k === 'paint') for (let i = 0; i < n; i++) im.setColorAt(i, new THREE.Color(tints[i % tints.length]));
    kit.scene.add(im);
    kit.meshes.push(im);
    return im;
  });
  const write = () => {
    for (let i = 0; i < n; i++) { ghosts[i].updateMatrix(); for (const im of meshes) im.setMatrixAt(i, ghosts[i].matrix); }
    for (const im of meshes) im.instanceMatrix.needsUpdate = true;
  };
  kit.movers.groups.push({ ghosts, meshes, r: Math.max(...meshes.map(m => m.geometry.boundingSphere.radius + m.geometry.boundingSphere.center.length())) });
  if (still) queueMicrotask(() => { write(); for (const im of meshes) { im.computeBoundingSphere(); im.frustumCulled = true; } }); else kit.movers.fleets.push(write);
  ghosts.write = write;
  ghosts.meshes = meshes;
  return ghosts;
}

/** Marcas de pneu: fitas escuras no chão, reaproveitadas em círculo. */
export class SkidMarks {
  constructor(kit, { tracks = 2, len = 180, width = 0.2, color = [0.02, 0.02, 0.02], alpha = 0.6 } = {}) {
    this.len = len; this.width = width; this.alpha = alpha;
    const quads = tracks * len, geo = this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(quads * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(quads * 16), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < quads * 4; i++) this.col.array.set([...color, 0], i * 4);
    geo.setAttribute('position', this.pos); geo.setAttribute('color', this.col);
    const idx = [];
    for (let i = 0; i < quads; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    kit.materials.set('__skid' + kit.materials.size, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    kit.scene.add(mesh); kit.meshes.push(mesh);
    this.tr = Array.from({ length: tracks }, (_, t) => ({ base: t * len, i: 0, last: null, lx: 0, lz: 0 }));
  }

  /** Acrescenta um ponto à trilha t; k = intensidade 0..1 (0 = pneu sem escorregar, interrompe). */
  add(t, x, y, z, k) {
    const r = this.tr[t];
    if (k < 0.05) { r.last = null; return; }
    if (!r.last) { r.last = [x, y, z]; r.edge = null; return; }
    const dx = x - r.last[0], dz = z - r.last[2], d = Math.hypot(dx, dz);
    if (d < 0.45) return;
    if (d > 6) { r.last = [x, y, z]; r.edge = null; return; }
    const nx = -dz / d * this.width / 2, nz = dx / d * this.width / 2;
    const e0 = r.edge || [r.last[0] + nx, r.last[1], r.last[2] + nz, r.last[0] - nx, r.last[1], r.last[2] - nz];
    const e1 = [x + nx, y, z + nz, x - nx, y, z - nz];
    const q = r.base + r.i;
    this.pos.array.set([...e0, ...e1], q * 12);
    for (let v = 0; v < 4; v++) this.col.array[(q * 4 + v) * 4 + 3] = this.alpha * k;
    // os segmentos mais velhos vão sumindo antes de serem reaproveitados
    for (let f = 1; f <= 14; f++) { const o = r.base + (r.i + f) % this.len; for (let v = 0; v < 4; v++) this.col.array[(o * 4 + v) * 4 + 3] *= 0.8; }
    this.pos.needsUpdate = this.col.needsUpdate = true;
    r.i = (r.i + 1) % this.len; r.last = [x, y, z]; r.edge = e1;
  }
}
