// Turns adapter replies into readings, trouble codes and self-test results.

const word = d => d[0] * 256 + d[1];
const pct = d => d[0] * 100 / 255;
const trim = d => d[0] / 1.28 - 100;
const temp = d => (d[0] - 40) * 9 / 5 + 32;
const lambda = d => word(d) / 32768;
const catTemp = d => (word(d) / 10 - 40) * 9 / 5 + 32;
const fix = (n, unit = '') => v => v.toFixed(n).replace('-', '−') + unit;
const signed = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1) + '%';
const FUEL = {1: 'Open loop, warming up', 2: 'Closed loop', 4: 'Open loop, load', 8: 'Open loop, fault', 16: 'Closed loop, fault'};

const count = d => d[0];
const mi = d => word(d) * 0.621371;
const thousands = unit => v => Math.round(v).toLocaleString('en-US') + unit;
const signed16 = d => (word(d) << 16 >> 16) / 4;

// id: [name, bytes needed, value, text]
export const READINGS = {
  '01': ['Check-engine light', 1, d => d[0] >> 7, v => v ? 'On' : 'Off'],
  '03': ['Fuel system', 1, d => d[0], v => FUEL[v] || 'Code ' + v],
  '04': ['Load', 1, pct, fix(0, '%')],
  '05': ['Coolant', 1, temp, fix(0, ' °F')],
  '06': ['Side 1, now', 1, trim, signed],
  '07': ['Side 1, learned', 1, trim, signed],
  '08': ['Side 2, now', 1, trim, signed],
  '09': ['Side 2, learned', 1, trim, signed],
  '0B': ['Manifold', 1, d => d[0], fix(0, ' kPa')],
  '0C': ['Engine speed', 2, d => word(d) / 4, thousands(' rpm')],
  '0D': ['Speed', 1, d => d[0] * 0.621371, fix(0, ' mph')],
  '0E': ['Spark timing', 1, d => d[0] / 2 - 64, fix(1, '°')],
  '0F': ['Intake air', 1, temp, fix(0, ' °F')],
  '10': ['Air in', 2, d => word(d) / 100, fix(2, ' g/s')],
  '11': ['Throttle', 1, pct, fix(1, '%')],
  '15': ['Oxygen after 1', 1, d => d[0] / 200, fix(3, ' V')],
  '19': ['Oxygen after 2', 1, d => d[0] / 200, fix(3, ' V')],
  '1F': ['Running', 2, word, v => v < 3600 ? Math.floor(v / 60) + ' min' : Math.floor(v / 3600) + ' h ' + Math.floor(v % 3600 / 60) + ' min'],
  '21': ['Driven, light on', 2, mi, thousands(' mi')],
  '24': ['Mixture, side 1', 2, lambda, fix(3, ' λ')],
  '2C': ['EGR valve', 1, pct, fix(0, '%')],
  '2D': ['EGR error', 1, trim, fix(0, '%')],
  '2E': ['Purge', 1, pct, fix(0, '%')],
  '2F': ['Fuel', 1, pct, fix(0, '%')],
  '30': ['Warm-ups', 1, count, fix(0)],
  '31': ['Since cleared', 2, mi, thousands(' mi')],
  '32': ['Tank pressure', 2, signed16, v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(0) + ' Pa'],
  '33': ['Outside pressure', 1, d => d[0], fix(0, ' kPa')],
  '34': ['Mixture, side 1', 2, lambda, fix(3, ' λ')],
  '38': ['Mixture, side 2', 2, lambda, fix(3, ' λ')],
  '3C': ['Catalyst 1', 2, catTemp, thousands(' °F')],
  '3D': ['Catalyst 2', 2, catTemp, thousands(' °F')],
  // Tests the vehicle runs again on every drive: how many are still unfinished
  '41': ['Self-tests this drive', 4, d => bits(d[1] >> 4 & d[1] & 7) + bits(d[2] & d[3]), v => v ? v + ' unfinished' : 'Finished'],
  '42': ['Computer', 2, d => word(d) / 1000, fix(1, ' V')],
  '43': ['Absolute load', 2, d => word(d) * 100 / 255, fix(1, '%')],
  '44': ['Target mix', 2, lambda, fix(3, ' λ')],
  '46': ['Outside air', 1, temp, fix(0, ' °F')],
  '49': ['Gas pedal', 1, pct, fix(1, '%')],
  '4C': ['Throttle asked', 1, pct, fix(1, '%')],
  '5C': ['Engine oil', 1, temp, fix(0, ' °F')],
};
const bits = n => { let c = 0; for (; n; n &= n - 1) c++; return c; };
export const FAST = ['0C', '0D', '11', '10', '04'];

