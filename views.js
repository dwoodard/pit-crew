// What each screen says. Turns the current readings into labels and text, and does not touch the page.
import {READINGS, limitUsed, explain, partFor, anatomy, twin, detailOf, isListed, findCodes} from './readings.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
export const AREA_OF = {coolant: 'engine', battery: 'engine', air: 'engine', throttle: 'engine', engine: 'engine', mix1: 'exhaust', mix2: 'exhaust', o2a: 'exhaust', o2b: 'exhaust', cat1: 'exhaust', cat2: 'exhaust', egr: 'exhaust', exhaust: 'exhaust', gearbox: 'engine', fuel: 'fuel', vapor: 'fuel', computer: 'cabin', pedal: 'cabin', light: 'cabin', adapter: 'cabin', speed: 'cabin'};
const NAMES = {coolant: 'Coolant', battery: 'Battery', air: 'Air in', throttle: 'Throttle', engine: 'Engine', mix1: 'Mixture, side 1', mix2: 'Mixture, side 2', o2a: 'Oxygen after 1', o2b: 'Oxygen after 2', cat1: 'Catalyst 1', cat2: 'Catalyst 2', egr: 'EGR valve', fuel: 'Fuel', vapor: 'Fuel vapor', computer: 'Computer', pedal: 'Gas pedal', light: 'Light', adapter: 'Adapter', speed: 'Speed', gearbox: 'Gearbox', exhaust: 'Exhaust'};

// ---- Reading the state

export const blank = () => ({connected: false, ready: false, got: 0, ids: new Set(), parts: null, vehicle: null, values: {}, volts: null, codes: null, pending: [], permanent: [], tests: {}, isCan: true, software: null, snapshot: null});
export const text = (s, id) => s.values[id]?.text;
export const num = (s, id) => s.values[id]?.value;
export const running = s => num(s, '0C') > 0;
const volts = s => s.volts ? s.volts.toFixed(1) + ' V' : undefined;
const monitors = {cat1: [0x21], cat2: [0x22], o2a: [0x02], o2b: [0x06], leak: [0x39, 0x3A, 0x3B, 0x3C], egr: [0x31, 0x32]};
export const used = (s, what) => limitUsed(monitors[what].flatMap(m => s.tests[m] || []));
const percent = x => Math.round(x * 100);
// Average misfires over recent drives, per cylinder
export const misfires = s => [...Array(8).keys()].map(i => s.tests[0xA2 + i]?.find(t => t.test === 0x0B)?.value).filter(v => v !== undefined);

// Everything that needs a look, worst first: {key, part, title, driving, kind}
export function problems(s){
  const out = [];
  const add = (key, part, title, driving, rank, kind = 'other') => out.push({key, part, title, driving, rank, kind});
  if (num(s, '05') > 235) add('hot', 'coolant', 'The engine is running hot', 'Pull over when it is safe.', 0, 'hot');
  if (running(s) && s.volts && s.volts < 12.4) add('battery', 'battery', 'The battery is not charging', 'Turn off what you do not need.', 1, 'battery');
  for (const c of s.codes || []) {
    const misfire = /^P03(0\d|1[0-2])$/.test(c);
    add(c, partFor(c), explain(c), misfire ? 'Ease off the gas.' : `The car stored code ${c}.`, misfire ? 1 : 3, misfire ? 'misfire' : 'code');
  }
  if (num(s, '2F') < 10) add('fuel', 'fuel', 'Fuel is low', 'Refuel soon.', 4, 'fuel');
  if (Math.abs(num(s, '07')) > 10) add('trim1', 'mix1', 'Side 1 needs a lot of fuel correction', `${text(s, '07')} now. Under 10% is normal.`, 5);
  if (Math.abs(num(s, '09')) > 10) add('trim2', 'mix2', 'Side 2 needs a lot of fuel correction', `${text(s, '09')} now. Under 10% is normal.`, 5);
  for (const c of ['cat1', 'cat2']) if (used(s, c) >= .7 && !out.some(p => p.part === c)) add(c + 'limit', c, NAMES[c] + ' is close to its fail limit', `${percent(used(s, c))}% of the limit used.`, 6);
  return out.sort((a, b) => a.rank - b.rank);
}

