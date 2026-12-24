// Vida nos cenários: pássaros, gente, bandeiras, balões, brilhos de luz e o drone rival.
import * as THREE from 'three';
import { Model, spawnModel, spawnFleet } from './movers.js';
import { person } from './vehicles.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3();

/** Material de modelo com um pedaço de animação no vertex shader (uTime em segundos). */
function animatedMat(kit, id, code, { side = THREE.FrontSide, pars = '' } = {}) {
  if (kit.materials.has(id)) return kit.materials.get(id);
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side });
  const u = { value: 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u;
    sh.vertexShader = `uniform float uTime;\n${pars}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${code}`);
  };
  m.customProgramCacheKey = () => id;
  kit.updaters.push(dt => { u.value += dt; });
  kit.materials.set(id, m);
  return m;
}

function instanced(kit, geo, mat, n, shadow = false) {
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.frustumCulled = false;
  im.castShadow = shadow && kit.settings.get('graphics.shadows') > 0;
  kit.scene.add(im);
  kit.meshes.push(im);
  return im;
}

/** Bando de pássaros circulando; foge quando o drone chega perto. */
export function birds(kit, { x = 0, y = 25, z = 0, r = 30, n = 14, size = 1, speed = 9, color = '#f2f2ee', tip = '#3a3d42', flap = 9 } = {}) {
  const m = new Model();
  m.geo(color, new THREE.OctahedronGeometry(0.16, 0), 0, 0, 0, { sx: 2.6, sy: 0.8 });
  const quad = (c, pts) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    m.geo(c, g);
  };
  for (const s of [-1, 1]) {
    quad(color, [[0.2, 0.03, s * 0.08], [-0.16, 0.03, s * 0.08], [-0.1, 0.03, s * 0.5], [0.2, 0.03, s * 0.5]]);
    quad(tip, [[0.2, 0.03, s * 0.5], [-0.1, 0.03, s * 0.5], [-0.2, 0.03, s * 0.98], [-0.05, 0.03, s * 0.98]]);
  }
  const mat = animatedMat(kit, 'birds' + flap, `float f = sin(uTime * ${flap.toFixed(1)} + float(gl_InstanceID) * 2.3); float glide = smoothstep(-0.3, 0.5, sin(uTime * 0.6 + float(gl_InstanceID)));\n transformed.y += abs(position.z) * (0.18 + f * 0.75 * glide) - max(0.0, abs(position.z) - 0.5) * 0.4;`, { side: THREE.DoubleSide });
  const im = instanced(kit, m.build().paint, mat, n);
  const list = Array.from({ length: n }, (_, i) => ({ a: i / n * 6.28 + kit.rand(), r: r * (0.5 + kit.rand() * 0.6), h: (kit.rand() - 0.5) * r * 0.35, w: 0.8 + kit.rand() * 0.4, push: new THREE.Vector3(), pos: new THREE.Vector3(x, y, z) }));
  const o = new THREE.Object3D();
  o.rotation.order = 'YZX';
  kit.movers.add({ obj: im, update(dt, t, drone) {
    const cx = x + Math.sin(t * 0.05) * r, cz = z + Math.cos(t * 0.037) * r;
    for (let i = 0; i < n; i++) {
      const b = list[i];
      b.a += dt * speed / b.r * b.w;
      _w.set(cx + Math.cos(b.a) * b.r, y + b.h + Math.sin(t * 0.7 + i) * 1.5, cz + Math.sin(b.a) * b.r);
      if (drone && b.pos.distanceToSquared(drone) < 80) b.push.add(_v.copy(b.pos).sub(drone).setLength(26 * dt));
      b.push.multiplyScalar(Math.exp(-dt * 0.7));
      if (b.push.length() > 14) b.push.setLength(14);
      _w.add(b.push);
      _d.copy(_w).sub(b.pos);
      b.pos.copy(_w);
      const L = _d.length();
      if (L > 1e-4) o.rotation.set(-0.35, Math.atan2(-_d.z, _d.x), Math.asin(Math.max(-0.7, Math.min(0.7, _d.y / L))));
      o.position.copy(b.pos); o.scale.setScalar(size); o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  } });
}

