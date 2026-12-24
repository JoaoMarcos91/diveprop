// DiveProp — laço principal do jogo.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import './style.css';
import { Settings, CONTROL_LAYOUTS, PROFILE_KEYS } from './settings.js';
import { Haptics } from './haptics.js';
import { bindingName, identify } from './controllers.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { AssetLib, displayColor } from './assets.js';
import { Kit } from './kit.js';
import { Drone } from './drone.js';
import { createDroneModel, animateDroneModel, disposeDroneModel } from './droneModel.js';
import { CameraRig } from './camera.js';
import { GameAudio } from './audio.js';
import { OSD } from './osd.js';
import { UI } from './ui.js';
import { TouchControls } from './touch.js';
import { Cloud } from './cloud.js';
import { t, setLang, resolveLang } from './i18n.js';
import { SCENES } from './scenes/index.js';
import { weatherOf, Fall } from './weather.js';
import { Career } from './career.js';
import { SKINS, dailyText } from './progress.js';

const MODES = ['acro', 'angle', 'horizon', 'easy'];
const MODE_LABEL = { acro: 'ACRO', angle: 'ANGLE', horizon: 'HORIZON', easy: 'FÁCIL' };
const CAMS = ['fpv', 'chase', 'los'];
const CAM_LABEL = { fpv: 'Câmera FPV', chase: 'Terceira pessoa', los: 'Linha de visada' };

const _nav = new THREE.Vector3(), _navQ = new THREE.Quaternion();

class Game {
  constructor() {
    this.settings = new Settings();
    this.state = 'boot';
    this.time = 0;
    this.acc = 0;
    this.fps = 60;
    this.signal = 1;
    this.signalTimer = 0;
    this.shotRequest = null;
    this.stats = { frameMs: 0, physMs: 0, steps: 0 };
    this.nav = null;   // próximo objetivo (portão, carro…) para a seta do OSD
    this.wet = false;  // drone dentro d'água
    this.daily = null; // desafio do dia em andamento
    /** Quanto da distância `from`→`to` está livre (câmera de terceira pessoa não entra na parede). */
    this.camClear = (from, to) => {
      const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, d = Math.hypot(dx, dy, dz);
      if (d < 0.05) return 1;
      const hit = this.world.castRay(new RAPIER.Ray(from, { x: dx / d, y: dy / d, z: dz / d }), d + 0.25, true, undefined, undefined, undefined, this.drone.body);
      return hit ? Math.max(0.12, (hit.timeOfImpact - 0.25) / d) : 1;
    };
  }