export function headline(s){
  const mph = num(s, '0D'), n = new Set(problems(s).map(p => p.part || p.key)).size;
  return [!running(s) ? 'Engine off.' : mph > 0 ? `Driving at ${Math.round(mph)} mph.` : 'Idling.',
    n === 1 ? 'One part needs a look.' : n ? n + ' parts need a look.' : s.codes === null ? '' : 'Nothing needs a look.', n > 0];
}

// ---- Labels beside the parts. [part, anchor, left side, label, value]

const leaks = s => { const u = used(s, 'leak'); return u === null ? undefined : u < 1 ? 'Passed' : 'Failed'; };
const VALUE = {
  coolant: s => text(s, '05'), air: s => text(s, '10') || text(s, '0F'), throttle: s => text(s, '11'), pedal: s => text(s, '49'),
  light: s => text(s, '01'), speed: s => text(s, '0D'), battery: volts, adapter: volts, engine: s => text(s, '0C'), fuel: s => text(s, '2F'),
  egr: s => text(s, '2C'), computer: s => text(s, '42'), mix1: s => text(s, '34') || text(s, '24'), mix2: s => text(s, '38'), o2a: s => text(s, '15'), o2b: s => text(s, '19'),
  cat1: s => text(s, '3C') || (used(s, 'cat1') === null ? undefined : percent(used(s, 'cat1')) + '% of limit'), cat2: s => text(s, '3D') || (used(s, 'cat2') === null ? undefined : percent(used(s, 'cat2')) + '% of limit'),
  vapor: s => leaks(s) || text(s, '32'), gearbox: () => undefined, exhaust: () => undefined,
};
const LEFT = new Set(['coolant', 'air', 'throttle', 'pedal', 'light', 'speed', 'o2a', 'o2b', 'adapter']);
const FEW = ['coolant', 'air', 'throttle', 'pedal', 'light', 'speed', 'cat2', 'battery', 'engine', 'fuel', 'vapor'];
const MANY = [...FEW, 'mix1', 'mix2', 'o2a', 'o2b', 'egr', 'cat1', 'computer', 'adapter'];
const IN = {
  engine: ['coolant', 'air', 'throttle', 'manifold', 'battery', 'egr', 'gearbox'], exhaust: ['mix2', 'cat2', 'o2b', 'egr', 'cat1', 'mix1', 'o2a', 'exhaust'],
  fuel: ['purge', 'fuel', 'vapor'], cabin: ['computer', 'adapter', 'pedal', 'light'],
};
export function labels(s, view, area, wide){
  const wrong = problems(s).filter(p => p.part), bad = new Map(wrong.map(p => [p.part, p])), out = [];
  const push = (part, anchor, left, label, value) => { if (value || bad.has(part)) out.push({part, anchor, left, label, value: value || '', bad: bad.has(part)}); };
  if (area) {
    for (const p of IN[area]) {
      if (p === 'manifold') push(p, 'manifold', true, 'Manifold', text(s, '0B'));
      else if (p === 'purge') push(p, 'purge', false, 'Purge', text(s, '2E'));
      else if (p === 'vapor') push(p, 'vapor', true, 'Tank pressure', text(s, '32'));
      else if (p === 'coolant') push(p, 'coolant2', false, NAMES[p], VALUE[p](s));
      else push(p, p, p !== 'light' && LEFT.has(p), p === 'light' ? 'Check-engine light' : NAMES[p], VALUE[p](s) || bad.get(p)?.key);
    }
    return out;
  }
  const list = new Set(wide ? MANY : FEW);
  if (view === 'replay') for (const p of ['pedal', 'light', 'vapor', 'computer', 'adapter']) list.delete(p);
  for (const p of wrong) list.add(p.part);
  for (const p of list) {
    const code = bad.get(p)?.kind === 'code' || bad.get(p)?.kind === 'misfire' ? bad.get(p).key : null;
    push(p, p === 'light' ? 'dash' : p, LEFT.has(p), p === 'vapor' && leaks(s) ? 'Leak tests' : NAMES[p], code && !wide ? code : VALUE[p](s) || code);
  }
  return out;
}

