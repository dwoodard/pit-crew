// One screen that changes with the moment. The vehicle never leaves; the sheet below it carries the detail.
import {draw, Camera, ALL, el} from './drawing.js';
import {READINGS, FAST, decode, parseCodes, parseTests, parseSoftware, useCodes, useDetails, detailOf, isListed, partFor} from './readings.js';
import {identify, readSupported, partsFrom, choose} from './vehicle.js';
import {Alerts} from './mode.js';
import {History, graph} from './history.js';
import {Recorder, openTrips, openLocal, sampleAt, length} from './trips.js';
import {demoDevice, demoTrips, SCENES} from './demo.js';
import {Dial, ease, peak, trace, beats, glow} from './gauge.js';
import {rated, driven, level, left, entered, enter, LEARN} from './range.js';
import {useTag} from './shop.js';
import {AMAZON_TAG} from './config.js';
import * as say from './views.js';

const $ = id => document.getElementById(id);
const car = window.adapter;  // set up in index.html: send(command)
const store = {getItem: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }};
// Choices made in the demo are not kept
const demoStore = {data: {}, getItem: k => demoStore.data[k] ?? null, setItem: (k, v) => { demoStore.data[k] = v; }};
const memory = () => demo ? demoStore : store;
const wide = matchMedia('(min-width:700px)'), still = matchMedia('(prefers-reduced-motion: reduce)');

let state = say.blank(), session = 0, demo = null;
let codeAt = {find: false, code: null, query: ''};  // where the codes screen is: looking up, or the code that is open
let tab = 'now', area = null, alert = null, replay = null;
// dash: the driving screen is open. notices: new problems nobody opened yet. held: the last live state after a lost connection
let dash = false, warned = null, notices = new Set(), held = null, quitting = false, alerts = new Alerts(), watching = false;
let step = '', opening = false;
let userProblem = '';  // why a user could not be saved
let history = new History(), recorder = null, shelf = null, trips = [];

// ---- Which screen

function view(){
  if (replay) return 'replay';
  if (tab !== 'now' && !alert) return tab;
  if (opening || state.connected && !state.ready) return 'connecting';
  if (state.connected && alert) return 'alert';
  if (tab !== 'now') return tab;
  if (state.connected && dash) return 'driving';
  return !state.connected ? 'landing' : area ? 'area' : 'now';
}
const list = () => demo ? demo.trips : trips;
// The state on show: live, a moment of a trip, or the last trip when nothing is connected
function shown(){
  if (replay) return replay.state;
  if (state.connected && (state.ready || !held)) return state;
  if (held) return held;
  const last = list()[0];
  return last ? stateAt(last, length(last)) : null;
}
function stateAt(trip, t){
  const s = say.blank(), v = sampleAt(trip, t), later = trip.events.filter(e => e[0] > t).map(e => e[1]);
  for (const id in v) if (id === 'volts') s.volts = v[id]; else s.values[id] = {value: v[id], text: READINGS[id][3](v[id])};
  return Object.assign(s, {connected: true, ready: true, parts: trip.parts || ALL, vehicle: {kind: trip.kind || 'unknown', name: trip.name || '', cylinders: trip.cylinders, code: trip.code}, codes: trip.codes.filter(c => !later.includes(c)), tests: trip.tests || {}});
}

// ---- Drawing the screen

const camera = new Camera($('vehicle'));
let scene = {at: {}, live: {}, part: {}}, sceneKey = '', labels = new Map(), lastView = '', lastPage = '';
const put = (e, s) => { if (e.textContent !== s) e.textContent = s; };

// Makes old look like fresh without replacing what did not change, so focus and scrolling survive
function morph(old, fresh){
  const a = [...old.childNodes], b = [...fresh.childNodes];
  if (a.length !== b.length || a.some((n, i) => n.nodeName !== b[i].nodeName)) return old.replaceChildren(...b);
  a.forEach((n, i) => {
    const f = b[i];
    if (n.nodeType === 3) { if (n.data !== f.data) n.data = f.data; return; }
    for (const {name, value} of f.attributes) if (n.getAttribute(name) !== value) n.setAttribute(name, value);
    for (const {name} of [...n.attributes]) if (!f.hasAttribute(name) && !['open', 'width', 'height'].includes(name)) n.removeAttribute(name);
    morph(n, f);
  });
}
function fill(e, html){ const t = document.createElement('template'); t.innerHTML = html; morph(e, t.content); }
const sheet = html => fill($('content'), html);

// Explanations come in small files, by the first three characters, and only when a code is on show
const asking = {};
function learn(code){
  const file = code.slice(0, 3), now = Date.now();
  if (!isListed(code) || detailOf(code) || asking[file] > now - 15000) return;
  asking[file] = now;
  fetch(`details/${file}.json`).then(r => r.json()).then(all => { asking[file] = Infinity; useDetails(all); render(); }).catch(() => {});
}

