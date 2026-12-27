// The live view: polls the vehicle, updates the drawing, and pops up a card beside each part.
import {draw, el} from './drawing.js';
import {READINGS, FAST, decode, parseCodes, parseCatalystTest, explain, partFor} from './readings.js';
import {demoDevice, SCENES} from './demo.js';
import {identify, readSupported, partsFrom, choose} from './vehicle.js';

const $ = id => document.getElementById(id);
const car = window.adapter;  // set up in index.html: send(command)
const TITLES = {air: 'Air coming in', throttle: 'Throttle', adapter: 'Adapter', speed: 'Speed', cat2: 'Catalyst 2', cat1: 'Catalyst 1', engine: 'Engine', fuel: 'Fuel', mixture: 'Mixture'};
const LEFT = ['air', 'throttle', 'adapter', 'speed'];
const store = {getItem: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }};

// Choices made in the demo are not kept
const demoStore = {data: {}, getItem: k => demoStore.data[k] ?? null, setItem: (k, v) => { demoStore.data[k] = v; }};
const memory = () => demo ? demoStore : store;
let demo = null;
let state, view, session = 0, open = null;
const blank = () => ({connected: false, live: false, ids: new Set(), parts: null, vehicle: null, values: {}, volts: null, codes: null, isCan: true, tests: {}});
state = blank();

const text = id => state.values[id]?.text;
const num = id => state.values[id]?.value;
const running = () => num('0C') > 0;
const mix1 = () => text('34') ? '34' : '24';

// What each card says: [main value, small line under it]
const CARDS = {
  air: () => [text('10') || text('0F') || text('0B'), text('0F') && text('10') ? text('0F') : ''],
  throttle: () => [text('11'), text('0B') ? text('0B') + ' in the manifold' : ''],
  adapter: () => [state.volts && state.volts.toFixed(1) + ' V', !state.volts ? '' : !running() ? 'Engine off' : state.volts >= 13 ? 'Charging' : 'Low while running'],
  speed: () => [text('0D'), text('1F') ? 'Running ' + text('1F') : ''],
  engine: () => [text('0C'), [text('04') && text('04') + ' load', text('05')].filter(Boolean).join(', ')],
  cat1: () => [text('3C') || text('15'), catNote('cat1')],
  cat2: () => [text('3D') || text('19'), catNote('cat2')],
  fuel: () => [text('2F') || text('03'), text('2F') ? text('03') || '' : ''],
  mixture: () => {
    const a = num(mix1()), b = num('38');
    if (a === undefined) return [text('06'), text('06') ? 'Fuel trim' : ''];
    return [((a + (b ?? a)) / 2).toFixed(2) + ' λ', b === undefined ? '' : `Side 1 ${a.toFixed(3)}, side 2 ${b.toFixed(3)}`];
  },
};
const codesAt = part => (state.codes || []).filter(c => partFor(c) === part);
const share = part => state.tests[part] ? Math.round(state.tests[part].share * 100) : null;
function catNote(part){
  const c = codesAt(part);
  return c.length ? c[0] + ' stored' : share(part) === null ? '' : share(part) + '% of fail limit';
}
// Why a part needs a look, or '' when it does not
function problem(part){
  const c = codesAt(part);
  if (c.length) return explain(c[0]);
  if (part === 'engine' && num('05') > 235) return 'The engine is running hot';
  if (part === 'adapter' && running() && state.volts && state.volts < 12.4) return 'The battery is not charging';
  if (part === 'fuel' && num('2F') < 10) return 'Fuel is low';
  if (part === 'mixture' && ['07', '09'].some(i => Math.abs(num(i)) > 10)) return 'The engine is correcting its fuel a lot';
  if (share(part) >= 70) return TITLES[part] + ' is close to its fail limit';
  return '';
}

// ---- Drawing and cards

