// Cenário: Castelo do Dragão — castelo de pedra no alto do morro com fosso, muralhas, salão oco,
// torre de 70 m para mergulhar (com o tesouro no fundo), vila com moinho e igreja, aqueduto,
// trabucos em ação e um dragão voando em volta (o alvo da perseguição).
import * as THREE from 'three';
import { fbm } from '../kit.js';
import { V, smooth, scatter, wall, gableRoof, gableEnd, rubble } from './common.js';
import { Model, Path, spawnModel } from '../movers.js';
import { cruise, placeStill, cow } from '../vehicles.js';
import { people, walkers, flags, birds, glows, smoke } from '../life.js';
import { dragon, knight } from '../creatures.js';
import { chase } from '../chase.js';
import { tk } from '../i18n.js';

const TOP = 16, WY = -1.3;             // chão do pátio e nível do fosso
const ST = 'plaster', DK = 'rockGray'; // pedra clara e escura

/** Torre redonda oca: openings = [{ a (ângulo), w (gomos), y0, y1 }]. Cada gomo é uma parede reta. */
export function roundTower(kit, cx, cz, { y0, h, r, t = 0.7, seg = 14, openings = [], mat = ST, crown = true, floor = false }) {
  const step = Math.PI * 2 / seg, len = 2 * r * Math.tan(step / 2) + 0.06;
  for (let i = 0; i < seg; i++) {
    const a = (i + 0.5) * step, holes = openings.filter(o => { let d = Math.abs(((a - o.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d < (o.w || 1) * step / 2; }).map(o => [o.y0, o.y1]).sort((p, q) => p[0] - q[0]);
    let y = 0;
    const put = (ya, yb) => { if (yb - ya > 0.05) kit.box(mat, cx + Math.cos(a) * r, y0 + (ya + yb) / 2, cz + Math.sin(a) * r, t, yb - ya, len, { ry: -a }); };
    for (const [ha, hb] of holes) { put(y, ha); y = hb; }
    put(y, h);
    if (crown) { kit.box(DK, cx + Math.cos(a) * (r + 0.25), y0 + h - 0.4, cz + Math.sin(a) * (r + 0.25), t + 0.7, 0.8, len * 1.08, { ry: -a }); if (i % 2) kit.box(mat, cx + Math.cos(a) * (r + 0.35), y0 + h + 0.55, cz + Math.sin(a) * (r + 0.35), t * 0.8, 1.2, len * 0.95, { ry: -a }); }
  }
  if (floor) kit.cyl('wood', cx, y0 + h - 1.2, cz, r - t / 2, r - t / 2, 0.3, { seg });
}

export function buildCastle(kit, settings) {
  const R = kit.rand, veg = settings.get('graphics.vegetation'), halos = [], pools = [];
  const causeway = z => THREE.MathUtils.lerp(TOP, 1.2, smooth(50, 112, z));
  const height = (x, z) => {
    const d = Math.hypot(x, z), n = fbm(x / 26, z / 26, 3, 5);
    const plain = 1 + fbm(x / 90, z / 90, 2, 3) * 3 * smooth(120, 200, d) + smooth(230, 420, d) * (18 + Math.max(0, fbm(x / 130, z / 130, 3, 19) + 0.25) * 150);
    let h = THREE.MathUtils.lerp(TOP, plain, smooth(58 + n * 5, 90 + n * 7, d));
    h -= 7 * smooth(94, 99, d) * smooth(114, 108, d);              // fosso
    const vil = Math.max(Math.abs(x) - 74, Math.abs(z - 160) - 38); // vila plana
    h = THREE.MathUtils.lerp(1.1, h, smooth(0, 26, vil) * 1);
    const road = smooth(9, 4.5, Math.abs(x)) * smooth(40, 46, z) * smooth(126, 118, z);
    return THREE.MathUtils.lerp(h, causeway(z), z > 92 && z < 117 ? 0 : road);
  };
  kit.terrain({
    size: 900, res: 260, height,
    splat: (x, z) => Math.max(smooth(60, 50, Math.hypot(x, z)) * 0.85, smooth(4.5, 2.6, Math.abs(x)) * (z > 40 ? 1 : 0), smooth(3.4, 2, Math.abs(z - 160)) * (Math.abs(x) < 72 ? 1 : 0), Math.max(0, fbm(x / 22, z / 22, 2, 6) - 0.32)),
    tint: (x, z) => 0.92 + 0.22 * fbm(x / 45, z / 45, 2, 8), texA: 'grass', texB: 'dirt', strata: ['0.62, 0.60, 0.57', '0.86, 0.83, 0.78', '1.0, 0.97, 0.92'],
  });
  const H = kit.heightAt;
  kit.water({ radius: 113, y: WY, color: '#2c5a50', opacity: 0.92, ripple: 7, speed: 0.6, depth: 8 });

  // ---------------------------------------------------------------- muralha de oito lados com torres
  const RW = 50, vert = i => { const a = (i + 0.5) / 8 * Math.PI * 2; return V(Math.cos(a) * RW, 0, Math.sin(a) * RW); };
  for (let i = 0; i < 8; i++) {
    const a = vert(i), b = vert((i + 1) % 8), L = a.distanceTo(b), ry = Math.atan2(-(b.z - a.z), b.x - a.x), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, out = V(mx, 0, mz).normalize(), gate = i === 1; // lado de +z
    const part = (u0, u1, y, h) => kit.box(ST, a.x + (b.x - a.x) * (u0 + u1) / 2, TOP - 1 + y + h / 2, a.z + (b.z - a.z) * (u0 + u1) / 2, L * (u1 - u0), h, 2.4, { ry });
    if (gate) { part(0, 0.4, 0, 11); part(0.6, 1, 0, 11); } else part(0, 1, 0, 11);
    for (let k = 0; k < 17; k++) { const u = (k + 0.5) / 17; if (gate && Math.abs(u - 0.5) < 0.13) continue; kit.box(ST, a.x + (b.x - a.x) * u + out.x * 0.9, TOP + 10.8, a.z + (b.z - a.z) * u + out.z * 0.9, L / 34, 1.5, 0.6, { ry }); }
    // torre no canto: metade delas é oca, com porta para o pátio e janela alta
    const ang = Math.atan2(a.z, a.x), open = i % 2 === 0;
    roundTower(kit, a.x, a.z, { y0: TOP - 2, h: open ? 25 : 19, r: 4.6, openings: open ? [{ a: ang + Math.PI, w: 3, y0: 2, y1: 6.4 }, { a: ang, w: 2, y0: 15, y1: 19 }, { a: ang + Math.PI / 2, w: 1, y0: 13, y1: 15.4 }] : [] });
    if (!open) { kit.cyl('roofTiles', a.x, TOP + 21, a.z, 0.1, 6.2, 8, { seg: 14 }); kit.cyl('wood', a.x, TOP + 26.5, a.z, 0.06, 0.08, 4, { seg: 5 }); }
  }
  flags(kit, [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const p = vert(i), open = i % 2 === 0; if (open) kit.cyl('wood', p.x + 4, TOP + 26, p.z, 0.06, 0.08, 6, { seg: 5 }); return { x: p.x + (open ? 4 : 0), y: open ? TOP + 28.8 : TOP + 28.3, z: p.z, w: 3, h: 1.7, color: i % 3 ? '#b8262c' : '#e8b22a', color2: '#e8b22a' }; }));
  // portão: duas torres, arco, grade meio aberta, ponte levadiça e estandartes
  {
    const z = RW * Math.cos(Math.PI / 8);
    for (const s of [-1, 1]) { roundTower(kit, s * 7.4, z + 1, { y0: TOP - 2, h: 21, r: 3.4, seg: 12 }); kit.cyl('roofTiles', s * 7.4, TOP + 21.8, z + 1, 0.1, 4.6, 6, { seg: 12 }); kit.box('canvasRed', s * 7.4, TOP + 10, z + 4.6, 2, 6.5, 0.08, { collide: false }); kit.box('canvasYellow', s * 7.4, TOP + 10.6, z + 4.66, 0.9, 0.9, 0.06, { rz: Math.PI / 4, collide: false }); }
    kit.box(ST, 0, TOP + 9.4, z, 9, 5.6, 3.4); for (const s of [-1, 1]) kit.box(ST, s * 3.2, TOP + 5.9, z, 2.4, 2.4, 3.3, { rz: s * 0.7 });
    for (let x = -3; x <= 3; x += 1) kit.box('steelRust', x, TOP + 7.4, z + 1.2, 0.14, 3.6, 0.14); kit.box('steelRust', 0, TOP + 6.4, z + 1.2, 6.8, 0.14, 0.14);
    kit.box('wood', 0, 1.35, 105, 6.4, 0.5, 27, {}); for (const s of [-1, 1]) { kit.beam('wood', V(s * 3, 1.5, 92), V(s * 3, 1.5, 118), 0.14); for (let q = 93; q < 119; q += 4) kit.cyl('wood', s * 3, 2.1, q, 0.1, 0.1, 1.4, { seg: 5 }); for (const q of [98, 105, 112]) kit.cyl(DK, s * 2.4, -2.4, q, 0.8, 1, 7.4, { seg: 8 }); kit.beam('wood', V(s * 3, 2.7, 92), V(s * 3, 2.7, 118), 0.08); }
  }

  // tochas: fogo + luz
  const torch = (x, y, z) => { kit.cyl('wood', x, y - 0.5, z, 0.09, 0.05, 1, { seg: 5, collide: false }); kit.cyl('neonGold', x, y + 0.1, z, 0.03, 0.14, 0.34, { seg: 6, collide: false }); halos.push({ x, y: y + 0.2, z, r: kit.dark ? 3.4 : 1.6, color: '#ff9a3a', k: kit.dark ? 0.8 : 0.5 }); };
  // ---------------------------------------------------------------- salão nobre: oco, com janelas altas e portas abertas
  {
    const x = -20, z = -6, w = 17, d = 34, h = 11, o = { y0: TOP - 0.3, h, t: 0.8, bay: 5.6, pillar: 2.2, windows: [[3.4, 9]], winWidth: 0.8 };
    for (const s of [-1, 1]) wall(kit, ST, V(x + s * w / 2, 0, z - d / 2), V(x + s * w / 2, 0, z + d / 2), o);
    for (const s of [-1, 1]) { wall(kit, ST, V(x - w / 2, 0, z + s * d / 2), V(x + w / 2, 0, z + s * d / 2), { ...o, bay: 5.7, windows: [[5, 8]], door: { bays: [1], h: 6.6 } }); gableEnd(kit, ST, x, z + s * d / 2, w, TOP + h - 0.3, 8, { t: 0.8 }); for (const e of [-1, 1]) kit.cyl(ST, x + e * w / 2, TOP + 9, z + s * d / 2, 1.3, 1.5, 19, { seg: 8 }); }
    gableRoof(kit, 'roofTiles', x, z, w, d, TOP + h - 0.3, 8, { over: 0.7, t: 0.3 });
    kit.box('wood', x, TOP + 0.02, z, w - 1, 0.1, d - 1); kit.box('canvasRed', x, TOP + 0.09, z, 2.6, 0.04, d - 2, { collide: false });
    for (const q of [-9, 0, 9]) { kit.box('wood', x, TOP + h - 0.2, z + q, w, 0.4, 0.4); for (const s of [-1, 1]) kit.beam('wood', V(x + s * w / 2, TOP + h, z + q), V(x, TOP + h + 7, z + q), 0.18, { square: true }); }
    for (const s of [-1, 1]) for (const q of [-7, 3]) { kit.box('wood', x + s * 4.6, TOP + 0.9, z + q, 1.4, 0.12, 8); kit.box('wood', x + s * 4.6, TOP + 0.45, z + q, 0.8, 0.8, 7); }
    // lustres: argolas para passar
    const ch = new Model(); ch.geo('#8a6a3a', new THREE.TorusGeometry(1.5, 0.09, 5, 18), 0, 0, 0, { rx: Math.PI / 2 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ch.box('!#ffd890', Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5, 0.1, 0.26, 0.1); } for (const a of [0, 2.1, 4.2]) ch.beam('#3a3028', [Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5], [0, 3.6, 0], 0.03, 3);
    for (const q of [-9, 0, 9]) { const c = spawnModel(kit, ch.build(), { shadow: false }); c.position.set(x, TOP + 7.4, z + q); halos.push({ x, y: TOP + 7.6, z: z + q, r: 5, color: '#ffb860', k: 0.35 }); }
    for (const s of [-1, 1]) for (const q of [-11.2, 0, 11.2]) torch(x + s * (w / 2 - 0.7), TOP + 3, z + q);
    pools.push({ x, y: TOP + 0.13, z, r: 13, color: '#ffa850', k: 0.3 });
    kit.box('canvasYellow', x, TOP + 1, z - d / 2 + 2.6, 0.01, 0.01, 0.01, { collide: false });
  }
  // ---------------------------------------------------------------- torre do dragão: 70 m, oca, tesouro no fundo
  const TX = 21, TZ = -20;
  {
    const h = 70, r = 7.4, op = [{ a: Math.PI * 0.75, w: 3, y0: 0, y1: 5.6 }];
    for (let k = 0; k < 9; k++) op.push({ a: k * 2.2, w: k % 3 === 2 ? 2 : 1, y0: 12 + k * 6, y1: 12 + k * 6 + (k % 3 === 2 ? 4 : 2.6) });
    roundTower(kit, TX, TZ, { y0: TOP - 1, h, r, t: 0.9, seg: 18, openings: op });
    kit.cyl(DK, TX, TOP - 0.2, TZ, r + 1.4, r + 2, 1.6, { seg: 18 }); // embasamento (com degrau até a porta)
    for (let k = 0; k < 40; k++) { const a = k * 0.42, y = TOP + 6 + k * 1.55; kit.box('wood', TX + Math.cos(a) * (r - 1.05), y, TZ + Math.sin(a) * (r - 1.05), 1.3, 0.16, 1.5, { ry: -a }); } // escada em caracol
    for (let y = 10; y < h; y += 11) { torch(TX + Math.cos(y) * (r - 0.7), TOP + y, TZ + Math.sin(y) * (r - 0.7)); halos.push({ x: TX, y: TOP + y, z: TZ, r: 6, color: '#ff9a40', k: 0.12 }); }
    const g = new Model(); for (let i = 0; i < 80; i++) { const a = R() * 6.28, q = Math.sqrt(R()) * 4.2, y = (1 - q / 4.4) * 1.5; if (i % 7) g.cyl(i % 3 ? '#ffc83c' : '#e8a020', Math.cos(a) * q, y * R(), Math.sin(a) * q, 0.24, 0.24, 0.07, { rx: R() * 0.9, rz: R() * 0.9, seg: 8 }); else g.geo(['#ff3d6a', '#30b0ff', '#3fcf6a', '#b060ff'][i % 4], new THREE.OctahedronGeometry(0.22), Math.cos(a) * q, y + 0.1, Math.sin(a) * q); }
    g.geo('#e8b02a', new THREE.SphereGeometry(4.2, 16, 6, 0, 6.3, 0, 1.2), 0, -2.5, 0).box('#6a3a1e', 2.6, 0.7, 1.4, 1.5, 0.9, 1, { ry: 0.6 }).box('#ffd860', 2.6, 1.0, 1.4, 1.54, 0.12, 1.04, { ry: 0.6 });
    const pile = spawnModel(kit, g.build(), { shadow: false }); pile.position.set(TX, TOP + 0.6, TZ); halos.push({ x: TX, y: TOP + 2, z: TZ, r: 7, color: '#ffc040', k: 0.5 }); kit.cyl('sand', TX, TOP + 0.9, TZ, 1.6, 4.2, 1, { seg: 12, collide: true });
    people(kit, [{ x: TX - 6.5, y: TOP + 0.7, z: TZ + 9.5, ry: 2.2 }, { x: TX - 9.5, y: TOP + 0.7, z: TZ + 6.5, ry: 2.2 }]);
  }
  // ---------------------------------------------------------------- pátio: poço, barracas, bonecos de treino, feno, catapulta quebrada
  {
    kit.cyl(DK, 6, TOP + 0.5, 12, 1.5, 1.6, 1.2, { seg: 12, open: true }); for (const s of [-1, 1]) kit.cyl('wood', 6 + s * 1.3, TOP + 1.8, 12, 0.09, 0.09, 3, { seg: 5 }); kit.cyl('roofTiles', 6, TOP + 3.9, 12, 0.1, 2.2, 1.2, { seg: 4 });
    for (const [x, z, c, ry] of [[22, 14, 'canvasRed', 0.3], [28, 4, 'canvasYellow', 1.2], [12, 26, 'canvasBlue', -0.2], [-2, 24, 'canvasRed', 0.1]]) { kit.box('wood', x, TOP + 0.6, z, 3.4, 1.1, 1.6, { ry }); kit.box(c, x, TOP + 3, z, 4, 0.1, 3, { ry, rx: 0.2 }); for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = V(a * 1.8, 0, b * 1.2).applyAxisAngle(V(0, 1, 0), ry); kit.cyl('wood', x + p.x, TOP + 1.5, z + p.z, 0.06, 0.06, 3, { seg: 5 }); } }
    for (const x of [-6, -3, 0]) { kit.cyl('wood', x + 2, TOP + 1, -30, 0.08, 0.1, 2, { seg: 5 }); kit.box('hay', x + 2, TOP + 1.6, -30, 0.5, 0.9, 0.3); kit.box('wood', x + 2, TOP + 1.8, -30, 1.4, 0.08, 0.08); kit.cyl('hay', x + 2, TOP + 2.3, -30, 0.2, 0.2, 0.36, { seg: 8 }); }
    for (const [x, z] of [[30, -4], [31.6, -3], [30.6, -3.4], [-34, 18], [-35.5, 19]]) kit.cyl('hay', x, TOP + 0.6, z, 0.7, 0.7, 1.2, { seg: 12, rx: Math.PI / 2 });
    rubble(kit, -36, -20, 4, 16, () => TOP, [DK, ST]);
    people(kit, scatter(R, 26, -34, -34, 34, 38, (x, z) => Math.hypot(x, z) < 40 && Math.hypot(x - TX, z - TZ) > 11 && !(x < -10 && x > -30 && z > -25 && z < 13)).map(p => ({ ...p, y: TOP })));
    for (const s of [-1, 1]) for (const z of [20, 34]) { kit.cyl('wood', s * 5, TOP + 1.3, z, 0.1, 0.12, 2.6, { seg: 5 }); torch(s * 5, TOP + 2.9, z); if (kit.dark) pools.push({ x: s * 5, y: TOP + 0.08, z, r: 7, color: '#ff9a40', k: 0.5 }); }
  }
  // ---------------------------------------------------------------- vila: casas de madeira e taipa, igreja, moinho
  const roofs = [];
  {
    const house = (x, z, w, d, h, ry) => {
      const c = Math.cos(ry), s = Math.sin(ry), y = H(x, z) - 0.2, P = (lx, lz) => V(x + c * lx + s * lz, 0, z - s * lx + c * lz);
      kit.box(DK, x, y + 0.4, z, w + 0.3, 0.9, d + 0.3, { ry }); kit.box('plasterDamaged', x, y + h / 2 + 0.4, z, w, h, d, { ry });
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { const p = P(a * (w / 2 - 0.1), b * (d / 2 + 0.03)); kit.box('barnWood', p.x, y + h / 2 + 0.5, p.z, 0.22, h, 0.14, { ry, collide: false }); }
      for (const b of [-1, 1]) { const p = P(0, b * (d / 2 + 0.03)); kit.box('barnWood', p.x, y + h * 0.55, p.z, w, 0.2, 0.14, { ry, collide: false }); const q = P(w * 0.26, b * (d / 2 + 0.06)); kit.box(kit.dark ? 'lampOn' : 'glass', q.x, y + h * 0.36, q.z, 0.9, 0.9, 0.1, { ry, collide: false }); if (kit.dark) halos.push({ x: q.x, y: y + h * 0.36, z: q.z, r: 2, color: '#ffc070', k: 0.4 }); }
      const rise = w * 0.5, ang = Math.atan2(rise, w / 2), len = (w / 2 + 0.6) / Math.cos(ang);
      const e = new THREE.Euler(0, ry, 0, 'YXZ');
      for (const q of [-1, 1]) { const p = P(q * (w / 4 + 0.15), 0); kit.box('roofTiles', p.x, y + h + rise / 2 + 0.35, p.z, len, 0.22, d + 1, { ry: e.y, rz: -q * ang }); }
      for (const q of [-1, 1]) { const p = P(0, q * d / 2); const g = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]), geo = new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }); geo.translate(0, 0, -0.1); kit.addGeometry('plasterDamaged', geo, new THREE.Matrix4().compose(V(p.x, y + h + 0.4, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1))); }
      const p = P(w * 0.28, d * 0.25); kit.box(DK, p.x, y + h + rise * 0.75, p.z, 0.9, rise + 1, 0.9, { ry }); roofs.push([p.x, y + h + rise * 1.3 + 0.8, p.z]);
    };
    [[-52, 146, 8, 10, 0], [-34, 148, 7, 9, 0.1], [-18, 146, 7.5, 9, 0], [18, 147, 8, 10, 0], [35, 146, 7, 9, -0.1], [-56, 174, 7, 9, 0], [-38, 175, 8, 10, 0.05], [-16, 174, 7, 9, 0], [17, 175, 7.5, 9, 0], [36, 173, 8, 10, 0.1], [54, 176, 7, 9, 0]].forEach(([x, z, w, d, ry], i) => house(x, z, w, d, 3.6 + (i % 3) * 1.2, ry + (i % 4 === 1 ? Math.PI / 2 : 0)));
    roofs.filter((_, i) => i % 2 === 0).forEach(([x, y, z]) => smoke(kit, { x, y, z, rate: 2.4, size: 0.7, a: 0.24, near: 170 }));
    // igreja com torre do sino vazada
    const cx = 56, cz = 146, y = H(cx, cz) - 0.2;
    kit.box(ST, cx, y + 3.5, cz + 3, 8, 7, 14); gableRoof(kit, 'roofTiles', cx, cz + 3, 8, 14, y + 7, 5); gableEnd(kit, ST, cx, cz + 10, 8, y + 7, 5);
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box(ST, cx + a * 2.1, y + 9, cz - 7 + b * 2.1, 1.2, 18, 1.2); for (const [h0, hh] of [[0, 5], [8, 2]]) for (const s of [-1, 1]) { kit.box(ST, cx + s * 2.1, y + h0 + hh / 2, cz - 7, 1, hh, 3.4); kit.box(ST, cx, y + h0 + hh / 2, cz - 7 + s * 2.1, 3.4, hh, 1); }
    kit.cyl('roofTiles', cx, y + 22, cz - 7, 0.1, 4.2, 8, { seg: 4, ry: Math.PI / 4 });
    const bell = new Model(); bell.cyl('#c89a3c', 0, -1, 0, 0.35, 0.95, 1.5, { seg: 12 }).ball('#c89a3c', 0, -0.25, 0, 0.36).beam('#3a2a1c', [0, 0, -1.6], [0, 0, 1.6], 0.1, 6); const bo = spawnModel(kit, bell.build()); bo.position.set(cx, y + 16.4, cz - 7); kit.movers.add({ obj: bo, boxes: [[0.8, 0.8, 0.8, 0, -0.9, 0]], update(dt, t) { bo.rotation.z = Math.sin(t * 2) * 0.5 * Math.max(0, Math.sin(t * 0.12)); } });
    // moinho de vento
    const mx = -92, mz = 128, my = H(mx, mz);
    kit.cyl('plaster', mx, my + 6, mz, 2.9, 4.2, 13, { seg: 12 }); kit.cyl('roofTiles', mx, my + 14, mz, 0.2, 3.5, 3.4, { seg: 12 });
    const sail = new Model(); sail.cyl('#4a3020', 0, 0, 0, 0.5, 0.5, 1.4, { rx: Math.PI / 2 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); sail.box('#6a4a30', c * 4.6, s * 4.6, 0, 9, 0.24, 0.2, { rz: a }).box('#f0e8d8', c * 5.4 - s * 0.85, s * 5.4 + c * 0.85, 0.05, 7, 1.5, 0.06, { rz: a }); }
    const so = spawnModel(kit, sail.build()); so.position.set(mx, my + 11.6, mz + 4.4); kit.movers.add({ obj: so, boxes: [[9, 0.8, 0.12, 0, 0, 0], [0.8, 9, 0.12, 0, 0, 0]], update(dt, t) { so.rotation.z = -t * 0.55; } });
    people(kit, scatter(R, 22, -62, 154, 62, 167)); walkers(kit, [0, 1, 2, 3, 4, 5].map(i => ({ a: V(-60 + i * 8, 0, 158 + (i % 3) * 2), b: V(-10 + i * 9, 0, 158 + (i % 3) * 2), v: 1.1 })));
    placeStill(kit, cow(), scatter(R, 9, -130, 150, -90, 190).map(p => ({ ...p, ry: R() * 6 }))); placeStill(kit, cow('#8a5a34', '#6a4024'), scatter(R, 6, 88, 150, 130, 190).map(p => ({ ...p, ry: R() * 6 })));
  }
  // ---------------------------------------------------------------- aqueduto em ruínas chegando ao morro
  for (let i = 0; i < 9; i++) {
    const x = 78 + i * 15, z = -18 - i * 3.4, g = H(x, z), top = 25, ry = 0.22, broken = i === 5;
    kit.box(ST, x, (g + top) / 2 - 1, z, 2.6, top - g + 1, 3.2, { ry });
    if (i === 8 || broken) continue;
    const x2 = x + 7.5, z2 = z - 1.7;
    kit.box(ST, x2, top + 0.6, z2, 15.6, 2, 3.2, { ry }); for (const s of [-1, 1]) { kit.box(ST, x2 + s * 5.1, top - 1.2, z2 - s * 1.15, 4, 1.6, 3, { ry, rz: -s * 0.72 }); kit.box(ST, x2 + Math.sin(ry) * s * 1.35, top + 2, z2 + Math.cos(ry) * s * 1.35, 15.4, 0.9, 0.5, { ry }); }
  }
  rubble(kit, 78 + 5.5 * 15, -40, 7, 26, H, [DK, ST]);
  // ---------------------------------------------------------------- trabucos atirando pedras no morro
  const boulder = new Model(); boulder.geo('#8a867e', new THREE.IcosahedronGeometry(0.8, 1), 0, 0, 0);
  for (const [i, tx] of [[0, 62], [1, -64]]) {
    const z = 122, y = H(tx, z), W = 0.24;
    for (const s of [-1, 1]) { kit.beam('wood', V(tx + s * 1.8, y, z - 4), V(tx + s * 1.5, y + 7.5, z), W, { square: true }); kit.beam('wood', V(tx + s * 1.8, y, z + 4), V(tx + s * 1.5, y + 7.5, z), W, { square: true }); kit.box('wood', tx + s * 1.8, y + 0.2, z, 0.4, 0.4, 9.6); }
    kit.beam('wood', V(tx - 2, y + 7.5, z), V(tx + 2, y + 7.5, z), 0.16);
    const m = new Model(); m.beam('#6a4a30', [0, 0, 9.5], [0, 0, -3.6], 0.2, 6).box('#4a3a2c', 0, -1.4, -3.4, 1.9, 2.2, 1.9).beam('#8a7a60', [0, 0, 9.5], [0, -1.8, 8.4], 0.03, 3);
    const arm = spawnModel(kit, m.build()); arm.position.set(tx, y + 7.5, z);
    const rock = spawnModel(kit, boulder.build()), p0 = V(0, 0, 0), v = V(0, 0, 0); let fly = false, boom = false;
    kit.movers.add({ obj: arm, boxes: [[0.2, 0.2, 6.5, 0, 0, 3]], update(dt, t) {
      const c = (t + i * 5) % 11; // 0–0.7 dispara; depois recarrega devagar
      const a = c < 0.7 ? THREE.MathUtils.lerp(0.78, -1.35, smooth(0, 0.7, c)) : THREE.MathUtils.lerp(-1.35, 0.78, smooth(3, 10, c));
      arm.rotation.x = a;
      if (c < 0.62 || c > 10.2) { fly = boom = false; p0.set(tx, y + 7.5 - Math.sin(a) * 9.5 - (c < 0.62 ? 0 : 1.4), z + Math.cos(a) * 9.5); rock.position.copy(p0); return; }
      if (!fly && !boom) { fly = true; const T = 3.4; v.set((0 - tx * 0.62 - 0) / T, 0, (68 - p0.z) / T); v.y = (H(tx * 0.38, 68) - p0.y + 4.9 * T * T) / T; }
      if (!fly) return;
      v.y -= 9.8 * dt; rock.position.addScaledVector(v, dt); rock.rotation.x += dt * 5;
      const g = H(rock.position.x, rock.position.z);
      if (rock.position.y < g + 0.4 && v.y < 0) { fly = false; boom = true; for (let k = 0; k < 34; k++) { const q = Math.random() * 6.28, s = 2 + Math.random() * 6; kit.particles.emit({ x: rock.position.x, y: g + 0.4, z: rock.position.z, vx: Math.cos(q) * s, vy: 2 + Math.random() * 6, vz: Math.sin(q) * s, life: 1 + Math.random(), size: 0.7, grow: 1.6, r: 0.55, g: 0.48, b: 0.4, a: 0.55, drag: 1.2, gr: 4 }); } }
    } });
    kit.movers.add({ obj: rock, boxes: [[0.7, 0.7, 0.7, 0, 0, 0]] });
    people(kit, [[3, 2], [-3, 3], [2.6, -5]].map(([a, b]) => ({ x: tx + a, z: z + b })));
  }
  // cavaleiros treinando num campo ao lado
  for (const [k, c, cl, off] of [[1, '#f0ece4', '#b8262c', 0], [-1, '#4a3426', '#2f5fb0', 60]]) {
    const pts = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; pts.push(V(112 + Math.cos(a) * 9, 0, 118 + Math.sin(a) * 30 * k)); }
    cruise(kit, knight(c, cl), { path: new Path(pts, { step: 1.5, y: H }), speed: 9, offset: off, lean: 0.5, boxes: [[1, 1.3, 0.35, 0, 1.4, 0]], onMove: (dt, t, o) => { o.position.y += Math.abs(Math.sin(t * 7 + off)) * 0.22; o.rotation.z += Math.sin(t * 7 + off) * 0.07; } });
  }
  // ---------------------------------------------------------------- floresta, pedras, mato
  const ok = (x, z) => { const d = Math.hypot(x, z); return (d > 118 || (d > 64 && d < 90)) && !(Math.abs(x) < 80 && z > 118 && z < 202) && !(Math.abs(x) < 9 && z > 0) && !(x > 70 && x < 210 && z < 0 && z > -60) && !(Math.hypot(x - 112, z - 118) < 40) && Math.hypot(x + 92, z - 128) > 14; };
  kit.trees(scatter(R, Math.round(620 * veg), -330, -330, 330, 330, ok).map(p => ({ ...p, s: 0.8 + R() * 0.8, type: Math.hypot(p.x, p.z) > 190 || R() < 0.45 ? 'pine' : 'oak' })).concat(scatter(R, Math.round(90 * veg), -110, -110, 110, 110, ok).map(p => ({ ...p, s: 0.5 + R() * 0.5, type: 'bush' }))));
  for (let i = 0; i < 40; i++) { const a = R() * 6.28, d = 66 + R() * 24, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 1.2 + R() * 3; if (Math.abs(x) > 9 || z < 0) kit.rock(DK, x, H(x, z) + s * 0.1, z, s * 1.4, s, s * 1.2); }
  if (settings.get('graphics.grass')) kit.grass(scatter(R, Math.round(2600 * veg), -150, -110, 150, 200, ok).map(p => ({ ...p, s: 0.6 + R() * 0.5 })));
  birds(kit, { x: TX, y: 82, z: TZ, r: 24, n: 16, size: 0.9, color: '#1c1c20', tip: '#0c0c0f' });

  const fly = new Path([[4, 60, 62], [44, 50, 34], [54, 44, -26], [24, 56, -66], [-32, 50, -64], [-60, 40, -18], [-56, 34, 40], [-34, 28, 92], [6, 22, 138], [58, 24, 158], [98, 34, 112], [70, 50, 74], [34, 62, 78]].map(p => V(...p)), { step: 1.5 });
  const D = dragon(kit, { path: fly, speed: 13, scale: 1.1 });
  glows(kit, halos); glows(kit, pools, { flat: true });

  const goal = chase(settings, { key: 'castle', targets: [D.body, D.head], name: tk('DRAGÃO'), near: 8, mid: 15, far: 28, lift: 0.5 });
  const sz = 128, sy = H(0, sz);
  kit.box('wood', 0, sy + 0.04, sz, 2.4, 0.14, 2.4);
  return { update: goal.update, onRespawn: goal.onRespawn, spawn: { pos: V(0, sy + 0.35, sz), yaw: 0 }, pilot: V(4, 0, sz + 3), orbit: 105 };
}