let queued = false;
function render(){
  if (queued) return;
  queued = true;
  setTimeout(() => { queued = false; paint(); }, 90);
}
function paint(){
  const v = view(), s = shown(), first = v === 'landing' && !s && !car.known(), body = document.body;
  const problem = v === 'alert' ? alert : null;
  const page = v === 'codes' ? say.codesPage(s, codeAt) : '', open = page && page !== 'find' && page !== 'list' ? page : null;
  if (open) codeAt.code = open;  // stay on it when another code arrives
  const place = v === 'area' ? area : problem ? say.AREA_OF[problem.part] || 'whole' : open ? say.AREA_OF[partFor(open)] || 'whole' : first ? 'landing' : 'whole';
  body.dataset.view = v; body.dataset.place = place; body.dataset.page = open ? 'one' : page;
  body.classList.toggle('first', first); body.classList.toggle('asleep', !state.connected && !replay && !first);

  for (const c of s?.codes || []) learn(c);
  for (const d of $('content').querySelectorAll('.hit[open]')) learn(d.dataset.code);

  // Words
  put($('volts'), v === 'codes' && state.connected && s?.volts ? s.volts.toFixed(1) + ' V' : '');
  put($('name'), v === 'connecting' || !s ? (state.vehicle?.name || '') : s.vehicle?.name || '');
  $('demotag').hidden = !demo; put($('name'), $('name').textContent.replace(/^Demo: /, ''));
  const news = state.connected && say.problems(state).filter(p => notices.has(p.key)) || [];
  $('news').hidden = !news.length || !['now', 'area', 'codes', 'trips', 'replay'].includes(v); put($('newstitle'), news[0]?.title || ''); put($('newsmore'), news.length > 1 ? `and ${news.length - 1} more` : '');
  $('dash').hidden = v !== 'now';
  $('dot').hidden = !state.connected || !!replay;
  const [now, look, bad] = replay ? replayHead() : v === 'landing' ? (first ? ['See what your car', 'is telling you.', false] : ['Ready when you are.', '', false])
    : v === 'connecting' ? ['Waking up your car.', '', false] : v === 'now' && s ? say.headline(s) : ['', '', false];
  put($('now'), now); put($('look'), look); $('look').classList.toggle('bad', bad); $('look').disabled = !(bad && v === 'now');
  $('headline').hidden = !now;
  const many = s?.codes?.length > 1;
  $('back').hidden = !(v === 'area' || v === 'replay' || open && many || page === 'find' && s?.codes); $('seek').hidden = !(open && !many); put($('back'), v === 'replay' ? (replay.trip ? 'Back to trips' : 'Back to codes') : page === 'find' ? (s?.codes?.includes(codeAt.code) ? 'Back to ' + codeAt.code : many ? 'All codes' : 'Back') : open ? 'All codes' : 'Whole car');
  $('chips').hidden = !(v === 'now' || v === 'area');
  for (const b of $('chips').children) b.setAttribute('aria-pressed', String(v === 'area' && b.dataset.area === area));
  $('landing').hidden = v !== 'landing';
  $('trips').hidden = !list().length;
  $('nav').hidden = v === 'connecting' || v === 'landing' || v === 'alert';
  for (const b of $('nav').children) b.setAttribute('aria-current', b.dataset.tab === (replay ? (replay.trip ? 'trips' : 'codes') : tab) ? 'page' : 'false');
  const n = state.codes?.length || 0; $('badge').hidden = !n; put($('badge'), String(n));
  $('settings').hidden = !(v === 'area' && area === 'cabin');
  $('range').hidden = !(v === 'area' && area === 'fuel' && say.num(s, '2F') !== undefined && s.vehicle);
  if (!$('range').hidden) rangePage(s);
  if (v === 'driving') driving(s);
  // A different page starts closed and at the top
  const turned = v !== lastPage.split(' ')[0] || page !== lastPage.split(' ')[1];
  if (turned) { lastPage = v + ' ' + page; if (v === 'codes') $('content').replaceChildren(); }
  if (v !== 'replay' || lastView !== 'replay') sheet({
    landing: () => '', driving: () => '', connecting: () => say.connectingSheet(state, step), now: () => say.nowSheet(s, wide.matches), area: () => say.areaSheet(s, area),
    alert: () => say.alertSheet(s, problem), codes: () => say.codesSheet(s || state, codeAt), trips: () => say.tripsSheet(list(), !!demo, !shelf || shelf.kept, shelf?.people?.(), userProblem), replay: replaySheet,
  }[v]());
  if (v === 'replay' && replay.trip) scrubber();
  if (turned) $('content').scrollTop = 0;

  // The vehicle
  const parts = v === 'connecting' && !state.parts ? null : first ? ALL : s ? s.parts : null, kind = s?.vehicle?.kind || (first || !s ? 'car' : list()[0]?.kind || 'unknown');
  const key = JSON.stringify([kind, parts, s?.vehicle?.cylinders, first]);
  if (key !== sceneKey) {
    sceneKey = key; scene = draw($('vehicle'), kind, parts, s?.vehicle?.cylinders);
    if (first) guide();
  }
  if (s) lively(s, v === 'codes', open);
  let slot = $(v !== 'driving' || wide.matches ? 'slot' : $('warning').hidden ? 'driveslot' : 'warnslot').getBoundingClientRect();
  if (first && wide.matches) slot = new DOMRect(slot.left + 150, slot.top, Math.max(60, slot.width - 170), slot.height);  // room for the instructions
  if (slot.width < 40 || slot.height < 40) return;
  // Leave both columns of labels their room beside the whole car
  const near = open && !wide.matches && ['engine', 'exhaust'].includes(place) && scene.at[partFor(open)]?.[0] < 430;  // the part is in the front, so the drawing can run on under the sheet
  const frame = near ? new DOMRect(slot.left + 16, slot.top - 12, slot.width - 32, slot.height + 68)
    : page === 'list' && !wide.matches ? new DOMRect(slot.left + 106, slot.top + 4, slot.width - 212, slot.height - 13) : place === 'whole' && (v === 'now' || v === 'replay' || v === 'alert' || open || page === 'list') && slot.width <= 620 ? new DOMRect(slot.left + 106, slot.top, slot.width - 212, slot.height) : slot;
  const before = camera.goal, moved = camera.aim(place, frame, !still.matches && lastView !== '');
  const wanted = !s ? [] : v === 'now' || v === 'area' || v === 'replay' ? say.labels(s, v, place === 'whole' ? null : place, slot.width > 620 && slot.height > 600)
    : v === 'alert' ? say.labels(s, v, null, false).filter(l => l.part === problem.part)
    : open || page === 'list' ? say.codeLabels(s, open)
    : v === 'landing' && s ? say.labels(s, v, null, false).filter(l => l.bad).map(l => ({...l, label: 'Last time'})) : [];
  tag(wanted, place !== 'whole');
  if (camera.goal !== before) {
    $('overlay').classList.add('moving');
    const goal = camera.goal;
    moved.then(() => { if (camera.goal === goal) { settle(slot); $('overlay').classList.remove('moving'); } });
  } else if (!$('overlay').classList.contains('moving')) settle(slot);
  charts();
  lastView = v;
}

