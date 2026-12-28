// A simulated adapter, so the app can be used and tested without a vehicle.
// It goes through the same connection code as a real one.

// What a real car answered at idle on 2026-12-27. The VIN is made up.
export const RECORDED = {
  // The snapshot the car saved when it set P0430
  "020000": "42 00 00 7F BF 80 03",
  "020200": "42 02 00 04 30",
  "020400": "42 04 00 C4",
  "020500": "42 05 00 7E",
  "020600": "42 06 00 7E",
  "020700": "42 07 00 7F",
  "020800": "42 08 00 83",
  "020900": "42 09 00 83",
  "020B00": "42 0B 00 42",
  "020C00": "42 0C 00 13 74",
  "020D00": "42 0D 00 4A",
  "020E00": "42 0E 00 7C",
  "020F00": "42 0F 00 6C",
  "021000": "42 10 00 08 96",
  "021100": "42 11 00 37",
  "021F00": "42 1F 00 02 47",
  "ATZ": "ELM327 v2.2",
  "ATE0": "ATE0\rOK",
  "ATL0": "OK",
  "ATH0": "OK",
  "ATSP0": "OK",
  "0904": "013 \r0: 49 04 01 33 37 38 \r1: 30 35 2D 52 4B 32 2D \r2: 41 39 36 30 00 00 55",
  "0100": "41 00 BF BF A8 93",
  "010C": "41 0C 0A F4",
  "010D": "41 0D 00",
  "0105": "41 05 77",
  "ATRV": "13.6V",
  "ATDP": "AUTO, ISO 15765-4 (CAN 29/500)",
  "0120": "41 20 80 1F F1 19",
  "0140": "41 40 FA D0 00 00",
  "0101": "41 01 01 07 E5 00",
  "0103": "41 03 02 02",
  "0104": "41 04 31",
  "0106": "41 06 82",
  "0107": "41 07 7E",
  "0108": "41 08 84",
  "0109": "41 09 81",
  "010B": "41 0B 16",
  "010E": "41 0E 94",
  "010F": "41 0F 6C",
  "0110": "41 10 01 47",
  "0111": "41 11 23",
  "0113": "41 13 33",
  "0115": "41 15 85 81",
  "0119": "41 19 81 84",
  "011C": "41 1C 01",
  "011F": "41 1F 0A A3",
  "0121": "41 21 00 FA",
  "012C": "41 2C 00",
  "012D": "41 2D 80",
  "012E": "41 2E 3A",
  "012F": "41 2F 7D",
  "0130": "41 30 9E",
  "0131": "41 31 0B D0",
  "0132": "41 32 FF 61",
  "0133": "41 33 57",
  "0134": "41 34 80 83 80 00",
  "0138": "41 38 81 54 80 08",
  "013C": "41 3C 16 95",
  "013D": "41 3D 16 95",
  "0141": "41 41 00 07 E1 A5",
  "0142": "41 42 36 33",
  "0143": "41 43 00 20",
  "0144": "41 44 7D AB",
  "0145": "41 45 08",
  "0147": "41 47 4F",
  "0149": "41 49 31",
  "014A": "41 4A 17",
  "014C": "41 4C 09",
  "0900": "49 00 55 40 00 00",
  "0600": "46 00 CC 00 00 01",
  "0620": "46 20 C0 00 80 59",
  "0640": "46 40 00 00 00 01",
  "0660": "46 60 00 00 00 01",
  "0680": "46 80 00 00 00 01",
  "06A0": "46 A0 7E 00 00 00",
  "0601": "049 \r0: 46 01 80 11 00 70 \r1: 00 00 01 90 01 87 14 \r2: 00 4B 00 00 01 0E 01 \r3: 82 0B 01 C6 00 F9 02 \r4: EF 01 88 0B 01 C6 00 \r5: F9 02 EF 01 83 8D FF \r6: EA 80 00 03 07 01 84 \r7: 8D 03 70 01 34 05 8B \r8: 01 85 01 07 BE 00 22 \r9: FF FF 01 86 8D FF FE \rA: 80 00 05 FA 55 55 55",
  "0602": "013 \r0: 46 02 9D 0B 00 2E \r1: 00 00 01 BA 02 9E 0B \r2: 00 6B 00 32 FF FF 55",
  "0605": "049 \r0: 46 05 80 11 00 76 \r1: 00 00 01 90 05 87 14 \r2: 00 4B 00 00 01 0E 05 \r3: 82 0B 01 CF 00 F9 02 \r4: EF 05 88 0B 01 CA 00 \r5: F9 02 EF 05 83 8D FF \r6: F3 80 00 03 07 05 84 \r7: 8D 03 73 01 34 05 8B \r8: 05 85 01 06 5B 00 22 \r9: FF FF 05 86 8D 00 05 \rA: 80 00 05 FA 55 55 55",
  "0606": "013 \r0: 46 06 9D 0B 00 2B \r1: 00 00 01 A4 06 9E 0B \r2: 00 3B 00 32 FF FF 55",
  "0621": "00A \r0: 46 21 A1 0B 00 00 \r1: 00 00 0B B8 55 55 55",
  "0622": "00A \r0: 46 22 A1 0B 08 E8 \r1: 00 00 0B B8 55 55 55",
  "0631": "025 \r0: 46 31 D0 32 00 8D \r1: 00 00 05 24 31 D1 32 \r2: 06 81 00 C1 FF FF 31 \r3: D2 39 A7 56 85 DC FF \r4: FF 31 D3 01 04 08 00 \r5: 00 4C CD 55 55 55 55",
  "063A": "00A \r0: 46 3A BA 12 00 1A \r1: 00 00 04 B0 55 55 55",
  "063C": "01C \r0: 46 3C B4 06 07 19 \r1: 00 00 17 B0 3C B5 83 \r2: 00 00 00 00 00 00 3C \r3: B6 12 00 00 00 00 00 \r4: 00 55 55 55 55 55 55",
  "063D": "00A \r0: 46 3D B9 30 FF FF \r1: 4C CE FF FF 55 55 55",
  "06A2": "013 \r0: 46 A2 0B 24 00 06 \r1: 00 00 FF FF A2 0C 24 \r2: 00 00 00 00 FF FF 55",
  "06A3": "013 \r0: 46 A3 0B 24 00 00 \r1: 00 00 FF FF A3 0C 24 \r2: 00 00 00 00 FF FF 55",
  "06A4": "013 \r0: 46 A4 0B 24 00 00 \r1: 00 00 FF FF A4 0C 24 \r2: 00 00 00 00 FF FF 55",
  "06A5": "013 \r0: 46 A5 0B 24 00 00 \r1: 00 00 FF FF A5 0C 24 \r2: 00 00 00 00 FF FF 55",
  "06A6": "013 \r0: 46 A6 0B 24 00 00 \r1: 00 00 FF FF A6 0C 24 \r2: 00 00 00 00 FF FF 55",
  "06A7": "013 \r0: 46 A7 0B 24 00 00 \r1: 00 00 FF FF A7 0C 24 \r2: 00 00 00 00 FF FF 55",
  "03": "43 01 04 30",
  "07": "47 00",
  "0A": "4A 00",
  "ATDPN": "A7",
  "0902": "014 \r0: 49 02 01 44 45 4D \r1: 30 30 30 30 30 30 30 \r2: 30 30 30 30 30 30 30"
};

