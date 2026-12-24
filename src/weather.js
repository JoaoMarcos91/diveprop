// Clima e horário: qualquer cenário aberto pode ser voado à noite, no pôr do sol, com chuva,
// neblina ou neve. Troca o céu e a luz, cobre o chão (neve/molhado) e desenha o que cai do céu.
import * as THREE from 'three';
import { tk } from './i18n.js';

export const WEATHERS = {
  normal: { icon: '⭐', label: tk('Original') },
  sunset: { icon: '🌇', label: tk('Pôr do sol'), sky: 'golden' },
  night:  { icon: '🌙', label: tk('Noite'), sky: 'night', hemi: 2.5, sun: 2.3, light: true, fog: 0.8, alias: { facadeA: 'nightA', facadeB: 'nightB', facadeC: 'nightC' } },
  rain:   { icon: '⛈️', label: tk('Chuva'), sky: 'overcast', hemi: 0.62, sun: 0.35, exposure: 0.5, fog: 0.62, cover: 'wet', fall: 'rain', wind: 2.5 },
  fog:    { icon: '🌫️', label: tk('Neblina'), sky: 'overcast', hemi: 0.95, sun: 0.25, haze: [4, 105], light: true },
  snow:   { icon: '❄️', label: tk('Neve'), sky: 'overcast', hemi: 0.92, sun: 0.7, fog: 0.55, cover: 'snow', fall: 'snow', wind: 1 },
};

export const allowsWeather = def => !def.indoor && !def.noWeather;
export const weatherOf = (def, id) => (allowsWeather(def) && WEATHERS[id] ? { id, ...WEATHERS[id] } : { id: 'normal', ...WEATHERS.normal });

const COVER = {
  snow: 'float k = smoothstep(0.30, 0.72, vUpN); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94) * (0.80 + 0.55 * min(lum, 0.6)), k * 0.94);',
  leaf: 'float k = smoothstep(-0.25, 0.55, vUpN); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.92), k * 0.9);',
  wet: 'diffuseColor.rgb *= mix(0.86, 0.60, smoothstep(0.3, 0.9, vUpN));',
};

/** Neve (ou chão molhado) por cima do material, onde a superfície olha para cima. */
export function coverMaterial(mat, kind) {
  if (!kind || mat.userData.cover) return mat;
  mat.userData.cover = kind;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat), had = Object.hasOwn(mat, 'customProgramCacheKey') ? key() : '';
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = 'varying float vUpN;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  vUpN = objectNormal.y;');
    sh.fragmentShader = 'varying float vUpN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  { ${COVER[kind]} }`);
  };
  mat.customProgramCacheKey = () => had + '|' + kind;
  return mat;
}

const VERT = /* glsl */`
attribute vec3 seed;
uniform vec3 cam, vel, rel; uniform float t, box, amount, len, wide, sway;
varying float vA; varying vec2 vP;
void main() {
  float k = fract(seed.x * 71.3 + seed.z * 13.7);
  vec3 p = seed * box + vel * t * (0.8 + 0.4 * k);
  p.xz += sway * vec2(sin(t * 1.3 + k * 40.0), cos(t * 1.1 + k * 57.0));
  p = mod(p - cam, box) - box * 0.5;
  vec4 c = viewMatrix * vec4(p + cam, 1.0);
  vec3 dir = (viewMatrix * vec4(rel, 0.0)).xyz * len;
  if (length(dir) < wide) dir = vec3(0.0, wide, 0.0);
  vec3 side = normalize(cross(normalize(dir), c.xyz)) * wide;
  c.xyz += dir * position.y + side * position.x;
  vP = position.xy * 2.0;
  float d = length(p);
  vA = smoothstep(box * 0.5, box * 0.3, d) * smoothstep(0.3, 1.2, d) * step(k, amount);
  gl_Position = projectionMatrix * c;
}`;
const FRAG = /* glsl */`
uniform vec4 color; varying float vA; varying vec2 vP;
void main() { float a = color.a * vA * (1.0 - smoothstep(0.35, 1.0, length(vP))); if (a < 0.01) discard; gl_FragColor = vec4(color.rgb, a); }`;

/** Chuva ou neve em volta da câmera: um desenho só, tudo calculado na placa de vídeo. */
export class Fall {
  constructor(kit, kind, { night = false } = {}) {
    const rain = kind === 'rain', q = kit.settings.get('graphics.vegetation'), n = Math.round((rain ? 3000 : 2300) * Math.min(1, 0.45 + q * 0.7));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(n * 3); for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 3));
    g.instanceCount = n;
    this.vel = rain ? new THREE.Vector3(2.4, -15, 1.2) : new THREE.Vector3(1.3, -1.9, 0.7);
    const c = night ? 0.35 : rain ? 0.72 : 0.95;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { cam: { value: new THREE.Vector3() }, vel: { value: this.vel }, rel: { value: new THREE.Vector3() }, t: { value: 0 }, box: { value: rain ? 26 : 22 }, amount: { value: 1 },
        len: { value: rain ? 0.028 : 0.012 }, wide: { value: rain ? 0.017 : 0.06 }, sway: { value: rain ? 0 : 0.5 }, color: { value: new THREE.Vector4(c, c * 1.03, c * 1.08, rain ? 0.55 : 0.9) } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.frustumCulled = false; mesh.renderOrder = 6;
    kit.scene.add(mesh); kit.meshes.push(mesh); kit.materials.set('__precip', this.mat);
    this.last = new THREE.Vector3(); this.cv = new THREE.Vector3(); this.cover = 1;
  }

  /** roofed = câmera debaixo de um teto: para de chover em volta dela. */
  update(dt, cam, roofed) {
    const u = this.mat.uniforms;
    u.t.value = (u.t.value + dt) % 1000;
    if (dt > 0) { const v = this.cv.copy(cam).sub(this.last).divideScalar(dt); if (v.length() > 80) v.set(0, 0, 0); u.rel.value.lerp(v.negate().add(this.vel), Math.min(1, dt * 12)); }
    this.last.copy(cam); u.cam.value.copy(cam);
    this.cover += ((roofed ? 0 : 1) - this.cover) * Math.min(1, dt * 5);
    u.amount.value = this.cover;
  }
}