// Values that show in the drawing itself
// codes: on the codes screens, where only what matters now is red. only: the code that is open there
function lively(s, codes = false, only = null){
  const {live, part} = scene, n = id => say.num(s, id);
  if (live.fuel && n('2F') !== undefined) { const h = 256 * n('2F') / 100; live.fuel.setAttribute('height', h); live.fuel.setAttribute('y', 322 + 256 - h); }
  if (live.plate && n('11') !== undefined) live.plate.setAttribute('transform', `rotate(${90 * n('11') / 100} ${live.plateAt})`);
  const effort = Math.min(1, n('10') !== undefined ? n('10') / 60 : (n('04') || 0) / 100), on = say.running(s);
  scene.g.style.setProperty('--flow', on ? 8 + 8 * Math.sqrt(effort) : 7);
  scene.effort = on ? .25 + effort * 2.5 : 0;
  const found = say.problems(s).filter(p => p.part && (!codes || say.marked(p, only))), bad = new Set(found.map(p => p.part));
  for (const name in part) part[name].classList.toggle('bad', bad.has(name));
  const hit = new Set((s.codes || []).filter(c => !codes || !only || c === only).map(c => c.match(/^P03(0[1-9]|1[0-2])$/)?.[1]).filter(Boolean).map(Number));
  for (const c of $('vehicle').querySelectorAll('.cylinder')) c.classList.toggle('bad', hit.has(+c.dataset.cylinder));
  // Every part with a problem beats, a misfire on its own cylinder
  scene.pulse([...new Set(found.flatMap(p => p.part === 'engine' && hit.size && p.kind === 'misfire' ? [...hit].map(n => 'cylinder' + n) : [p.part]))]);
  part.light?.classList.toggle('lit', !!n('01'));
}

// First visit: the picture shows what to do
function guide(){
  const upright = (x, y) => el('g', {class: 'guide', transform: `matrix(0 -1 1 0 ${x} ${y})`}, scene.g);
  const a = upright(545, 575), b = upright(596, 432);
  for (const r of [38, 56]) el('circle', {class: 'pulse', r}, a);
  el('path', {class: 'socket', d: 'M-20 -12L20 -12L15 12L-15 12Z'}, a);
  for (const x of [-12, -4, 4, 12]) el('circle', {class: 'pin', cx: x, cy: -4, r: 2}, a);
  for (const x of [-8, 0, 8]) el('circle', {class: 'pin', cx: x, cy: 4, r: 2}, a);
  el('circle', {class: 'button', r: 26}, b);
  el('path', {class: 'power', d: 'M0 -13L0 -1M-8 -8A12 12 0 1 0 8 -8'}, b);
  scene.at.plug = [545, 575]; scene.at.start = [596, 432];
}

// ---- Labels: create, then line each up with its part and push apart where they would overlap