// ---- Sheets, as HTML

const cell = (name, value, cls = '') => value === undefined || value === null ? '' : `<div class="${cls}"><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`;
const reading = (s, id, name) => cell(name || READINGS[id][0], text(s, id));
const grid = cells => { const h = cells.join(''); return h ? `<dl class="grid">${h}</dl>` : ''; };
const meter = (name, share) => share === null ? '' : `<div class="meter ${share >= .7 ? 'bad' : ''}"><span>${esc(name)}</span><b>${percent(share)}%</b><div class="track"><i style="width:${Math.max(1, Math.min(100, percent(share)))}%"></i></div></div>`;
const correction = (s, id) => {
  const v = num(s, id);
  if (v === undefined) return '';
  const w = Math.min(50, Math.abs(v) * 5);
  return `<div class="meter ${Math.abs(v) > 10 ? 'bad' : ''}"><span>${READINGS[id][0]}</span><b>${text(s, id)}</b><div class="track middle"><i style="width:${w}%;left:${v < 0 ? 50 - w : 50}%"></i></div></div>`;
};
const chart = (id, name, value) => `<div class="chart"><span>${esc(name)}</span><b>${esc(value ?? '')}</b><canvas data-id="${id}"></canvas><small>5 min ago</small><small>now</small></div>`;
const misfireRow = s => {
  const m = misfires(s);
  return m.length ? `<h3>Misfires per cylinder, recent drives</h3><div class="cylinders">${m.map((v, i) => `<div class="${v ? 'some' : ''}"><small>${i + 1}</small><b>${v}</b></div>`).join('')}</div>` : '';
};
const ORDER = {
  cat: [['Exhaust leak', 'listen on a cold start'], ['Oxygen sensor after it', 'steady when warm'], ['The catalyst', 'costliest, so last']],
  misfire: [['Spark plug', 'on that cylinder'], ['Ignition coil', 'swap it and see if the code moves'], ['Fuel injector', 'if the first two are fine']],
};
const LIKELY = {high: 'Common', medium: 'Possible', low: 'Rare'};
const causes = code => { const list = detailOf(code)?.[1]; return list?.length ? `<ul class="causes">${list.map(([a, b]) => `<li><span>${esc(a)}</span><small>${LIKELY[b] || ''}</small></li>`).join('')}</ul>` : ''; };
const why = p => {
  const list = p.part?.startsWith('cat') ? ORDER.cat : p.kind === 'misfire' ? ORDER.misfire : null, known = p.kind === 'code' && causes(p.key);
  const about = p.part?.startsWith('cat') ? '<p>This part cleans the exhaust. When the car last tested it, the result was too low.</p>' : '';
  return list ? `${about}<h3>Check in this order</h3><ol>${list.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ol>` : known ? `<h3>Likely causes</h3>${known}` : about || '<p>Search for this code with your car’s model, or ask a shop to read it.</p>';
};
// What to do about a problem, as sections that open, with more inside them. Never sets open, like breakdown below.
const DO = {
  misfire: [['Light is steady', 'Drive gently, without hard acceleration, and fix it soon.'], ['Light is flashing', 'Pull over when it is safe and switch the engine off. Driving on can ruin the catalyst.']],
  hot: [['You can stop', 'Pull over when it is safe and switch the engine off. Do not open the radiator cap while it is hot.'], ['You cannot stop yet', 'Turn the heater and its fan to full and drive gently until you can.']],
  battery: [['Keep the engine running', 'Drive to a shop now. It may not start again once you switch it off.'], ['Save power', 'Turn off the heater, seat heating and phone chargers. Keep the headlights on if you need them.']],
  fuel: [['Refuel soon', 'Drive gently, because hard acceleration uses the most fuel.']],
  other: [['The car feels normal', 'You can keep driving. Plan a repair when it suits you.'], ['The car shakes, loses power or smells', 'Pull over when it is safe and switch the engine off.']],
};
const CAUSE = {
  misfire: [['Spark plug', 'The usual cause. Take out the plug on that cylinder and look for wear, oil or a crack.'], ['Ignition coil', 'Swap it with the coil of another cylinder. If the code moves with it, the coil is bad.'], ['Fuel injector', 'Check it if the plug and coil are fine.']],
  hot: [['Low coolant', 'Check the level once the engine is cold, and look for a puddle or wet hoses.'], ['Cooling fan', 'It should run when the engine is hot and the car stands still.'], ['Thermostat or water pump', 'Check these if the level is right and the fan runs.']],
  battery: [['Drive belt', 'Look for a loose, worn or missing belt on the front of the engine.'], ['Battery cables', 'They should be tight and clean at both ends.'], ['Alternator', 'With the engine running, a healthy one gives about 13.2 to 14.8 V.']],
  cat: [['Exhaust leak', 'Listen for ticking on a cold start.'], ['Oxygen sensor after it', 'Its reading should be steady when warm.'], ['The catalyst', 'It costs the most, so check it last.']],
};
export function options(s, p){
  const cause = CAUSE[p.kind] || (p.part?.startsWith('cat') ? CAUSE.cat : null), code = p.kind === 'code' || p.kind === 'misfire';
  const fold = (name, html, cls = '') => `<details class="fold ${cls}"><summary>${esc(name)}</summary><div>${html}</div></details>`;
  const each = list => list.map(([name, about]) => fold(name, `<p>${esc(about)}</p>`, 'in')).join('');
  const now = grid([reading(s, '0C'), reading(s, '04'), reading(s, '05'), cell('Battery', volts(s)), p.kind === 'fuel' ? reading(s, '2F', 'Tank') : '']) + (p.kind === 'misfire' ? misfireRow(s) : '');
  return fold('What can I do now?', each(DO[p.kind] || DO.other))
    + fold('What could it be?', cause ? each(cause) : code && causes(p.key) || `<p>${code ? `Search for ${esc(p.key)} with your car’s model, or ask a shop to read it.` : 'Ask a shop to look at it.'}</p>`)
    + fold('What does the car report?', (code ? fold(`How ${p.key} is built`, anatomyRow(p.key), 'in') : '') + (now ? fold('Readings right now', now, 'in') : ''));
}
const card = (s, p) => `<details class="problem"><summary><b>${p.kind === 'code' || p.kind === 'misfire' ? esc(p.key) : 'Now'}</b><span>${esc(p.title)}</span><em>See why</em></summary>${why(p)}</details>`;
const cards = (s, area) => problems(s).filter(p => !area || AREA_OF[p.part] === area).map(p => card(s, p)).join('');
const tests = s => {
  const list = [['Sensor after catalyst 2', used(s, 'o2b')], ['Catalyst 2', used(s, 'cat2')], ['Sensor after catalyst 1', used(s, 'o2a')], ['Catalyst 1', used(s, 'cat1')]].filter(t => t[1] !== null);
  return list.length ? `<h3>Share of the car’s fail limit used</h3>${list.map(t => meter(...t)).join('')}` : '';
};