function redraw(){
  view = draw($('vehicle'), state.vehicle?.kind || (state.connected ? 'unknown' : 'car'), state.connected ? state.parts : null, state.vehicle?.cylinders);
  for (const c of document.querySelectorAll('.card')) c.remove();
  $('leaders').replaceChildren();
  cards = {};
  update();
}
let cards = {};
function card(part){
  if (cards[part]) return cards[part];
  const b = document.createElement('button');
  b.className = 'card'; b.dataset.part = part; b.type = 'button';
  for (const tag of ['span', 'b', 'small']) b.append(document.createElement(tag));
  b.children[0].textContent = TITLES[part];
  b.onclick = () => show(open === part ? null : part);
  const line = el('polyline', {'data-part': part}, $('leaders')), dot = el('circle', {r: 4.5, 'data-part': part}, $('leaders'));
  $('stage').append(b);
  return cards[part] = {b, line, dot};
}
const put = (e, s) => { if (e.textContent !== s) e.textContent = s; };

function update(){
  let added = false;
  const wrong = [];
  for (const part in CARDS) {
    if (!view.at[part]) continue;
    const [value, note] = CARDS[part](), issue = problem(part);
    if (issue) wrong.push(part);
    if (!value && !issue) continue;
    if (!cards[part]) added = true;
    const {b, line, dot} = card(part);
    put(b.children[1], value || codesAt(part)[0]); put(b.children[2], issue && !part.startsWith('cat') ? issue : note);
    for (const e of [b, line, dot]) e.classList.toggle('bad', !!issue);
    b.setAttribute('aria-expanded', open === part);
  }
  for (const c of view.g.querySelectorAll('.cat')) c.classList.toggle('bad', !!problem(c.dataset.part));
  const {live} = view;
  if (live.fuel && num('2F') !== undefined) { const h = 256 * num('2F') / 100; live.fuel.setAttribute('height', h); live.fuel.setAttribute('y', 322 + 256 - h); }
  if (live.plate && num('11') !== undefined) live.plate.setAttribute('transform', `rotate(${90 * num('11') / 100} ${live.plateAt})`);
  const effort = Math.min(1, num('10') !== undefined ? num('10') / 60 : (num('04') || 0) / 100);
  view.g.style.setProperty('--flow', running() ? 8 + 8 * Math.sqrt(effort) : 6);
  view.effort = running() ? .25 + effort * 2.5 : 0;
  headline(wrong);
  if (added) place();
  if (open) panel();
}

function headline(wrong){
  const v = num('0D'), light = num('01');
  put($('now'), !state.connected ? 'Connect to your vehicle.' : num('0C') === undefined ? 'Reading your vehicle…'
    : !running() ? 'Engine off.' : v > 0 ? `Driving at ${Math.round(v)} mph.` : 'Idling.');
  const n = wrong.length;
  put($('look'), !state.connected || num('0C') === undefined ? '' : light ? 'The check-engine light is on.' : n === 1 ? 'One part needs a look.' : n ? n + ' parts need a look.'
    : state.codes === null ? '' : 'Nothing needs a look.');
  $('look').classList.toggle('bad', n > 0 || !!light);
}

// Line each card up with its part, then push cards apart where they would overlap
function place(){
  const s = $('stage').getBoundingClientRect(), svg = $('vehicle').getBoundingClientRect(), m = view.g.getScreenCTM();
  if (!m || !s.width) return;
  const spot = part => { const p = new DOMPoint(...view.at[part]).matrixTransform(m); return [p.x - s.left, p.y - s.top]; };
  const wide = s.width > 700, gap = wide ? 14 : 8;
  $('leaders').setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
  for (const left of [true, false]) {
    const list = Object.keys(cards).filter(p => LEFT.includes(p) === left).map(p => ({p, ...cards[p], xy: spot(p)})).sort((a, b) => a.xy[1] - b.xy[1]);
    let y = 0;
    for (const c of list) { c.h = c.b.offsetHeight; c.y = Math.max(y, c.xy[1] - c.h / 2); y = c.y + c.h + gap; }
    let floor = s.height;
    for (const c of [...list].reverse()) { c.y = Math.max(0, Math.min(c.y, floor - c.h)); floor = c.y - gap; }
    for (const c of list) {
      const w = c.b.offsetWidth, away = wide ? Math.min(110, (s.width - svg.width) / 2 - w - 8) : 0;
      const x = wide ? (left ? svg.left - s.left - away - w : svg.right - s.left + away) : left ? 0 : s.width - w;
      c.b.style.transform = `translate(${x}px,${c.y}px)`;
      const edge = left ? x + w : x, turn = left ? edge + (wide ? away * .55 : 4) : edge - (wide ? away * .55 : 4);
      c.line.setAttribute('points', `${edge},${c.y + c.h / 2} ${turn},${c.xy[1]} ${c.xy}`);
      c.dot.setAttribute('cx', c.xy[0]); c.dot.setAttribute('cy', c.xy[1]);
    }
  }
}