function tag(wanted, close){
  const keep = new Set();
  for (const w of wanted) {
    if (!scene.at[w.anchor]) w.anchor = w.part;
    if (!scene.at[w.anchor]) continue;
    keep.add(w.part);
    let l = labels.get(w.part);
    if (!l) {
      const b = document.createElement('button');
      b.type = 'button'; b.append(document.createElement('span'), document.createElement('b'));
      l = {b, line: el('polyline', {}, $('leaders')), dot: el('circle', {r: 4}, $('leaders'))};
      $('labels').append(b); labels.set(w.part, l);
    }
    Object.assign(l, w);
    put(l.b.children[0], w.label); put(l.b.children[1], w.value);
    l.b.className = 'label ' + w.part + (w.bad ? ' bad' : '') + (w.box ? w.value ? ' box' : ' pill' : close ? ' close' : '');
    if (w.code && document.body.dataset.page === 'list') l.b.dataset.show = w.code; else delete l.b.dataset.show;
    l.b.dataset.area = say.AREA_OF[w.part] || area || '';
    for (const e of [l.line, l.dot]) e.setAttribute('class', w.part + (w.bad ? ' bad' : w.box ? ' plain' : ''));
  }
  for (const [p, l] of labels) if (!keep.has(p)) { l.b.remove(); l.line.remove(); l.dot.remove(); labels.delete(p); }
}
function settle(slot){
  const place = document.body.dataset.place, edge = [camera.spot([700, 664])[0], camera.spot([700, 236])[0]], roomy = slot.width > 620;
  // Close up, labels keep clear of the parts and the way back
  const rim = document.body.dataset.page === 'list' ? 14 : document.body.dataset.page === 'one' ? 16 : 12;
  const solid = place === 'whole' ? [] : [...$('vehicle').querySelectorAll('.airbox,.cell,.can,.canister,.valve,.sensor,.radiator,.wheelrim,.case'), $('back'), $('seek')].map(e => e.getBoundingClientRect()).filter(r => r.width);
  for (const left of [true, false]) {
    let set = [...labels.values()].filter(l => l.left === left);
    const show = (l, on) => { for (const e of [l.b, l.line, l.dot]) e.toggleAttribute('hidden', !on); };
    for (const l of set) show(l, true);
    // Too many for the height: smaller labels first, then leave out the last ones that are not a problem
    let gap = set.length > 7 ? 4 : 8;
    const over = () => set.reduce((sum, l) => sum + l.b.offsetHeight + gap, -gap) > slot.height - 4;
    if (over()) { gap = 2; for (const l of set) l.b.classList.add('tight'); }
    while (over()) {
      const extra = set.findLast(l => !l.bad);
      if (!extra) break;
      show(extra, false); set = set.filter(l => l !== extra);
    }
    for (const l of set) { l.xy = camera.spot(scene.at[l.anchor]); l.h = l.b.offsetHeight; l.w = l.b.offsetWidth; }
    set.sort((a, b) => a.xy[1] - b.xy[1]);
    const top = slot.top + 2, bottom = slot.bottom - 2;
    let y = top;
    for (const l of set) { l.y = Math.max(y, l.xy[1] - l.h / 2); y = l.y + l.h + gap; }
    let floor = bottom;
    for (const l of [...set].reverse()) { l.y = Math.min(l.y, floor - l.h); floor = l.y - gap; }
    for (const l of set) l.x = left ? Math.max(slot.left + rim, roomy ? Math.min(edge[0], slot.left + slot.width * .3) - 60 - l.w : 0) : Math.min(slot.right - rim - l.w, roomy ? Math.max(edge[1], slot.right - slot.width * .3) + 60 : Infinity);
    if (solid.length) {
      let from = top, rest = set.reduce((sum, l) => sum + l.h + gap, -gap);
      for (const l of set) {
        const last = Math.max(from, bottom - rest), want = l.xy[1] - l.h / 2;
        const cost = y => Math.abs(y - want) + solid.reduce((sum, r) => sum + Math.max(0, Math.min(l.x + l.w, r.right) - Math.max(l.x, r.left) + 3) * Math.max(0, Math.min(y + l.h, r.bottom) - Math.max(y, r.top) + 3), 0);
        l.y = from;
        for (let y = from; y <= last; y += 3) if (cost(y) < cost(l.y)) l.y = y;
        from = l.y + l.h + gap; rest -= l.h + gap;
      }
    }
    for (const l of set) {
      const x = l.x;
      l.b.style.transform = `translate(${x}px,${l.y}px)`;
      const loose = place === 'whole' && !l.box, from = left ? x + l.w + (loose ? 2 : 0) : x - (loose ? 6 : 0), mid = l.y + l.h / 2;
      const inside = l.xy[0] > x - 4 && l.xy[0] < x + l.w + 4;
      l.line.setAttribute('points', inside ? `${l.xy[0]},${l.xy[1] < mid ? l.y : l.y + l.h} ${l.xy}` : `${from},${mid} ${l.xy}`);
      l.dot.setAttribute('cx', l.xy[0]); l.dot.setAttribute('cy', l.xy[1]);
    }
  }
  if (!scene.at.plug || $('step1').hidden) return;
  // The two instructions, beside the plug and the start button
  const [px, py] = camera.spot(scene.at.plug), [sx, sy] = camera.spot(scene.at.start), a = $('step1'), b = $('step2'), r = 60 / camera.goal.size;
  const side = px - r - a.offsetWidth - 8 > slot.left - 150 && wide.matches;
  const under = Math.min(py + r + 4, slot.bottom - a.offsetHeight - 6);
  a.style.transform = side ? `translate(${px - r - a.offsetWidth - 8}px,${py - a.offsetHeight / 2}px)` : `translate(${slot.left + 10}px,${under}px)`;
  b.style.transform = side ? `translate(${sx + r * .5 + 12}px,${sy - b.offsetHeight / 2}px)` : `translate(${slot.right - 10 - b.offsetWidth}px,${under}px)`;
}

// ---- Graphs

function charts(){
  const ink = getComputedStyle(document.body).getPropertyValue('--ink').trim(), air = getComputedStyle(document.body).getPropertyValue('--air').trim(), now = Date.now();
  for (const c of $('content').querySelectorAll('canvas')) {
    if (c.dataset.id) {
      const points = history.get(c.dataset.id), from = Math.max(now - 300000, Math.min(now - 20000, points[0]?.[0] ?? now)), s = Math.round((now - from) / 1000);
      graph(c, points, from, now, {color: ink, floor: 200});
      put(c.nextElementSibling, s < 90 ? s + ' s ago' : Math.round(s / 60) + ' min ago');
    }
    else if (c.dataset.spark) { const t = list().find(t => t.id === c.dataset.spark); if (t) graph(c, t.samples.map(s => [s[0], s[2] || 0]), 0, length(t) || 1, {color: air, floor: 20, zero: true, gap: 30}); }
    else if (c.dataset.trip && replay?.trip) {
      const i = +c.dataset.trip;
      graph(c, replay.trip.samples.filter(s => s[i] !== null).map(s => [s[0], s[i]]), 0, length(replay.trip) || 1, {color: i === 2 ? air : ink, floor: 20, zero: true, gap: 30, mark: replay.t});
    }
  }
}

// ---- Distance left