const AREA = {
  engine: s => cards(s, 'engine') + grid([...['0C', '04', '0E', '0F', '33', '1F', '4C', '43', '5C', '2D'].map(i => reading(s, i))]) + misfireRow(s),
  exhaust: s => cards(s, 'exhaust') + tests(s) + grid(['2D', '15', '19'].map(i => reading(s, i))),
  fuel: s => cards(s, 'fuel') + `<h3>Fuel corrections <small>under 10% is normal</small></h3>` + ['06', '07', '08', '09'].map(i => correction(s, i)).join('') + grid([reading(s, '03'), reading(s, '44'), reading(s, '2F', 'Tank'), cell('Leak tests', leaks(s), leaks(s) === 'Passed' ? 'good' : 'bad')]),
  cabin: s => cards(s, 'cabin') + grid([cell('Codes stored', s.codes?.length, s.codes?.length ? 'bad' : 'good'), reading(s, '31'), reading(s, '30'), reading(s, '21'), reading(s, '1F'), reading(s, '41')])
    + grid([cell('Software', s.software, 'long'), cell('VIN', s.vehicle?.code ? 'Hidden' : undefined)]),
};
export const areaSheet = (s, area) => AREA[area](s) || '<p>This vehicle does not report anything here.</p>';

export function nowSheet(s, wide){
  const rpm = chart('0C', 'Engine speed', text(s, '0C'));
  if (!wide) return rpm;
  const part = (name, cls, html) => html ? `<h2 class="${cls}">${name}</h2>${html}` : '';
  return cards(s) + part('Engine', '', grid(['04', '43', '0E', '1F', '05', '2D'].map(i => reading(s, i))) + misfireRow(s)) + part('Air', 'air', grid(['0F', '0B', '33', '4C'].map(i => reading(s, i))))
    + part('Fuel', 'fuel', grid([...['06', '07', '08', '09', '03', '44', '2E'].map(i => reading(s, i)), cell('Leak tests', leaks(s), 'good')])) + part('Exhaust', 'ex', tests(s))
    + part('Car', 'elec', grid([cell('Codes stored', s.codes?.length, s.codes?.length ? 'bad' : 'good'), reading(s, '31'), reading(s, '30'), reading(s, '21')])) + rpm;
}

