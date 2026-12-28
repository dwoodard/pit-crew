// Works out what vehicle the adapter is plugged into, so the app can pick the right drawing.
// Order: the user's saved choice, then the VIN's model lookup, then "unknown".
// The parts to draw come from what the vehicle reports, never from the model.

const LOOKUP = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/';
export const KINDS = ['car', 'suv', 'van', 'pickup', 'motorcycle', 'unknown'];

const lines = reply => reply.split(/[\r\n]+/).map(l => l.replace(/\s/g, '').toUpperCase()).filter(Boolean);

// VIN from the reply to 0902. Handles CAN multi-line replies and the older one-message-per-4-characters form.
export function parseVin(reply){
  const all = lines(reply);
  const multi = all.filter(l => /^[0-9A-F]:/.test(l)).map(l => l.slice(2)).join('');
  const hex = multi ? multi.replace(/^.*?490201/, '')
    : all.filter(l => /^4902[0-9A-F]+$/.test(l)).map(l => l.slice(6)).join('');
  const text = (hex.match(/../g) || []).map(h => String.fromCharCode(parseInt(h, 16))).join('');
  const vin = text.replace(/^\0+/, '').slice(0, 17);
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null;
}

// The model part of the VIN. The check digit and the serial number (last 6) are left out,
// so this names a model and year, not one person's vehicle.
export const modelCode = vin => vin.slice(0, 8) + '*' + vin.slice(9, 11);

export function kindFrom(body = '', type = ''){
  const b = body.toLowerCase(), t = type.toLowerCase();
  if (t.includes('motorcycle')) return 'motorcycle';
  if (b.includes('pickup')) return 'pickup';
  if (/\bvan\b|minivan/.test(b)) return 'van';
  if (/sport utility|crossover/.test(b)) return 'suv';
  if (/sedan|coupe|hatchback|convertible|wagon|roadster/.test(b) || t === 'passenger car') return 'car';
  return 'unknown';
}

// The engine in words people search with, such as "2.7L V6" or "2.4L 4 cylinder"
export function engineFrom(r){
  const size = parseFloat(r.DisplacementL), n = parseInt(r.EngineCylinders, 10);
  return [size ? size.toFixed(1) + 'L' : '', n ? /^V/i.test(r.EngineConfiguration || '') ? 'V' + n : n + ' cylinder' : ''].filter(Boolean).join(' ');
}

// Sends only the model code, never the full VIN.
export async function lookUp(code, get = fetch){
  const res = await get(LOOKUP + encodeURIComponent(code) + '?format=json', {signal: AbortSignal.timeout(8000)});
  if (!res.ok) throw new Error('Vehicle lookup failed: ' + res.status);
  const r = (await res.json()).Results[0];
  return {
    kind: kindFrom(r.BodyClass, r.VehicleType),
    name: [r.ModelYear, r.Make && r.Make[0] + r.Make.slice(1).toLowerCase(), r.Model].filter(Boolean).join(' '),
    cylinders: parseInt(r.EngineCylinders, 10) || null,
    engine: engineFrom(r),
    electric: /^BEV/.test(r.ElectrificationLevel || ''),
  };
}

// Supported reading IDs from the replies to 0100, 0120, ...
// mode: 41 for live readings, 46 for self-tests
export function supported(replies, mode = '41'){
  const ids = new Set();
  for (const l of replies.flatMap(lines)) {
    const m = l.replace('SEARCHING...', '').match(new RegExp('^' + mode + '([02468ACE]0)([0-9A-F]{8})'));
    if (!m) continue;
    const base = parseInt(m[1], 16), bits = parseInt(m[2], 16);
    for (let i = 0; i < 32; i++) if (bits >>> (31 - i) & 1) ids.add(base + i + 1);
  }
  return ids;
}

// Which parts to draw. One bank means one row of cylinders and one catalyst.
export function partsFrom(ids){
  const any = (...list) => list.some(id => ids.has(id));
  return {
    engine: any(0x0C),
    air: any(0x10, 0x0B, 0x0F),
    throttle: any(0x11),
    banks: any(0x08, 0x09, 0x18, 0x19, 0x3D, 0x3F) ? 2 : 1,
    catalyst: any(0x3C, 0x3D, 0x3E, 0x3F),
    exhaust: any(0x14, 0x15, 0x24, 0x34, 0x3C),
    fuel: any(0x2F),
    coolant: any(0x05),
    egr: any(0x2C, 0x2D),
    vapor: any(0x2E, 0x32),
    pedal: any(0x49, 0x4A, 0x5A),
    computer: any(0x42),
    sensors: any(0x14, 0x15, 0x24, 0x34),
  };
}

export async function readSupported(send, ask = '01', mode = '41'){
  const replies = [];
  for (let base = 0; base <= 0xE0; base += 0x20) {
    replies.push(await send(ask + base.toString(16).toUpperCase().padStart(2, '0')));
    if (!supported(replies, mode).has(base + 0x20)) break;
  }
  return supported(replies, mode);
}

// send(command) returns the adapter's reply. store is localStorage or anything with getItem and setItem.
export async function identify(send, store, look = lookUp, ids = null){
  const parts = partsFrom(ids || await readSupported(send));
  const vin = parseVin(await send('0902'));
  const code = vin && modelCode(vin);
  const read = key => { try { return JSON.parse(store.getItem(key)); } catch (e) { return null; } };
  let model = code && read('model:' + code), source = 'vin';
  if (code && model?.engine === undefined) {  // models saved before the engine was kept are looked up once more
    try { model = await look(code); store.setItem('model:' + code, JSON.stringify(model)); }
    catch (e) {}  // offline: try again next time
  }
  model = model || {kind: 'unknown', name: '', cylinders: null, electric: false};
  const chosen = read('kind:' + (code || 'no-vin'));
  if (KINDS.includes(chosen)) { model = {...model, kind: chosen}; source = 'user'; }
  return {...model, code, parts, source: model.kind === 'unknown' ? 'none' : source};
}

// Remember a correction for this model
export const choose = (store, code, kind) => store.setItem('kind:' + (code || 'no-vin'), JSON.stringify(kind));
