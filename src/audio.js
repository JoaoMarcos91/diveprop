// Som sintetizado (WebAudio): zumbido dos motores ligado ao rpm, vento e efeitos.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _r = new THREE.Vector3();

export class GameAudio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
  }

  /** Precisa ser chamado num gesto do usuário (clique/botão) por causa das regras do navegador. */
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // motores: 2 serras levemente desafinadas + harmônico quadrado, passando por um passa-baixa
    this.motorGain = ctx.createGain();
    this.motorGain.gain.value = 0;
    this.motorFilter = ctx.createBiquadFilter();
    this.motorFilter.type = 'lowpass';
    this.motorFilter.Q.value = 2;
    this.motorFilter.connect(this.motorGain);
    this.motorGain.connect(this.master);
    this.oscs = [];
    for (const [type, mul, gain] of [['sawtooth', 1, 0.5], ['sawtooth', 1.013, 0.4], ['square', 0.5, 0.15], ['triangle', 2, 0.25]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 100;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g).connect(this.motorFilter);
      o.start();
      this.oscs.push({ o, mul });
    }
    // ruído (hélices + vento)
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const mkNoise = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      return { f, g };
    };
    this.prop = mkNoise('bandpass', 900, 0.8);
    this.wind = mkNoise('lowpass', 400, 0.5);
    this.noiseBuf = buf;
    if (this.wanted?.length) this.setSources(this.wanted);
  }

  /**
   * Sons do cenário, com distância e lado: motor de carro, trem, cachoeira, fogo…
   * Cada fonte: { pos: Vector3, kind: 'engine' | 'noise', level 0..1, pitch 0..1, slip 0..1, range (m), freq }.
   * O cenário muda level/pitch/slip a cada quadro; aqui só se lê.
   */
  setSources(list) {
    this.wanted = list;
    for (const n of this.nodes || []) { n.stop.forEach(o => o.stop()); n.out.disconnect(); }
    this.nodes = [];
    if (!this.ctx) return;
    const ctx = this.ctx;
    const noise = (type, freq, q, out) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = this.noiseBuf; src.loop = true;
      f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
      src.connect(f).connect(g).connect(out);
      src.start(0, Math.random() * 2);
      return { src, f, g };
    };
    for (const s of list) {
      const out = ctx.createGain(), pan = ctx.createStereoPanner?.();
      out.gain.value = 0;
      if (pan) out.connect(pan).connect(this.master); else out.connect(this.master);
      const n = { s, out, pan, stop: [] };
      if (s.kind === 'engine') {
        n.f = ctx.createBiquadFilter(); n.f.type = 'lowpass'; n.f.Q.value = 1.2; n.f.connect(out);
        n.osc = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 1.51, 0.18]].map(([type, mul, v]) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type; g.gain.value = v; o.connect(g).connect(n.f); o.start(); n.stop.push(o);
          return { o, mul };
        });
        n.tire = noise('bandpass', 1250, 5, out); n.stop.push(n.tire.src);
      } else { n.noise = noise('lowpass', s.freq || 700, 0.4, out); n.noise.g.gain.value = 1; n.stop.push(n.noise.src); }
      this.nodes.push(n);
    }
  }

  updateSources(camera, t) {
    const on = this.settings.data.audio.scene !== false;
    for (const n of this.nodes || []) {
      const s = n.s;
      _v.copy(s.pos).sub(camera.position);
      const d = _v.length(), ref = (s.range || 60) / 6;
      const vol = on && d < (s.range || 60) * 3 ? (s.level ?? 1) * ref / (ref + d) * Math.max(0, 1 - d / ((s.range || 60) * 3)) : 0;
      n.out.gain.setTargetAtTime(vol, t, 0.08);
      if (vol === 0) continue;
      if (n.pan) { _r.set(1, 0, 0).applyQuaternion(camera.quaternion); n.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, _v.dot(_r) / Math.max(d, 1))), t, 0.08); }
      if (n.osc) {
        // efeito Doppler pela velocidade de aproximação
        const appr = n.d != null ? Math.max(-60, Math.min(60, (n.d - d) / Math.max(0.005, t - n.t))) : 0;
        const f = (38 + (s.pitch ?? 0.3) * 190) * (1 + appr / 343);
        for (const { o, mul } of n.osc) o.frequency.setTargetAtTime(f * mul, t, 0.04);
        n.f.frequency.setTargetAtTime(260 + (s.pitch ?? 0.3) * 1500, t, 0.05);
        n.tire.g.gain.setTargetAtTime((s.slip || 0) * 1.6, t, 0.06);
        n.d = d; n.t = t;
      }
    }
  }

  update(drone, paused, camera) {
    if (!this.ctx) return;
    const a = this.settings.data.audio;
    const t = this.ctx.currentTime;
    const vol = paused ? 0 : a.volume;
    this.master.gain.setTargetAtTime(vol, t, 0.05);
    if (!drone) return;
    const s = drone.avgMotor();
    const spread = Math.max(...drone.motor) - Math.min(...drone.motor);
    const blades = 3;
    const rpmHz = (s * 32000 / 60) * blades * (drone.p.armLength > 0.14 ? 0.7 : drone.p.armLength < 0.05 ? 2.2 : 1);
    const f0 = 40 + rpmHz;
    for (const { o, mul } of this.oscs) o.frequency.setTargetAtTime(f0 * mul * (1 + spread * 0.08), t, 0.02);
    this.motorFilter.frequency.setTargetAtTime(400 + s * 5000, t, 0.03);
    const on = a.motor && s > 0.01;
    this.motorGain.gain.setTargetAtTime(on ? 0.05 + 0.22 * Math.min(1, s * 1.6) : 0, t, 0.03);
    this.prop.f.frequency.setTargetAtTime(500 + s * 2500, t, 0.05);
    this.prop.g.gain.setTargetAtTime(on ? 0.05 * s + 0.15 * drone.propwashLevel : 0, t, 0.05);
    const v = drone.speed();
    this.wind.f.frequency.setTargetAtTime(200 + v * 25, t, 0.1);
    this.wind.g.gain.setTargetAtTime(a.wind ? Math.min(0.35, v * v * 0.00035) : 0, t, 0.1);
    if (camera && !paused) this.updateSources(camera, t);
  }

  beep(freq = 1800, dur = 0.08, count = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t + i * dur * 1.6);
      g.gain.linearRampToValueAtTime(0.08, t + i * dur * 1.6 + 0.005);
      g.gain.linearRampToValueAtTime(0, t + i * dur * 1.6 + dur);
      o.connect(g).connect(this.master);
      o.start(t + i * dur * 1.6);
      o.stop(t + i * dur * 1.6 + dur + 0.02);
    }
  }

  /** Notinhas de recompensa (estrela, medalha, nível). */
  chime(big = true, up = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    (big ? [880, 1108.7, 1318.5, 1760] : [880, 1318.5]).forEach((f, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), at = t + i * 0.07;
      o.type = 'triangle'; o.frequency.value = f * up;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.16, at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      o.connect(g).connect(this.master); o.start(at); o.stop(at + 0.45);
    });
  }

  /** Queda na água: chiado grave que abre e some. */
  splash(k = 1) { this.crash(8 + k * 6, 700, 0.8); }

  crash(intensity = 1, freq = 1200, dur = 0.35) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.6, 0.15 + intensity * 0.03), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }
}