export function connectingSheet(s, step, name){
  const total = s.ids.size ? [...Object.keys(READINGS)].filter(i => s.ids.has(parseInt(i, 16))).length + 1 : 0;
  const found = !/choosing|connecting/.test(step), awake = s.connected;
  const tile = (a, b, ok) => `<div class="${ok ? 'good' : ''}"><small>${a}</small><b>${b}</b></div>`;
  return `<div class="tiles">${tile('Adapter', found ? 'Found' : 'Looking', found)}${tile('Car', awake ? 'Awake' : 'Waiting', awake)}${tile('Parts', total ? `${Math.min(s.got, total)} of ${total}` : '…', false)}</div><div class="track"><i style="width:${awake ? 35 + 65 * (total ? Math.min(1, s.got / total) : 0) : found ? 25 : 8}%"></i></div>`;
}

export function alertSheet(s, p){
  const now = s.volts ? Math.max(11, Math.min(16, s.volts)) : 12, at = v => (v - 11) / 5 * 100;
  const body = {
    misfire: `<div class="cases"><div class="some"><b>Light steady</b><span>Drive gently, fix it soon</span></div><div class="bad"><b>Light flashing</b><span>Stop the engine</span></div></div><p>Usually a spark plug or ignition coil.</p>`,
    battery: `<div class="gauge"><i style="left:${at(13.2)}%;width:${at(14.8) - at(13.2)}%"></i><u style="left:${at(now)}%"></u><span style="left:${at(now)}%">Now ${volts(s) || ''}</span><small style="left:${at(14)}%">Normal while running</small></div><p>Turn off the heater, lights and phone chargers. Drive to a shop now, because the engine may stop.</p>`,
    hot: `<p class="big">${text(s, '05') || ''}</p><p>Pull over when it is safe and switch the engine off. Do not open the radiator cap while it is hot.</p>`,
    fuel: `<p class="big">${text(s, '2F') || ''}</p><p>Refuel soon.</p>`,
  }[p.kind] || '';
  return `<p class="new"><i></i>New problem<b>${p.kind === 'code' || p.kind === 'misfire' ? esc(p.key) : ''}</b></p><h2 class="title">${esc(p.title)}</h2>${body}${options(s, p)}<button class="main" data-do="gotit">Got it</button>`;
}

