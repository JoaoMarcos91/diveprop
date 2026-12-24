// Carreira do piloto: XP e nível, estrelas de cada cenário, medalhas, pinturas do drone e o desafio
// do dia. Tudo fica em settings.data.game.pilot (vai junto com a conta).
import { t, tk, getLang } from './i18n.js';
import { SCENES } from './scenes/index.js';

export const STARS = 10; // por cenário
const TITLES = [[1, tk('Novato')], [3, tk('Aprendiz')], [5, tk('Piloto')], [8, tk('Freestyler')], [12, tk('Acrobata')], [16, tk('Ás')], [21, tk('Mestre')], [28, tk('Lenda')]];

/** Pinturas do drone: liberadas por nível. */
export const SKINS = [
  { lvl: 1, name: tk('Clássico'), frame: '#1a1a1c', bell: '#d2321e', batt: '#2b6fd6', prop: '#f0f0f0' },
  { lvl: 2, name: tk('Laranja'), frame: '#1a1a1c', bell: '#ff7a1a', batt: '#ff7a1a', prop: '#ff9a3c' },
  { lvl: 4, name: tk('Gelo'), frame: '#dfe6ec', bell: '#4ac3ff', batt: '#eef4f8', prop: '#9fe0ff' },
  { lvl: 6, name: tk('Brasil'), frame: '#0f7a3a', bell: '#ffd21e', batt: '#1f4fb0', prop: '#ffe14a' },
  { lvl: 9, name: tk('Neon'), frame: '#17121f', bell: '#ff2bc8', batt: '#12d4ff', prop: '#ff5ce0', glow: true },
  { lvl: 13, name: tk('Tóxico'), frame: '#10140c', bell: '#9dff1e', batt: '#3a4a14', prop: '#b8ff4a', glow: true },
  { lvl: 18, name: tk('Magma'), frame: '#1c0d08', bell: '#ff3a0a', batt: '#5a1405', prop: '#ff7a2a', glow: true },
  { lvl: 25, name: tk('Ouro'), frame: '#c89a2c', bell: '#fff0b0', batt: '#1a1a1c', prop: '#ffd860' },
];

const need = n => 150 * n * (n - 1); // XP total para chegar ao nível n
export function levelOf(xp) {
  let n = 1;
  while (xp >= need(n + 1)) n++;
  return { n, title: [...TITLES].reverse().find(q => n >= q[0])[1], from: need(n), to: need(n + 1), k: (xp - need(n)) / (need(n + 1) - need(n)) };
}

const COMBO = [1500, 5000, 15000], CHASE = [500, 2000, 6000], DIVE = [20, 35, 48], STAR = [4, 7, STARS];
export const fmtTime = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
export const fmtNum = n => Math.round(n).toLocaleString(getLang() === 'en' ? 'en' : 'pt-BR');

/** As três medalhas de um cenário: [{ kind, label, value, tier 0..3, goals }]. */
export function medals(settings, def) {
  const g = settings.data.game, p = g.pilot, id = def.id;
  const up = (v, goals) => goals.filter(x => v >= x).length;
  const list = [
    { kind: 'stars', label: tk('Estrelas'), value: (p.stars[id] || []).length, goals: STAR, show: v => `${v}/${STARS}` },
    { kind: 'combo', label: tk('Melhor combo'), value: p.combos[id] || 0, goals: COMBO, show: fmtNum },
  ];
  if (def.laps) { const v = g.bestLaps?.[id] || 0; list.push({ kind: 'lap', label: tk('Melhor volta'), value: v, goals: def.laps, show: v => (v ? fmtTime(v) : '—'), tier: v ? def.laps.filter(x => v <= x).length : 0 }); }
  else if (def.dive) list.push({ kind: 'dive', label: tk('Maior dive'), value: p.dives[id] || 0, goals: def.dive === true ? DIVE : def.dive, show: v => `${Math.round(v)} m` });
  else list.push({ kind: 'chase', label: tk('Perseguição'), value: g.bestChase?.[id] || 0, goals: CHASE, show: fmtNum });
  for (const m of list) m.tier ??= up(m.value, m.goals);
  return list;
}

export function totals(settings) {
  let stars = 0, n = 0, gold = 0;
  for (const s of SCENES) { for (const m of medals(settings, s)) { if (m.tier) n++; if (m.tier === 3) gold++; } stars += (settings.data.game.pilot.stars[s.id] || []).length; }
  return { stars, starsMax: SCENES.length * STARS, medals: n, gold, medalsMax: SCENES.length * 3 };
}

export const MEDAL_XP = [0, 120, 260, 500];

// ---------------------------------------------------------------- desafio do dia
const hash = n => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Mesmo desafio para todo mundo no mesmo dia: cenário + clima + objetivo. */
export function daily(date = today()) {
  const seed = date.split('-').reduce((a, b) => a * 37 + Number(b), 7), h = k => hash(seed * 31 + k);
  const def = SCENES[h(1) % SCENES.length];
  const weather = def.indoor || def.noWeather ? 'normal' : ['normal', 'sunset', 'night', 'rain', 'fog', 'snow'][h(2) % 6];
  const kinds = ['combo', 'stars', 'tricks', def.laps || def.dive ? 'tricks' : 'chase'], kind = kinds[h(3) % 4], tier = h(4) % 3;
  const goal = { combo: [1500, 3000, 5000], stars: [4, 6, 8], tricks: [12, 20, 30], chase: [400, 800, 1500] }[kind][tier];
  return { date, def, weather, kind, goal, xp: 300 + tier * 150 };
}

export function dailyText(d) {
  return {
    combo: () => t('Faça um combo de {n} pontos', { n: fmtNum(d.goal) }),
    stars: () => t('Pegue {n} estrelas no mesmo voo', { n: d.goal }),
    tricks: () => t('Faça {n} manobras no mesmo voo', { n: d.goal }),
    chase: () => t('Some {n} pontos numa perseguição', { n: fmtNum(d.goal) }),
  }[d.kind]();
}