let learned = {};
function distance(s){
  const code = s.vehicle?.code, mine = {...rated(s.vehicle), ...entered(memory(), code)}, from = list();
  if (learned.from !== from || learned.code !== code) learned = {from, code, ...driven(from, code)};  // only when a trip was saved
  const fuel = s === state ? level(history.get('2F'), Date.now(), say.num(s, '2F')) : say.num(s, '2F');
  return {...mine, own: learned.mpg, miles: learned.miles, text: left(fuel, mine.tank, learned.mpg || mine.mpg)};
}
function rangePage(s){
  const d = distance(s);
  put($('rangeleft'), d.text ? d.text[0].toUpperCase() + d.text.slice(1) + '.' : 'Distance left.');
  put($('rangenote'), !d.tank || !(d.own || d.mpg) ? 'Fill in both to see it.' : d.own ? `Uses your own average, ${d.own.toFixed(1)} mpg.` : `Uses the mpg below until ${LEARN} miles are recorded.`);
  for (const [id, v] of [['tanksize', d.tank], ['economy', d.mpg]]) if (document.activeElement !== $(id)) $(id).value = v ?? '';
}
for (const [id, what] of [['tanksize', 'tank'], ['economy', 'mpg']]) $(id).onchange = () => {
  const s = shown();
  if (s?.vehicle && !enter(memory(), s.vehicle.code, what, parseFloat($(id).value))) $(id).value = distance(s)[what] ?? '';
  render();
};

// ---- Driving

function driving(s){
  const on = say.running(s), style = getComputedStyle(document.body);
  inks = {revs: style.getPropertyValue('--ink').trim(), throttle: style.getPropertyValue('--air').trim()};
  put($('mph'), String(Math.round(say.num(s, '0D') || 0)));
  $('dial').classList.toggle('off', !on); $('rpmunit').hidden = !on; $('feed').classList.toggle('off', !on);
  if (!on) put($('rpm'), s.ids.size ? 'Engine off' : 'Waiting for the car. Turn the key on.');
  put($('gas'), say.text(s, '11') || '–'); put($('load'), say.text(s, '04') || '–'); put($('flow'), say.text(s, '10') || '–');
  put($('left'), s.vehicle ? distance(s).text : '');
  put($('tank'), say.text(s, '2F') || ''); put($('cool'), (say.text(s, '05') || '').replace(' °F', '°')); put($('volt'), s.volts ? s.volts.toFixed(1) : '');
  for (const id of ['cool', 'volt', 'tank']) $(id).parentElement.hidden = !$(id).textContent;
  const found = say.problems(s), show = warned && found.find(p => p.key === warned.key);
  $('warning').hidden = !show; $('calm').hidden = !!show;
  if (show) {
    put($('warntitle'), show.title); put($('warndo'), show.driving); $('warnshow').hidden = !say.AREA_OF[show.part];
    if (!warned.drawn) { $('warnmore').replaceChildren(); $('warning').scrollTop = 0; warned.drawn = true; }  // a new problem starts closed
    fill($('warnmore'), say.options(s, show));
  }
  const fresh = found.find(p => notices.has(p.key));
  put($('calmtitle'), fresh ? fresh.title : 'Nothing new'); $('calmtitle').classList.toggle('bad', !!fresh);
  $('reopen').hidden = !found.length; $('reopen').classList.toggle('new', !!fresh); $('calmnote').hidden = !!fresh;
  put($('calmnote'), found.length ? found.length === 1 ? found[0].title : found.length + ' known problems' : '');
}

// ---- Replay

function replayHead(){
  if (!replay.trip) return [state.snapshot.code + ' was saved here.', say.snapshotHead(replay.state), true];
  const event = replay.trip.events.find(e => Math.abs(e[0] - replay.t) < 8);
  return [event ? event[1] + ' was saved here.' : `${Math.round(say.num(replay.state, '0D') || 0)} mph`, event ? '' : say.clock(replay.t) + ' after start', false];
}
function replaySheet(){
  if (!replay.trip) return say.snapshotSheet(replay.state);
  const end = length(replay.trip) || 1, row = (i, name) => `<div class="chart trace"><span>${name}</span><b data-now="${i}"></b><canvas data-trip="${i}"></canvas></div>`;
  return `<h2 class="title">${say.tripName(replay.trip)} ${replay.trip.example ? '<small>Example data</small>' : ''}</h2>${row(2, 'Speed')}${row(1, 'Engine speed')}${row(3, 'Load')}
<div class="scrub">${replay.trip.events.map(e => `<button class="event" data-to="${e[0]}" style="left:${e[0] / end * 100}%" aria-label="Go to ${e[1]}">${e[1]}</button>`).join('')}<input type="range" id="scrub" aria-label="Time in the trip" min="0" max="${end}" step="1"></div>
<div class="play"><button data-skip="-10">−10 s</button><button id="play" class="main" data-do="play">Play</button><button data-skip="10">+10 s</button></div>`;
}
function scrubber(){
  const r = $('scrub');
  if (document.activeElement !== r || replay.playing) r.value = replay.t;
  r.setAttribute('aria-valuetext', say.clock(replay.t));
  put($('play'), replay.playing ? 'Pause' : 'Play');
  for (const b of $('content').querySelectorAll('[data-now]')) put(b, say.text(replay.state, {1: '0C', 2: '0D', 3: '04'}[b.dataset.now]) || '');
}
function seek(t){ replay.t = Math.max(0, Math.min(length(replay.trip), t)); replay.state = stateAt(replay.trip, replay.t); render(); }
function openTrip(id){
  const trip = list().find(t => t.id === id);
  if (!trip) return;
  replay = {trip, t: trip.events[0]?.[0] ?? Math.round(length(trip) * .3), playing: false};
  seek(replay.t);
}
function openSnapshot(){
  const s = say.blank(), saved = state.snapshot;
  replay = {trip: null, state: Object.assign(s, {connected: true, ready: true, parts: state.parts, vehicle: state.vehicle, codes: [saved.code], values: saved.values})};
  render();
}
let playedAt = 0;
setInterval(() => {
  const now = Date.now(), dt = (now - playedAt) / 1000; playedAt = now;
  if (!replay?.playing) return;
  seek(replay.t + dt * 20);  // 20 times real speed
  if (replay.t >= length(replay.trip)) replay.playing = false;
}, 150);

