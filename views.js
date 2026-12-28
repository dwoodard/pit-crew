// What each screen says. Turns the current readings into labels and text, and does not touch the page.
import {READINGS, limitUsed, explain, partFor, anatomy, detailOf, isListed, findCodes} from './readings.js';
import {partLink, carWords} from './shop.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
export const AREA_OF = {coolant: 'engine', battery: 'engine', air: 'engine', throttle: 'engine', engine: 'engine', mix1: 'exhaust', mix2: 'exhaust', o2a: 'exhaust', o2b: 'exhaust', cat1: 'exhaust', cat2: 'exhaust', egr: 'exhaust', exhaust: 'exhaust', gearbox: 'engine', fuel: 'fuel', vapor: 'fuel', computer: 'cabin', pedal: 'cabin', light: 'cabin', adapter: 'cabin', speed: 'cabin'};
const NAMES = {coolant: 'Coolant', battery: 'Battery', air: 'Air in', throttle: 'Throttle', engine: 'Engine', mix1: 'Mixture, side 1', mix2: 'Mixture, side 2', o2a: 'Oxygen after 1', o2b: 'Oxygen after 2', cat1: 'Catalyst 1', cat2: 'Catalyst 2', egr: 'EGR valve', fuel: 'Fuel', vapor: 'Fuel vapor', computer: 'Computer', pedal: 'Gas pedal', light: 'Light', adapter: 'Adapter', speed: 'Speed', gearbox: 'Gearbox', exhaust: 'Exhaust'};

// ---- Reading the state

export const blank = () => ({connected: false, ready: false, got: 0, ids: new Set(), parts: null, vehicle: null, values: {}, volts: null, codes: null, pending: [], permanent: [], tests: {}, isCan: true, software: null, snapshot: null, known: false, missed: {}});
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

// What a code belongs to, as the codes screens say it
const LEAK = /^P04(42|5[5-7])$/;
const place = code => { const p = partFor(code); return p === 'vapor' ? LEAK.test(code) ? 'Leak tests' : 'Fuel vapor system' : p === 'mix1' ? 'Side 1 mixture' : p === 'mix2' ? 'Side 2 mixture' : NAMES[p] || 'Not on the drawing'; };
// Shown in red on the car: on the list what should be fixed soon, on the page of a code only that code
export const marked = (p, only) => only ? p.key === only : p.rank <= 1 || urgency(p.key) === 'soon';

// One label for each part with a stored code. Only what should be fixed soon is red
export function codeLabels(s, only){
  const out = new Map();
  for (const p of storedCodes(s)) {
    if (!p.part || only && p.key !== only) continue;
    const had = out.get(p.part), cylinder = p.key.match(CYLINDER);
    if (had) { had.value = had.value.replace(/( \+\d+)?$/, m => ' +' + ((+m || 0) + 1)); continue; }
    out.set(p.part, {part: p.part, anchor: p.part === 'light' ? 'dash' : cylinder ? 'cylinder' + Number(cylinder[1]) : p.part, left: LEFT.has(p.part) || p.part === 'mix1', label: cylinder ? 'Cylinder ' + Number(cylinder[1]) : p.part === 'vapor' && !LEAK.test(p.key) ? NAMES.vapor : place(p.key), value: only ? '' : p.key, box: true, bad: !!only || urgency(p.key) === 'soon', code: p.key});
  }
  return [...out.values()];
}

// ---- Sheets, as HTML

