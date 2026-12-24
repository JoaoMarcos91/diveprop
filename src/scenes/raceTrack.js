// Pista de corrida reaproveitável: portões com colisão, anel verde no próximo portão,
// cronômetro de volta e melhor volta salva (por cenário).
import * as THREE from 'three';
import { t } from '../i18n.js';
import { V } from './common.js';
import { Path, spawnModel } from '../movers.js';
import { rivalModel } from '../vehicles.js';

/**
 * gates: [{ x, z, base, w, h, mat, decorative?, noSupport? }] — base = altura do portão acima do chão
 * seq: ordem dos portões na volta (índices em gates); o primeiro é largada/chegada
 * key: nome usado para salvar a melhor volta
 */
export function buildRaceTrack(kit, settings, { gates: defs, seq, key, groundAt, pad = 0.22, supportMat = 'steel', deck = 'wood', rival = null }) {
  const gates = defs.map((d, i) => ({ ...d, i, y: groundAt(d.x, d.z) + (d.base || 0) }));
  // cada portão "olha" na direção da corrida (do anterior para o próximo)
  for (let k = 0; k < seq.length; k++) {
    const g = gates[seq[k]], prev = gates[seq[(k - 1 + seq.length) % seq.length]], next = gates[seq[(k + 1) % seq.length]];
    const dir = V(next.x - prev.x, 0, next.z - prev.z).normalize();
    g.yaw = Math.atan2(-dir.x, -dir.z);
  }
  for (const g of gates) if (g.yaw == null) g.yaw = g.yawFrom != null ? gates[g.yawFrom].yaw : 0;

  for (const g of gates) {
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), g.yaw);
    const place = (lx, ly, sx, sy, sz, mat, collide = true) => {
      const p = V(lx, ly, 0).applyQuaternion(q);
      kit.box(mat, g.x + p.x, g.y + p.y, g.z + p.z, sx, sy, sz, { ry: g.yaw, collide });
    };
    const ow = g.w + pad * 2;
    place(-(g.w / 2 + pad / 2), g.h / 2, pad, g.h + pad * 2, pad, g.mat);
    place(g.w / 2 + pad / 2, g.h / 2, pad, g.h + pad * 2, pad, g.mat);
    place(0, g.h + pad / 2, ow, pad, pad, g.mat);
    if (!g.base) place(0, -pad / 2 + 0.02, ow, pad * 0.5, pad, g.mat);
    else if (!g.noSupport) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const p = V(sx * (ow / 2), 0, sz * Math.min(0.8, g.w * 0.35)).applyQuaternion(q);
        const gy = groundAt(g.x + p.x, g.z + p.z);
        kit.beam(supportMat, V(g.x + p.x, gy, g.z + p.z), V(g.x + p.x, g.y, g.z + p.z), Math.max(0.015, pad * 0.22), { seg: 6 });
      }
      place(0, -0.05, ow + 0.4 * (g.w / 2.2), 0.1 * (g.w / 2.2), 2 * (g.w / 2.2), deck);
    }
  }

  // ---------------------------------------------------------------- anel do próximo portão
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x5bff6a, transparent: true, opacity: 0.85, depthWrite: false });
  const ring = new THREE.Group();
  kit.scene.add(ring);
  let ringFor = -1;
  const setRing = g => {
    if (ringFor === g.i) return;
    ringFor = g.i;
    ring.children.forEach(b => b.geometry.dispose());
    ring.clear();
    const m = Math.max(0.15, g.w * 0.16);
    const w = g.w + m * 2, h = g.h + m * 2, t = Math.max(0.025, g.w * 0.03);
    const bar = (sx, sy, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, t), ringMat); b.position.set(x, y, 0); ring.add(b); };
    bar(w, t, 0, h - m);
    bar(w, t, 0, -m);
    bar(t, h, -w / 2, h / 2 - m);
    bar(t, h, w / 2, h / 2 - m);
    ring.position.set(g.x, g.y, g.z);
    ring.rotation.set(0, g.yaw, 0);
  };

  // ---------------------------------------------------------------- cronômetro
  const state = { next: 0, lap: 0, lapStart: 0, running: false, best: settings.get('game.bestLaps')?.[key] ?? null, prev: null, time: 0 };

  // ---------------------------------------------------------------- drone rival
  // Voa a pista no ritmo da sua melhor volta (ou no tempo `rival.par`): larga junto quando você
  // cruza a linha. Não tem colisão, para não derrubar ninguém no portão.
  let ghost = null;
  if (rival) {
    const pts = [], dir = V(0, 0, 0);
    for (const i of seq) {
      const g = gates[i], c = V(g.x, g.y + g.h * 0.5, g.z);
      dir.set(-Math.sin(g.yaw), 0, -Math.cos(g.yaw)).multiplyScalar(g.w * 1.1);
      pts.push(c.clone().sub(dir), c.clone().add(dir));
    }
    const path = new Path(pts, { step: 0.5 }), obj = spawnModel(kit, rivalModel());
    obj.scale.setScalar(rival.scale || 2.4);
    ghost = { s: 0, path, off: path.length - pts[0].distanceTo(pts[1]) / 2 };
    const p = V(0, 0, 0), d = V(0, 0, 0);
    let bank = 0;
    kit.movers.add({ obj, update(dt) {
      const v = path.length / (state.best || rival.par);
      ghost.s = path.wrap(ghost.s + v * dt);
      path.at(ghost.s, p, d);
      bank += (Math.max(-1.1, Math.min(1.1, path.curv(ghost.s) * v * v / 9.8)) - bank) * (1 - Math.exp(-dt * 7));
      obj.position.copy(p);
      obj.rotation.set(-bank, Math.atan2(-d.z, d.x), -0.35 + d.y * 0.4, 'YZX');
    } });
  }

  const local = new THREE.Vector3(), lp = new THREE.Vector3(), inv = new THREE.Quaternion(), gp = new THREE.Vector3();
  const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
  const navAt = new THREE.Vector3();
  setRing(gates[seq[0]]);

  const update = (dt, drone, pos, game) => {
    state.time += dt;
    if (state.prev) {
      const g = gates[seq[state.next]];
      gp.set(g.x, g.y, g.z);
      inv.setFromAxisAngle(V(0, 1, 0), -g.yaw);
      lp.copy(state.prev).sub(gp).applyQuaternion(inv);
      local.copy(pos).sub(gp).applyQuaternion(inv);
      if (lp.z > 0 && local.z <= 0) {
        const k = lp.z / (lp.z - local.z); // (não chamar de "t": esconderia a função de tradução)
        const cx = lp.x + (local.x - lp.x) * k, cy = lp.y + (local.y - lp.y) * k;
        const tol = Math.max(0.05, g.w * 0.05);
        if (Math.abs(cx) < g.w / 2 + tol && cy > -tol && cy < g.h + tol) {
          if (state.next === 0) {
            if (state.running && state.lap > 0) {
              const lapT = state.time - state.lapStart;
              if (!state.best || lapT < state.best) {
                state.best = lapT;
                settings.set('game.bestLaps', { ...(settings.get('game.bestLaps') || {}), [key]: lapT }, { silent: true });
                game.osd.flash(t('NOVO RECORDE {t}', { t: fmt(lapT) }), 3, '#7dff7a');
              } else game.osd.flash(t('Volta {t}', { t: fmt(lapT) }), 2.5, '#ffe27a');
            } else game.osd.flash(t('VALENDO!'), 1.2, '#7dff7a');
            state.running = true;
            state.lap++;
            state.lapStart = state.time;
            if (ghost) ghost.s = ghost.path.wrap(g.w * 1.1); // o rival larga junto, da linha
          }
          game.audio.beep(state.next === 0 ? 2400 : 1600, 0.05, 1);
          game.haptics?.tick(state.next === 0 && state.lap > 1 ? 'lap' : 'gate');
          state.next = (state.next + 1) % seq.length;
          setRing(gates[seq[state.next]]);
        }
      }
    }
    state.prev = (state.prev || new THREE.Vector3()).copy(pos);
    const ng = gates[seq[state.next]];
    game.nav = navAt.set(ng.x, ng.y + ng.h / 2, ng.z);
    const cur = state.running ? fmt(state.time - state.lapStart) : '--:--';
    return t('VOLTA {lap}  {cur}  · PORTÃO {gate}/{n}', { lap: Math.max(1, state.lap), cur, gate: state.next + 1, n: seq.length })
      + (state.best ? t('  · MELHOR {t}', { t: fmt(state.best) }) : '');
  };

  const onRespawn = () => {
    state.next = 0; state.lap = 0; state.running = false; state.prev = null;
    setRing(gates[seq[0]]);
  };

  const dispose = () => { ring.children.forEach(b => b.geometry.dispose()); ring.clear(); kit.scene.remove(ring); ringMat.dispose(); };

  /** Ponto de largada: `dist` metros antes do primeiro portão, na direção da corrida. */
  const startPoint = (dist, lift = 0.25) => {
    const g0 = gates[seq[0]];
    const back = V(0, 0, dist).applyAxisAngle(V(0, 1, 0), g0.yaw);
    const p = V(g0.x + back.x, 0, g0.z + back.z);
    p.y = groundAt(p.x, p.z) + lift;
    return { pos: p, yaw: g0.yaw };
  };

  return { gates, update, onRespawn, dispose, startPoint };
}