// ---- Talking to the vehicle

const has = id => state.ids.has(parseInt(id, 16));
async function read(id, s){
  s.got++;
  if (id === 'ATRV') { const v = parseFloat(await car.send('ATRV')); if (v > 0) s.volts = v; return; }
  const reply = await car.send('01' + id), got = decode(id, reply);
  // No answer twice in a row: the car went to sleep, so the last number is no longer true
  if (!got) { if (FAST.includes(id) && (s.missed[id] = (s.missed[id] || 0) + 1) > 1) delete s.values[id]; return; }
  s.values[id] = got;
  if (id === '01') { const seen = reply.replace(/\s/g, '').slice(4, 6); if (s.lamp && s.lamp !== seen) s.recheck = true; s.lamp = seen; }
  s.missed[id] = 0;
  if (s === state) history.add(id, got.value, Date.now());
}
async function readCodes(s){
  s.isCan = /^[6-9ABC]$/.test((await car.send('ATDPN')).replace(/^A/, ''));
  s.codes = parseCodes(await car.send('03'), s.isCan) ?? s.codes;
  s.pending = parseCodes(await car.send('07'), s.isCan, '47') ?? s.pending;
  s.permanent = parseCodes(await car.send('0A'), s.isCan, '4A') ?? s.permanent;
}
const TESTS = [0x02, 0x06, 0x21, 0x22, 0x31, 0x32, 0x39, 0x3A, 0x3B, 0x3C, 0xA2, 0xA3, 0xA4, 0xA5, 0xA6, 0xA7, 0xA8, 0xA9];
async function readTests(s){
  if (!s.isCan) return;
  s.monitors ||= await readSupported(car.send, '06', '46');
  for (const m of TESTS) if (s.monitors.has(m) && s === state) s.tests[m] = parseTests(await car.send('06' + m.toString(16).toUpperCase().padStart(2, '0')));
}
// What the car recorded at the moment it saved a code
async function readSnapshot(s){
  s.snapshot = null;
  if (!s.codes?.length) return;
  const [code] = parseCodes((await car.send('020200')).replace(/42 ?02 ?00/, '43'), false) || [];
  if (!code) return;
  const values = {};
  for (const id of ['0D', '0C', '04', '05', '0B', '10', '11', '0E', '0F', '1F', '06', '07', '08', '09']) if (has(id) && s === state) { const v = decode(id, await car.send('02' + id + '00'), true); if (v) values[id] = v; }
  if (Object.keys(values).length) s.snapshot = {code, values};
}

// Runs after every reading
function watch(){
  const now = Date.now();
  // News waits to be opened. It never changes the screen by itself
  if (watching) {
    const found = say.problems(state);
    for (const key of alerts.fresh(found.map(p => p.key), now)) notices.add(key);
    for (const key of notices) if (!found.some(p => p.key === key)) notices.delete(key);
    if (alert) alert = found.find(p => p.key === alert.key) || alert;
  }
  if (recorder && state.vehicle) recorder.tick(f => f === 'volts' ? state.volts : say.num(state, f), {code: state.vehicle.code, name: state.vehicle.name, kind: state.vehicle.kind, codes: state.codes, parts: state.parts, tests: state.tests}, now);
  render();
}

const rest = ms => new Promise(r => setTimeout(r, ms));
// With the key off the car answers nothing. Show the voltage and keep asking until it wakes up
async function wake(s, go){
  s.ready = true;
  while (!s.ids.size) {
    await read('ATRV', s); if (!go()) return;
    render(); await rest(1500); if (!go()) return;
    const ids = await readSupported(car.send); if (!go()) return;
    s.ids = ids;
  }
  s.parts = partsFrom(s.ids); render();
  await readCodes(s);
}

async function poll(mine){
  const s = state, go = () => mine === session && s === state;
  if (!s.ids.size) { await wake(s, go); if (!go()) return; }
  const fast = FAST.filter(has), slow = ['ATRV', ...Object.keys(READINGS).filter(i => !FAST.includes(i) && has(i))];
  let n = 0, tested = Date.now();
  if (!s.known) {
    for (const id of [...fast, ...slow]) { await read(id, s); if (!go()) return; render(); }
    s.ready = true; watch();
    await readTests(s); if (!go()) return;
    await readSnapshot(s); if (!go()) return;
    s.software = parseSoftware(await car.send('0904'));
    const v = await identify(car.send, memory(), demo ? async () => demo.demo.vehicle : undefined, s.ids);
    if (s !== state) return;
    s.vehicle = v; s.known = true; kinds();
    alerts.accept(say.problems(s).map(p => p.key)); watching = true;
    watch();
  }
  while (go()) {
    const others = [...fast, slow[n % slow.length], slow[(n + 1) % slow.length]];
    // The driving screen asks for engine speed every other time, so revving shows at once
    for (const id of dash && has('0C') ? others.slice(1).flatMap(i => ['0C', i]) : others) { await read(id, s); if (!go()) return; watch(); }
    n += 2;
    if (s.recheck || Date.now() - tested > 300000) { s.recheck = false; tested = Date.now(); await readCodes(s); await readTests(s); await readSnapshot(s); if (!go()) return; watch(); }
  }
}
function setLive(on){
  put($('live'), on ? 'Pause' : 'Resume');
  const mine = ++session;
  if (on) poll(mine).catch(e => { if (mine === session) { setLive(false); car.fail(e); } });
  $('live').dataset.on = on ? '1' : '';
}
async function start(){
  session++;
  const s = state = say.blank();
  s.connected = true; history = new History(); alerts = new Alerts(); watching = false;
  alert = warned = null; notices.clear(); quitting = false;
  recorder = demo ? null : new Recorder(t => shelf?.save(t).then(refresh), trips[0] || null);
  awake(); render();
  try {
    s.ids = await readSupported(car.send);
    if (state !== s) return;
    s.parts = partsFrom(s.ids); render();
    if (s.ids.size) await readCodes(s);
    if (state === s) setLive(true);
  } catch (e) { if (state === s) car.fail(e); }  // a reply that fails after a disconnect does not matter
}
const refresh = async () => { trips = await shelf.all(); render(); };