const anatomyRow = code => { const parts = anatomy(code); return `<dl class="parts p${parts.length}">${parts.map(p => `<div><dt>${esc(p.text)}</dt><dd>${esc(p.means)}</dd></div>`).join('')}</dl>`; };
// Meaning, causes, signs and related codes, each opening on its own
const facts = code => {
  const d = detailOf(code), fold = (name, html) => html ? `<details class="fold"><summary>${name}</summary><div>${html}</div></details>` : '';
  if (!d) return isListed(code) ? '<p class="wait">Loading the details. This needs a connection.</p>' : '';
  return fold('What it means', `<p>${esc(d[0])}</p>`) + fold('What could cause it', causes(code)) + fold('What you may notice', d[2].length ? `<ul>${d[2].map(x => `<li><span>${esc(x)}</span></li>`).join('')}</ul>` : '')
    + fold('Related codes', d[3].filter(isListed).map(c => `<button class="near" data-find="${c}"><b>${c}</b> ${esc(explain(c))}</button>`).join(''));
};
const web = (code, s) => { const car = /^Demo/.test(s?.vehicle?.name || '') ? '' : s?.vehicle?.name || ''; return `<a class="web" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(`${code} ${car}`.trim())}">Search the web for ${esc(`${code} ${car}`.trim())}</a>`; };
// Any code, with or without a car. The box and the results keep their places so typing is not interrupted
function lookup(s, query){
  const q = query.trim(), {codes, more} = findCodes(q, NAMES), one = q.toUpperCase().replace(/\s/g, '');
  const part = c => { const p = partFor(c); return p ? NAMES[p] : 'Not on the drawing'; };
  const item = c => `<details class="fold hit" data-code="${c}"><summary><b>${c}</b><span>${esc(explain(c))}<small>${part(c)}</small></span></summary><div>${anatomyRow(c)}${facts(c)}${s?.connected && partFor(c) ? `<button data-area="${AREA_OF[partFor(c)]}">Show on the car</button>` : ''}${web(c, s)}</div></details>`;
  const none = /^[PBCU][0-3][0-9A-F]{3}$/.test(one) ? `<div class="fold"><div><h3>${one}</h3>${anatomyRow(one)}<p>${one[0] === 'P' ? 'Each car maker gives this number its own meaning.' : 'The list holds engine and gearbox codes only.'}</p>${web(one, s)}</div></div>` : `<p>Nothing found for “${esc(q)}”. Try a code such as P0420, or a word such as misfire.</p>`;
  const hits = q.length < 2 ? '' : codes.length ? `<p class="count">${more ? `First ${codes.length} of ${codes.length + more}. Add a word to narrow it down.` : codes.length === 1 ? '1 code' : codes.length + ' codes'}</p>${codes.map(item).join('')}` : none;
  return `<section class="lookup"><input id="find" type="search" value="${esc(query)}" placeholder="Look up P0420, or a word" aria-label="Look up a code or a word" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><div id="found" aria-live="polite">${hits}</div></section>`;
}
// How a stored code is built, and the codes related to it. Never sets open: that would reopen what the user closed.
const breakdown = (s, code) => {
  const other = twin(code), n = s.vehicle?.cylinders;
  const strip = n && /^P03(0[1-9]|1[0-2])$/.test(code) ? `<p>Last two digits are the cylinder</p><div class="cylinders">${[...Array(n).keys()].map(i => {
    const end = String(i + 1).padStart(2, '0');
    return `<div class="${s.codes.includes('P03' + end) ? 'some' : ''}"><b>${end}</b></div>`;
  }).join('')}</div>` : '';
  const body = `${anatomyRow(code)}${other ? `<p>Same fault, other side: <b>${other}</b> ${esc(explain(other))}</p>` : ''}${strip}${facts(code)}${web(code, s)}`;
  return s.codes.length > 1 ? `<details class="anatomy"><summary>What ${esc(code)} means</summary>${body}</details>` : `<div class="anatomy">${body}</div>`;
};
export const codesSheet = (s, wide, query = '') => lookup(s, query) + `<section>${query.trim().length > 1 ? '' : stored(s)}</section>`;
function stored(s){
  if (s.codes === null) return '<h2 class="title">Codes</h2><p>Connect to your car to read its codes, or look up any code above.</p>';
  const n = s.codes.length;
  const list = problems(s).filter(p => s.codes.includes(p.key)).map(p => {
    const inside = `<b>${esc(p.key)}</b><small>${s.permanent.includes(p.key) ? 'Permanent' : num(s, '01') ? 'Light is on' : 'Light is off'}</small><span>${esc(p.title)}</span>`;
    return (p.part ? `<button class="code" data-area="${AREA_OF[p.part]}">${inside}</button>` : `<div class="code">${inside}<span class="off">Not on the drawing</span></div>`) + breakdown(s, p.key);
  }).join('');
  const later = s.pending.filter(c => !s.codes.includes(c)).map(c => `<p><b>${esc(c)}</b> seen once, not confirmed yet: ${esc(explain(c))}.</p>`).join('');
  const leak = used(s, 'leak');
  return `<h2 class="title">${n ? n + ' stored code' + (n > 1 ? 's' : '') : 'No stored codes'}</h2>${list}${later}${s.snapshot ? `<button data-do="snapshot">See the moment ${esc(s.snapshot.code)} was saved</button>` : ''}${tests(s)}${meter('Fuel vapor leak', leak)}<button data-do="read">Read codes again</button>`;
}

