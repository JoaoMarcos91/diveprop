// Perseguição: siga o carro (ou trem…) de perto e com ele na câmera para somar pontos. Quanto
// mais perto, mais vale; perdeu o alvo por 2 s, a sequência acaba. Recorde salvo por cenário.
import * as THREE from 'three';
import { t, tk } from './i18n.js';

const _v = new THREE.Vector3(), _f = new THREE.Vector3();

export function chase(settings, { key, targets, name = tk('CARRO'), near = 5, mid = 10, far = 20, lift = 0.6 }) {
  const nav = new THREE.Vector3();
  const st = { score: 0, time: 0, lost: 0, on: false, best: settings.get('game.bestChase')?.[key] || 0 };
  const finish = game => {
    const pts = Math.round(st.score);
    if (st.on && pts >= 100) {
      if (pts > st.best) {
        st.best = pts;
        settings.set('game.bestChase', { ...(settings.get('game.bestChase') || {}), [key]: pts }, { silent: true });
        game?.osd.flash(t('RECORDE DE PERSEGUIÇÃO: {p} pts', { p: pts }), 3, '#7dff7a');
        game?.haptics?.tick('lap');
      } else game?.osd.flash(t('Perseguição: {p} pts em {s} s', { p: pts, s: Math.round(st.time) }), 2.5, '#ffe27a');
    }
    st.score = 0; st.time = 0; st.on = false; st.lost = 0;
  };
  return {
    update(dt, drone, pos, game) {
      let best = null, bd = Infinity;
      for (const tg of targets) { const d = tg.distanceTo(pos); if (d < bd) { bd = d; best = tg; } }
      nav.copy(best); nav.y += lift;
      game.nav = nav;
      _v.copy(nav).sub(game.camera.position).normalize();
      const seen = _v.dot(_f.set(0, 0, -1).applyQuaternion(game.camera.quaternion)) > 0.45;
      const mult = bd < near ? 4 : bd < mid ? 2 : bd < far ? 1 : 0;
      if (mult && seen && drone.armed && !drone.crashed) {
        if (!st.on) { st.on = true; game.osd.flash(t('PERSEGUIÇÃO!'), 1.2, '#7dff7a'); game.audio.beep(1900, 0.05, 2); }
        st.lost = 0; st.time += dt; st.score += dt * 10 * mult * Math.min(2, 0.5 + drone.speed() / 12);
      } else if (st.on) {
        st.lost += dt;
        if (st.lost > 2 || drone.crashed) finish(game);
      }
      game.chaseScore = st.score;
      const rec = st.best ? t('  · RECORDE {p}', { p: st.best }) : '';
      return st.on ? t('PERSEGUIÇÃO {p}  ×{m} · {d} m', { p: Math.round(st.score), m: mult, d: Math.round(bd) }) + rec
        : t('SIGA: {name} · {d} m', { name: t(name), d: Math.round(bd) }) + rec;
    },
    onRespawn() { finish(null); },
  };
}
