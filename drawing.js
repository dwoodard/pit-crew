// The vehicle seen from above, front at the top. Paths are written nose-left
// (x along the vehicle, y across it) and turned by one transform.

const NS = 'http://www.w3.org/2000/svg';
export function el(tag, attrs = {}, parent){
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.append(e);
  return e;
}
const box = (g, cls, x, y, width, height, rx) => el('rect', {class: cls, x, y, width, height, rx}, g);
const path = (g, cls, d) => el('path', {class: cls, d}, g);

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

// Draws the vehicle and returns where each part is, plus the pieces that change live
export function draw(svg, kind, parts, cylinders){
  svg.replaceChildren();
  svg.setAttribute('viewBox', '0 0 480 1200');
  const g = el('g', {transform: 'matrix(0 1 -1 0 690 -120)'}, svg);
  body(g, outline(kind));
  const at = {}, live = {air: [], exhaust: []};
  const pipe = (list, name, d) => { const base = path(g, 'pipe ' + name, d), flow = path(g, 'flow ' + name, d); list.push(base, flow); };
  if (!parts) return {g, at, live};
  const two = parts.banks === 2, ax = two ? 314 : 262;
  if (parts.fuel) {
    box(g, 'tank', 866, 318, 92, 264, 16);
    live.fuel = box(g, 'level', 870, 450, 84, 128, 10);
    at.fuel = [912, 345];
  }
  if (parts.exhaust || parts.catalyst) {
    if (two) pipe(live.exhaust, 'ex', 'M212 470L212 498C214 548 470 548 484 490C488 474 500 470 520 470');
    pipe(live.exhaust, 'ex', 'M430 440C470 440 470 470 520 470');
    pipe(live.exhaust, 'ex', 'M520 470L1120 470C1170 470 1150 560 1200 560L1312 560');
    at.mixture = [1080, 470];
  }
  if (parts.engine) {
    box(g, 'engine', 240, 340, 148, 172, 12);
    const each = Math.min(6, Math.max(1, Math.round((cylinders || (two ? 6 : 4)) / parts.banks)));
    for (const x of two ? [247, 333] : [310]) {
      box(g, 'bank', x, 348, 48, 156, 10);
      const gap = 156 / each, r = Math.min(16, gap * .36);
      for (let i = 0; i < each; i++) el('circle', {class: 'cylinder', cx: x + 24, cy: 348 + gap * (i + .5), r}, g);
    }
    at.engine = [ax, 385];
  }
  if (parts.air) {
    pipe(live.air, 'in', `M146 584L190 584M236 584C${ax - 14} 584 ${ax} 570 ${ax} 520L${ax} 362`);
    for (const y of [376, 426, 476]) path(g, 'runner', two ? `M297 ${y}L331 ${y}` : `M${ax} ${y}L308 ${y}`);
    box(g, 'airbox', 186, 562, 54, 44, 8);
    at.air = [213, 584];
  }
  if (parts.throttle) {
    el('circle', {class: 'throttle', cx: ax, cy: 538, r: 13}, g);
    live.plate = el('line', {class: 'plate', x1: ax - 11, y1: 538, x2: ax + 11, y2: 538}, g);
    live.plateAt = [ax, 538];
    at.throttle = [ax, 538];
  }
  if (parts.catalyst || parts.exhaust) for (const [name, x] of two ? [['cat2', 196], ['cat1', 400]] : [['cat1', 400]]) {
    const c = el('g', {class: 'cat', 'data-part': name}, g);
    for (const r of [60, 78]) el('circle', {class: 'ring', cx: x + 16, cy: 434, r}, c);
    box(c, 'can', x, 392, 32, 84, 10);
    at[name] = [x + 16, 430];
  }
  box(g, 'plug', 532, 566, 26, 18, 4);
  at.adapter = [545, 575];
  at.speed = [1030, 640];
  return {g, at, live};
}