const rgb = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`; };
const pick = (list, seed) => `(${list.slice(0, -1).map((h, i) => `${seed} < ${((i + 1) / list.length).toFixed(3)} ? ${rgb(h)} : `).join('')}${rgb(list[list.length - 1])})`;
// cores-chave trocadas no shader por camisa, calça e pele de cada pessoa
const DYE = `float dn = fract(sin(float(gl_InstanceID) * 12.9898 + uSeed) * 43758.5453);
 if (color.r > 0.99 && color.b > 0.99 && color.g < 0.01) vColor.rgb = ${pick(['#d8433a', '#2f6fb0', '#e8b22a', '#f0f0ec', '#3a9a50', '#7a4a9a', '#2a2c33'], 'dn')};
 else if (color.g > 0.99 && color.b > 0.99 && color.r < 0.01) vColor.rgb = ${pick(['#2c3a52', '#c9b48c', '#23262b', '#3d5a3a'], 'fract(dn * 7.3)')};
 else if (color.r > 0.99 && color.g > 0.99 && color.b < 0.01) vColor.rgb = ${pick(['#c68a62', '#8a5a3c', '#e0ac84', '#6b4329'], 'fract(dn * 13.7)')};`;
const SHIRT = '#ff00ff', PANTS = '#00ffff', SKIN = '#ffff00';

/** Torcedor visto de longe: 5 caixas (arquibancadas têm centenas). */
const fan = () => new Model().box(PANTS, 0, 0.42, 0, 0.17, 0.84, 0.34).box(SHIRT, 0, 1.12, 0, 0.24, 0.6, 0.42).box(SKIN, 0, 1.6, 0, 0.22, 0.26, 0.2).box(SHIRT, 0, 1.62, 0.27, 0.1, 0.52, 0.1, { rx: -0.35 }).box(SHIRT, 0, 1.62, -0.27, 0.1, 0.52, 0.1, { rx: 0.35 });

/** Gente parada: list = [{x, y, z, ry}]. jump > 0 = torcida pulando; lite = arquibancada (modelo simples). */
export function people(kit, list, { jump = 0, collide = true, shadow = true, cheer = jump > 0, lite = false } = {}) {
  if (!list.length) return;
  const cells = new Map(); // um lote por pedaço do mapa: não desenha quem está fora da tela
  for (const p of list) { const k = lite ? Math.round(p.x / 45) + ',' + Math.round(p.z / 45) : Math.round(p.x / 160) + ',' + Math.round(p.z / 160); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  const mat = animatedMat(kit, 'people' + jump, `float ph = float(gl_InstanceID) * 1.7;\n transformed.y += ${jump > 0 ? `max(0.0, sin(uTime * 7.0 + ph) * sin(uTime * 0.7 + ph * 0.37)) * ${jump.toFixed(2)}` : '0.0'};\n transformed.x += step(0.8, position.y) * sin(uTime * 1.3 + ph) * 0.03;\n ${DYE}`, { pars: 'const float uSeed = 3.7;' });
  let m = fan();
  if (!lite) { m = new Model(); person(m, 0, 0, 0, SHIRT, false, { pants: PANTS, skin: SKIN, cheer }); }
  const geo = m.build().paint, o = new THREE.Object3D();
  for (const g of cells.values()) {
    const im = instanced(kit, geo, mat, g.length, shadow);
    g.forEach((p, i) => {
      o.position.set(p.x, p.y ?? kit.heightAt(p.x, p.z), p.z);
      o.rotation.set(0, p.ry ?? kit.rand() * 6.28, 0);
      o.scale.setScalar(0.94 + kit.rand() * 0.12);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      if (collide) kit.collider({ type: 'cuboid', hx: 0.2, hy: 0.88, hz: 0.25 }, p.x, o.position.y + 0.88, p.z, null);
    });
    im.computeBoundingSphere();
    im.frustumCulled = true;
    if (im.castShadow) kit.chunks.push({ mesh: im, center: im.boundingSphere.center.clone(), radius: im.boundingSphere.radius, maxDist: 320, cast: true });
  }
}

/** Bonecos infláveis de posto dançando ao vento: list = [{x, z, color}]. */
export function tubeMen(kit, list) {
  const m = new Model(), C = '#ffffff';
  m.geo(C, new THREE.CylinderGeometry(0.4, 0.48, 6.2, 10, 14), 0, 3.1, 0).ball(C, 0, 6.2, 0, 0.42).box('#101010', 0.38, 6.0, 0.15, 0.1, 0.2, 0.14).box('#101010', 0.38, 6.0, -0.15, 0.1, 0.2, 0.14);
  for (const s of [-1, 1]) m.cyl(C, 0, 5.1, s * 0.95, 0.12, 0.2, 1.4, { rx: s * 1.25, seg: 7 });
  const mat = animatedMat(kit, 'tubemen', `float ph = float(gl_InstanceID) * 2.1, h = position.y / 6.2;
 transformed.x += sin(uTime * 3.1 + ph + position.y * 0.85) * h * 1.15; transformed.z += sin(uTime * 2.3 + ph * 1.7 + position.y * 0.75) * h * 1.25;
 transformed.y -= h * h * 0.5 * (0.5 + 0.5 * sin(uTime * 2.7 + ph));`);
  const im = instanced(kit, m.build().paint, mat, list.length, false), o = new THREE.Object3D();
  list.forEach((p, i) => { o.position.set(p.x, 0.3, p.z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(p.color)); kit.collider({ type: 'cylinder', hh: 2.4, r: 0.45 }, p.x, 2.4, p.z, null); kit.box('black', p.x, 0.3, p.z, 1.2, 0.6, 1.2); });
}

/** Gente andando num trecho de ida e volta. walks: [{ a: Vector3, b: Vector3, v }] */
export function walkers(kit, walks, { ground = kit.heightAt } = {}) {
  const m = new Model();
  person(m, 0, 0, 0, '#ffffff', false, { pants: '#4a5568', skin: '#d9a57e' });
  const ghosts = spawnFleet(kit, m.build(), walks.length, { tints: ['#e8a090', '#9fc4e8', '#f0d890', '#c8e0b0', '#e0e0e0', '#d0b0e0'] });
  walks.forEach((w, i) => {
    const L = w.a.distanceTo(w.b);
    let s = kit.rand() * L * 2;
    kit.movers.add({ obj: ghosts[i], boxes: [[0.2, 0.88, 0.25, 0, 0.88, 0]], update(dt) {
      s = (s + dt * (w.v || 1.3)) % (L * 2);
      const back = s > L, k = (back ? 2 * L - s : s) / L;
      _v.copy(w.a).lerp(w.b, k);
      ghosts[i].position.set(_v.x, (w.y ?? ground(_v.x, _v.z)) + Math.abs(Math.sin(s * 3.2)) * 0.05, _v.z);
      ghosts[i].rotation.set(0, Math.atan2(-(w.b.z - w.a.z), w.b.x - w.a.x) + (back ? Math.PI : 0), Math.sin(s * 3.2) * 0.03);
    } });
  });
}

/** Bandeiras ao vento numa malha só. list: [{x,y,z,w,h,color,ry}] — y = topo do mastro. */
export function flags(kit, list) {
  const SEG = 8, pos = [], nor = [], col = [], wave = [], idx = [];
  list.forEach((f, n) => {
    const { w = 1.8, h = 1.1, ry = 0.6 } = f, c = new THREE.Color(f.color || '#d8433a'), c2 = f.color2 ? new THREE.Color(f.color2) : c;
    const ux = Math.cos(ry), uz = -Math.sin(ry), base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) for (let j = 0; j < 2; j++) {
      const s = i / SEG * w;
      pos.push(f.x + ux * s, f.y - j * h, f.z + uz * s); nor.push(-uz, 0, ux);
      const q = i >= SEG / 2 ? c2 : c; col.push(q.r, q.g, q.b); wave.push(s, n * 1.9);
    }
    for (let i = 0; i < SEG; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('wave', new THREE.Float32BufferAttribute(wave, 2));
  g.setIndex(idx);
  const mat = animatedMat(kit, 'flags', 'transformed += normal * sin(uTime * 6.5 - wave.x * 3.4 + wave.y) * min(wave.x, 1.6) * 0.16;', { side: THREE.DoubleSide, pars: 'attribute vec2 wave;' });
  const mesh = new THREE.Mesh(g, mat);
  kit.scene.add(mesh); kit.meshes.push(mesh);
}

/** Balão de ar quente flutuando (r ≈ 7 m); o drone bate nele. */
export function balloon(kit, { x, y, z, colors = ['#d8433a', '#f0c23a'], r = 7, drift = 18, rise = 6 }) {
  const m = new Model(), N = 14, pts = [];
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 0.86; pts.push(new THREE.Vector2(Math.max(0.01, Math.sin(a) * r * (a > 1.6 ? 1 - (a - 1.6) * 0.22 : 1)), Math.cos(a) * r * (a > 1.6 ? 1.18 : 1))); }
  pts.reverse();
  for (let i = 0; i < N; i++) m.geo(colors[i % colors.length], new THREE.LatheGeometry(pts, 2, i / N * Math.PI * 2, Math.PI * 2 / N), 0, 0, 0);
  const b = -r * 1.9;
  m.box('#8a5a30', 0, b, 0, 1.5, 1.1, 1.5).box('#5a3a20', 0, b + 0.58, 0, 1.6, 0.1, 1.6);
  person(m, 0.2, b + 0.1, 0.3, '#2f6fb0', true); person(m, -0.3, b + 0.1, -0.3, '#e8b22a', true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.geo('#3a3a3a', new THREE.CylinderGeometry(0.03, 0.03, 1, 4), sx * 1.0, b + 3.1, sz * 1.0, { sy: 5.2, rz: -sx * 0.16, rx: sz * 0.16 });
  const o = spawnModel(kit, m.build());
  const ph = kit.rand() * 6.28;
  kit.movers.add({ obj: o, boxes: [[r * 0.72, r * 0.72, r * 0.72, 0, 0, 0], [r * 0.95, r * 0.3, r * 0.3, 0, 0, 0], [r * 0.3, r * 0.3, r * 0.95, 0, 0, 0], [0.75, 0.55, 0.75, 0, b, 0]], update(dt, t) {
    o.position.set(x + Math.sin(t * 0.03 + ph) * drift, y + Math.sin(t * 0.11 + ph) * rise, z + Math.cos(t * 0.023 + ph) * drift);
    o.rotation.y = t * 0.05;
  } });
  return o;
}

/**
 * Brilhos de luz (postes, letreiros, faróis): halos que olham para a câmera ou poças de luz no
 * chão (flat). Tudo num desenho só, somado à imagem. list: [{x,y,z,r,color,k}]
 */
export function glows(kit, list, { flat = false } = {}) {
  if (!list.length) return;
  const g = new THREE.InstancedBufferGeometry(), n = list.length;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const p = new Float32Array(n * 4), c = new Float32Array(n * 3);
  list.forEach((o, i) => { const q = new THREE.Color(o.color); const k = o.k ?? 0.5; p.set([o.x, o.y, o.z, o.r], i * 4); c.set([q.r * k, q.g * k, q.b * k], i * 3); });
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(p, 4));
  g.setAttribute('iCol', new THREE.InstancedBufferAttribute(c, 3));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uFar: { value: kit.settings.get('graphics.viewDistance') } },
    vertexShader: `attribute vec4 iPos; attribute vec3 iCol; varying vec2 q; varying vec3 vc; uniform float uFar;