const when = t => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000); return (days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', days < 7 ? {weekday: 'long'} : {month: 'short', day: 'numeric'})) + ', ' + d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}); };
export const tripName = t => when(t.start);
export const clock = s => s < 60 ? Math.floor(s) + ' s' : s < 3600 ? Math.floor(s / 60) + ' min ' + Math.floor(s % 60) + ' s' : Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
export function tripsSheet(trips, example, kept){
  const rows = trips.map(t => `<div class="trip"><button data-trip="${esc(t.id)}"><b>${esc(when(t.start))}</b><span>${Math.max(1, Math.round((t.end - t.start) / 60000))} min, ${t.miles.toFixed(1)} mi${t.codes.length ? ', ' + esc(t.codes.join(', ')) : ''}</span><canvas data-spark="${esc(t.id)}"></canvas></button>${t.example ? '' : `<button class="delete" data-delete="${esc(t.id)}" aria-label="Delete the trip from ${esc(when(t.start))}">Delete</button>`}</div>`).join('');
  return `<h2 class="title">Trips ${example ? '<small>Example data</small>' : ''}</h2>${rows || '<p>Your next drive shows up here. Trips stay on this device.</p>'}${kept || example ? '' : '<p>This browser does not let the app keep trips after you close the page.</p>'}`;
}

export function snapshotHead(s){
  const load = num(s, '04'), rpm = num(s, '0C');
  return load > 60 && rpm < 2000 ? 'Low revs, heavy load.' : [text(s, '0D'), load === undefined ? '' : Math.round(load) + '% load'].filter(Boolean).join(', ') + '.';
}
export const snapshotSheet = s => `<h3>What the car saved</h3>${grid(['0D', '0C', '04', '10', '0B', '11', '0E', '05', '0F', '06', '07', '08', '09'].map(i => reading(s, i)).concat(cell('After start', num(s, '1F') === undefined ? undefined : clock(num(s, '1F')))))}`;