// ---- Detail panel

const node = (tag, cls, s) => { const e = document.createElement(tag); if (cls) e.className = cls; if (s !== undefined) e.textContent = s; return e; };
function show(part){
  open = part; document.body.classList.toggle('open', !!part);
  $('panel').hidden = !part;
  update(); place();
  if (part) $('close').focus({preventScroll: true});
}
let shown = '';
function panel(){
  const issue = problem(open), codes = codesAt(open), isCat = open.startsWith('cat');
  const rows = Object.keys(READINGS).filter(i => READINGS[i][1] === open && state.values[i]).map(i => [READINGS[i][0], text(i)]);
  if (open === 'adapter' && state.volts) rows.unshift(['Adapter voltage', state.volts.toFixed(1) + ' V']);
  const key = JSON.stringify([open, issue, codes, rows, state.tests]);
  if (key === shown) return;
  shown = key;
  const out = [];
  if (codes.length) out.push(node('p', 'codes', codes.join(', ') + (num('01') ? ' stored. Light is on.' : ' stored. Light is off.')));
  out.push(node('h2', '', issue || TITLES[open]));
  if (isCat && codes.length) out.push(node('p', 'dim', `This part cleans exhaust from ${state.parts.banks === 2 ? 'half of the engine' : 'the engine'}. When the vehicle tested it, the result was too low, so it saved this code.`));
  if (isCat && (state.tests.cat1 || state.tests.cat2)) {
    out.push(node('h3', '', 'Last self-test'));
    for (const c of ['cat2', 'cat1']) if (state.tests[c]) {
      const b = node('div', 'bar' + (share(c) >= 70 ? ' bad' : ''));
      const fill = node('i'); fill.style.width = Math.min(100, share(c)) + '%';
      const track = node('div', 'track'); track.append(fill);
      b.append(node('span', '', TITLES[c]), node('b', '', share(c) + '%'), track); out.push(b);
    }
    out.push(node('p', 'dim', '100% is the vehicle’s own fail limit.'));
  }
  if (rows.length) {
    out.push(node('h3', '', 'Right now'));
    const t = node('dl'); for (const [a, b] of rows) t.append(node('dt', '', a), node('dd', '', b)); out.push(t);
  }
  if (isCat && codes.length) {
    out.push(node('h3', '', 'Check in this order'));
    const o = node('ol');
    for (const [a, b] of [['Exhaust leak', 'Listen near the engine on a cold start.'], ['Oxygen sensor after it', 'It should hold steady once the engine is warm.'], ['The catalyst itself', 'The costliest fix, so rule out the others first.']]) {
      const l = node('li'); l.append(node('b', '', a), node('span', 'dim', b)); o.append(l);
    }
    out.push(o);
  }
  $('detail').replaceChildren(...out);
}

// ---- Talking to the vehicle

