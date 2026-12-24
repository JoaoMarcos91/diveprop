// Canal de testes (só em `npm run dev` com ?dev na URL): manda erros, FPS e screenshots
// para o servidor do Vite e recebe comandos. Usado para verificar o jogo num navegador real.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
const W0 = (game, p) => game.world.intersectionWithShape(p, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(0.5));

const PAGE = Math.random().toString(36).slice(2, 7); // identifica a aba nos relatórios
const post = (body) => fetch('/__devreport', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: PAGE, ...body }) }).catch(() => {});

// o three.js escuta 'dispose' em tudo que mandou para a placa de vídeo: serve de lista do que está vivo
const live = new Set();
for (const C of [THREE.Texture, THREE.BufferGeometry]) {
  const add = THREE.EventDispatcher.prototype.addEventListener, rem = THREE.EventDispatcher.prototype.removeEventListener;
  C.prototype.addEventListener = function (t, f) { if (t === 'dispose') live.add(this); return add.call(this, t, f); };
  C.prototype.removeEventListener = function (t, f) { if (t === 'dispose') live.delete(this); return rem.call(this, t, f); };
}

export function startDev(game) {
  const log = (type, data) => post({ type, t: Date.now(), ...data });
  addEventListener('error', e => log('error', { msg: String(e.message), src: `${e.filename}:${e.lineno}` }));
  addEventListener('unhandledrejection', e => log('error', { msg: String(e.reason?.stack || e.reason) }));
  const origErr = console.error, origWarn = console.warn;
  console.error = (...a) => { log('console.error', { msg: a.map(String).join(' ').slice(0, 2000) }); origErr(...a); };
  console.warn = (...a) => { log('console.warn', { msg: a.map(String).join(' ').slice(0, 500) }); origWarn(...a); };

  const gl = game.r.renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  log('boot', {
    ua: navigator.userAgent, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    halfFloat: game.r.halfFloat, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
  });

  let autopilot = null;
  const stats = () => {
    const d = game.drone, p = d?.position(new THREE.Vector3());
    const info = game.r.renderer.info;
    return {
      state: game.state, scene: game.sceneDef?.id, touch: game.touch?.visible, src: game.input.lastSource, fps: Math.round(game.fps * 10) / 10, scale: game.r.scale,
      frameMs: +game.stats.frameMs.toFixed(2), phys: game.stats.phys, renderMs: +(game.stats.renderMs||0).toFixed(2), osdMs: +(game.stats.osdMs||0).toFixed(2), physMs: +game.stats.physMs.toFixed(2), steps: game.stats.steps,
      calls: info.render.calls, programs: info.programs?.length, tris: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures,
      drone: d && { pos: p.toArray().map(v => +v.toFixed(2)), speed: +d.speed().toFixed(2), armed: d.armed, crashed: d.crashed, motors: d.motor.map(m => +m.toFixed(3)), volt: +d.voltage.toFixed(2), ground: +d.groundDist.toFixed(2), up: +new THREE.Vector3(0, 1, 0).applyQuaternion(d.quaternion(new THREE.Quaternion())).y.toFixed(2) },
      sticks: game.input.sticks, signal: +game.signal.toFixed(2), lap: game.lapInfo,
      pad: game.input.padInfo && { model: game.input.padInfo.model, family: game.input.padInfo.family, layout: game.settings.data.input.layout, armSwitch: game.settings.data.input.armSwitch, arm: game.settings.data.input.buttons.arm, reset: game.settings.data.input.buttons.reset, throttleAxis: game.settings.data.input.throttle.index, deadband: game.settings.data.input.deadband, profiles: Object.keys(game.settings.data.input.profiles || {}).length },
    };
  };

  async function run(cmd) {
    switch (cmd.action) {
      case 'load': { const t0 = performance.now(); game.loadError = undefined; await game.startScene(cmd.scene); log('loaded', { error: game.loadError, scene: game.sceneDef?.id, ms: Math.round(performance.now() - t0), colliders: game.kit.colliderCount, colTris: game.kit.colTris, meshes: game.kit.meshes.length, summit: game.kit.summit, stair: game.kit.stair }); break; }
      case 'menu': game.toMainMenu(); break;
      case 'resume': if (game.state !== 'flying') game.resume(); break;
      case 'set': game.settings.set(cmd.path, cmd.value); break;
      case 'reload': await game.reloadScene(); if (game.state !== 'flying') game.resume(); break;
      case 'arm': if (!game.drone.armed) game.drone.tryArm(0); break;
      case 'disarm': game.drone.armed = false; break;
      case 'respawn': game.respawn(); break;
      case 'ui': game.ui.show(cmd.screen); if (cmd.tab) { game.ui.tab = cmd.tab; game.ui.renderSettings(); } break;
      case 'hideui': game.ui.hide(); break;
      case 'teleport': {
        const b = game.drone.body;
        if (cmd.mover != null) { // posição relativa a um objeto móvel (off no espaço dele)
          const o = game.kit.movers.list[cmd.mover].obj, p = new THREE.Vector3(...cmd.off).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).add(o.getWorldPosition(new THREE.Vector3()));
          const mv = game.kit.movers.list[cmd.mover].body?.linvel(), rel = new THREE.Vector3(...(cmd.vel || [0, 0, 0])).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
          cmd = { ...cmd, pos: p.toArray(), vel: [rel.x + (mv?.x || 0), rel.y + (mv?.y || 0), rel.z + (mv?.z || 0)] };
        }
        b.setTranslation({ x: cmd.pos[0], y: cmd.pos[1], z: cmd.pos[2] }, true);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(cmd.pitch || 0, cmd.yaw || 0, cmd.roll || 0, 'YXZ'));
        b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
        const v = cmd.vel || [0, 0, 0];
        b.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        break;
      }
      case 'nan': { // acha geometrias e objetos com posição inválida
        const bad = [];
        game.scene.traverse(o => {
          const p = o.geometry?.attributes?.position;
          if (p) for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) { bad.push(`${o.type}:${o.material?.name || o.material?.color?.getHexString?.() || '?'} v${Math.floor(i / 3)}/${p.count}`); break; }
          if (!Number.isFinite(o.position.x + o.position.y + o.position.z + o.quaternion.x)) bad.push('pos ' + o.type);
        });
        log('note', { label: 'nan', bad });
        break;
      }
      case 'cam': { // câmera livre: { pos, at } ou { near: 'car' índice do objeto móvel, off }; sem nada = volta ao normal
        if (!cmd.pos && cmd.mover == null) { game.onCamera = null; break; }
        const at = new THREE.Vector3(), off = new THREE.Vector3();
        game.onCamera = cam => {
          if (cmd.mover != null) {
            const o = game.kit.movers.list[cmd.mover].obj;
            off.set(...(cmd.off || [-7, 2.5, 3])).applyAxisAngle(at.set(0, 1, 0), o.rotation.y);
            cam.position.copy(o.position).add(off); at.copy(o.position); at.y += cmd.lift ?? 0.6;
          } else { cam.position.set(...cmd.pos); at.set(...cmd.at); }
          cam.up.set(0, 1, 0); cam.lookAt(at); cam.fov = cmd.fov || 62; cam.updateProjectionMatrix();
        };
        break;
      }
      case 'follow': { // gruda o drone atrás de um objeto móvel, olhando para ele: { mover, off:[x,y,z] }; sem mover = solta
        if (cmd.mover == null) { game.onCamera = null; break; }
        const o = game.kit.movers.list[cmd.mover].obj, off = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
        game.onCamera = () => {
          off.set(...(cmd.off || [-6, 2.2, 0])).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.rotation.y);
          const b = game.drone.body, tilt = THREE.MathUtils.degToRad(game.settings.get('camera.uptilt') || 0);
          b.setTranslation({ x: o.position.x + off.x, y: o.position.y + off.y, z: o.position.z + off.z }, true);
          q.setFromEuler(e.set(-tilt + Math.atan2(-off.y + 0.6, Math.hypot(off.x, off.z)), Math.atan2(off.x, off.z), 0, 'YXZ'));
          b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
          const now = performance.now(), dt = Math.max(0.004, (now - (follow.t || now - 16)) / 1000), v = follow.p ? o.position.clone().sub(follow.p).divideScalar(dt) : new THREE.Vector3();
          if (v.length() < 60) b.setLinvel(v, true);
          follow.t = now; follow.p = o.position.clone();
        };
        const follow = {};
        break;
      }
      case 'movers': log('movers', { list: game.kit.movers.list.map((m, i) => [i, m.body ? 'c' : '-', m.on ? 'on' : '', +m.r.toFixed(1), ...m.obj.getWorldPosition(new THREE.Vector3()).toArray().map(v => Math.round(v))].join(' ')) }); break;
      case 'soundtest': { // toca cada fonte de som do cenário fora do ar (perto, longe, à direita) e mede o volume
        const { GameAudio } = await import('./audio.js');
        const measure = async (src, off) => {
          const real = window.AudioContext, rate = 22050; let oc;
          window.AudioContext = function () { return oc = new OfflineAudioContext(2, rate * 0.6, rate); };
          const a = new GameAudio(game.settings); a.wanted = [src]; a.ensure(); window.AudioContext = real;
          const cam = new THREE.PerspectiveCamera(); cam.position.copy(src.pos).add(new THREE.Vector3(...off)); cam.updateMatrixWorld();
          a.motorGain.gain.value = 0; a.master.gain.value = 1; a.updateSources(cam, 0);
          const buf = await oc.startRendering();
          return [0, 1].map(c => { const d = buf.getChannelData(c); let e = 0, bad = 0; for (let i = d.length >> 1; i < d.length; i++) { if (!Number.isFinite(d[i])) bad++; e += d[i] * d[i]; } return bad ? 'NaN' : +Math.sqrt(e / (d.length / 2)).toFixed(3); });
        };
        const out = [];
        for (const src of game.audio.wanted || []) out.push({ kind: src.kind, range: src.range, level: src.level, perto: await measure(src, [0, 2, 8]), direita: await measure(src, [-20, 2, 0]), longe: await measure(src, [0, 2, (src.range || 60) * 3 + 5]) });
        log('soundtest', { scene: game.sceneDef?.id, out });
        break;
      }
      case 'parts': { const P = game.kit._particles, by = {}; for (let i = 0; i < (P?.n || 0); i++) { const q = P.p[i], k = Math.round(game.camera.position.distanceTo(q) / 40) * 40; by[k] = (by[k] || 0) + 1; } log('parts', { n: P?.n, max: P?.max, porDistancia: by }); break; }
      case 'starfind': { // procura bons lugares para as estrelas: alcançáveis voando, cercados de coisas ou bem no alto
        const inn = !!game.sceneDef.indoor, s = inn ? 0.7 : 2.2, R = cmd.r || (inn ? 14 : 125), top = cmd.top || (inn ? 7 : 95), c = game.info.spawn.pos, W = game.world, H = game.kit.heightAt;
        const n = Math.ceil(R / s), m = Math.ceil(top / s), N = 2 * n + 1, id = (i, j, k) => ((i + n) * N + (k + n)) * m + j, seen = new Uint8Array(N * N * m), q = [];
        const cx = cmd.cx ?? c.x, cz = cmd.cz ?? c.z, base = Math.min(c.y, 0) - (cmd.down || 4), P = (i, j, k) => ({ x: cx + i * s, y: base + j * s, z: cz + k * s });
        const cast = (p, d, l) => W.castRay(new RAPIER.Ray(p, d), l, true)?.timeOfImpact ?? Infinity, NB = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
        const si = Math.round((c.x - cx) / s), sk = Math.round((c.z - cz) / s), sj = Math.ceil((c.y + 2 - base) / s); q.push([si, sj, sk]); seen[id(si, sj, sk)] = 1;
        const DIR = []; for (let i = 0; i < 22; i++) { const y = 1 - 2 * (i + 0.5) / 22, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIR.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r }); }
        const cand = [], t0 = performance.now(); let t1 = t0;
        for (let h = 0; h < q.length; h++) {
          const [i, j, k] = q[h], p = P(i, j, k);
          if ((h & 255) === 0 && performance.now() - t1 > 60) { await new Promise(r => setTimeout(r)); t1 = performance.now(); if (t1 - t0 > (cmd.ms || 25000)) break; }
          for (const [a, b, c2] of NB) { const i2 = i + a, j2 = j + b, k2 = k + c2; if (Math.abs(i2) > n || Math.abs(k2) > n || j2 < 0 || j2 >= m) continue; const d = id(i2, j2, k2); if (seen[d]) continue; if (cast(p, { x: a, y: b, z: c2 }, s + 0.35) < s + 0.35) continue; seen[d] = 1; q.push([i2, j2, k2]); }
          const wy = game.kit.waterAt(p.x, p.z, p.y); if (wy != null && p.y < wy + 1) continue;
          let near = Infinity, enc = 0, up = 0; const L = inn ? 3 : 9;
          for (const d of DIR) { const t = cast(p, d, L); near = Math.min(near, t); if (t < L) { const w = 1 - t / L; if (d.y > -0.35) enc += w; if (d.y > 0.5) up += w; } }
          if (near < (inn ? 0.42 : 1.05) || p.y < H(p.x, p.z) + (inn ? 0.5 : 1)) continue;
          const alt = p.y - H(p.x, p.z), below = cast(p, { x: 0, y: -1, z: 0 }, 5), high = !inn && below < 4.5 && alt > 16 ? 2.5 + Math.min(4, alt / 18) : 0;
          const sc = enc + up * 0.8 + high + Math.min(1.2, alt / 25); if (sc > 2.2) cand.push([sc, p, high > 0]);
        }
        cand.sort((a, b) => b[0] - a[0]);
        const out = []; for (let gap = inn ? 4.5 : 30; out.length < 10 && gap > 1.5; gap *= 0.85) for (const [sc, p, hi] of cand) { if (out.length >= 10) break; if (out.some(o => Math.hypot(o.x - p.x, (o.y - p.y) * 1.3, o.z - p.z) < gap) || (hi && out.filter(o => o.hi).length >= 3)) continue; out.push({ ...p, hi, sc }); }
        log('starfind', { scene: game.sceneDef.id, visited: q.length, cand: cand.length, ms: Math.round(performance.now() - t0), spots: out.map(o => [o.x, o.y, o.z].map(v => Math.round(v * 10) / 10)), sc: out.map(o => +o.sc.toFixed(1)) });
        break;
      }
      case 'starcheck': { const c = game.career; log('starcheck', { scene: game.sceneDef.id, n: c.spots.length, pos: c.spots.map(p => [p.x, p.y, p.z].map(v => Math.round(v * 10) / 10).join('/')).join(' '), blocked: c.spots.filter(p => W0(game, p)).length }); break; }
      case 'career': { const c = game.career, T = c.tricks; log('career', { label: cmd.label, chain: T.chain.join(','), sum: T.sum, mult: T.mult, total: T.total, last: T.last?.text, count: T.count, stars: c.flight.stars.size, spots: c.spots?.length, alt: +game.drone.position(new THREE.Vector3()).y.toFixed(1), crashed: game.drone.crashed, pilot: JSON.stringify(c.pilot).slice(0, 300) }); break; }
      case 'pilot': game.settings.set('game.pilot', { ...game.settings.data.game.pilot, ...cmd.value }, { silent: true }); break;
      case 'sounds': log('sounds', { ctx: game.audio.ctx?.state, on: game.settings.get('audio.scene'), list: (game.audio.nodes || []).map(n => ({ kind: n.s.kind, gain: +n.out.gain.value.toFixed(3), level: +(n.s.level ?? 1).toFixed(2), pan: +(n.pan?.pan.value ?? 0).toFixed(2), d: Math.round(game.camera.position.distanceTo(n.s.pos)) })) }); break;
      case 'sticks': game.input.override = cmd.sticks; break;
      case 'key': (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(cmd.down === false ? 'keyup' : 'keydown', { code: cmd.code, bubbles: true, cancelable: true })); break;
      case 'release': game.input.override = null; autopilot = null; break;
      case 'autopilot': autopilot = { seq: cmd.seq, t: 0, i: 0 }; break;
      case 'shot':
        // toDataURL falha em alguns Safari antigos: lê os pixels do WebGL e monta um BMP na mão
        game.shotRequest = () => {
          const gl = game.r.renderer.getContext();
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
          const px = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let osd = null;
          if (cmd.osd !== false) { try { const oc = document.getElementById('osd'); osd = { d: oc.getContext('2d').getImageData(0, 0, oc.width, oc.height).data, w: oc.width, h: oc.height }; } catch { osd = null; } }
          const rowBytes = Math.ceil(w * 3 / 4) * 4;
          const buf = new Uint8Array(54 + rowBytes * h);
          const dv = new DataView(buf.buffer);
          buf[0] = 66; buf[1] = 77; dv.setUint32(2, buf.length, true); dv.setUint32(10, 54, true);
          dv.setUint32(14, 40, true); dv.setInt32(18, w, true); dv.setInt32(22, h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, rowBytes * h, true);
          for (let y = 0; y < h; y++) {
            const oy = osd ? Math.min(osd.h - 1, Math.floor((h - 1 - y) * osd.h / h)) : 0;
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              let r = px[i], g = px[i + 1], b = px[i + 2];
              if (osd) {
                const j = (oy * osd.w + Math.min(osd.w - 1, Math.floor(x * osd.w / w))) * 4;
                const a = osd.d[j + 3] / 255;
                if (a > 0) { r = r * (1 - a) + osd.d[j] * a; g = g * (1 - a) + osd.d[j + 1] * a; b = b * (1 - a) + osd.d[j + 2] * a; }
              }
              const o = 54 + y * rowBytes + x * 3;
              buf[o] = b; buf[o + 1] = g; buf[o + 2] = r;
            }
          }
          let bin = '';
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
          log('shot', { name: cmd.name || 'shot', data: 'data:image/bmp;base64,' + btoa(bin), stats: stats() });
        };
        // aba oculta não tem requestAnimationFrame: desenha um quadro na hora
        if (document.hidden) { game.frame(performance.now()); }
        break;
      case 'stats': log('stats', stats()); break;
      case 'live': { // o que está na memória de vídeo, agrupado (caça a vazamentos)
        const n = {};
        for (const o of live) {
          const src = o.isTexture ? (o.image?.src?.split('/').slice(-2).join('/') || `${o.constructor.name} ${o.image?.width}x${o.image?.height}${o.isRenderTargetTexture ? ' RT' : ''}`) : `geo ${o.type} ${o.attributes.position?.count}`;
          n[src] = (n[src] || 0) + 1;
        }
        log('live', { label: cmd.label, total: live.size, dup: Object.fromEntries(Object.entries(n).filter(([, v]) => v > 1 || cmd.all)) });
        break;
      }
      // formulários (conta, presets): preencher, clicar, enviar
      case 'fill': { const el = document.querySelector(cmd.sel); if (el) { el.value = cmd.value; el.dispatchEvent(new Event('input', { bubbles: true })); } else log('error', { msg: 'fill: nada em ' + cmd.sel }); break; }
      case 'click': { const el = document.querySelector(cmd.sel); if (el) el.click(); else log('error', { msg: 'click: nada em ' + cmd.sel }); break; }
      case 'submit': { const f = document.querySelector(cmd.sel); if (f) f.requestSubmit(); else log('error', { msg: 'submit: nada em ' + cmd.sel }); break; }
      case 'probe': { // estado do login com Google (SDK, iframe de autenticação)
        let prep = 'ok';
        try { await game.cloud.backend?.prepareGoogle?.(); } catch (e) { prep = String(e?.code || e?.message || e); }
        await new Promise(r => setTimeout(r, cmd.wait || 2500));
        log('probe', { prep, gapi: typeof window.gapi, iframes: [...document.querySelectorAll('iframe')].map(f => f.src.slice(0, 90)), origin: location.origin });
        break;
      }
      case 'get': log('get', { path: cmd.path, value: cmd.path === 'presets' ? game.settings.data.presets.map(p => p.name) : game.settings.get(cmd.path), user: game.cloud?.user, status: game.cloud?.status }); break;
      case 'wipe': { // "aparelho novo": configurações de fábrica, inclusive presets
        const { DEFAULTS } = await import('./settings.js');
        game.settings.data = structuredClone(DEFAULTS); game.settings.save(); game.settings.emitAll(); break;
      }
      case 'call': await game[cmd.obj][cmd.op](...(cmd.args || [])); break; // ex.: { obj: 'cloud', op: 'deleteAccount' }
      case 'dom': log('dom', { sel: cmd.sel, text: ((cmd.sel === ':focus' ? document.activeElement : document.querySelector(cmd.sel))?.innerText || document.activeElement?.outerHTML.slice(0, 90) || '').replace(/\s+/g, ' ').trim().slice(0, cmd.max || 600) }); break;
      case 'i18n': {
        // troca o idioma, passa por todas as telas e abas e lista os textos sem tradução
        const [{ missingKeys }, { SCHEMA }] = await Promise.all([import('./i18n.js'), import('./settings.js')]);
        game.settings.set('game.lang', cmd.lang || 'en');
        for (const scr of ['main', 'scenes', 'pause', 'help', 'loading']) game.ui.show(scr, { push: false });
        for (const tab of SCHEMA) { game.ui.tab = tab.id; game.ui.show('settings', { push: false }); }
        game.ui.show(cmd.end || 'main', { push: false });
        log('i18n', { lang: cmd.lang || 'en', missing: missingKeys(), htmlLang: document.documentElement.lang, title: document.title });
        break;
      }
      case 'pointer': {
        // toque sintético num elemento (controles na tela); fx/fy = posição relativa −1…1 dentro dele
        const el = document.querySelector(cmd.sel);
        if (!el) { log('error', { msg: 'pointer: nada em ' + cmd.sel }); break; }
        const r = el.getBoundingClientRect();
        const x = r.left + r.width * (0.5 + (cmd.fx || 0) / 2), y = r.top + r.height * (0.5 + (cmd.fy || 0) / 2);
        el.dispatchEvent(new PointerEvent(cmd.type || 'pointerdown', { pointerId: cmd.id ?? 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
        break;
      }
      case 'mockpad': {
        // controles simulados para testar mapeamentos e vibração sem hardware
        if (!window.__realGetGamepads) window.__realGetGamepads = navigator.getGamepads.bind(navigator);
        if (cmd.off) { navigator.getGamepads = window.__realGetGamepads; window.__mockPads = null; break; }
        window.__mockPads = cmd.pads.map((p, index) => ({
          id: p.id, index, mapping: p.mapping ?? 'standard', connected: true, timestamp: performance.now(),
          axes: p.axes.slice(),
          buttons: Array.from({ length: p.nbuttons ?? 17 }, (_, i) => ({ pressed: (p.pressed || []).includes(i), value: (p.pressed || []).includes(i) ? 1 : 0, touched: false })),
          vibrationActuator: p.effects ? {
            type: 'dual-rumble', effects: p.effects,
            playEffect: (type, params) => { log('rumble', { pad: p.id.slice(0, 20), effect: type, ...params }); return Promise.resolve('complete'); },
            reset: () => { log('rumble-reset', {}); return Promise.resolve('complete'); },
          } : undefined,
          hapticActuators: p.pulse ? [{ type: 'vibration', pulse: (v, ms) => { log('rumble', { pad: p.id.slice(0, 20), effect: 'pulse', value: v, ms }); return Promise.resolve(true); } }] : undefined,
        }));
        navigator.getGamepads = () => window.__mockPads;
        break;
      }
      case 'padset': {
        // altera eixos/botões de um controle simulado: { i, axes: {idx: v}, pressed: [..] }
        const p = window.__mockPads?.[cmd.i ?? 0];
        if (!p) break;
        for (const [k, v] of Object.entries(cmd.axes || {})) p.axes[Number(k)] = v;
        if (cmd.pressed) p.buttons.forEach((b, i) => { b.pressed = cmd.pressed.includes(i); b.value = b.pressed ? 1 : 0; });
        break;
      }
      case 'hapticdebug': {
        const gp = game.input.gamepad;
        const r = game.haptics.play(1, 1, 100, { force: true });
        log('hapticdebug', { ok: r, hasGp: !!gp, id: gp?.id, act: !!gp?.vibrationActuator, effects: gp?.vibrationActuator?.effects, cfg: { h: game.settings.data.input.haptics, k: game.settings.data.input.hapticStrength }, sameObj: gp === navigator.getGamepads()[0] });
        break;
      }
      case 'script': {
        // roda uma sequência de comandos dentro da página: [{ wait: ms, ...comando }]
        for (const step of cmd.steps) {
          if (step.wait) await new Promise(r => setTimeout(r, step.wait));
          if (step.action) await run(step);
        }
        log('script-done', { name: cmd.name });
        break;
      }
      case 'note': log('note', { label: cmd.label, ...stats() }); break;
      case 'remap': game.ui.remap = { action: cmd.which, base: [...(game.input.gamepad?.axes || [])] }; break;
      case 'pads': log('pads', { pads: [...(navigator.getGamepads?.() || [])].filter(Boolean).map(g => ({ id: g.id, mapping: g.mapping, axes: g.axes.length, buttons: g.buttons.length })) }); break;
      case 'resetsettings': game.settings.resetAll(); break;
      case 'trace': game.drone.trace = []; game.drone.traceMax = cmd.n || 300; setTimeout(() => { log('trace', { name: cmd.name, hz: game.settings.get('world.physicsHz'), data: game.drone.trace }); game.drone.trace = null; }, cmd.ms || 1500); break;
      case 'matvis': {
        // mostra só os meshes cujo material.name casa com cmd.match (regex); '*' = todos
        const re = new RegExp(cmd.match);
        for (const m of game.kit.meshes) m.visible = cmd.match === '*' || re.test(m.material?.name || (m.isInstancedMesh ? 'instanced' : '?'));
        game.kit.chunks.forEach(c => { c.maxDist = cmd.match === '*' ? Infinity : (re.test('instanced') ? Infinity : -1e9); });
        break;
      }
      case 'prop': {
        // ajusta propriedade em todos os materiais: { key, value }
        for (const m of game.kit.meshes) { if (m.material) { m.material[cmd.key] = cmd.value; m.material.needsUpdate = true; } }
        break;
      }
      case 'renderer': { const r = game.r.renderer; r[cmd.key] = cmd.value; break; }
      case 'listmeshes': log('meshes', { list: game.kit.meshes.map(m => [m.material?.name || m.material?.type, m.isInstancedMesh ? 'I' + m.count : 'M', m.geometry.attributes.position.count, m.material?.map?.anisotropy, m.material?.map?.image?.width]) }); break;
      case 'vis': {
        const on = cmd.on !== false;
        if (cmd.target === 'background') game.scene.background = on ? game.sky.background : null;
        if (cmd.target === 'env') game.scene.environment = on ? game.sky.env : null;
        if (cmd.target === 'fog') game.scene.fog.far = on ? game.settings.get('graphics.viewDistance') : 1e6;
        for (const m of game.kit.meshes) {
          const isTerrain = m.material?.name === 'grass' && m.geometry.attributes.splat;
          if (cmd.target === 'terrain' && isTerrain) m.visible = on;
          if (cmd.target === 'batches' && !m.isInstancedMesh && !isTerrain) m.visible = on;
          if (cmd.target === 'instanced' && m.isInstancedMesh) { m.visible = on; m.userData.forceHide = !on; }
        }
        if (cmd.target === 'instanced') game.kit.chunks.forEach(c => { if (c.origMax === undefined) c.origMax = c.maxDist; c.maxDist = on ? c.origMax : -1e9; });
        break;
      }
      case 'bench': {
        const t0 = performance.now(); let n = 0; let worst = 0; let last = performance.now();
        await new Promise(res => {
          const tick = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; n++; if (now - t0 < (cmd.ms || 4000)) requestAnimationFrame(tick); else res(); };
          requestAnimationFrame(tick);
        });
        log('bench', { name: cmd.name, fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), worstMs: +worst.toFixed(1), ...stats() });
        break;
      }
    }
  }

  // piloto automático: [{ dur, throttle, roll, pitch, yaw }] — avança junto com o jogo (dt real do frame)
  game.onFrame = (dt) => {
    if (!autopilot) return;
    const ap = autopilot;
    const step = ap.seq[ap.i];
    if (!step) { game.input.override = null; autopilot = null; log('autopilot-done', stats()); return; }
    game.input.override = { throttle: step.throttle ?? 0.5, roll: step.roll ?? 0, pitch: step.pitch ?? 0, yaw: step.yaw ?? 0 };
    ap.t += dt;
    if (ap.t >= step.dur) {
      ap.t = 0; ap.i++;
      if (step.log) log('ap', { label: step.log, ...stats() });
      if (step.shot) run({ action: 'shot', name: step.shot });
    }
  };

  let busy = false;
  setInterval(async () => {
    if (busy || document.hidden) return; // só a aba visível recebe comandos
    busy = true;
    try {
      const cmds = await (await fetch('/__devcmd')).json();
      for (const c of cmds) { log('got', { action: c.action, name: c.name }); try { await run(c); } catch (e) { log('error', { msg: 'cmd ' + c.action + ': ' + (e.stack || e) }); } }
    } catch { /* servidor fora */ }
    busy = false;
  }, 500);
  setInterval(() => { if (!document.hidden) log('stats', stats()); }, 5000);
  window.__dev = { run, stats };
}
