// Partículas: fumaça, poeira, respingos, faíscas. Um único desenho instanciado (quadrados que
// sempre olham para a câmera), simulado na CPU — barato até em vídeo integrado antigo.
import * as THREE from 'three';

const VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSize;
varying vec2 vUv; varying vec4 vCol;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  float c = cos(iSize.y), s = sin(iSize.y);
  vec4 mvPosition = viewMatrix * vec4(iPos, 1.0);
  // some perto da câmera: atravessar a fumaça não vira uma parede branca
  vCol = vec4(iCol.rgb, iCol.a * smoothstep(0.15, 1.8, -mvPosition.z));
  mvPosition.xy += mat2(c, s, -s, c) * position.xy * iSize.x;
  gl_Position = projectionMatrix * mvPosition;
  // profundidade um pouco à frente: a fumaça não é cortada em linha reta onde encosta no chão
  vec4 nearer = projectionMatrix * vec4(mvPosition.xy, min(mvPosition.z + iSize.x * 0.8, -0.05), 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform sampler2D map; uniform vec3 light;
varying vec2 vUv; varying vec4 vCol;
#include <common>
#include <fog_pars_fragment>
void main() {
  float a = texture2D(map, vUv).a * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * light, a);
  #include <fog_fragment>
}`;

/** Bolha macia e irregular (canal alfa). */
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, d = (i / 16) * 13, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, r = 11 + (i % 4) * 2.5;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.32)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

export class Particles {
  constructor(scene, { max = 420, light = new THREE.Color(1, 1, 1) } = {}) {
    this.max = max;
    this.n = 0; // vivas, sempre nas primeiras posições
    this.p = Array.from({ length: max }, () => ({}));
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aPos = attr('iPos', 3); this.aCol = attr('iCol', 4); this.aSize = attr('iSize', 2);
    geo.instanceCount = 0;
    this.map = puffTexture();
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, light: { value: light } }]),
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
    });
    this.mat.uniforms.map.value = this.map;
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5; // depois da água e do cenário transparente
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** o: { x,y,z, vx,vy,vz, life, size, grow, r,g,b, a, drag, g (gravidade) } */
  emit(o) {
    // cheio: troca a partícula mais perto do fim por esta (não deixa buraco na fumaça nova)
    let i = this.n;
    if (i >= this.max) { i = Math.floor(Math.random() * this.max); } else this.n++;
    const p = this.p[i];
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.life = p.max = o.life || 1;
    p.size = o.size || 0.5; p.grow = o.grow || 0;
    p.r = o.r ?? 1; p.g = o.g ?? 1; p.b = o.b ?? 1; p.a = o.a ?? 0.5;
    p.drag = o.drag ?? 1; p.gr = o.gr || 0;
    p.rot = Math.random() * 6.28; p.spin = (Math.random() - 0.5) * 1.2;
  }

  /** Respingo de água. */
  splash(x, y, z, s = 1) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28, v = (0.8 + Math.random() * 2.2) * s;
      this.emit({ x, y: y + 0.05, z, vx: Math.cos(a) * v, vy: (2 + Math.random() * 3.5) * s, vz: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, size: 0.1 * s + 0.05, r: 0.9, g: 0.96, b: 1, a: 0.85, drag: 0.4, gr: 9.8 });
    }
    for (let i = 0; i < 7; i++) this.emit({ x: x + (Math.random() - 0.5) * s, y: y + 0.2, z: z + (Math.random() - 0.5) * s, vy: 0.7 * s, life: 0.9, size: 0.7 * s, grow: 1.6 * s, r: 0.92, g: 0.96, b: 1, a: 0.35, drag: 1.5 });
  }

  update(dt) {
    const { p, aPos, aCol, aSize } = this;
    for (let i = 0; i < this.n; i++) {
      const q = p[i];
      if ((q.life -= dt) <= 0) { p[i] = p[--this.n]; p[this.n] = q; i--; continue; }
      const k = Math.exp(-q.drag * dt);
      q.vx *= k; q.vz *= k; q.vy = q.vy * k - q.gr * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.size += q.grow * dt; q.rot += q.spin * dt;
      const t = q.life / q.max; // 1 → 0
      const fade = Math.min(1, (1 - t) * 8) * Math.min(1, t * 1.6);
      aPos.array.set([q.x, q.y, q.z], i * 3);
      aCol.array.set([q.r, q.g, q.b, q.a * fade], i * 4);
      aSize.array[i * 2] = q.size; aSize.array[i * 2 + 1] = q.rot;
    }
    this.mesh.visible = this.n > 0;
    this.geo.instanceCount = this.n;
    if (this.n) for (const [a, k] of [[aPos, 3], [aCol, 4], [aSize, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }
  }

  dispose() { this.geo.dispose(); this.map.dispose(); this.mat.dispose(); }
}