const lines = r => r.split(/[\r\n]+/).map(l => l.replace(/\s/g, '').replace('SEARCHING...', '').toUpperCase()).filter(Boolean);
const toBytes = hex => (hex.match(/../g) || []).map(h => parseInt(h, 16));

// {value, text} for one reply, or null when the vehicle did not answer.
// saved: a mode 02 reply, from the snapshot kept with a trouble code
export function decode(id, reply, saved = false){
  const head = saved ? '42' + id + '00' : '41' + id;
  const line = lines(reply).find(l => l.startsWith(head) && /^[0-9A-F]+$/.test(l));
  const [, need, value, text] = READINGS[id];
  const d = line ? toBytes(line.slice(head.length)) : [];
  if (d.length < need) return null;
  const v = value(d);
  return {value: v, text: text(v)};
}

// One long reply joined from the adapter's numbered lines
function message(reply){
  const all = lines(reply), multi = all.filter(l => /^[0-9A-F]:/.test(l)).map(l => l.slice(2)).join('');
  if (!multi) return null;
  const size = all.find(l => /^[0-9A-F]{3}$/.test(l));
  return size ? multi.slice(0, parseInt(size, 16) * 2) : multi;
}

// null means the vehicle gave no readable answer, which is not the same as no codes
// head: 43 stored, 47 pending, 4A permanent
export function parseCodes(reply, isCan, head = '43'){
  const multi = message(reply), msgs = (multi ? [multi] : lines(reply)).filter(l => l.startsWith(head));
  if (!msgs.length) return /NO ?DATA/i.test(reply) ? [] : null;
  const out = [];
  for (const m of msgs) {
    let h = m.slice(2), n = Infinity;
    if (isCan) { n = parseInt(h.slice(0, 2), 16); h = h.slice(2); }
    for (const x of (h.match(/.{4}/g) || []).slice(0, n)) {
      if (x === '0000') continue;
      const v = parseInt(x[0], 16);
      out.push('PCBU'[v >> 2] + (v & 3) + x.slice(1));
    }
  }
  return [...new Set(out)];
}

// Self-test results (mode 06): [{monitor, test, value, low, high}]
export function parseTests(reply){
  const multi = message(reply), all = multi ? [multi] : lines(reply);
  const out = [];
  for (const text of all) {
    if (!/^46([0-9A-F]{2})+$/.test(text)) continue;
    const d = toBytes(text.slice(2));
    for (let i = 0; i + 9 <= d.length; i += 9) {
      const at = k => { const n = d[i + k] * 256 + d[i + k + 1]; return d[i + 2] >= 0x80 ? n << 16 >> 16 : n; };
      out.push({monitor: d[i], test: d[i + 1], signed: d[i + 2] >= 0x80, value: at(3), low: at(5), high: at(7)});
    }
  }
  return out;
}

// How much of the fail limit the closest test has used: 0 is far from failing, 1 is failing. null when unknown.
export function limitUsed(tests){
  let worst = null;
  for (const t of tests || []) {
    if (t.signed || !t.low && !t.high) continue;  // signed scales have no zero to measure from; 0 to 0 was never run
    if (t.high && t.high !== 0xFFFF) worst = Math.max(worst ?? 0, t.value / t.high);
    if (t.low) worst = Math.max(worst ?? 0, t.value ? t.low / t.value : 1);
  }
  return worst;
}

// Software version from 0904
export function parseSoftware(reply){
  const m = (message(reply) || '').match(/^4904..(.*)/);
  const text = m ? toBytes(m[1]).filter(c => c > 31 && c < 127).map(c => String.fromCharCode(c)).join('').trim() : '';
  return text || null;
}