const hex = (n, bytes = 1) => Math.max(0, Math.min(256 ** bytes - 1, Math.round(n))).toString(16).toUpperCase().padStart(bytes * 2, '0').replace(/..(?=.)/g, '$& ');
const mix = (a, b, x) => a + (b - a) * Math.max(0, Math.min(1, x));

// One minute of driving, repeated: idle, pull away, cruise at 46 mph, stop
export function driving(t){
  const s = t % 60;
  if (s < 5 || s >= 54) return {mph: 0, load: 19, rpm: 700};
  if (s < 20) { const mph = mix(0, 46, (s - 5) / 15); return {mph, load: mix(45, 77, (s - 5) / 6), rpm: 1100 + (mph % 16) * 80}; }
  if (s < 42) return {mph: 46 + Math.sin(s) * 1.5, load: 34 + Math.sin(s * 1.3) * 5, rpm: 1380 + Math.sin(s) * 40};
  return {mph: mix(46, 0, (s - 42) / 12), load: 11, rpm: mix(1300, 750, (s - 42) / 12)};
}
const idling = t => ({mph: 0, load: 19 + Math.sin(t * .7), rpm: 700 + Math.sin(t * 1.7) * 8});

// Standing still and pressing the gas: two short revs, a bigger one, then one held high
export function revving(t){
  const s = t % 16;
  const press = ([from, hold, gas]) => s < from ? 0 : s < from + hold ? gas * Math.min(1, (s - from) / .4) : gas * Math.exp(-(s - from - hold) / .5);
  const all = [[2, .5, 40], [3.8, .5, 45], [6, .9, 70], [9.5, 2.2, 85]], open = all.find(([from, hold]) => s >= from && s < from + hold);
  const revs = Math.max(...all.map(press)), gas = open ? Math.min(1, (s - open[0]) / .15) * open[2] : 0;
  return {mph: 0, load: 19 + gas * .35, rpm: 700 + revs * 56 + Math.sin(t * 1.7) * 8, gas};
}

// Replies for the readings that move, from speed, load, engine speed and how far the gas is pressed
function moving({mph, load, rpm, gas = 0}, t){
  return {
    '010C': '41 0C ' + hex(rpm * 4, 2), '010D': '41 0D ' + hex(mph / .621371), '0104': '41 04 ' + hex(load * 2.55),
    '0110': '41 10 ' + hex(rpm * load * .0246, 2), '010B': '41 0B ' + hex(rpm ? 8 + load * .75 : 87),
    '0111': '41 11 ' + hex((rpm ? 10 + load * .17 + gas * .5 : 13.7) * 2.55), '0149': '41 49 ' + hex((mph && load > 15 ? 19 + load * .3 : 19 + gas * .6) * 2.55),
    '010E': '41 0E ' + hex((mix(12, -2, (load - 20) / 57) + 64) * 2), '011F': '41 1F ' + hex(rpm ? 2723 + t : 0, 2),
  };
}

