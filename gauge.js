// The live part of the driving screen: the tachometer, the last half minute, and how they move between readings.
import {el} from './drawing.js';

export const TOP = 8000, SPAN = 30000;  // rpm at the end of the dial, and ms kept on the trace
const COUNT = 64, FROM = 150, SWEEP = 240, MID = 200;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const spot = (share, r) => { const a = (FROM + SWEEP * share) * Math.PI / 180; return [MID + r * Math.cos(a), MID + r * Math.sin(a)]; };

// Moves shown towards the latest reading, the same at any frame rate. Fills the gaps between readings, never passes them
export const ease = (shown, goal, dt, time = 90) => Math.abs(goal - shown) < .05 ? goal : goal + (shown - goal) * Math.exp(-dt / time);
// How lit one piece of the dial is, from 0 to 1
export const lit = (rpm, i) => clamp(rpm / TOP * COUNT - i, 0, 1);
// The highest reading of the last half minute, or null
export function peak(points, now){
  let top = null;
  for (let i = points.length - 1; i >= 0 && points[i][0] >= now - SPAN; i--) top = Math.max(top ?? 0, points[i][1]);
  return top;
}
// How bright a cylinder is. Slowed down so the eye can follow it, and so nothing flashes faster than twice a second
export const beats = rpm => rpm > 0 ? clamp(.5 + rpm / 4000, 0, 2) : 0;  // rounds per second
export const glow = (round, i, count) => Math.max(0, Math.cos((round - i / count) * 2 * Math.PI)) ** 2;

export class Dial {
  constructor(svg){
    this.pieces = [];
    for (let i = 0; i < COUNT; i++) {
      const a = spot((i + .5) / COUNT, 160), b = spot((i + .5) / COUNT, 190), rpm = (i + .5) / COUNT * TOP;
      const at = {x1: a[0], y1: a[1], x2: b[0], y2: b[1]};
      el('line', {class: 'unlit', ...at}, svg);
      this.pieces.push(el('line', {class: rpm > 6000 ? 'lit top' : rpm > 5000 ? 'lit high' : 'lit', opacity: 0, ...at}, svg));
    }
    for (let n = 0; n <= TOP / 1000; n++) {
      const [x, y] = spot(n * 1000 / TOP, 140);
      el('text', {x, y, dy: '.36em'}, svg).textContent = n;
    }
    this.mark = el('line', {class: 'peak', x1: MID + 155, y1: MID, x2: MID + 197, y2: MID}, svg);
    this.last = this.pieces.map(() => 0);
  }
  show(rpm, top){
    this.pieces.forEach((p, i) => { const o = Math.round(lit(rpm, i) * 20) / 20; if (o !== this.last[i]) { this.last[i] = o; p.setAttribute('opacity', o); } });
    const on = top !== null && top > rpm + 60;
    this.mark.setAttribute('opacity', on ? 1 : 0);
    if (on) this.mark.setAttribute('transform', `rotate(${(FROM + SWEEP * clamp(top / TOP, 0, 1)).toFixed(1)} ${MID} ${MID})`);
  }
}

// Engine speed as a filled line and throttle as a thin one, moving left as time passes. Breaks where readings are missing
export function trace(canvas, revs, throttle, now, top, colors){
  const w = canvas.clientWidth, h = canvas.clientHeight, k = devicePixelRatio || 1;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * k)) canvas.width = Math.round(w * k);
  if (canvas.height !== Math.round(h * k)) canvas.height = Math.round(h * k);
  const g = canvas.getContext('2d'), x = t => w * (1 - (now - t) / SPAN);
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
  g.lineJoin = g.lineCap = 'round';
  const line = (points, max, color, width, fill) => {
    const y = v => h - 2 - (h - 6) * clamp(v / max, 0, 1);
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        g.beginPath(); run.forEach(([t, v], i) => i ? g.lineTo(x(t), y(v)) : g.moveTo(x(t), y(v)));
        g.strokeStyle = color; g.lineWidth = width; g.stroke();
        if (fill) { g.lineTo(x(run.at(-1)[0]), h); g.lineTo(x(run[0][0]), h); g.closePath(); g.globalAlpha = .16; g.fillStyle = color; g.fill(); g.globalAlpha = 1; }
      }
      run = [];
    };
    for (let i = Math.max(0, points.findIndex(p => p[0] >= now - SPAN) - 1); i < points.length; i++) {
      if (run.length && points[i][0] - run.at(-1)[0] > 3000) flush();
      run.push(points[i]);
    }
    flush();
  };
  line(revs, top, colors.revs, 2.5, true);
  line(throttle, 100, colors.throttle, 2, false);
}
