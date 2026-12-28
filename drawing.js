// The vehicle seen from above, front at the top, with every part it reports.
// Paths are written nose-left (x along the vehicle, y across it, driver's side at high y)
// and turned by one transform. Positions are general, not exact for any model.

const NS = 'http://www.w3.org/2000/svg';
export function el(tag, attrs = {}, parent){
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.append(e);
  return e;
}
// Where a point of the vehicle lands on the turned drawing
export const turned = (x, y) => [690 - y, x - 120];

const box = (g, cls, x, y, width, height, rx) => el('rect', {class: cls, x, y, width, height, rx}, g);
const path = (g, cls, d) => el('path', {class: cls, d}, g);
const dot = (g, cls, cx, cy, r) => el('circle', {class: cls, cx, cy, r}, g);

const TAIL = {
  car: 'L1080 236C1220 236 1300 270 1300 370L1300 530C1300 630 1220 664 1080 664',
  suv: 'L1240 236C1284 236 1300 252 1300 296L1300 604C1300 648 1284 664 1240 664',
  pickup: 'L1276 236C1292 236 1300 244 1300 260L1300 640C1300 656 1292 664 1276 664',
  plain: 'L1220 236C1270 236 1300 266 1300 316L1300 584C1300 634 1270 664 1220 664',
};
export const outline = kind => ({car: 'car', suv: 'suv', van: 'suv', pickup: 'pickup'})[kind] || 'plain';

function body(g, kind){
  for (const x of [299, 954]) for (const y of [220, 620]) box(g, 'wheel', x, y, 152, 60, 18);
  const plain = kind === 'plain';
  path(g, 'body', (plain ? 'M220 236' : 'M330 236') + TAIL[kind] + (plain
    ? 'L220 664C170 664 140 634 140 584L140 316C140 266 170 236 220 236Z'
    : 'L330 664C200 664 140 620 140 520L140 380C140 280 200 236 330 236Z'));
  if (plain) return;
  path(g, 'glass', 'M520 276C496 380 496 520 520 624L620 584C606 500 606 400 620 316Z');
  if (kind === 'car') { box(g, 'roof', 628, 304, 300, 292, 30); path(g, 'glass', 'M936 316C950 400 950 500 936 584L1030 616C1050 510 1050 390 1030 284Z'); }
  if (kind === 'suv') { box(g, 'roof', 628, 296, 560, 308, 30); path(g, 'glass', 'M1198 308L1198 592L1252 616L1252 284Z'); }
  if (kind === 'pickup') { box(g, 'roof', 628, 304, 190, 292, 26); path(g, 'glass', 'M826 316L826 584L852 596L852 304Z'); box(g, 'bed', 884, 268, 392, 364, 14); }
}

// Everything a two-sided engine can report, for the landing page
export const ALL = {engine: true, air: true, throttle: true, banks: 2, catalyst: true, exhaust: true, fuel: true, coolant: true, egr: true, vapor: true, pedal: true, computer: true, sensors: true};

