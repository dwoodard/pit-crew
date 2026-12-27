import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENES, RECORDED, answer, demoDevice} from '../demo.js';
import {READINGS, decode, parseCodes, parseTests, limitUsed} from '../readings.js';
import {identify, readSupported} from '../vehicle.js';

const store = () => ({getItem: () => null, setItem(){}});
const ask = (scene, t = 0) => async c => answer(scene, c, t);
const value = (scene, id, t) => decode(id, answer(scene, '01' + id, t)).value;

test('every reading a demo vehicle claims to support has an answer', async () => {
  for (const scene in SCENES) for (const id of await readSupported(ask(scene))) {
    const h = id.toString(16).toUpperCase().padStart(2, '0');
    if (READINGS[h]) for (const t of [0, 12, 30, 50]) assert.ok(decode(h, answer(scene, '01' + h, t)), `${scene} ${h} at ${t}s`);
  }
});
test('scenes look like what they are called', async () => {
  assert.equal(value('off', '0C', 0), 0);
  assert.ok(value('drive', '0D', 30) > 40); assert.equal(value('drive', '0D', 2), 0);
  assert.deepEqual(parseCodes(answer('idle', '03', 0), true), ['P0430']);
  assert.deepEqual(parseCodes(answer('faults', '03', 0), true), ['P0301', 'P0171', 'P0455']);
  assert.deepEqual(parseCodes(answer('pickup', '03', 0), true), []);
  assert.equal(limitUsed(parseTests(answer('idle', '0622', 0))), .76);
  assert.deepEqual(parseCodes(answer('misfire', '03', 5), true), ['P0430']); assert.deepEqual(parseCodes(answer('misfire', '03', 20), true), ['P0430', 'P0301']);
  assert.equal(answer('battery', 'ATRV', 20), '12.0V'); assert.equal(answer('battery', 'ATRV', 2), '13.6V');
  assert.equal((await identify(ask('idle'), store(), async () => SCENES.idle.vehicle)).parts.banks, 2);
  const p = await identify(ask('pickup'), store(), async () => SCENES.pickup.vehicle);
  assert.equal(p.parts.banks, 1); assert.equal(p.kind, 'pickup');
});
test('the recording holds no real VIN', () => assert.match(RECORDED['0902'], /44 45 4D .*30 30 30/s));
test('the simulated adapter answers in pieces and stops when dropped', async () => {
  const d = demoDevice('idle', 1), [s] = await (await d.gatt.connect()).getPrimaryServices(), [p] = await s.getCharacteristics();
  let got = '', pieces = 0, dropped = false;
  p.addEventListener('x', e => { got += new TextDecoder().decode(e.target.value); pieces++; });
  d.addEventListener('x', () => { dropped = true; });
  await p.writeValue(new TextEncoder().encode('0622\r')); await new Promise(r => setTimeout(r, 20));
  assert.match(got, />$/); assert.ok(pieces > 1);
  d.drop(); assert.ok(dropped); await assert.rejects(p.writeValue(new TextEncoder().encode('03\r')));
});
