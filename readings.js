// Turns adapter replies into readings, trouble codes and self-test results.

const word = d => d[0] * 256 + d[1];
const pct = d => d[0] * 100 / 255;
const trim = d => d[0] / 1.28 - 100;
const temp = d => (d[0] - 40) * 9 / 5 + 32;
const lambda = d => word(d) / 32768;
const catTemp = d => (word(d) / 10 - 40) * 9 / 5 + 32;
const fix = (n, unit = '') => v => v.toFixed(n) + unit;
const signed = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1) + '%';
const FUEL = {1: 'Open loop, warming up', 2: 'Closed loop', 4: 'Open loop, load', 8: 'Open loop, fault', 16: 'Closed loop, fault'};

// id: [name, part of the vehicle, bytes needed, value, text]
export const READINGS = {
  '01': ['Check-engine light', 'engine', 1, d => d[0] >> 7, v => v ? 'On' : 'Off'],
  '03': ['Fuel system', 'fuel', 1, d => d[0], v => FUEL[v] || 'Code ' + v],
  '04': ['Load', 'engine', 1, pct, fix(0, '%')],
  '05': ['Coolant', 'engine', 1, temp, fix(0, ' °F')],
  '06': ['Fuel trim now, side 1', 'mixture', 1, trim, signed],
  '07': ['Fuel trim learned, side 1', 'mixture', 1, trim, signed],
  '08': ['Fuel trim now, side 2', 'mixture', 1, trim, signed],
  '09': ['Fuel trim learned, side 2', 'mixture', 1, trim, signed],
  '0B': ['Manifold pressure', 'throttle', 1, d => d[0], fix(0, ' kPa')],
  '0C': ['Engine speed', 'engine', 2, d => word(d) / 4, fix(0, ' rpm')],
  '0D': ['Speed', 'speed', 1, d => d[0] * 0.621371, fix(0, ' mph')],
  '0E': ['Ignition timing', 'engine', 1, d => d[0] / 2 - 64, fix(1, '°')],
  '0F': ['Intake air', 'air', 1, temp, fix(0, ' °F')],
  '10': ['Air flow', 'air', 2, d => word(d) / 100, fix(2, ' g/s')],
  '11': ['Throttle', 'throttle', 1, pct, fix(1, '%')],
  '15': ['Oxygen after it', 'cat1', 1, d => d[0] / 200, fix(3, ' V')],
  '19': ['Oxygen after it', 'cat2', 1, d => d[0] / 200, fix(3, ' V')],
  '1F': ['Running for', 'speed', 2, word, v => v < 3600 ? Math.floor(v / 60) + ' min' : Math.floor(v / 3600) + ' h ' + Math.floor(v % 3600 / 60) + ' min'],
  '21': ['Driven with the light on', 'engine', 2, d => word(d) * 0.621371, fix(0, ' mi')],
  '2C': ['Exhaust recirculation', 'engine', 1, pct, fix(0, '%')],
  '2E': ['Vapor purge', 'fuel', 1, pct, fix(0, '%')],
  '2F': ['Fuel level', 'fuel', 1, pct, fix(0, '%')],
  '31': ['Since codes were cleared', 'engine', 2, d => word(d) * 0.621371, fix(0, ' mi')],
  '33': ['Outside pressure', 'air', 1, d => d[0], fix(0, ' kPa')],
  '24': ['Mixture, side 1', 'mixture', 2, lambda, fix(3, ' λ')],
  '34': ['Mixture, side 1', 'mixture', 2, lambda, fix(3, ' λ')],
  '38': ['Mixture, side 2', 'mixture', 2, lambda, fix(3, ' λ')],
  '3C': ['Temperature', 'cat1', 2, catTemp, fix(0, ' °F')],
  '3D': ['Temperature', 'cat2', 2, catTemp, fix(0, ' °F')],
  '42': ['Engine computer voltage', 'adapter', 2, d => word(d) / 1000, fix(1, ' V')],
  '46': ['Outside air', 'air', 1, temp, fix(0, ' °F')],
  '49': ['Pedal', 'throttle', 1, pct, fix(1, '%')],
  '4C': ['Commanded throttle', 'throttle', 1, pct, fix(1, '%')],
  '5C': ['Engine oil', 'engine', 1, temp, fix(0, ' °F')],
};
export const FAST = ['0C', '0D', '11', '10', '04'];

const lines = r => r.split(/[\r\n]+/).map(l => l.replace(/\s/g, '').replace('SEARCHING...', '').toUpperCase()).filter(Boolean);
const toBytes = hex => (hex.match(/../g) || []).map(h => parseInt(h, 16));

// {value, text} for one mode 01 reply, or null when the vehicle did not answer
export function decode(id, reply){
  const line = lines(reply).find(l => l.startsWith('41' + id) && /^[0-9A-F]+$/.test(l));
  const [, , need, value, text] = READINGS[id];
  const d = line ? toBytes(line.slice(4)) : [];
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
export function parseCodes(reply, isCan){
  const multi = message(reply), msgs = (multi ? [multi] : lines(reply)).filter(l => l.startsWith('43'));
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

// Share of the fail limit used by a catalyst self-test (mode 06, monitors 21 and 22), or null
export function parseCatalystTest(reply){
  const text = message(reply) || lines(reply).find(l => /^462[12]/.test(l));
  if (!text || !/^462[12]/.test(text)) return null;
  const d = toBytes(text.slice(2));
  let worst = null;
  for (let i = 0; i + 9 <= d.length; i += 9) {
    const value = word(d.slice(i + 3)), high = word(d.slice(i + 7));
    if (d[i + 2] >= 0x80 || !high || high === 0xFFFF) continue;  // signed or no upper limit
    if (!worst || value / high > worst.share) worst = {value, limit: high, share: value / high};
  }
  return worst;
}

const KNOWN = {
  P0420: 'Catalyst 1 cleaned less than it should', P0430: 'Catalyst 2 cleaned less than it should',
  P0171: 'Side 1 is running lean', P0174: 'Side 2 is running lean', P0172: 'Side 1 is running rich', P0175: 'Side 2 is running rich',
  P0128: 'The engine warms up too slowly', P0300: 'Several cylinders are misfiring', P0455: 'Large fuel vapor leak', P0442: 'Small fuel vapor leak', P0456: 'Very small fuel vapor leak',
};
export function explain(code){
  if (KNOWN[code]) return KNOWN[code];
  const m = code.match(/^P03(0[1-9]|1[0-2])$/);
  return m ? 'Cylinder ' + Number(m[1]) + ' is misfiring' : 'The vehicle saved code ' + code;
}
export function partFor(code){
  if (/^P042/.test(code)) return 'cat1';
  if (/^P043/.test(code)) return 'cat2';
  if (/^P010/.test(code)) return 'air';
  if (/^P012[0-4]|^P022|^P2135/.test(code)) return 'throttle';
  if (/^P01[3-7]/.test(code)) return 'mixture';
  if (/^P04[4-6]/.test(code)) return 'fuel';
  if (/^P050[0-3]/.test(code)) return 'speed';
  if (/^P056/.test(code)) return 'adapter';
  return 'engine';
}