// Draws the vehicle. Returns where each part is (at), the pieces that change live (live),
// and each part's group by name (part) so it can be marked.
export function draw(svg, kind, parts, cylinders){
  svg.replaceChildren();
  const g = el('g', {class: 'car', transform: 'matrix(0 1 -1 0 690 -120)'}, svg);
  body(g, outline(kind));
  const at = {speed: [1030, 640]}, live = {}, part = {};
  const group = (name, area) => part[name] = el('g', {class: 'part ' + name, 'data-part': name, 'data-area': area}, g);
  const pipe = (p, cls, d) => { path(p, 'pipe ' + cls, d); path(p, 'flow ' + cls, d); };
  if (!parts) return {g, at, live, part, pulse(){}};
  const two = parts.banks === 2, ax = two ? 314 : 262;

  // Lines that run underneath
  const lines = el('g', {class: 'lines'}, g);
  if (parts.fuel) path(lines, 'thin fuel', 'M880 582L880 610L470 610C430 610 420 560 388 500');
  if (parts.vapor) path(lines, 'thin fuel dashed', `M1060 345L1040 296L440 296C330 296 ${ax} 306 ${ax} 362`);
  if (parts.coolant) path(lines, 'hose', 'M170 350L240 350M170 374L240 374');
  path(lines, 'wire', parts.computer ? 'M274 292C300 262 340 262 452 264M496 268C530 270 545 330 545 566' : 'M274 292C400 262 545 262 545 566');

  if (parts.fuel) {
    const p = group('fuel', 'fuel');
    box(p, 'tank', 866, 318, 92, 264, 16);
    live.fuel = box(p, 'level', 870, 322, 84, 256, 10);
    at.fuel = [912, 345];
  }
  if (parts.vapor) {
    const p = group('vapor', 'fuel');
    box(p, 'canister', 1060, 322, 54, 68, 10);
    path(p, 'thin fuel', 'M1076 338L1098 338M1076 356L1098 356M1076 374L1098 374');
    dot(p, 'valve fuel', 560, 296, 9);
    at.vapor = [1087, 340]; at.purge = [850, 296];
  }
  if (parts.exhaust || parts.catalyst) {
    const p = group('exhaust', 'exhaust');
    if (two) pipe(p, 'ex', 'M212 470L212 498C214 548 470 548 484 490C488 474 500 470 520 470');
    pipe(p, 'ex', 'M430 440C470 440 470 470 520 470');
    pipe(p, 'ex', 'M520 470L1120 470C1170 470 1150 560 1200 560L1312 560');
  }
  if (parts.exhaust) at.exhaust = [520, 470];
  if (parts.engine) {
    const p = group('gearbox', 'engine');  // shown only when a code points at it
    box(p, 'case', 436, 312, 64, 72, 10); path(p, 'teeth', 'M468 326L468 370M452 334L484 362M452 362L484 334');
    dot(p, 'hub', 468, 348, 15);
    at.gearbox = [468, 316];
  }
  if (parts.egr) {
    const p = group('egr', 'exhaust');
    path(p, 'thin ex', `M416 392L416 344C416 326 404 326 390 326L${ax + 22} 326C${ax + 4} 326 ${ax} 338 ${ax} 362`);
    dot(p, 'valve ex', 365, 326, 12); path(p, 'plate', 'M357 326L373 326');
    at.egr = [365, 326];
  }
  if (parts.coolant) {
    const p = group('coolant', 'engine');
    box(p, 'radiator', 152, 338, 18, 224, 4);
    path(p, 'fins', 'M152 366L170 366M152 394L170 394M152 422L170 422M152 450L170 450M152 478L170 478M152 506L170 506M152 534L170 534');
    at.coolant = [162, 540]; at.coolant2 = [162, 376];
  }
  if (parts.engine) {
    const p = group('engine', 'engine');
    box(p, 'block', 240, 340, 148, 172, 12);
    const each = Math.min(6, Math.max(1, Math.round((cylinders || (two ? 6 : 4)) / parts.banks)));
    // Numbered from the passenger side: bank 1 first, then bank 2
    (two ? [333, 247] : [310]).forEach((x, bank) => {
      box(p, 'bank', x, 348, 48, 156, 10);
      const gap = 156 / each, r = Math.min(16, gap * .36);
      for (let i = 0; i < each; i++) {
        const n = bank * each + i + 1, cy = 348 + gap * (i + .5);
        dot(p, 'cylinder', x + 24, cy, r).dataset.cylinder = n;
        el('text', {class: 'number', transform: `matrix(0 -1 1 0 ${x + 24} ${cy})`, dy: '.36em', 'font-size': r * 1.1}, p).textContent = n;
        at['cylinder' + n] = [x + 24, cy];
      }
    });
    at.engine = [384, 346];
  }
  if (parts.air) {
    const p = group('air', 'engine');
    pipe(p, 'in', `M146 584L190 584M236 584C${ax - 14} 584 ${ax} 570 ${ax} 520L${ax} 362`);
    for (const y of [376, 426, 476]) path(p, 'runner', two ? `M297 ${y}L331 ${y}` : `M${ax} ${y}L308 ${y}`);
    box(p, 'airbox', 186, 562, 54, 44, 8);
    at.air = [213, 584]; at.manifold = [ax, 490];
  }
  if (parts.throttle) {
    const p = group('throttle', 'engine');
    dot(p, 'valve in', ax, 538, 14);
    live.plate = el('line', {class: 'plate', x1: ax - 11, y1: 538, x2: ax + 11, y2: 538}, p);
    live.plateAt = [ax, 538];
    at.throttle = [ax, 538];
  }
  if (parts.catalyst || parts.exhaust) for (const [name, x] of two ? [['cat2', 196], ['cat1', 400]] : [['cat1', 400]]) {
    const p = group(name, 'exhaust');
    box(p, 'can', x, 392, 32, 84, 10);
    at[name] = [x + 16, 412];
  }
  if (parts.sensors) for (const [name, x, y, shown] of [['mix2', 188, 404, two], ['o2b', 212, 500, two], ['mix1', 440, 404, true], ['o2a', 470, 452, true]]) if (shown) {
    const p = group(name, 'exhaust');
    dot(p, 'sensor', x, y, 9);
    at[name] = [x, y];
  }
  {
    const p = group('battery', 'engine');
    box(p, 'cell', 214, 276, 60, 56, 7);
    path(p, 'signs', 'M232 318L250 318M241 309L241 327M241 282L241 300');
    at.battery = [250, 277];
  }
  if (parts.computer) {
    const p = group('computer', 'cabin');
    box(p, 'cell', 452, 244, 44, 46, 6); path(p, 'signs', 'M462 256L486 256M462 267L486 267M462 278L486 278');
    at.computer = [474, 267];
  }
  if (parts.pedal) {
    const p = group('pedal', 'cabin');
    box(p, 'airbox', 588, 540, 30, 18, 5);
    at.pedal = [603, 549];
  }
  {
    const p = group('light', 'cabin');
    box(p, 'dash', 626, 462, 20, 106, 6); dot(p, 'lamp', 636, 476, 5.5);
    dot(p, 'wheelrim', 676, 515, 28); path(p, 'rim', 'M676 489L676 541');
    at.light = [636, 476]; at.dash = [636, 566];  // the lamp, and the near end of the dashboard
    const a = group('adapter', 'cabin');
    box(a, 'plug', 532, 566, 26, 18, 4);
    at.adapter = [545, 566];
  }
  // Where a pulse sits, and how wide it is, when a part has a problem. Drawn last so nothing covers it
  const middle = {coolant: [161, 450], engine: [314, 426, 112], battery: [244, 304], cat1: [416, 434], cat2: [212, 434], fuel: [912, 450, 110], light: [636, 515], exhaust: [800, 470], gearbox: [468, 348], vapor: [1087, 356], speed: [1030, 640]};
  const layer = el('g', {class: 'pulses'}, g);
  let shown = '';
  const pulse = names => {
    if (names.join() === shown) return;  // the same ones keep their rhythm
    shown = names.join(); layer.replaceChildren();
    const spots = names.map(name => [name, ...(middle[name] || at[name] || [])]).filter(s => s.length > 1);
    // The whole ring takes a tap. These lie under every glow, so the middle of a pulse is never covered by the ring next to it
    for (const [name, x, y, r = 66] of spots) dot(layer, 'touch', x, y, r).dataset.pulse = name;
    for (const [name, x, y, r = 66] of spots) {
      const p = el('g', {class: 'pulse-at', 'data-pulse': name}, layer);
      dot(p, 'glow', x, y, r * .62); dot(p, 'beat', x, y, r); dot(p, 'beat', x, y, r);
    }
  };
  return {g, at, live, part, pulse};
}

