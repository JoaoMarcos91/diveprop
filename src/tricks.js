// Manobras: reconhece rolls, flips, power loops, split-S, dives, rasantes e vãos apertados pelo
// movimento do drone (nada é marcado no cenário) e junta tudo em combos. Encadear manobras aumenta
// o multiplicador; 3 s sem nada guarda os pontos; bater perde tudo.
import * as THREE from 'three';
import { t, tk } from './i18n.js';

const TAU = Math.PI * 2, HOLD = 3.2;
const _q = new THREE.Quaternion(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

const NAMES = {
  roll: tk('ROLL'), flip: tk('FLIP'), spin: tk('GIRO 360'), loop: tk('POWER LOOP'), split: tk('SPLIT-S'), dive: tk('DIVE'),
  low: tk('RASANTE'), wall: tk('RASPANDO'), gap: tk('VÃO'), window: tk('JANELA'), tunnel: tk('TÚNEL'), inverted: tk('INVERTIDO'),
};

export class Tricks {
  constructor(cast) {
    this.cast = cast; // (origem, direção, alcance) → distância ou Infinity
    this.reset();
  }

  reset() {
    this.chain = []; this.sum = 0; this.hold = 0;
    this.rot = { x: this.axis(), y: this.axis(), z: this.axis() };
    this.half = null;            // meio roll recente (início de um split-S)
    this.dive = null; this.low = 0; this.wall = 0; this.inv = 0; this.tunnel = 0;
    this.open = 1; this.gapCool = 0; this.ray = 0; this.count = 0;
    this.last = null; this.total = 0; this.bestDive = 0;
  }

  axis() { return { a: 0, n: 0, still: 0, y0: 0, lo: 0, hi: 0, t: 0 }; }

  /** Pontos do combo aberto e multiplicador. */
  get mult() { return Math.min(12, this.chain.length); }
  get pending() { return Math.round(this.sum * Math.max(1, this.mult)); }

  add(kind, pts, extra = '') {
    // repetir a mesma manobra no combo vale cada vez menos
    const same = this.chain.filter(k => k === kind).length;
    const p = Math.round(pts / (1 + same * 0.45));
    this.chain.push(kind);
    this.sum += p; this.hold = HOLD; this.count++;
    this.last = { text: t(NAMES[kind]) + extra, pts: p, at: performance.now() };
    this.onTrick?.(kind, p, this.last.text);
  }

  /** A manobra já contada ficou melhor (roll → roll duplo, rasante mais longo): soma sem esticar o multiplicador. */
  grow(kind, pts, extra) {
    this.sum += pts; this.hold = HOLD;
    this.last = { text: t(NAMES[kind]) + extra, pts, at: performance.now() };
    this.onTrick?.(kind, pts, this.last.text, true);
  }

  bank() {
    if (!this.chain.length) return;
    const pts = this.pending, n = this.chain.length;
    this.total += pts;
    this.chain = []; this.sum = 0; this.hold = 0;
    this.onBank?.(pts, n);
  }

  lose() {
    const pts = this.pending;
    this.chain = []; this.sum = 0; this.hold = 0; this.dive = null;
    if (pts >= 200) this.onLose?.(pts);
  }

  update(dt, drone, pos) {
    if (!drone.armed || drone.crashed) { if (this.chain.length) drone.crashed ? this.lose() : this.bank(); this.resetMotion(); return; }
    const b = drone.body, av = b.angvel(), lv = b.linvel(), q = b.rotation();
    _q.set(q.x, q.y, q.z, q.w);
    _w.set(av.x, av.y, av.z).applyQuaternion(_r0.copy(_q).invert());
    _v.set(lv.x, lv.y, lv.z);
    const speed = _v.length(), up = _u.copy(Y).applyQuaternion(_q).y, air = drone.groundDist > 0.5;
    let busy = false; // manobra em andamento segura o combo aberto

    // ---- rotações completas
    for (const k of ['x', 'z', 'y']) {
      const A = this.rot[k], w = _w[k];
      if (Math.abs(w) > 2.4 && (A.a === 0 || Math.sign(w) === Math.sign(A.a)) && air) {
        if (A.a === 0) { A.y0 = A.lo = A.hi = pos.y; A.t = 0; }
        A.a += w * dt; A.t += dt; A.still = 0;
        A.lo = Math.min(A.lo, pos.y); A.hi = Math.max(A.hi, pos.y);
        if (Math.abs(A.a) > 2) busy = true;
        if (Math.abs(A.a) > TAU * (A.n + 1) - 0.5) { A.n++; this.turn(k, A, speed); }
      } else if (A.a !== 0 && (A.still += dt) > 0.12) {
        const a = Math.abs(A.a);
        if (k === 'z' && A.n === 0 && a > 2.3 && a < 4) this.half = { y: pos.y, t: 1.8 };
        A.a = 0; A.n = 0; A.still = 0;
      }
    }
    if (this.half) {
      const X = this.rot.x;
      if ((this.half.t -= dt) <= 0) this.half = null;
      else if (X.a > 2.2 && X.n === 0 && this.half.y - pos.y > 2.5 && up > 0.2) { this.half = null; X.a = 0.001; this.add('split', 260); }
    }

    // ---- dive
    if (lv.y < -8) { this.dive ??= { top: pos.y + 2 }; busy = true; }
    else if (this.dive && lv.y > -3) {
      const depth = this.dive.top - pos.y;
      this.dive = null;
      if (depth > 12) {
        const low = drone.groundDist < 3 ? 1.5 : 1;
        this.bestDive = Math.max(this.bestDive, depth);
        this.add('dive', depth * 7 * low, ` ${Math.round(depth)} m`);
        this.onDive?.(depth);
      }
    }

    // ---- perto das coisas (raios para os lados, para cima e para baixo do rumo do voo)
    this.gapCool -= dt; this.ray -= dt;
    if (this.ray <= 0 && speed > 4) {
      this.ray = 0.035;
      _f.copy(_v).normalize();
      _r.crossVectors(_f, Math.abs(_f.y) > 0.9 ? _r.set(1, 0, 0) : Y).normalize();
      _u.crossVectors(_r, _f);
      const d = s => this.cast(pos, s, 5), L = d(_r), R = d(_r.negate()), U = d(_u), D = d(_u.negate());
      const wide = L + R, tall = U + D, sides = wide < 4.6, vert = tall < 4, tube = L < 5 && R < 5 && U < 5 && D < 5; // cercado por todos os lados: chaminé, cano, corredor
      this.near = Math.min(L, R, U, D);
      this.side = Math.min(L, R);
      this.tight = sides || vert || tube;
      if (this.tight) {
        if (this.open > 0.35 && this.gapCool <= 0 && speed > 5) {
          this.gapCool = 1.1;
          const w = Math.min(wide, tall);
          if (!sides && !vert) this.tunnel = 0.5; // entrou num túnel largo: pontua pelo tempo lá dentro
          else if (sides && vert) this.add('window', 260 + (4.5 - Math.min(4.5, w)) * 90); else this.add('gap', 130 + (4.6 - Math.min(4.6, w)) * 70);
          if (sides || vert) this.tunnel = 0;
        }
        this.open = 0;
      }
    } else if (speed <= 4) this.tight = false;
    if (!this.tight) { this.open += dt; this.tunnel = 0; }
    else { busy = true; if ((this.tunnel += dt) > 1.3) { this.tunnel -= 1; this.add('tunnel', 110); } }

    // ---- voando baixo, raspando a parede, de cabeça para baixo
    if (drone.groundDist < 1.1 && speed > 9 && Math.abs(lv.y) < 3 && up > 0.2) {
      busy = true;
      if ((this.low += dt) > 1.2) {
        const kmh = ` ${Math.round(speed * 3.6)} km/h`;
        if (this.lowOn) this.grow('low', 60, kmh); else this.add('low', 110, kmh);
        this.lowOn = true; this.low = 0.2;
      }
    } else { this.low = 0; this.lowOn = false; }
    if (!this.tight && (this.side ?? 9) < 1.2 && speed > 8 && drone.groundDist > 1.5) { busy = true; if ((this.wall += dt) > 0.7) { this.wall = -1.5; this.add('wall', 150); } }
    else this.wall = Math.min(0, this.wall + dt);
    if (up < -0.55 && speed > 3) { busy = true; if ((this.inv += dt) > 0.9) { this.inv = -2; this.add('inverted', 140); } }
    else this.inv = Math.min(0, this.inv + dt);

    if (this.chain.length && (this.hold -= busy ? dt * 0.25 : dt) <= 0) this.bank();
  }

  turn(k, A, speed) {
    const n = A.n, x = n > 1 ? ` ×${n}` : '';
    if (k === 'y') { if (speed < 3) return; return n > 1 ? this.grow('spin', 60 * n, x) : this.add('spin', 90); }
    if (k === 'x' && n === 1 && A.t > 0.75 && A.hi - A.lo > 4) return this.add('loop', 300 + Math.min(300, (A.hi - A.lo) * 14));
    const kind = k === 'x' ? 'flip' : 'roll';
    if (n > 1) this.grow(kind, 90 * n, x); else this.add(kind, 120);
  }

  resetMotion() {
    for (const A of Object.values(this.rot)) { A.a = 0; A.n = 0; A.still = 0; }
    this.half = this.dive = null; this.low = this.wall = this.inv = this.tunnel = 0; this.tight = false; this.open = 1;
  }
}
const _r0 = new THREE.Quaternion();