const KNOWN = {
  P0420: 'Catalyst 1 cleaned less than it should', P0430: 'Catalyst 2 cleaned less than it should',
  P0171: 'Side 1 is running lean', P0174: 'Side 2 is running lean', P0172: 'Side 1 is running rich', P0175: 'Side 2 is running rich',
  P0128: 'The engine warms up too slowly', P0300: 'Several cylinders are misfiring', P0455: 'Large fuel vapor leak', P0442: 'Small fuel vapor leak', P0456: 'Very small fuel vapor leak',
  P04B0: 'Refueling vapor valve, open circuit', P04B1: 'Refueling vapor valve, low signal', P04B2: 'Refueling vapor valve, high signal',
};
// Every shared P-code from codes.json: its title, and the part it belongs to or null when that is not drawn
let listed = new Map();
export function useCodes(parts){
  listed = new Map(Object.entries(parts).flatMap(([part, codes]) => Object.entries(codes).map(([code, title]) => [code, {title, part: part === 'none' ? null : part}])));
}
// What is known about one code, loaded when it is needed: [meaning, [[cause, how likely]], [signs], [related codes]]
const details = new Map();
export const useDetails = all => { for (const code in all) details.set(code, all[code]); };
export const detailOf = code => details.get(code);
export const isListed = code => listed.has(code);
// Finds codes by number, with or without the P, or by words. names: what each part is called on the screen,
// searched only when no title has the words, so a part's name does not bring in everything that belongs to it
export function findCodes(query, names = {}, limit = 40){
  const q = query.trim().toLowerCase(), out = [];
  if (q.length < 2) return {codes: out, more: 0};
  const number = q.replace(/\s/g, '').match(/^p?([0-3][0-9a-f]{0,3})$/)?.[1], words = q.split(/\s+/);
  const search = extra => { for (const [code, {title, part}] of listed) if (number ? code.toLowerCase().startsWith('p' + number) : words.every(w => `${code} ${title} ${explain(code)} ${extra[part] || ''}`.toLowerCase().includes(w))) out.push(code); };
  search({});
  if (!out.length && !number) search(names);
  return {codes: out.sort().slice(0, limit), more: Math.max(0, out.length - limit)};
}
// Numbers each car maker gives its own meaning
const MAKER = /^(P1|P3[0-3]|[BCU][12])/;
export function explain(code){
  if (KNOWN[code]) return KNOWN[code];
  const m = code.match(/^P03(0[1-9]|1[0-2])$/);
  if (m) return 'Cylinder ' + Number(m[1]) + ' is misfiring';
  return listed.get(code)?.title || (MAKER.test(code) ? `The car maker’s own code ${code}. Look it up for your model.` : 'The vehicle saved code ' + code);
}
// The code split into its parts, each with its meaning: [{text, means}]
const LETTER = {P: 'Engine and gearbox', C: 'Brakes and steering', B: 'Body and cabin', U: 'Wiring between computers'};
const GROUP = {0: 'Fuel and air', 1: 'Fuel and air', 2: 'Fuel and air', 3: 'Ignition', 4: 'Emissions controls', 5: 'Speed and idle', 6: 'Computer', 7: 'Gearbox', 8: 'Gearbox', 9: 'Gearbox', A: 'Hybrid system', B: 'Hybrid system', C: 'Hybrid system'};
const SHORT = {P0420: 'Catalyst 1 efficiency', P0430: 'Catalyst 2 efficiency'};
export function anatomy(code){
  const known = KNOWN[code] || listed.has(code) || /^P03(0[1-9]|1[0-2])$/.test(code);
  const fault = known ? SHORT[code] || explain(code) : 'The exact fault. Look it up for your model.';
  const who = /^(.0|P2)/.test(code) ? 'Same on every car' : /^(P1|[BCU][12])/.test(code) ? 'Set by the car maker' : 'Depends on the code';
  const start = [{text: code[0], means: LETTER[code[0]]}, {text: code[1], means: who}];
  // Only P0 codes keep the group table for their third character
  return code.startsWith('P0') && GROUP[code[2]] ? [...start, {text: code[2], means: GROUP[code[2]]}, {text: code.slice(3), means: fault}] : [...start, {text: code.slice(2), means: fault}];
}
// The part of the drawing a code points at, or null. The patterns serve until the list has loaded
export function partFor(code){
  if (listed.has(code)) return listed.get(code).part;
  if (/^P042/.test(code)) return 'cat1';
  if (/^P043/.test(code)) return 'cat2';
  if (/^P010/.test(code)) return 'air';
  if (/^P01(1[5-9]|2[5-8])|^P0217/.test(code)) return 'coolant';
  if (/^P012[0-4]|^P022|^P2135/.test(code)) return 'throttle';
  if (/^P01(3[0-5]|71|72)/.test(code)) return 'mix1';
  if (/^P01(5[0-5]|74|75)/.test(code)) return 'mix2';
  if (/^P01(3[6-9]|4[01])/.test(code)) return 'o2a';
  if (/^P01(5[6-9]|6[01])/.test(code)) return 'o2b';
  if (/^P040/.test(code)) return 'egr';
  if (/^P04[45]/.test(code)) return 'vapor';
  if (/^P046/.test(code)) return 'fuel';
  if (/^P050[0-3]/.test(code)) return 'speed';
  if (/^P056/.test(code)) return 'battery';
  if (/^P06/.test(code)) return 'computer';
  if (/^P0[7-9]/.test(code)) return 'gearbox';
  return /^P0[0-3]/.test(code) ? 'engine' : null;
}