// search: the car the replies were recorded from, for links to parts
const V6 = {kind: 'car', name: 'Demo: V6 car', search: '2013 Acura TL 3.7L V6', tank: 18.5, mpg: 21, cylinders: 6, electric: false};
export const SCENES = {
  idle: {label: 'Idling, one stored code', vehicle: V6, state: idling},
  rev: {label: 'Revving in park', vehicle: V6, state: revving},
  wake: {label: 'Key off, then started', vehicle: V6, state: t => t < 12 ? {mph: 0, load: 0, rpm: 0} : revving(t - 12), asleep: t => t < 12},
  drive: {label: 'Driving', vehicle: V6, state: driving},
  off: {label: 'Engine off', vehicle: V6, state: () => ({mph: 0, load: 0, rpm: 0}), replies: {ATRV: '12.5V'}},
  faults: {label: 'Several faults', vehicle: V6, state: driving, replies: {
    '0101': '41 01 83 07 E5 00', '0105': '41 05 9F', '03': '43 03 03 01 01 71 04 55', '012F': '41 2F 12', '0107': '41 07 92', ATRV: '12.0V'}},
  misfire: {label: 'A misfire starts while driving', vehicle: V6, state: driving, replies: t => t < 16 ? {} : {
    '0101': '41 01 82 07 E5 00', '03': '43 02 04 30 03 01', '06A2': '013 \r0: 46 A2 0B 24 00 2E \r1: 00 00 FF FF A2 0C 24 \r2: 00 5F 00 00 FF FF 55'}},
  battery: {label: 'The battery stops charging', vehicle: V6, state: idling, replies: t => t < 8 ? {} : {ATRV: '12.0V', '0142': '41 42 2E E0'}},
  pickup: {label: 'Healthy four-cylinder pickup', vehicle: {kind: 'pickup', name: 'Demo: pickup', cylinders: 4, electric: false}, state: driving, replies: {
    '0100': '41 00 BE 3E B8 13', '0120': '41 20 80 02 00 00', '0101': '41 01 00 07 E5 00', '0114': '41 14 5A FF', '03': '43 00', '020000': 'NO DATA', '0600': 'NO DATA'}},
};

export function answer(scene, command, t){
  const s = SCENES[scene];
  if (s.asleep?.(t)) { if (command === 'ATRV') return '12.6V'; if (!command.startsWith('AT')) return 'SEARCHING...\rUNABLE TO CONNECT'; }
  const own = typeof s.replies === 'function' ? s.replies(t) : s.replies;
  return own?.[command] ?? moving(s.state(t), t)[command] ?? RECORDED[command] ?? 'NO DATA';
}

// Stands in for a Web Bluetooth device
export function demoDevice(scene, delay = 45){
  const begun = Date.now(), heard = new Set();
  let dropped = null, up = false;
  const port = {
    uuid: 'demo', properties: {notify: true, write: true}, startNotifications: async () => {},
    addEventListener: (_, f) => heard.add(f),
    async writeValue(data){
      if (!up) throw new Error('GATT Server is disconnected.');
      const command = new TextDecoder().decode(data).trim();
      const bytes = new TextEncoder().encode(answer(scene, command, (Date.now() - begun) / 1000) + '\r\r>');
      // Real replies arrive in 20-byte pieces
      setTimeout(() => { for (let i = 0; up && i < bytes.length; i += 20) { const value = bytes.slice(i, i + 20); heard.forEach(f => f({target: {value}})); } }, delay);
    },
  };
  return {
    name: 'Demo adapter', demo: SCENES[scene],
    addEventListener: (_, f) => { dropped = f; },
    drop(){ up = false; dropped?.(); },
    gatt: {
      disconnect(){ up = false; },
      connect: async () => { up = true; return {getPrimaryServices: async () => [{uuid: 'demo', getCharacteristics: async () => [port]}]}; },
    },
  };
}

// Example trips for the demo, newest first, in the shape trips.js saves
export function demoTrips(now = Date.now()){
  const trip = (id, hoursAgo, minutes, speed) => {
    const samples = [];
    for (let t = 0; t <= minutes * 60; t += 5) {
      const d = driving(t * 60 / (minutes * 60) % 60), mph = d.mph * speed;
      samples.push([t, d.rpm, mph, d.load, 10 + d.load * .17, d.rpm * d.load * .000246, Math.min(178, 70 + t * .4), 13.6, 52 - t / 600, 8 + d.load * .75]);
    }
    const start = now - hoursAgo * 3600000;
    return {id, example: true, start, end: start + minutes * 60000, miles: samples.reduce((m, s) => m + s[2] * 5 / 3600, 0), name: 'Demo: V6 car', kind: 'car', samples, codes: ['P0430'], events: []};
  };
  return [trip('demo-3', 20, 30, 1), trip('demo-2', 30, 22, .86), trip('demo-1', 74, 9, .6)];
}
