// Liga o voo à carreira: manobras → combos → XP, estrelas escondidas, medalhas e desafio do dia.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { t } from './i18n.js';
import { Tricks } from './tricks.js';
import { STAR_SPOTS } from './scenes/starSpots.js';
import { MEDAL_XP, STARS, daily, fmtNum, fmtTime, levelOf, medals, today } from './progress.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const MEDAL = ['', '🥉', '🥈', '🥇'];

function starGeometry() {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.27 : 0.62; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.05, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -0.06);
  // cor por face: frente clara, lados escuros (material sem luz, brilha também à noite)
  const n = g.attributes.normal, c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { const k = 0.62 + 0.38 * Math.abs(n.getZ(i)) + 0.12 * n.getY(i); c.set([1.5 * k, 1.08 * k, 0.16 * k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setIndex([...Array(n.count).keys()]); // Safari + Intel antiga: só geometria indexada é rápida
  return g;
}

export class Career {
  constructor(game) {
    this.game = game;
    this.settings = game.settings;
    this.tricks = new Tricks((o, d, max) => {
      const hit = game.world.castRay(new RAPIER.Ray(o, d), max, true, undefined, undefined, undefined, game.drone.body);
      return hit ? hit.timeOfImpact : Infinity;
    });
    this.tricks.onTrick = (kind, pts, text, grow) => { this.flight.tricks += grow ? 0 : 1; this.game.audio.beep(1500 + Math.min(10, this.tricks.chain.length) * 130, 0.045, 1); this.checkDaily('tricks', this.flight.tricks); };
    this.tricks.onBank = (pts, n) => this.onCombo(pts, n);
    this.tricks.onLose = pts => { this.game.osd.flash(t('COMBO PERDIDO ({n})', { n: fmtNum(pts) }), 1.8, '#ff8a5c'); };
    this.tricks.onDive = d => { const p = this.pilot, id = this.id; if (d > (p.dives[id] || 0)) this.save({ dives: { ...p.dives, [id]: Math.round(d * 10) / 10 } }); };
    this.newFlight();
  }

  get pilot() { return this.settings.data.game.pilot; }
  get id() { return this.game.sceneDef.id; }
  save(patch) { this.settings.set('game.pilot', { ...this.pilot, ...patch }, { silent: true }); }
  newFlight() { this.flight = { stars: new Set(), tricks: 0, t: 0, tour: null }; }

  // ---------------------------------------------------------------- cenário novo
  onScene() {
    const { kit, info, sceneDef: def } = this.game;
    this.tricks.reset(); this.newFlight(); this.prev = null;
    this.tiers = medals(this.settings, def).map(m => m.tier); this.medalT = 1;
    const spots = info.stars || STAR_SPOTS[def.id] || [];
    this.spots = spots.map(([x, y, z, g]) => this.freeSpot(new THREE.Vector3(x, g ? kit.heightAt(x, z) + y : y, z)));
    this.size = def.indoor ? 0.34 : 1;
    this.mesh = null;
    if (!this.spots.length) return;
    const n = this.spots.length;
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true }), g = starGeometry();
    this.mesh = new THREE.InstancedMesh(g, mat, n);
    const beam = new THREE.CylinderGeometry(0.16, 0.16, 1, 7, 1, true); beam.translate(0, 0.5, 0);
    const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float h; varying float n; void main() { h = position.y; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); n = smoothstep(5.0, 22.0, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float h; varying float n; void main() { gl_FragColor = vec4(vec3(1.0, 0.72, 0.18) * pow(1.0 - h, 1.6) * 0.34 * n, 1.0); }' });
    this.beams = new THREE.InstancedMesh(beam, bm, n);
    for (const m of [this.mesh, this.beams]) { m.frustumCulled = false; kit.scene.add(m); kit.meshes.push(m); }
    this.beams.renderOrder = 4;
    kit.materials.set('__star', mat); kit.materials.set('__starBeam', bm);
    this.pose(0);
  }

  /** Se algo do cenário caiu em cima da estrela (o sorteio muda com a qualidade gráfica), sobe até achar espaço. */
  freeSpot(p) {
    const ball = new RAPIER.Ball(0.55), rot = { x: 0, y: 0, z: 0, w: 1 };
    for (let k = 0; k < 14; k++) { if (!this.game.world.intersectionWithShape(p, rot, ball)) return p; p.y += 0.7; }
    return p;
  }

  pose(time) {
    if (!this.mesh) return;
    const got = new Set(this.pilot.stars[this.id] || []), k = this.size;
    this.spots.forEach((p, i) => {
      const off = this.flight.stars.has(i), old = got.has(i), s = off ? 0 : k * (old ? 0.72 : 1);
      _q.setFromEuler(_e.set(0, time * 1.6 + i, 0));
      this.mesh.setMatrixAt(i, _m.compose(_a.set(p.x, p.y + Math.sin(time * 1.8 + i) * 0.12 * k, p.z), _q, _s.setScalar(s)));
      const h = off || this.game.sceneDef.indoor ? 0 : old ? 0 : 26;
      this.beams.setMatrixAt(i, _m.compose(_a.set(p.x, p.y + 0.4, p.z), _q, _s.set(h ? 1 : 0, h, h ? 1 : 0)));
    });
    this.mesh.instanceMatrix.needsUpdate = this.beams.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- a cada quadro voando
  update(dt, drone, pos) {
    const g = this.settings.data.game;
    if (g.tricks !== false) this.tricks.update(dt, drone, pos);
    if (this.mesh) this.mesh.visible = this.beams.visible = g.starsOn !== false;
    if (this.mesh && g.starsOn !== false) this.collect(dt, pos);
    if ((this.medalT -= dt) <= 0) { this.medalT = 0.7; this.checkMedals(); }
  }

  collect(dt, pos) {
    const f = this.flight; f.t += dt;
    const r = this.size * 1.35, prev = this.prev || (this.prev = pos.clone());
    if (prev.distanceTo(pos) < 12) this.spots.forEach((p, i) => {
      if (f.stars.has(i)) return;
      // trecho voado neste quadro, para não atravessar a estrela em alta velocidade
      _a.copy(pos).sub(prev); const L = _a.lengthSq(), k = L > 0 ? THREE.MathUtils.clamp(_b.copy(p).sub(prev).dot(_a) / L, 0, 1) : 0;
      if (_b.copy(prev).addScaledVector(_a, k).distanceTo(p) > r) return;
      this.take(i, p);
    });
    prev.copy(pos);
    this.pose(this.game.time);
  }

  take(i, p) {
    const f = this.flight, game = this.game, all = this.pilot.stars[this.id] || [], fresh = !all.includes(i);
    if (!f.stars.size) f.t0 = f.t;
    f.stars.add(i);
    if (fresh) { this.save({ stars: { ...this.pilot.stars, [this.id]: [...all, i] } }); this.addXP(60); }
    const n = fresh ? all.length + 1 : f.stars.size;
    game.osd.flash(fresh ? t('ESTRELA {n}/{max}  +60 XP', { n, max: STARS }) : t('Estrela {n}/{max} neste voo', { n, max: STARS }), 1.4, '#ffd84a');
    game.audio.chime(fresh);
    game.haptics.tick('gate');
    for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, b = Math.random() * 2 - 1; game.kit.particles.emit({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * 4 * this.size, vy: b * 4 * this.size, vz: Math.sin(a) * 4 * this.size, life: 0.5 + Math.random() * 0.4, size: 0.24 * this.size, grow: -0.2 * this.size, r: 1.8, g: 1.3, b: 0.3, a: 0.95, drag: 2.2 }); }
    this.checkDaily('stars', f.stars.size);
    if (f.stars.size === this.spots.length && this.spots.length === STARS) {
      const time = f.t - f.t0, best = this.pilot.tours[this.id];
      if (!best || time < best) this.save({ tours: { ...this.pilot.tours, [this.id]: time } });
      game.osd.flash(!best || time < best ? t('AS 10 ESTRELAS EM {t} · RECORDE!', { t: fmtTime(time) }) : t('AS 10 ESTRELAS EM {t}', { t: fmtTime(time) }), 4, '#7dff7a');
      this.addXP(150);
    }
  }

  onCombo(pts, n) {
    const p = this.pilot, id = this.id, best = p.combos[id] || 0, rec = pts > best && pts >= 300;
    if (pts > best) this.save({ combos: { ...p.combos, [id]: pts } });
    if (pts >= 200) this.game.osd.flash(rec ? t('COMBO {p} · RECORDE!', { p: fmtNum(pts) }) : t('COMBO {p}', { p: fmtNum(pts) }), 2, rec ? '#7dff7a' : '#ffe27a');
    this.addXP(Math.round(Math.min(900, pts / 25)));
    this.checkDaily('combo', pts);
  }

  addXP(n) {
    if (!n) return;
    const before = levelOf(this.pilot.xp || 0).n;
    this.save({ xp: (this.pilot.xp || 0) + n });
    const now = levelOf(this.pilot.xp);
    if (now.n > before) { this.game.osd.flash(t('NÍVEL {n} · {title}', { n: now.n, title: t(now.title) }), 3.5, '#8fd0ff'); this.game.audio.chime(true, 1.5); this.game.haptics.tick('lap'); }
  }

  checkMedals() {
    const list = medals(this.settings, this.game.sceneDef);
    list.forEach((m, i) => {
      if (m.tier <= this.tiers[i]) return;
      let xp = 0; for (let k = this.tiers[i] + 1; k <= m.tier; k++) xp += MEDAL_XP[k];
      this.tiers[i] = m.tier;
      this.game.osd.flash(`${MEDAL[m.tier]} ${t('MEDALHA · {what}  +{xp} XP', { what: t(m.label), xp })}`, 3.5, ['', '#e0a070', '#dfe6ee', '#ffd84a'][m.tier]);
      this.game.audio.chime(true, 1.25);
      this.addXP(xp);
    });
    this.checkDaily('chase', this.game.chaseScore || 0);
  }

  // ---------------------------------------------------------------- desafio do dia
  get dailyActive() { return this.game.daily && this.game.daily.def.id === this.id ? this.game.daily : null; }
  dailyDone(date = today()) { return this.pilot.daily?.date === date; }
  checkDaily(kind, value) {
    const d = this.dailyActive;
    if (!d || d.kind !== kind || value < d.goal || this.dailyDone(d.date)) return;
    const y = new Date(d.date + 'T12:00'); y.setDate(y.getDate() - 1);
    const last = this.pilot.daily, seq = last && last.date === `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}` ? (last.streak || 1) + 1 : 1;
    this.save({ daily: { date: d.date, streak: seq } });
    this.game.osd.flash(t('DESAFIO DO DIA CUMPRIDO!  +{xp} XP', { xp: d.xp }), 4.5, '#7dff7a');
    this.game.audio.chime(true, 1.5);
    this.addXP(d.xp);
  }

  onRespawn() { this.tricks.bank(); this.tricks.resetMotion(); this.prev = null; }
  /** Voo novo de verdade (reset): as estrelas voltam, para tentar um tempo melhor. */
  onReset() { this.onRespawn(); this.newFlight(); }

  /** O que o OSD mostra: manobra mais recente, combo aberto e estrelas. */
  hud() {
    const T = this.tricks, on = this.settings.data.game.tricks !== false, fresh = T.last && performance.now() - T.last.at < 1600;
    return {
      name: on && (T.chain.length || fresh) ? `${T.last?.text || ''}  +${T.last?.pts || 0}` : '',
      sum: on && T.chain.length ? `${fmtNum(T.sum)}  ×${T.mult}` : '',
      k: T.chain.length ? Math.max(0, T.hold / 3.2) : 0,
      stars: this.mesh && this.settings.data.game.starsOn !== false ? `★ ${this.flight.stars.size}/${this.spots.length}` : '',
    };
  }
}