async function readCodes(){
  const reply = await car.send('03');
  const proto = (await car.send('ATDPN')).replace(/^A/, '');
  state.isCan = /^[6-9ABC]$/.test(proto);
  state.codes = parseCodes(reply, state.isCan) ?? state.codes;
  if (state.isCan && state.parts?.catalyst) for (const [part, id] of [['cat1', '0621'], ['cat2', '0622']]) {
    if (part === 'cat2' && state.parts.banks < 2) continue;
    const t = parseCatalystTest(await car.send(id));
    if (t) state.tests[part] = t;
  }
}
async function read(id){
  if (id === 'ATRV') { const v = parseFloat(await car.send('ATRV')); if (v > 0) state.volts = v; return; }
  const got = decode(id, await car.send('01' + id));
  if (got) state.values[id] = got;
}
async function poll(mine){
  const fast = FAST.filter(i => state.ids.has(parseInt(i, 16)));
  const slow = ['ATRV', ...Object.keys(READINGS).filter(i => !FAST.includes(i) && state.ids.has(parseInt(i, 16)))];
  let n = 0, codesAt = Date.now();
  while (mine === session && state.live) {
    // The first pass reads everything once, so the cards fill in quickly
    for (const id of [...fast, ...(n < slow.length ? slow.slice(n, n + 6) : [slow[n % slow.length], slow[(n + 1) % slow.length]])]) {
      if (mine !== session || !state.live) return;
      await read(id); update();
    }
    n += n < slow.length ? 6 : 2;
    if (Date.now() - codesAt > 60000) { await readCodes(); codesAt = Date.now(); }
  }
}
function setLive(on){
  state.live = on; put($('live'), on ? 'Pause' : 'Resume');
  if (on) { const mine = ++session; poll(mine).catch(e => { if (mine === session) { setLive(false); car.fail(e); } }); }
}
async function start(){
  session++;
  const s = state = blank();
  s.connected = true; redraw();
  try {
    s.ids = await readSupported(car.send);
    if (state !== s) return;
    s.parts = partsFrom(s.ids); redraw();
    await readCodes();
    if (state !== s) return;
    setLive(true);
    const v = await identify(car.send, memory(), demo ? async () => demo.demo.vehicle : undefined, s.ids);
    if (state !== s) return;
    s.vehicle = v; naming(); redraw();
  } catch (e) { if (state === s) car.fail(e); }  // a reply that fails after a disconnect does not matter
}
function naming(){
  const v = state.vehicle;
  put($('name'), v ? v.name || 'Vehicle not recognized' : '');
  $('kind').hidden = !v;
  if (v) $('kind').value = ['car', 'suv', 'van', 'pickup'].includes(v.kind) ? v.kind : 'unknown';
}
$('kind').onchange = () => {
  choose(memory(), state.vehicle.code, $('kind').value);
  state.vehicle = {...state.vehicle, kind: $('kind').value}; redraw();
};
$('live').onclick = () => setLive(!state.live);
$('codes').onclick = async () => {
  try {
    await readCodes(); update();
    car.say(state.codes === null ? 'Could not read codes. Check the log.' : state.codes.length ? 'Stored: ' + state.codes.join(', ') : 'No stored codes.');
  } catch (e) { car.fail(e); }
};
$('close').onclick = () => { const back = cards[open]?.b; show(null); back?.focus(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && open) $('close').click(); });

car.onConnect = start;
car.onDisconnect = () => {
  session++; state = blank(); open = null; document.body.classList.remove('open'); $('panel').hidden = true;
  put($('live'), 'Pause'); naming(); redraw();
};

// ---- Demo: a simulated adapter that goes through the same connection code
for (const k in SCENES) $('scene').append(new Option(SCENES[k].label, k));
async function startDemo(scene){
  if (demo) car.leave();
  demoStore.data = {};
  demo = demoDevice(scene); $('scene').value = scene; $('demobar').hidden = false;
  await car.open(demo);
}
$('demo').onclick = () => startDemo('idle');
$('scene').onchange = () => startDemo($('scene').value);
$('drop').onclick = () => demo.drop();
$('leave').onclick = () => { car.leave(); demo = null; $('demobar').hidden = true; };

// Air and exhaust move faster as the engine works harder
let offset = 0, last = 0;
const still = matchMedia('(prefers-reduced-motion: reduce)');
function frame(t){
  const dt = Math.min(50, t - last); last = t;
  if (view.effort && state.live && !still.matches) { offset -= dt * .06 * view.effort; view.g.style.setProperty('--shift', offset.toFixed(1)); }
  requestAnimationFrame(frame);
}
redraw();
requestAnimationFrame(frame);
new ResizeObserver(place).observe($('stage'));
const asked = new URLSearchParams(location.search).get('demo');
if (asked !== null) startDemo(SCENES[asked] ? asked : 'idle');