const cell = (name, value, cls = '') => value === undefined || value === null ? '' : `<div class="${cls}"><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`;
const reading = (s, id, name) => cell(name || READINGS[id][0], text(s, id));
const grid = cells => { const h = cells.join(''); return h ? `<dl class="grid">${h}</dl>` : ''; };
const meter = (name, share) => share === null ? '' : `<div class="meter limit ${share >= .7 ? 'bad' : ''}"><span>${esc(name)}</span><b>${percent(share)}%</b><div class="track"><i style="width:${Math.max(1, Math.min(100, percent(share)))}%"></i></div></div>`;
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
// What to check, in order: [name, how, what to search for when it can be bought]
const ORDER = {
  cat: [['Exhaust leak', 'Listen on a cold start'], ['Oxygen sensor after it', 'Steady when warm', 'downstream oxygen sensor'], ['The catalyst', 'Costliest, so last', 'catalytic converter']],
  misfire: [['Spark plug', 'On that cylinder', 'spark plugs'], ['Ignition coil', 'Swap it and see if the code moves', 'ignition coil'], ['Fuel injector', 'If the first two are fine', 'fuel injector']],
};
// Parts to buy for problems without a fixed order to check
const partsFor = key => /^P01(3[0-5]|5[0-5])$/.test(key) ? ['upstream oxygen sensor'] : /^P01(3[6-9]|4[01]|5[6-9]|6[01])$/.test(key) ? ['downstream oxygen sensor']
  : key === 'P0128' ? ['thermostat'] : key === 'battery' || key === 'P0562' ? ['alternator', 'car battery'] : [];
// Links to parts only show when the car is standing still
const shopLink = (s, part) => num(s, '0D') > 0 ? null : partLink(s.vehicle, part);
const buy = (s, part, name, text) => { const url = shopLink(s, part); return url ? `<a href="${esc(url)}" target="_blank" rel="sponsored noopener" aria-label="Find on Amazon: ${esc(name)}">${esc(text)}</a>` : ''; };
const fine = s => `<p class="fine">${carWords(s.vehicle) ? `Searches for a ${esc(carWords(s.vehicle))}.` : 'Your car’s model is not known, so add it to the search.'} Check that a part fits your car before you buy. As an Amazon Associate I earn from qualifying purchases.</p>`;
const inOrder = (s, list, cls = '') => `<h3>Check in this order</h3><ol${cls}>${list.map(([a, b, part]) => `<li><b>${a}</b><span>${b}</span>${buy(s, part, a, 'Find on Amazon')}</li>`).join('')}</ol>${list.some(i => shopLink(s, i[2])) ? fine(s) : ''}`;
const shop = (s, key) => { const links = partsFor(key).map(part => buy(s, part, part, 'Find on Amazon: ' + part)).join(''); return links && `<div class="shop">${links}</div>${fine(s)}`; };
const LIKELY = {high: 'Common', medium: 'Possible', low: 'Rare'};
const causes = code => { const list = detailOf(code)?.[1]; return list?.length ? `<ul class="causes">${list.map(([a, b]) => `<li><span>${esc(a)}</span><small>${LIKELY[b] || ''}</small></li>`).join('')}</ul>` : ''; };
const why = (p, s) => {
  const list = p.part?.startsWith('cat') ? ORDER.cat : p.kind === 'misfire' ? ORDER.misfire : null, known = p.kind === 'code' && causes(p.key);
  const about = p.part?.startsWith('cat') ? '<p>This part cleans the exhaust. When the car last tested it, the result was too low.</p>' : '';
  return list ? about + inOrder(s, list) : (known ? `<h3>Likely causes</h3>${known}` : about || '<p>Search for this code with your car’s model, or ask a shop to read it.</p>') + shop(s, p.key);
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
    + fold('What does the car report?', (code ? fold(`How ${p.key} is built`, built(p.key), 'in') : '') + (now ? fold('Readings right now', now, 'in') : ''));
}
const card = (s, p) => `<details class="problem"><summary><b>${p.kind === 'code' || p.kind === 'misfire' ? esc(p.key) : 'Now'}</b><span>${esc(p.title)}</span><em>See why</em></summary>${why(p, s)}</details>`;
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

// ---- Codes