car.onConnect = start;
car.onDisconnect = () => {
  session++; recorder?.close(); recorder = null; watching = false;
  // Keep the place, so a connection that comes back returns to it
  if (state.ready && !quitting) held = {...state, connected: false};
  state = say.blank(); alert = warned = null; notices.clear();
  put($('live'), 'Pause'); render();
};
car.onStep = s => { step = s; render(); };
car.onOpening = on => { opening = on; if (!on) step = ''; render(); };
addEventListener('pagehide', () => recorder?.close());

// Keep the screen on while connected, where the browser allows it
let lock = null;
async function awake(){ try { if (state.connected && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch (e) { lock = null; } }
document.addEventListener('visibilitychange', awake);

// ---- Taps

function kinds(){ const k = state.vehicle?.kind; $('kind').value = ['car', 'suv', 'van', 'pickup'].includes(k) ? k : 'unknown'; }
$('kind').onchange = () => {
  if (!state.vehicle) return;
  choose(memory(), state.vehicle.code, $('kind').value);
  state.vehicle = {...state.vehicle, kind: $('kind').value}; render();
};
$('live').onclick = () => setLive(!$('live').dataset.on);
$('codes').onclick = readAgain;
async function readAgain(){
  const s = state;
  if (!s.connected) return car.say('Connect to your car first.');
  try { await readCodes(s); await readTests(s); car.say(s.codes === null ? 'Could not read codes. Check the log.' : 'Codes read.'); setTimeout(() => car.say(''), 3000); render(); }
  catch (e) { car.fail(e); }
}
const go = {
  adduser: async () => { try { await shelf.add($('username').value); userProblem = ''; } catch (e) { userProblem = e.message; } await refresh(); if ($('who') && !userProblem) { $('content').scrollTop = 0; } },
  gotit: () => { alert = null; }, find: () => { codeAt.find = true; }, snapshot: openSnapshot, read: readAgain,
  play: () => { if (replay.t >= length(replay.trip)) seek(0); replay.playing = !replay.playing; playedAt = Date.now(); },
};
// A tap on a pulse opens the problem behind it: the page of its code, or its own page when there is no code
function openProblem(name){
  const s = shown(), cylinder = name.match(/^cylinder(\d+)$/)?.[1];
  const p = s && !replay && say.problems(s).find(p => cylinder ? p.key === 'P03' + cylinder.padStart(2, '0') : p.part === name);
  if (!p) return;
  const code = s.codes?.includes(p.key);
  if (!code && !state.connected) return;
  notices.delete(p.key); dash = false; warned = area = null;
  alert = code ? null : p;
  if (code) { tab = 'codes'; codeAt = {find: false, code: p.key, query: ''}; } else tab = 'now';
  render();
}
document.addEventListener('click', async e => {
  const spot = e.target.closest('[data-pulse]');
  if (spot) return openProblem(spot.dataset.pulse);
  const b = e.target.closest('button,[data-area]');
  if (!b) return;
  const d = b.dataset;
  if (d.do) go[d.do]();
  else if (d.show) { codeAt.code = d.show; codeAt.find = false; }
  else if (d.find) { codeAt.find = true; paint(); search(d.find, true); $('find').value = d.find; $('content').scrollTop = 0; return; }
  else if (d.trip) openTrip(d.trip);
  else if (d.delete) { if (!confirm('Delete this trip from this device?')) return; await shelf.remove(d.delete); return refresh(); }
  else if (d.skip) seek(replay.t + +d.skip);
  else if (d.to) seek(+d.to);
  else if (d.tab) { replay = null; area = null; tab = d.tab; codeAt = {find: false, code: null, query: ''}; }
  else if (d.area && ['now', 'area', 'codes'].includes(view()) && state.connected) { tab = 'now'; area = d.area === area && b.closest('#chips') ? null : d.area; }
  else return;
  render();
});
function search(text, open){ codeAt.query = text; codeAt.find = true; $('found').replaceChildren(); paint(); if (open && $('found').querySelectorAll('.hit').length === 1) $('found').querySelector('.hit').open = true; }
$('content').addEventListener('toggle', e => { if (e.target.open && e.target.dataset.code) { learn(e.target.dataset.code); render(); } }, true);
$('content').addEventListener('change', e => { if (e.target.id === 'who') { shelf.choose(Number(e.target.value) || null); refresh(); } });
$('content').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'username') go.adduser(); });
$('content').addEventListener('input', e => { if (e.target.id === 'find') return search(e.target.value); if (e.target.id === 'scrub') { replay.playing = false; seek(+e.target.value); } });
$('back').onclick = () => { if (replay) { tab = replay.trip ? 'trips' : 'codes'; replay = null; } else if (view() !== 'codes') area = null; else if (codeAt.find) { codeAt.find = false; codeAt.query = ''; } else codeAt.code = null; render(); };
$('seek').onclick = () => { codeAt.find = true; render(); };
$('look').onclick = () => { area = say.AREA_OF[say.problems(state)[0]?.part] || null; if (!area) tab = 'codes'; render(); };
$('warning').addEventListener('toggle', e => { if (e.target.open) e.target.scrollIntoView({block: 'nearest', behavior: still.matches ? 'auto' : 'smooth'}); }, true);
// The driving screen and its options open and close only by a tap
$('dash').onclick = () => { dash = true; warned = null; render(); };
$('passenger').onclick = () => { dash = false; render(); };
const calmest = () => { const found = say.problems(state); return found.find(p => notices.has(p.key)) || found[0]; };
$('reopen').onclick = () => { warned = {key: calmest()?.key}; notices.delete(warned.key); render(); };
$('warnclose').onclick = () => { warned = null; render(); };
$('warnshow').onclick = () => { const p = say.problems(state).find(p => p.key === warned?.key); dash = false; warned = null; area = say.AREA_OF[p?.part] || null; render(); };
$('notice').onclick = () => { alert = calmest() || null; notices.delete(alert?.key); render(); };
$('dismiss').onclick = () => { notices.clear(); render(); };
$('lookup').onclick = () => { tab = 'codes'; render(); };
$('trips').onclick = () => { tab = 'trips'; render(); };
for (const id of ['tools', 'tools2']) $(id).onclick = () => $('toolbox').showModal();
$('closetools').onclick = () => $('toolbox').close();
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('toolbox').open && !$('back').hidden) $('back').click(); });

