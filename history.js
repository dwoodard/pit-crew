// The last few minutes of each reading, and the small graphs drawn from them.

const GAP = 6000;  // ms without a reading before the line breaks

export class History {
  constructor(span = 300000){ this.span = span; this.data = new Map(); }
  add(id, value, now){
    if (!this.data.has(id)) this.data.set(id, []);
    const list = this.data.get(id);
    list.push([now, value]);
    if (list[0][0] < now - this.span * 1.2) list.splice(0, list.findIndex(p => p[0] >= now - this.span));
  }
  get(id){ return this.data.get(id) || []; }
}

// Splits points where readings are missing, so a gap is never drawn as a line
export function pieces(points, gap = GAP){
  const out = [];
  let last = -Infinity;
  for (const p of points) { if (p[0] - last > gap) out.push([]); out.at(-1).push(p); last = p[0]; }
  return out;
}

// points: [[time, value]]. from and to: the time shown. floor: smallest height of the scale, so noise stays small.
export function graph(canvas, points, from, to, {color = '#EEF4F2', floor = 1, zero = false, gap = GAP, mark = null} = {}){
  const w = canvas.clientWidth, h = canvas.clientHeight, k = devicePixelRatio || 1;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * k)) canvas.width = Math.round(w * k);
  if (canvas.height !== Math.round(h * k)) canvas.height = Math.round(h * k);
  const g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
  const seen = points.filter(p => p[0] >= from && p[0] <= to);
  if (seen.length) {
    let lo = Math.min(...seen.map(p => p[1])), hi = Math.max(...seen.map(p => p[1]));
    if (zero) lo = Math.min(0, lo);
    if (hi - lo < floor) { const mid = (hi + lo) / 2; lo = zero ? lo : mid - floor / 2; hi = zero ? lo + floor : mid + floor / 2; }
    const x = t => 1 + (w - 2) * (t - from) / (to - from), y = v => 3 + (h - 6) * (1 - (v - lo) / (hi - lo));
    g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = g.lineCap = 'round';
    for (const run of pieces(seen, gap)) { g.beginPath(); run.forEach(([t, v], i) => i ? g.lineTo(x(t), y(v)) : g.moveTo(x(t), y(v))); if (run.length === 1) g.lineTo(x(run[0][0]) + .1, y(run[0][1])); g.stroke(); }
  }
  if (mark !== null) { const x = 1 + (w - 2) * (mark - from) / (to - from); g.strokeStyle = getComputedStyle(canvas).color; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
}
