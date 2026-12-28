import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVin, modelCode, kindFrom, supported, partsFrom, identify, choose, lookUp, engineFrom} from '../vehicle.js';

// Made-up example VIN
const VIN = '1HGCR2F30DA000000';
const hex = [...VIN].map(c => c.charCodeAt(0).toString(16).toUpperCase());
const CAN = `014 \r0: 49 02 01 ${hex.slice(0, 3).join(' ')} \r1: ${hex.slice(3, 10).join(' ')} \r2: ${hex.slice(10).join(' ')}`;
const padded = ['00', '00', '00', ...hex];
const OLD = [0, 1, 2, 3, 4].map(i => `49 02 0${i + 1} ${padded.slice(i * 4, i * 4 + 4).join(' ')}`).join('\r');
const V6 = ['SEARCHING...\r41 00 BF BF A8 93', '41 20 80 1F 98 11', '41 40 FA D0 00 00'];
const FOUR = ['41 00 BE 3E B8 11', '41 20 80 02 00 00'];

const store = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v)}; };
const car = (vin, pids) => async c => c === '0902' ? vin : pids[parseInt(c.slice(2), 16) / 32] ?? 'NO DATA';
const PICKUP = {kind: 'pickup', name: '2013 Ford F-150', cylinders: 6, engine: '3.5L V6', electric: false};

test('reads the VIN in both reply forms', () => {
  assert.equal(parseVin(CAN), VIN);
  assert.equal(parseVin(OLD), VIN);
  for (const bad of ['NO DATA', '', '?', '49 02 01 00 00 00 31']) assert.equal(parseVin(bad), null);
});
test('model code leaves out the check digit and serial number', () => assert.equal(modelCode(VIN), '1HGCR2F3*DA'));
test('maps the database body types', () => {
  for (const [body, type, kind] of [
    ['Sedan/Saloon', 'PASSENGER CAR', 'car'], ['Minivan', 'MULTIPURPOSE PASSENGER VEHICLE (MPV)', 'van'],
    ['Cargo Van', 'TRUCK', 'van'], ['Pickup', 'TRUCK', 'pickup'], ['', 'MOTORCYCLE', 'motorcycle'],
    ['Sport Utility Vehicle [SUV]/Multipurpose Vehicle [MPV]', 'MULTIPURPOSE PASSENGER VEHICLE (MPV)', 'suv'],
    ['', '', 'unknown'], ['Truck-Tractor', 'TRUCK', 'unknown']]) assert.equal(kindFrom(body, type), kind, body);
});
test('finds the parts this vehicle reports', () => {
  const v6 = partsFrom(supported(V6));
  assert.equal(v6.banks, 2);
  for (const part of ['engine', 'air', 'throttle', 'catalyst', 'exhaust', 'fuel', 'coolant', 'egr', 'vapor', 'pedal', 'computer', 'sensors']) assert.equal(v6[part], true, part);
  const four = partsFrom(supported(FOUR));
  assert.equal(four.banks, 1); assert.equal(four.fuel, true); assert.equal(four.catalyst, false);
  assert.equal(partsFrom(supported(['NO DATA'])).engine, false);
});
test('picks from the VIN, sends only the model code, and asks once', async () => {
  const s = store(), asked = [], look = async c => (asked.push(c), PICKUP);
  const v = await identify(car(CAN, V6), s, look);
  await identify(car(CAN, V6), s, look);
  assert.equal(v.kind, 'pickup'); assert.equal(v.source, 'vin'); assert.deepEqual(asked, ['1HGCR2F3*DA']);
});
test('names the engine for searching', async () => {
  assert.equal(engineFrom({DisplacementL: '2.7', EngineCylinders: '6', EngineConfiguration: 'V-Shaped'}), '2.7L V6');
  assert.equal(engineFrom({DisplacementL: '2.35', EngineCylinders: '4', EngineConfiguration: 'In-Line'}), '2.4L 4 cylinder');
  assert.equal(engineFrom({DisplacementL: '', EngineCylinders: ''}), '');
});
test('a model saved without its engine is looked up once more, and kept when offline', async () => {
  const s = store(), {engine, ...old} = PICKUP; s.setItem('model:1HGCR2F3*DA', JSON.stringify(old));
  assert.equal((await identify(car(CAN, V6), s, async () => { throw new Error('offline'); })).name, '2013 Ford F-150');
  assert.equal((await identify(car(CAN, V6), s, async () => PICKUP)).engine, '3.5L V6');
  assert.equal((await identify(car(CAN, V6), s, async () => assert.fail('asked again'))).engine, '3.5L V6');
});
test('offline or no VIN gives unknown with the parts still found', async () => {
  const off = await identify(car(CAN, V6), store(), async () => { throw new Error('offline'); });
  assert.equal(off.kind, 'unknown'); assert.equal(off.parts.banks, 2);
  const none = await identify(car('NO DATA', FOUR), store(), async () => assert.fail('must not look up'));
  assert.equal(none.kind, 'unknown'); assert.equal(none.source, 'none');
});
test('a saved choice wins', async () => {
  const s = store(); choose(s, '1HGCR2F3*DA', 'van');
  const v = await identify(car(CAN, V6), s, async () => PICKUP);
  assert.equal(v.kind, 'van'); assert.equal(v.source, 'user');
});
test('live lookup', {skip: !process.env.LIVE}, async () => {
  const got = await Promise.all(['1FTFW1ET*DF', '5FNRL5H6*BB', '5J6RM4H5*DL', '1HGCR2F3*DA', '5YJ3E1EA*JF', '1HD1KB41*DB', 'ZZZZZZZZ*ZZ'].map(c => lookUp(c)));
  assert.deepEqual(got.map(g => g.kind), ['pickup', 'van', 'suv', 'car', 'car', 'motorcycle', 'unknown']);
  assert.equal(got[4].electric, true); assert.equal(got[3].name, '2013 Honda Accord');
});