const CYLINDER = /^P03(0[1-9]|1[0-2])$/, MISFIRE = /^P03(0\d|1[0-2])$/;
const STOP = /^P0(21[78]|524)$/;  // too hot, or oil pressure too low
// Lean mixture, oxygen sensors, catalysts, exhaust recirculation, fuel vapor and a slow warm-up. A code that is not listed is never said to be able to wait
const CAN_WAIT = /^P0(128|17[14]|13\d|14[0-7]|15\d|16[0-7]|4[0-6]\d)$/;
export const urgency = code => MISFIRE.test(code) || STOP.test(code) || code === 'P0562' ? 'soon' : CAN_WAIT.test(code) ? 'wait' : 'check';
const URGENCY = {soon: 'Fix soon', check: 'Have it checked', wait: 'Can wait'};
const advice = code => STOP.test(code) ? 'Pull over when it is safe and switch the engine off.' : MISFIRE.test(code) ? 'Drive gently. If the check-engine light flashes, pull over when it is safe and switch the engine off.'
  : {soon: 'Drive gently and have it repaired soon.', wait: 'You can keep driving. Plan a repair when it suits you.', check: 'Have it checked. If the car shakes, loses power or smells, pull over when it is safe and switch the engine off.'}[urgency(code)];
// The stored codes, most urgent first
export const storedCodes = s => problems(s).filter(p => s.codes?.includes(p.key)).sort((a, b) => Object.keys(URGENCY).indexOf(urgency(a.key)) - Object.keys(URGENCY).indexOf(urgency(b.key)));
const orderFor = code => /^P04[23][0-2]$/.test(code) ? ORDER.cat : MISFIRE.test(code) ? ORDER.misfire : null;
const firstCheck = code => {
  const plain = /^P030[1-9]$|^P031[0-2]$/.test(code) ? 'its spark plug' : code === 'P0300' ? 'the spark plugs' : /^P017[14]$/.test(code) ? 'for an air leak' : LEAK.test(code) ? 'the fuel cap' : code === 'P0128' ? 'the thermostat' : orderFor(code) === ORDER.cat ? 'for an exhaust leak' : '';
  if (plain) return `Check ${plain} first`;
  const cause = detailOf(code)?.[1][0]?.[0].replace(/ \(.*$/, '');
  return cause ? 'Check first: ' + cause.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : '';
};
const lamp = s => num(s, '01') === undefined ? '' : num(s, '01') ? 'on' : 'off';

// The code in large type, each part led to its meaning. The last part comes first, so no line crosses another
const ROLE = ['The part of the car', 'Who set the meaning', 'The system', 'The exact fault'];
const built = code => {
  const parts = anatomy(code), n = parts.length;
  return `<div class="built n${n}">${parts.map((p, i) => `<b style="grid-area:1/${i + 1}">${esc(p.text)}</b>`).join('')}${parts.map((p, i) => {
    const row = n - i + 1;
    return `${row > 2 ? `<i style="grid-area:2/${i + 1}/${row}"></i>` : ''}<i class="turn" style="grid-area:${row}/${i + 1}/${row + 1}/${n + 1}"></i><p style="grid-area:${row}/${n + 1}">${esc(p.means)}<small>${i === n - 1 ? ROLE[3] : ROLE[i]}</small></p>`;
  }).reverse().join('')}</div>`;
};
const fold = (name, html) => html ? `<details class="fold"><summary>${name}</summary><div>${html}</div></details>` : '';
// Meaning, causes, signs, how it is built and related codes, each opening on its own
const facts = code => {
  const d = detailOf(code), how = fold(`How ${code} is built`, built(code));
  if (!d) return (isListed(code) ? '<p class="wait">Loading the details. This needs a connection.</p>' : '') + how;
  return fold('What it means', `<p>${esc(d[0])}</p>`) + fold('What could cause it', causes(code)) + signs(code) + how + related(code);
};
const signs = code => { const list = detailOf(code)?.[2]; return fold('What you may notice', list?.length ? `<ul>${list.map(x => `<li><span>${esc(x)}</span></li>`).join('')}</ul>` : ''); };
// The two closest codes: the same fault on the other side, then the sensor after the catalyst, then the rest in order
const TWIN = {P0420: 'P0430', P0430: 'P0420', P0171: 'P0174', P0174: 'P0171', P0172: 'P0175', P0175: 'P0172'}, REAR = {P0136: '1', P0156: '2'};
const related = code => {
  const rank = c => c === TWIN[code] ? 0 : REAR[c] ? 1 : 2, side = c => (partFor(c)?.startsWith('cat') ? 'catalyst ' : 'side ') + partFor(c)?.slice(-1);
  const near = (detailOf(code)?.[3] || []).filter(isListed).sort((a, b) => rank(a) - rank(b)).slice(0, 2);
  return fold('Related codes', near.map(c => `<button class="near" data-find="${c}"><b>${c}</b><span>${esc(c === TWIN[code] ? 'Same fault on ' + side(c) : REAR[c] ? 'Oxygen sensor after catalyst ' + REAR[c] : explain(c))}</span></button>`).join(''));
};
// The way to the moment the car saved the code, with its speed and load
const savedRow = s => { const v = s.snapshot.values, load = v['04']; return `<button class="saved" data-do="snapshot"><span>When it was saved</span><small>${esc([v['0D']?.text, load && Math.round(load.value) + '% load'].filter(Boolean).join(', '))}</small></button>`; };
const web = (code, s) => { const car = /^Demo/.test(s?.vehicle?.name || '') ? '' : s?.vehicle?.name || ''; return `<a class="web" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(`${code} ${car}`.trim())}">Search the web for ${esc(code)}</a>`; };

// Which codes page is on show: 'find', 'list', or the code that is open. A single code opens by itself
export function codesPage(s, at = {}){
  const codes = s?.codes;
  if (at.find || !codes) return 'find';
  return codes.includes(at.code) ? at.code : codes.length === 1 ? codes[0] : 'list';
}
export const codesSheet = (s, at = {}) => { const page = codesPage(s, at); return page === 'find' ? findSheet(s, at.query || '') : page === 'list' ? listSheet(s) : codeSheet(s, page); };

// Any code, with or without a car. The box and the results keep their places so typing is not interrupted
function findSheet(s, query){
  const q = query.trim(), all = findCodes(q, NAMES, Infinity).codes, one = q.toUpperCase().replace(/\s/g, '');
  const mine = (s?.codes || []).filter(c => all.includes(c)), rest = all.filter(c => !mine.includes(c)), codes = rest.slice(0, 40);
  const item = c => `<details class="hit" data-code="${c}"><summary><span>${esc(explain(c))}<small>${place(c)}</small></span><b>${c}</b></summary><div>${facts(c)}${s?.connected && partFor(c) ? `<button data-area="${AREA_OF[partFor(c)]}">Show on the car</button>` : ''}${web(c, s)}</div></details>`;
  const none = /^[PBCU][0-3][0-9A-F]{3}$/.test(one) ? `<div><h3>${one}</h3>${built(one)}<p>${one[0] === 'P' ? 'Each car maker gives this number its own meaning.' : 'The list holds engine and gearbox codes only.'}</p>${web(one, s)}</div>` : `<p>Nothing found for “${esc(q)}”. Try a code such as P0420, or a word such as misfire.</p>`;
  const count = rest.length > codes.length ? `First ${codes.length + mine.length} of ${all.length}. Add a word to narrow it down.` : all.length === 1 ? '1 code' : all.length + ' codes';
  const hits = q.length < 2 ? '' : all.length ? `<p class="count">${count}</p>${mine.map(c => row(c, 'Stored in your car', 'soon mine')).join('')}${codes.map(item).join('')}` : none;
  return `<h2 class="title">Look up a code</h2><section class="lookup"><div class="field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M15 15L21 21"/></svg><input id="find" type="search" value="${esc(query)}" placeholder="P0420, or a word" aria-label="Look up a code or a word" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></div><div id="found" aria-live="polite">${hits}</div></section>`;
}

const row = (code, note, cls = '', tag = '') => `<button class="code ${cls}" data-show="${esc(code)}">${tag ? `<em>${tag}</em>` : ''}<span>${esc(explain(code))}</span><b>${esc(code)}</b>${note ? `<small>${esc(note)}</small>` : ''}</button>`;
const seenOnce = s => s.pending.filter(c => !s.codes.includes(c)).map(c => `<p><b>${esc(c)}</b> seen once, not confirmed yet: ${esc(explain(c))}.</p>`).join('');
const again = '<button data-do="read">Read codes again</button>';
function listSheet(s){
  const list = storedCodes(s), n = list.length, light = lamp(s);
  const head = `<div class="codeshead"><h2 class="title">${n ? n + ' stored codes' : 'No stored codes'}</h2><button data-do="find" aria-label="Look up a code"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M15 15L21 21"/></svg></button>${light ? `<p>The check-engine light is ${light}</p>` : ''}</div>`;
  const groups = Object.keys(URGENCY).map(u => {
    const codes = list.filter(p => urgency(p.key) === u).map(p => p.key);
    if (!codes.length) return '';
    return u === 'soon' ? codes.map(c => row(c, STOP.test(c) ? advice(c) : [MISFIRE.test(c) ? 'Drive gently.' : '', firstCheck(c) && firstCheck(c) + '.'].filter(Boolean).join(' '), 'soon', URGENCY.soon)).join('') : `<h3 class="group">${URGENCY[u]}</h3>${codes.map(c => row(c, firstCheck(c) || (partFor(c) ? '' : 'Not on the drawing'))).join('')}`;
  }).join('');
  const closest = n ? '' : [['Sensor after catalyst 1', used(s, 'o2a')], ['Sensor after catalyst 2', used(s, 'o2b')], ['Catalyst 1', used(s, 'cat1')], ['Catalyst 2', used(s, 'cat2')], ['Fuel vapor leak', used(s, 'leak')]].filter(t => t[1] !== null).sort((a, b) => b[1] - a[1]).map(t => meter(...t)).join('');
  return `${head}${groups}${seenOnce(s)}${closest ? `<h3>Closest to failing <small>Share of fail limit</small></h3>${closest}` : ''}${s.snapshot && !s.codes.includes(s.snapshot.code) ? `<button data-do="snapshot">See the moment ${esc(s.snapshot.code)} was saved</button>` : ''}${again}`;
}

// What the car itself measured about a code, with the other side of the engine to compare
function measured(s, code){
  const part = partFor(code), pair = {cat1: ['cat1', 'cat2'], cat2: ['cat2', 'cat1'], o2a: ['o2a', 'o2b'], o2b: ['o2b', 'o2a'], vapor: ['leak'], egr: ['egr']}[part];
  if (MISFIRE.test(code)) return misfireRow(s);
  if (/^P017/.test(code)) { const trims = (part === 'mix2' ? ['08', '09'] : ['06', '07']).map(i => correction(s, i)).join(''); return trims && `<h3>What the car measured <small>under 10% is normal</small></h3>${trims}`; }
  const names = {cat1: 'Catalyst 1', cat2: 'Catalyst 2', o2a: 'Sensor after catalyst 1', o2b: 'Sensor after catalyst 2', leak: 'Fuel vapor leak', egr: 'Exhaust recirculation'};
  const rows = (pair || []).filter(k => used(s, k) !== null).map((k, i) => meter(names[k] + (i ? ', for comparison' : ''), used(s, k))).join('');
  return rows && `<h3>What the car measured <small>Share of fail limit</small></h3>${rows}`;
}
function codeSheet(s, code){
  const order = orderFor(code), known = causes(code), light = lamp(s), alone = s.codes.length === 1;
  const steps = order ? inOrder(s, order, ' class="steps"') : (known ? `<h3>Likely causes</h3>${known}` : '') + shop(s, code);
  return `<div class="onecode ${urgency(code)}"><b>${esc(code)}</b><small>${[s.permanent.includes(code) ? 'Permanent' : '', light && 'Light is ' + light, partFor(code) ? '' : 'Not on the drawing'].filter(Boolean).join('. ')}</small></div><h2 class="title">${esc(explain(code))}</h2><p>${advice(code)}</p>${steps}${measured(s, code)}`
    + `<section class="folds">${detailOf(code) ? '' : facts(code)}${signs(code)}${s.snapshot?.code === code ? savedRow(s) : ''}${detailOf(code) ? fold(`How ${code} is built`, built(code)) + related(code) : ''}</section>${web(code, s)}${alone ? seenOnce(s) : ''}`;
}

const when = t => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000); return (days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', days < 7 ? {weekday: 'long'} : {month: 'short', day: 'numeric'})) + ', ' + d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}); };
export const tripName = t => when(t.start);
export const clock = s => s < 60 ? Math.floor(s) + ' s' : s < 3600 ? Math.floor(s / 60) + ' min ' + Math.floor(s % 60) + ' s' : Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
// Who the trips belong to. Only where there is a database: people is {users, user, guest} or null
function whose(people, problem){
  if (!people) return '';
  const {users, user, guest} = people;
  const pick = users.length ? `<label>Trips of <select id="who"><option value="">Guest</option>${users.map(u => `<option value="${u.id}"${u.id === user ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>` : '';
  const save = `<details class="fold"><summary>${users.length ? 'Add a user' : 'Save as a user'}</summary><div><p>${guest ? `The ${guest === 1 ? 'guest trip goes' : guest + ' guest trips go'} with it. ` : ''}No password, and it stays on this computer.</p><div class="row"><input id="username" maxlength="40" placeholder="Name" aria-label="Name of the user" autocomplete="off"><button data-do="adduser">Save</button></div>${problem ? `<p class="bad" role="alert">${esc(problem)}</p>` : ''}</div></details>`;
  return `<section class="whose">${pick}${save}</section>`;
}
export function tripsSheet(trips, example, kept, people = null, problem = ''){
  const rows = trips.map(t => `<div class="trip"><button data-trip="${esc(t.id)}"><b>${esc(when(t.start))}</b><span>${Math.max(1, Math.round((t.end - t.start) / 60000))} min, ${t.miles.toFixed(1)} mi${t.codes.length ? ', ' + esc(t.codes.join(', ')) : ''}</span><canvas data-spark="${esc(t.id)}"></canvas></button>${t.example ? '' : `<button class="delete" data-delete="${esc(t.id)}" aria-label="Delete the trip from ${esc(when(t.start))}">Delete</button>`}</div>`).join('');
  return `<h2 class="title">Trips ${example ? '<small>Example data</small>' : ''}</h2>${rows || '<p>Your next drive shows up here. Trips stay on this device.</p>'}${kept || example ? '' : '<p>This browser does not let the app keep trips after you close the page.</p>'}${whose(example ? null : people, problem)}`;
}

export function snapshotHead(s){
  const load = num(s, '04'), rpm = num(s, '0C');
  return load > 60 && rpm < 2000 ? 'Low revs, heavy load.' : [text(s, '0D'), load === undefined ? '' : Math.round(load) + '% load'].filter(Boolean).join(', ') + '.';
}
export const snapshotSheet = s => `<h3>What the car saved</h3>${grid(['0D', '0C', '04', '10', '0B', '11', '0E', '05', '0F', '06', '07', '08', '09'].map(i => reading(s, i)).concat(cell('After start', num(s, '1F') === undefined ? undefined : clock(num(s, '1F')))))}`;