// ---- Camera. The drawing fills the window, and the view box decides what part of it is seen.

// Areas of the vehicle, nose-left: [front, back, passenger side, driver's side]
export const AREAS = {whole: [128, 1316, 214, 686], engine: [122, 506, 222, 678], exhaust: [122, 546, 222, 678], fuel: [820, 1140, 222, 678], cabin: [462, 716, 222, 678], landing: [128, 664, 190, 710]};

export class Camera {
  constructor(svg){ this.svg = svg; this.now = this.goal = null; this.run = 0; }
  // Point the camera so an area fills a rectangle on the screen. Resolves when it gets there.
  aim(area, slot, animate){
    const [x0, x1, y0, y1] = AREAS[area], [left, top] = turned(x0, y1), [right, bottom] = turned(x1, y0);
    const scale = Math.max(.05, Math.min(slot.width / (right - left), slot.height / (bottom - top)));
    const x = left + (right - left) / 2 - (slot.left + slot.width / 2) / scale, y = top + (bottom - top) / 2 - (slot.top + slot.height / 2) / scale;
    const goal = {x, y, size: 1 / scale}, same = this.goal && ['x', 'y', 'size'].every(k => Math.abs(this.goal[k] - goal[k]) < .001);
    if (same) return this.done || Promise.resolve();
    this.goal = goal;
    const mine = ++this.run, from = this.now;
    if (!animate || !from) { this.show(goal); return this.done = Promise.resolve(); }
    return this.done = new Promise(done => {
      const begun = performance.now();
      const step = t => {
        if (mine !== this.run) return done();
        const p = Math.min(1, Math.max(0, (t - begun) / 550)), e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
        this.show({x: from.x + (goal.x - from.x) * e, y: from.y + (goal.y - from.y) * e, size: from.size + (goal.size - from.size) * e});
        if (p < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
  }
  show(v){ this.now = v; this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${innerWidth * v.size} ${innerHeight * v.size}`); }
  // Where a point of the vehicle will be on the screen once the camera has arrived
  spot([x, y]){ const [a, b] = turned(x, y), v = this.goal; return [(a - v.x) / v.size, (b - v.y) / v.size]; }
}