void main() { q = position.xy;
${flat ? 'vec4 mv = viewMatrix * vec4(iPos.xyz + vec3(position.x, 0.0, -position.y) * iPos.w, 1.0);' : 'vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0); mv.xy += position.xy * iPos.w; mv.z += min(iPos.w * 0.6, 1.2);'}
  vc = iCol * (1.0 - smoothstep(uFar * 0.35, uFar, -mv.z))${flat ? '' : ' * smoothstep(iPos.w * 0.4, iPos.w * 2.6, -mv.z)'}; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 q; varying vec3 vc; void main() { float d = max(0.0, 1.0 - length(q)); if (d <= 0.0) discard; gl_FragColor = vec4(vc * (d * d * ${flat ? '1.0' : '0.75 + pow(d, 8.0) * 0.8'}), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    ...(flat ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } : {}),
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = flat ? 2 : 4;
  kit.scene.add(mesh); kit.meshes.push(mesh); kit.materials.set('__glow' + kit.materials.size, mat);
  return mesh;
}

/** Fumaça contínua (chaminé, fogueira, tambor em chamas). Só emite perto da câmera. */
export function smoke(kit, { x, y, z, rate = 5, size = 1.5, grow = 1.6, vy = 2.2, wind = [0.8, 0.3], life = 4, color = [0.55, 0.55, 0.57], a = 0.3, near = 260, fire = false }) {
  let acc = 0;
  kit.updaters.push((dt, cam) => {
    if (cam && cam.distanceToSquared(_v.set(x, y, z)) > near * near) return;
    acc += dt * rate;
    while (acc > 1) {
      acc--;
      const j = () => (Math.random() - 0.5) * size;
      kit.particles.emit({ x: x + j() * 0.5, y, z: z + j() * 0.5, vx: wind[0] + j() * 0.3, vy: vy * (0.8 + Math.random() * 0.4), vz: wind[1] + j() * 0.3, life: life * (0.7 + Math.random() * 0.6), size, grow, r: color[0], g: color[1], b: color[2], a, drag: 0.15 });
      if (fire) for (let i = 0; i < 2; i++) kit.particles.emit({ x: x + j() * 0.3, y: y - 0.1, z: z + j() * 0.3, vy: 1.3 + Math.random(), life: 0.35 + Math.random() * 0.3, size: size * 0.55, grow: -size * 0.6, r: 2.6, g: 1.0 + Math.random() * 0.5, b: 0.2, a: 0.8, drag: 0.4 });
    }
  });
}