// ---- Demo: a simulated adapter that goes through the same connection code
for (const k in SCENES) $('scene').append(new Option(SCENES[k].label, k));
// Starting over was asked for, so nothing of the last car stays
function reset(){ quitting = true; if (demo) car.leave(); held = area = alert = replay = warned = null; dash = false; notices.clear(); tab = 'now'; codeAt = {find: false, code: null, query: ''}; }
async function startDemo(name){
  reset();
  demoStore.data = {};
  demo = demoDevice(name); demo.trips = demoTrips(); $('scene').value = name; $('demobar').hidden = false;
  await car.open(demo);
}
$('demo').onclick = () => startDemo('idle');
$('demotag').onclick = () => $('toolbox').showModal();
$('scene').onchange = () => { $('toolbox').close(); startDemo($('scene').value); };
$('drop').onclick = () => { $('toolbox').close(); demo.drop(); };
$('leave').onclick = () => { $('toolbox').close(); reset(); demo = null; $('demobar').hidden = true; render(); };

// ---- Moving parts, drawn on every frame

const dial = new Dial($('tach')), now = {rpm: 0, gas: 0, load: 0, flow: 0, top: 3000};
let inks = {}, airTop = 60, round = 0, wrote = 0;
function gauges(dt){
  const t = Date.now(), n = id => say.num(state, id) || 0, on = say.running(state), step = (k, goal, time) => now[k] = still.matches ? goal : ease(now[k], goal, dt, time);
  const revs = history.get('0C'), top = peak(revs, t);
  dial.show(step('rpm', n('0C')), top);
  if (on && t - wrote >= 100) { wrote = t; put($('rpm'), (Math.round(now.rpm / 10) * 10).toLocaleString('en-US')); }  // digits that change faster cannot be read
  put($('peak'), top ? 'Peak ' + (Math.round(top / 10) * 10).toLocaleString('en-US') + ' rpm' : '');
  airTop = Math.max(airTop, n('10'));  // cars differ, so the scale grows with the most air seen
  for (const [k, goal] of [['gas', n('11')], ['load', n('04')], ['flow', n('10') / airTop * 100]]) $(k + 'bar').style.transform = `scaleX(${(step(k, goal) / 100).toFixed(3)})`;
  trace($('trace'), revs, history.get('11'), t, step('top', Math.max(3000, (top || 0) * 1.1), 300), inks);
}
// Cylinders light up in turn and the engine warms in color with its speed
function firing(dt, s){
  const rpm = s && say.num(s, '0C') || 0, all = scene.g.querySelectorAll('.cylinder');
  round = (round + dt / 1000 * beats(rpm)) % 1;
  all.forEach((c, i) => c.style.setProperty('--fire', rpm ? glow(round, i, all.length).toFixed(2) : 0));
  scene.g.style.setProperty('--heat', Math.min(60, rpm / 100).toFixed(0));
}

// Air and exhaust move faster as the engine works harder
let offset = 0, last = 0;
function frame(t){
  const dt = Math.min(50, t - last); last = t;
  if (scene.effort && !still.matches && document.body.dataset.view !== 'landing') { offset -= dt * .06 * scene.effort; scene.g.style.setProperty('--shift', offset.toFixed(1)); }
  const v = document.body.dataset.view;
  if (v === 'driving') gauges(dt);
  if (scene.g && !still.matches) firing(dt, ['now', 'area', 'driving', 'replay'].includes(v) ? shown() : null);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('resize', () => { lastView = ''; render(); });
matchMedia('(prefers-color-scheme: light)').addEventListener('change', render);

// The local server keeps trips in a database. Everywhere else they stay in the browser
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
openTrips().then(async s => (local && await openLocal(store, s.all)) || s).then(async s => { shelf = s; trips = await s.all(); if (recorder && !recorder.trip) recorder.last = trips[0] || null; render(); });
fetch('codes.json').then(r => r.json()).then(all => { useCodes(all); render(); }).catch(() => {});  // without it, codes still show with a general meaning
useTag(AMAZON_TAG);
paint();
const asked = new URLSearchParams(location.search).get('demo');
if (asked !== null) startDemo(SCENES[asked] ? asked : 'idle');