  async init() {
    setLang(resolveLang(this.settings.get('game.lang')));
    const canvas = document.getElementById('game');
    this.r = new Renderer(canvas, this.settings);
    this.r.renderer.info.autoReset = false;
    // o celular pode tomar a placa de vídeo de volta (pouca memória, troca de app): sem isto a
    // tela ficaria preta para sempre
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.pause(); if (confirm(t('A placa de vídeo parou de responder. Recarregar o jogo?'))) location.reload(); });
    this.camera = new THREE.PerspectiveCamera(90, innerWidth / innerHeight, 0.02, 1500);
    this.rig = new CameraRig(this.camera, this.settings);
    this.input = new Input(this.settings);
    this.input.hover = () => (this.drone?.armed ? this.drone.hoverThrottle() : 0);
    this.haptics = new Haptics(this.settings, this.input);
    this.audio = new GameAudio(this.settings);
    this.osd = new OSD(document.getElementById('osd'), this.settings);
    this.cloud = new Cloud(this.settings);
    this.career = new Career(this);
    this.ui = new UI(this);
    this.cloud.onChange(() => this.ui.onCloud());
    this.touch = new TouchControls(this);
    this.input.touch = this.touch;
    this.lib = new AssetLib(this.r.renderer, this.settings);
    this.ui.loading(t('Iniciando…'), 0.05, t('Carregando motor de física'));
    await Promise.all([RAPIER.init(), this.lib.init()]);

    this.input.onConnect = () => this.ui.updatePadStatus();
    this.input.onDisconnect = () => { this.ui.toast(t('Controle desconectado')); this.ui.updatePadStatus(); if (this.state === 'flying') this.pause(); };
    this.input.onPadChange = (gp, info) => this.onPadChange(gp, info);
    this.settings.onChange(path => this.onSetting(path));
    addEventListener('pointerdown', () => this.audio.ensure());
    addEventListener('keydown', () => this.audio.ensure());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'flying') this.pause(); });

    await this.loadScene(this.settings.get('game.scene'));
    this.state = 'menu';
    this.ui.show('main', { push: false });
    this.cloud.start(); // sessão salva: traz o que mudou em outro aparelho (sem travar o menu)
    this.last = performance.now();
    this.lastRender = 0;
    requestAnimationFrame(t => this.frame(t));
    // canal de testes: só no `npm run dev` ou num build de teste feito com VITE_DEVBRIDGE=1
    if ((import.meta.env.DEV || import.meta.env.VITE_DEVBRIDGE) && location.search.includes('dev')) (await import('./dev.js')).startDev(this);
  }

  // ------------------------------------------------------------------ cenários
  async loadScene(id) {
    const def = SCENES.find(s => s.id === id) || SCENES[0];
    this.sceneDef = def;
    this.ui.loading(t(def.name), 0.1, t(def.desc));
    await new Promise(r => setTimeout(r, 30));

    // limpa o anterior
    this.info?.dispose?.();
    if (this.kit) this.kit.dispose();
    if (this.drone) this.drone = null;
    if (this.world) this.world.free();
    if (this.sky) { this.sky.background?.dispose?.(); this.sky.envTarget?.dispose(); }
    this.sun?.dispose(); // o mapa de sombras é da luz: sem isto cada cenário deixava um para trás
    if (this.model) disposeDroneModel(this.model);
    this.audio.setSources([]);
    if (this.staleTextures) { this.lib.clearTextures(); this.staleTextures = false; }

    const g = this.settings.data.graphics;
    const w = this.settings.data.world;
    const W = this.weather = weatherOf(def, this.daily?.def.id === def.id ? this.daily.weather : this.settings.get('game.weather'));
    this.world = new RAPIER.World({ x: 0, y: -w.gravity * (def.gravity ?? 1), z: 0 });
    this.world.timestep = 1 / w.physicsHz;
    const scene = this.scene = new THREE.Scene();

    this.ui.loading(t(def.name), 0.2, t('Céu e iluminação'));
    const sky = this.sky = await this.lib.loadSky(W.sky && def.sky !== 'night' ? W.sky : def.sky);
    scene.background = sky.background;
    scene.backgroundIntensity = sky.exposure * (W.exposure ?? 1);
    if (sky.env) { scene.environment = sky.env; scene.environmentIntensity = sky.exposure * 0.9; }
    // com PBR o mapa de ambiente já dá a luz difusa do céu; sem ele, a hemisférica faz esse papel
    this.hemi = new THREE.HemisphereLight(sky.skyColor, sky.groundColor, (g.pbr && sky.env ? Math.PI * 0.2 : Math.PI * (def.ambient ?? 1)) * (W.hemi ?? 1));
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(sky.sunColor, sky.sunIntensity * (def.sunBoost ?? 1) * (W.sun ?? 1));
    this.sunDir = sky.sunDir.clone();
    scene.add(this.sun, this.sun.target);
    const shadows = g.shadows > 0 && def.shadows !== false;
    this.r.renderer.shadowMap.enabled = shadows;
    if (shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(g.shadows, g.shadows);
      const ext = g.shadows >= 4096 ? 70 : g.shadows >= 2048 ? 55 : 40;
      Object.assign(this.sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 600 });
      // sol baixo (fim de tarde) gera "shadow acne" em superfícies planas: bias maior
      const low = 1 - Math.min(1, this.sunDir.y / 0.5);
      this.sun.shadow.bias = -0.0004 - 0.0008 * low;
      this.sun.shadow.normalBias = 0.05 + 0.1 * low;
      this.sun.shadow.camera.updateProjectionMatrix();
    }
    // neblina: cor linear (quando renderiza no render target do efeito FPV) e cor de tela (direto)
    if (def.indoor) {
      // cenário fechado: fundo neutro, luz das luminárias vindo de cima, ambiente forte
      scene.background = new THREE.Color(def.bg || '#1b1f24');
      scene.backgroundIntensity = 1;
      this.sunDir.set(0.22, 1, 0.12).normalize();
      this.sun.color.set('#fff3e0');
      this.sun.intensity = def.sunIntensity ?? 1.6;
      this.hemi.color.set('#d8d2c8');
      this.hemi.groundColor.set('#8a6a48');
      this.hemi.intensity = g.pbr ? Math.PI * 0.35 : Math.PI * (def.ambient ?? 0.9);
    }
    this.fogLinear = sky.fogColor.clone().multiplyScalar(W.exposure ?? 1);
    if (def.fogColor && W.id === 'normal') this.fogLinear.set(def.fogColor);
    if (W.haze) scene.background = this.fogLinear.clone(); // neblina fechada: o céu some junto
    this.fogDisplay = displayColor(this.fogLinear, 1);
    scene.fog = new THREE.Fog(this.fogDisplay.clone(), 50, 400);

    this.ui.loading(t(def.name), 0.35, t('Construindo o cenário'));
    await new Promise(r => setTimeout(r, 20));
    const kit = this.kit = new Kit({ scene, world: this.world, lib: this.lib, settings: this.settings, seed: def.seed || 7, cover: W.cover, alias: W.alias, wx: W.id, skyColor: sky.fogColor.clone().lerp(sky.skyColor, 0.5).multiplyScalar(0.85) });
    const info = this.info = def.build(kit, this.settings, THREE) || {};
    kit.flush();
    this.fall = W.fall ? new Fall(kit, W.fall, { night: def.sky === 'night' }) : null;
    this.lamp = null;
    if (W.light || info.headlight) { // farol do drone
      this.lamp = new THREE.SpotLight('#fff1d6', 26, 75, 0.62, 0.65, 0.9);
      scene.add(this.lamp, this.lamp.target);
    }
    this.flashT = 6; this.flashK = 0; this.hemiBase = this.hemi.intensity;
    if (W.fall === 'rain') kit.sounds.push({ pos: this.camera.position, kind: 'noise', level: 0.34, freq: 3200, range: 60 });
    if (W.id === 'snow') kit.sounds.push({ pos: this.camera.position, kind: 'noise', level: 0.12, freq: 500, range: 60 });
    this.ui.loading(t(def.name), 0.55, t('Texturas ({n} colisores)', { n: kit.colliderCount }));
    await this.lib.ready(p => this.ui.loading(t(def.name), 0.55 + p * 0.35, t('Texturas')));

    // drone
    this.drone = new Drone(this.world, this.settings, info.spawn, def.gravity ?? 1);
    this.drone.windBoost = W.wind || 0;
    this.pilotPos = info.pilot || info.spawn.pos.clone();
    this.model = createDroneModel(this.settings.get('drone.armLength'), this.skin());
    this.modelArm = this.settings.get('drone.armLength');
    scene.add(this.model);
    this.rig.reset();
    this.world.step(); // inicializa broadphase
    this.career.onScene();

    this.ui.loading(t(def.name), 0.95, t('Compilando shaders'));
    this.updateFog();
    this.syncModel();
    this.rig.update(0.016, this.drone, this.model, kit.heightAt, this.pilotPos, this.r.aspect);
    try { this.r.renderer.compile(scene, this.camera); } catch { /* opcional */ }
    this.settings.set('game.scene', def.id, { silent: true });
    this.lapInfo = null;
    this.nav = null;
    this.wet = false;
    this.chaseScore = 0;
    this.audio.setSources(kit.sounds);
    this.r.resetDynamic();
  }

  async startScene(id) {
    if (this.state === 'loading') return; // dois toques no cartão não carregam dois cenários juntos
    this.audio.ensure();
    this.keepAwake(true);
    this.state = 'loading';
    try { await this.loadScene(id); } catch (e) {
      this.loadError = String(e?.stack || e); // canal de testes
      // um cenário com defeito não pode prender o jogo na tela de carregamento
      console.error(e);
      await this.loadScene(id === SCENES[0].id ? SCENES[1].id : SCENES[0].id);
      this.state = 'menu';
      this.ui.show('main', { push: false });
      this.ui.toast(t('Não deu para abrir este cenário.'), 4000);
      return;
    }
    this.ui.hide();
    this.state = 'flying';
    this.osd.flash(t(this.sceneDef.name), 2.5, '#ffe27a');
    if (this.daily?.def.id === this.sceneDef.id) this.osd.flash(`${t('Desafio do dia')}: ${dailyText(this.daily)}`, 7, '#7dff7a');
    this.armHint = 1.5; // dica de armar repete enquanto o drone não for armado pela 1ª vez
    const sug = this.sceneDef.suggestDrone;
    if (sug && this.settings.get('drone.preset') !== sug) this.ui.toast(t('Dica: este cenário foi feito para o {drone} (Configurações → Física → Preset de drone)', { drone: this.sceneDef.suggestLabel }), 6000);
  }

  async reloadScene() {
    this.staleTextures = true; // filtro/qualidade mudou: descarta as texturas junto com o cenário velho
    const wasFlying = this.state === 'flying' || this.state === 'paused';
    this.state = 'loading';
    await this.loadScene(this.sceneDef.id);
    if (wasFlying) { this.state = 'paused'; this.ui.show('pause', { push: false }); }
    else { this.state = 'menu'; this.ui.show('main', { push: false }); }
  }

  /**
   * Cada controle/rádio tem o próprio perfil (layout, canais, botões, calibração). Na primeira
   * vez que aparece, recebe o layout da família: rádio → AETR com chaves; controle → Modo 2.
   */
  onPadChange(gp, info) {
    const s = this.settings, inp = s.data.input;
    const prof = inp.profiles?.[gp.id];
    const sameFamily = (info.family === 'radio') === String(inp.layout).startsWith('radio');
    this.loadingProfile = true;
    if (inp.pendingEdit && sameFamily) {
      // o jogador mexeu em Configurações → Controle sem controle ativo (no celular o navegador
      // só mostra o controle depois do 1º botão, que costuma ser o R1): vale o que ele
      // configurou, e isso vira o perfil deste controle
    } else if (prof) {
      Object.assign(inp, structuredClone(prof));
    } else if (!sameFamily) {
      // controle novo de outra família (rádio ↔ controle de videogame): padrões dela
      const want = info.family === 'radio' ? 'radioAETR' : 'mode2';
      const L = CONTROL_LAYOUTS[want];
      for (const ch of ['throttle', 'yaw', 'pitch', 'roll']) inp[ch] = { ...L[ch] };
      Object.assign(inp, structuredClone(L.extra), { layout: want, calib: {} });
    } else {
      // controle novo da mesma família: mantém o mapeamento atual, só zera a calibração
      inp.calib = {};
    }
    delete inp.pendingEdit;
    s.save();
    this.loadingProfile = false;
    this.saveProfile();
    const hint = info.family === 'radio' ? t(' · AETR, arme na chave CH5')
      : !info.standard ? t(' · sem mapeamento padrão: confira em Configurações → Controle') : '';
    this.ui.toast(t('{model} conectado', { model: info.model }) + hint, 4000);
    this.ui.updatePadStatus();
    if (this.ui.current === 'settings') this.ui.renderSettings();
  }

  saveProfile() {
    const gp = this.input.gamepad;
    if (!gp || this.loadingProfile) return;
    const inp = this.settings.data.input;
    const prof = {};
    for (const k of PROFILE_KEYS) prof[k] = structuredClone(inp[k]);
    inp.profiles = { ...(inp.profiles || {}), [gp.id]: prof };
    this.settings.save();
  }

  armHintText() {
    if (this.touch.visible) return t('Throttle embaixo e toque em ARMAR');
    if (!this.input.gamepad) return t('Espaço arma · W/S throttle · setas pitch/roll · A/D yaw');
    return t('{btn} para armar (throttle embaixo)', { btn: this.actionLabel('arm', t('Espaço')) });
  }

  /** Idioma mudou (ou a configuração foi importada/restaurada): troca todos os textos na hora. */
  applyLang() {
    setLang(resolveLang(this.settings.get('game.lang')));
    if (this.input.gamepad) this.input.padInfo = identify(this.input.gamepad);
    this.ui.relang();
    this.touch.relang();
    this.osd.messages = []; // avisos já na tela estavam no idioma anterior
  }

  /** Liga/desliga a tela dividida dos óculos VR (menu de pausa, tecla V). */
  toggleVR() {
    const on = !this.settings.get('camera.vr');
    this.settings.set('camera.vr', on);
    this.osd.flash(on ? t('Óculos VR ligado') : t('Óculos VR desligado'), 1.5);
    if (!on) return;
    // tela cheia e paisagem travada (Android/Chrome); no iPhone só pela tela inicial
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    if (!this.input.gamepad) this.ui.toast(t('Conecte um controle por Bluetooth (PS4, PS5, Xbox…) para jogar com os óculos VR.'), 5000);
  }

  /** Não deixa a tela do celular apagar durante o voo (Screen Wake Lock). */
  keepAwake(on) {
    if (!on) { this.wakeLock?.release().catch(() => {}); this.wakeLock = null; return; }
    if (this.wakeLock || !navigator.wakeLock || document.hidden) return;
    navigator.wakeLock.request('screen').then(l => {
      this.wakeLock = l;
      l.addEventListener?.('release', () => { if (this.wakeLock === l) this.wakeLock = null; });
    }).catch(() => {});
  }

  /** Nome do botão/chave de uma ação, para as mensagens na tela. */
  actionLabel(action, fallback) {
    const name = bindingName(this.input.padInfo?.family || 'playstation', this.settings.data.input.buttons[action]);
    return !this.input.gamepad || name === '—' ? fallback : name;
  }

  pause() {
    if (this.state !== 'flying') return;
    this.haptics.stop();
    this.state = 'paused';
    this.ui.show('pause', { push: false });
  }

  resume() {
    this.keepAwake(true);
    this.ui.hide();
    this.state = 'flying';
    this.last = performance.now();
    this.acc = 0;
  }

  respawn() {
    this.drone.respawn();
    this.rig.reset();
    this.wet = false;
    // throttle do teclado/toque fica onde estava: de volta ao zero, senão não dá para armar
    this.input.resetThrottle();
    this.info.onRespawn?.();
    this.career.onReset();
    this.chaseScore = 0;
  }

  /** Pintura escolhida (só as já liberadas pelo nível valem). */
  skin() { return SKINS[this.settings.data.game.pilot.skin] || SKINS[0]; }

  refreshModel() {
    if (!this.scene || !this.model) return;
    this.scene.remove(this.model);
    disposeDroneModel(this.model);
    this.model = createDroneModel(this.settings.get('drone.armLength'), this.skin());
    this.modelArm = this.settings.get('drone.armLength');
    this.scene.add(this.model);
    this.syncModel();
  }

  toMainMenu() {
    this.keepAwake(false);
    this.respawn();
    this.state = 'menu';
    this.ui.history = [];
    this.ui.show('main', { push: false });
  }

  onSetting(path) {
    if (path === 'game.lang' || path === '*') this.applyLang();
    if (path.startsWith('input.') && !path.startsWith('input.profiles') || path === 'input') {
      if (this.input.gamepad) this.saveProfile();
      else if (!this.loadingProfile && (path === 'input' || PROFILE_KEYS.includes(path.split('.')[1]))) {
        // sem controle ativo: guarda que o jogador mudou algo, para o perfil não desfazer
        this.settings.data.input.pendingEdit = Date.now();
        this.settings.save();
      }
    }
    if (!this.drone) return;
    if (path.startsWith('drone') || path.startsWith('world') || path === '*') {
      this.drone.refreshParams();
      this.world.gravity = { x: 0, y: -this.drone.gravity, z: 0 };
      this.world.timestep = 1 / this.settings.get('world.physicsHz');
      if (Math.abs(this.modelArm - this.settings.get('drone.armLength')) > 1e-4) this.refreshModel();
    }
    if (path.startsWith('graphics') || path === '*') this.updateFog();
  }

  updateFog() {
    const g = this.settings.data.graphics;
    const f = this.scene.fog;
    if (this.sceneDef?.fog === false) { f.near = 1e5; f.far = 2e5; return; }
    const W = this.weather || {}, k = W.fog ?? 1;
    if (W.haze) { [f.near, f.far] = W.haze; return; }
    const on = g.fog || k < 1;
    f.near = on ? g.viewDistance * 0.3 * k * k : 1e5;
    f.far = on ? g.viewDistance * 1.15 * k : 2e5;
  }

  syncModel() {
    const t = this.drone.body.translation(), q = this.drone.body.rotation();
    this.model.position.set(t.x, t.y, t.z);
    this.model.quaternion.set(q.x, q.y, q.z, q.w);
  }

  // ------------------------------------------------------------------ laço
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const cap = this.settings.data.graphics.fpsCap;
    if (cap > 0 && now - this.lastRender < 1000 / cap - 2) return;
    this.lastRender = now;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.time += dt;
    const t0 = performance.now();
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;

    const input = this.input;
    this.onFrame?.(dt);
    // óculos VR: tela dividida só voando (menus e carregamento ficam em tela cheia normal)
    const camSet = this.settings.data.camera;
    this.vrActive = camSet.vr && (this.state === 'flying' || this.state === 'paused');
    this.r.setVR(this.vrActive);
    this.osd.setVR(this.vrActive, camSet.vrScale, camSet.vrShift);
    this.touch.update();
    const sticks = input.poll(dt);
    if (this.ui.isOpen()) {
      this.ui.tick(dt, input);
      input.pressed.clear(); // o botão que fechou o menu não vale também no voo (Options despausava e pausava de novo)
    }

    if (this.state === 'flying') {
      this.handleActions(sticks);
      if (this.armHint != null) {
        if (this.drone?.armed) this.armHint = null;
        else if ((this.armHint -= dt) <= 0) { this.armHint = 7; this.osd.flash(this.armHintText(), 4); }
      }
    }
    else if (this.state === 'paused' && !this.ui.isOpen()) this.state = 'flying';

    const drone = this.drone;
    if (!drone) return;

    if (this.state === 'flying') {
      const tp = performance.now();
      const w = this.settings.data.world;
      const h = 1 / w.physicsHz;
      this.acc += dt * w.timeScale;
      let steps = 0;
      const maxSteps = Math.ceil(0.05 / h);
      let tU = 0, tS = 0, tA = 0;
      this.kit.animate(dt * w.timeScale, Math.min(maxSteps, Math.floor(this.acc / h)) * h, drone.position(new THREE.Vector3()));
      while (this.acc >= h && steps < maxSteps) {
        const a0 = performance.now();
        drone.update(h, sticks, input.held);
        const a1 = performance.now();
        this.world.step();
        const a2 = performance.now();
        drone.afterStep(h);
        tA += performance.now() - a2; tS += a2 - a1; tU += a1 - a0;
        this.acc -= h;
        steps++;
      }
      this.stats.phys = { update: +tU.toFixed(2), step: +tS.toFixed(2), after: +tA.toFixed(2) };
      if (steps >= maxSteps) this.acc = 0;
      this.stats.physMs = performance.now() - tp;
      this.stats.steps = steps;
      this.afterPhysics(dt);
    } else if (this.state === 'menu') {
      this.kit.animate(dt, 0, null);
      // câmera orbitando o spawn atrás do menu
      const p = this.info.spawn.pos;
      const a = this.time * 0.05;
      const R = this.info.orbit ?? 30;
      this.camera.position.set(p.x + Math.cos(a) * R, p.y + R * 0.35 + 4, p.z + Math.sin(a) * R);
      this.camera.lookAt(p.x, p.y + 4, p.z);
      this.camera.fov = 60; this.camera.aspect = this.r.aspect; this.camera.far = 2000; this.camera.updateProjectionMatrix();
      this.model.visible = true;
    }

    if (this.state === 'flying' || this.state === 'paused') {
      this.syncModel();
      this.rig.update(dt, drone, this.model, this.kit.heightAt, this.pilotPos, this.r.aspect, this.camClear);
    }
    this.onCamera?.(this.camera); // canal de testes: câmera livre
    animateDroneModel(this.model, drone.motor, dt);
    if (this.state !== 'paused') this.kit.update(dt, this.camera.position);
    this.kit.cull(this.camera.position, Math.min(this.settings.data.graphics.viewDistance, this.weather.haze ? this.weather.haze[1] : Infinity));
    this.updateWeather(dt);
    this.updateSun();
    this.audio.update(drone, this.state !== 'flying', this.camera);
    this.haptics.update(dt, drone, this.state === 'flying');

    // render
    const cam = this.settings.data.camera;
    const fpv = (this.state === 'flying' || this.state === 'paused') && cam.mode === 'fpv';
    const fxMode = { off: 0, analog: 1, digital: 2 }[cam.fx];
    const tr = performance.now();
    this.r.renderer.info.reset();
    // Sempre renderiza num render target (profundidade de 24 bits garantida) e depois aplica o
    // pós-processamento; fora da câmera FPV o passe é só uma cópia com tone mapping. Direto na
    // tela, alguns Safari usam profundidade de 16 bits e a água "briga" com o fundo raso.
    this.scene.fog.color.copy(this.fogLinear);
    const vr = { scale: cam.vrScale, shift: cam.vrShift, distort: cam.vrDistort };
    const cp = this.camera.position, wy = this.kit.waterAt(cp.x, cp.z, cp.y), under = wy != null && cp.y < wy ? 1 : 0;
    this.r.render(this.scene, this.camera, fpv
      ? { active: true, fisheye: cam.fisheye, mode: fxMode, signal: this.signal, strength: cam.fxStrength, time: this.time, vignette: fxMode === 0 ? 0.15 : 0.4, under, vr }
      : { active: true, fisheye: 0, mode: 0, signal: 1, strength: 0, time: this.time, vignette: 0, under, vr });
    this.stats.renderMs = performance.now() - tr;
    if (this.shotRequest) { const fn = this.shotRequest; this.shotRequest = null; fn(this.r.dom); }

    const to = performance.now();
    const pos = drone.position(new THREE.Vector3());
    this.osd.draw({
      drone: (this.state === 'flying') ? drone : null,
      fps: this.fps, renderScale: this.r.scale, sticks, throttle: sticks.throttle,
      speed: drone.speed(), alt: pos.y - this.kit.heightAt(pos.x, pos.z) - 0.05,
      signal: this.signal, lap: this.lapInfo, hud: this.career.hud(), turtle: drone.turtle, nav: this.navInfo(),
    });
    this.stats.osdMs = performance.now() - to;
    this.r.dynamicResolution(dt);
    this.stats.frameMs = performance.now() - t0;
  }

  /** Seta para o próximo objetivo (portão, carro…): ângulo na tela e distância. */
  navInfo() {
    const p = this.nav;
    if (!p || this.state !== 'flying') return null;
    const v = _nav.copy(p).sub(this.camera.position);
    const dist = v.length();
    v.applyQuaternion(_navQ.copy(this.camera.quaternion).invert());
    return { dist, angle: Math.atan2(v.x, v.z < 0 ? Math.max(-v.z, Math.abs(v.y)) : v.y || 1e-3), ahead: v.z < 0 && Math.hypot(v.x, v.y) < -v.z * 0.5 };
  }

  handleActions(sticks) {
    const input = this.input, drone = this.drone, s = this.settings;
    if (s.data.input.armSwitch && input.released.has('arm') && drone.armed) drone.tryArm(sticks.throttle); // desligou a chave
    for (const a of input.pressed) {
      switch (a) {
        case 'pause': this.pause(); return;
        case 'arm':
          // primeira visita voando no teclado: Acro sem stick analógico é cruel, começa no Fácil
          if (s.firstRun && !this.kbTip && input.lastSource === 'keyboard' && !drone.armed) {
            this.kbTip = true;
            if (s.get('fc.mode') === 'acro') { s.set('fc.mode', 'easy'); this.ui.toast(t('Teclado: comecei no modo FÁCIL, que segura a altura sozinho. Tecla M troca o modo.'), 6000); }
          }
          // chave mantida (rádio): ligar = armar; teclado sempre alterna
          if (s.data.input.armSwitch && !input.keyActions.has('arm')) { if (!drone.armed) drone.tryArm(sticks.throttle); }
          else drone.tryArm(sticks.throttle);
          break;
        case 'reset': this.respawn(); break;
        case 'vr': this.toggleVR(); break;
        case 'camera': {
          const m = CAMS[(CAMS.indexOf(s.get('camera.mode')) + 1) % CAMS.length];
          s.set('camera.mode', m);
          this.rig.reset();
          this.osd.flash(t(CAM_LABEL[m]), 1.2);
          break;
        }
        case 'mode': {
          const m = MODES[(MODES.indexOf(s.get('fc.mode')) + 1) % MODES.length];
          s.set('fc.mode', m);
          this.osd.flash(t(MODE_LABEL[m]), 1.2);
          break;
        }
        case 'tiltUp': s.set('camera.uptilt', Math.min(70, s.get('camera.uptilt') + 5)); this.osd.flash(t('Câmera {deg}°', { deg: s.get('camera.uptilt') }), 0.8); break;
        case 'tiltDown': s.set('camera.uptilt', Math.max(-10, s.get('camera.uptilt') - 5)); this.osd.flash(t('Câmera {deg}°', { deg: s.get('camera.uptilt') }), 0.8); break;
        case 'fovUp': s.set('camera.fov', Math.min(160, s.get('camera.fov') + 5)); this.osd.flash(`FOV ${s.get('camera.fov')}°`, 0.8); break;
        case 'fovDown': s.set('camera.fov', Math.max(60, s.get('camera.fov') - 5)); this.osd.flash(`FOV ${s.get('camera.fov')}°`, 0.8); break;
      }
    }
  }

  afterPhysics(dt) {
    const drone = this.drone;
    const pos = drone.position(new THREE.Vector3());
    // distância até o chão (efeito solo / vento)
    const ray = new RAPIER.Ray({ x: pos.x, y: pos.y, z: pos.z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 50, true, undefined, undefined, undefined, drone.body);
    drone.groundDist = hit ? hit.timeOfImpact : 50;
    drone.updateWind(dt, this.time);
    this.checkWater(dt, pos);

    // sinal de vídeo: distância + obstáculos entre piloto e drone
    this.signalTimer -= dt;
    if (this.signalTimer <= 0) {
      this.signalTimer = 0.2;
      // o melhor entre o piloto e as repetidoras do cenário (ex.: antena no pico do Vale)
      const range = this.settings.get('world.videoRange');
      const pp = this.pilotPos;
      const rx = [{ x: pp.x, y: this.kit.heightAt(pp.x, pp.z) + 2, z: pp.z }, ...(this.info.relays || [])];
      let best = 0;
      for (const from of rx) {
        const dx = pos.x - from.x, dy = pos.y - from.y, dz = pos.z - from.z;
        const dist = Math.hypot(dx, dy, dz);
        let blocked = 0;
        if (dist > 1) {
          const r = new RAPIER.Ray(from, { x: dx / dist, y: dy / dist, z: dz / dist });
          const h = this.world.castRay(r, dist - 0.4, true, undefined, undefined, undefined, drone.body);
          if (h) blocked = THREE.MathUtils.clamp((dist - h.timeOfImpact) / 60, 0.12, 0.4);
        }
        best = Math.max(best, THREE.MathUtils.clamp(1 - Math.pow(dist / range, 2) - blocked, 0, 1));
      }
      this.signalTarget = this.wet ? 0 : best; // debaixo d'água o vídeo morre na hora
    }
    this.signal += ((this.signalTarget ?? 1) - this.signal) * Math.min(1, dt * 4);

    // eventos do drone (várias batidas no mesmo frame viram uma só, com a maior intensidade)
    let bump = 0;
    for (const ev of drone.events.splice(0)) {
      if (ev === 'arm') { this.osd.flash(t('ARMADO'), 1, '#7dff7a'); this.audio.beep(2000, 0.07, 2); this.haptics.tick('arm'); }
      else if (ev === 'disarm') { this.osd.flash(t('DESARMADO'), 1, '#ffd24a'); this.audio.beep(1200, 0.12, 1); this.haptics.tick('disarm'); }
      else if (ev === 'armBlocked') { this.osd.flash(t('Abaixe o throttle para armar'), 1.5, '#ffd24a'); this.audio.beep(600, 0.15, 1); }
      else if (ev === 'righted') { this.osd.flash(t('DESVIRADO! {btn} para armar', { btn: this.actionLabel('arm', t('Espaço')) }), 2.5, '#7dff7a'); this.haptics.tick('arm'); }
      else if (ev === 'crash') {
        if (this.wet) continue; // a queda na água tem aviso e som próprios
        this.audio.crash(drone.lastImpact);
        this.haptics.crash();
        const mode = this.settings.get('world.crashMode');
        this.osd.flash(mode === 'reset' ? 'CRASH!' : t('CRASH! {btn} para resetar', { btn: this.actionLabel('reset', 'R') }), 2.2, '#ff5c5c');
      } else if (ev?.type === 'hit') bump = Math.max(bump, ev.impact);
    }
    if (bump > 0 && !drone.crashed) { this.audio.crash(bump * 0.4); this.haptics.impact(bump); }
    if (drone.crashed) {
      drone.crashTime += dt;
      if (this.settings.get('world.crashMode') === 'reset' && drone.crashTime > 1.3) this.respawn();
    }
    this.career.update(dt, drone, pos);
    if (!drone.crashed && this.info.lava?.(pos) && this.settings.get('world.crashMode') !== 'none') this.burn(drone, pos);
    // queda para fora do mapa
    if (pos.y < -50) this.respawn();

    if (this.info.update && this.settings.data.game.goals !== false) this.lapInfo = this.info.update(dt, drone, pos, this) || null;
    else { this.lapInfo = null; this.nav = null; }
  }

  /** Encostou na lava: queima na hora. */
  burn(drone, pos) {
    drone.crash(20);
    this.audio.splash(1);
    this.haptics.crash();
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 4; this.kit.particles.emit({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 6, vz: Math.sin(a) * v, life: 0.7 + Math.random() * 0.8, size: 0.4, grow: 0.8, r: i % 3 ? 2.6 : 0.3, g: i % 3 ? 1 : 0.28, b: 0.2, a: 0.8, drag: 1, gr: 3 }); }
    this.osd.flash(t('VIROU CHURRASCO! {btn} para resetar', { btn: this.actionLabel('reset', 'R') }), 3, '#ff8a3c');
  }

  /** Cair na água: motores morrem, o drone boia devagar e o vídeo some até o reset. */
  checkWater(dt, pos) {
    const drone = this.drone, y = this.kit.waterAt(pos.x, pos.z, pos.y);
    if (y == null || pos.y > y - 0.03 || this.settings.get('world.crashMode') === 'none') {
      if (this.wet && (y == null || pos.y > y + 0.5)) this.wet = false;
      return;
    }
    if (!this.wet) {
      const v = drone.speed();
      this.wet = true;
      this.signalTimer = 0;
      drone.crash(v);
      this.kit.particles?.splash(pos.x, y, pos.z, Math.min(2.2, 0.6 + v * 0.09));
      this.audio.splash(Math.min(1, 0.3 + v / 25));
      this.haptics.crash();
      this.osd.flash(t('CAIU NA ÁGUA! {btn} para resetar', { btn: this.actionLabel('reset', 'R') }), 3, '#6fd3ff');
    }
    // arrasto forte da água + leve empuxo: afunda um pouco e fica boiando perto da superfície
    const v = drone.body.linvel(), k = Math.exp(-dt * 5), up = (y - 0.15 - pos.y) * 2.5;
    drone.body.setLinvel({ x: v.x * k, y: v.y * k + up * (1 - k), z: v.z * k }, true);
    const w = drone.body.angvel();
    drone.body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true);
  }

  /** Chuva/neve em volta da câmera, farol do drone e relâmpagos. */
  updateWeather(dt) {
    const cam = this.camera;
    if (this.fall && this.state !== 'paused') {
      if ((this.roofT = (this.roofT ?? 0) - dt) <= 0) {
        this.roofT = 0.25;
        const p = cam.position;
        this.roofed = !!this.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 0.3, z: p.z }, { x: 0, y: 1, z: 0 }), 45, true, undefined, undefined, undefined, this.drone?.body);
      }
      this.fall.update(dt, cam.position, this.roofed);
    }
    if (this.lamp) {
      const q = this.model.quaternion, fwd = _nav.set(0, 0, -1).applyQuaternion(this.state === 'menu' ? cam.quaternion : q);
      if (this.state === 'menu') this.lamp.position.copy(cam.position); else this.lamp.position.copy(this.model.position).addScaledVector(fwd, 0.15);
      // aponta para onde a câmera inclinada olha
      this.lamp.target.position.copy(this.lamp.position).addScaledVector(this.settings.data.camera.mode === 'fpv' && this.state !== 'menu' ? _nav.set(0, 0, -1).applyQuaternion(cam.quaternion) : fwd, 10);
      this.lamp.target.updateMatrixWorld();
    }
    if (this.weather.id === 'rain') {
      if ((this.flashT -= dt) < 0) { this.flashT = 9 + Math.random() * 16; this.flashK = 1; this.thunder = 0.5 + Math.random() * 2.5; }
      this.flashK = Math.max(0, this.flashK - dt * 3.2);
      const k = this.flashK > 0 ? this.flashK * (0.55 + 0.45 * Math.sin(this.flashK * 26)) : 0;
      this.hemi.intensity = this.hemiBase * (1 + k * 3.4);
      this.scene.backgroundIntensity = this.sky.exposure * (this.weather.exposure ?? 1) * (1 + k * 1.6);
      if (this.thunder != null && (this.thunder -= dt) <= 0) { this.thunder = null; if (this.state === 'flying' && this.settings.data.audio.scene !== false) this.audio.crash(9, 190, 2.6); }
    }
  }

  updateSun() {
    if (!this.sun) return;
    const target = this.state === 'menu' ? this.info.spawn.pos : this.camera.position;
    const snap = 4;
    const tx = Math.round(target.x / snap) * snap, tz = Math.round(target.z / snap) * snap;
    this.sun.target.position.set(tx, target.y, tz);
    this.sun.position.set(tx, target.y, tz).addScaledVector(this.sunDir, 250);
    this.sun.target.updateMatrixWorld();
  }
}

const game = new Game();
window.__fpv = game;
game.init().catch(err => {
  console.error(err);
  const el = document.getElementById('fatal');
  el.hidden = false;
  el.innerHTML = `<h2>${t('Não deu para abrir o 3D')}</h2>
    <p>${t('O DiveProp precisa de <b>WebGL2</b>. Quase sempre resolve:')}</p>
    <ul><li>${t('atualizar o navegador ou abrir em outro (Chrome, Edge, Firefox ou Safari);')}</li>
    <li>${t('ligar a <b>aceleração de hardware</b> nas configurações do navegador;')}</li>
    <li>${t('no celular, abrir o link no navegador em vez de dentro de um app (Instagram, Facebook…);')}</li>
    <li>${t('em Macs antigos, usar o Safari.')}</li></ul>
    <details><summary>${t('Detalhes do erro')}</summary><code></code></details>`;
  el.querySelector('code').textContent = String(err?.message || err);
  document.getElementById('ui').classList.remove('open');
});
