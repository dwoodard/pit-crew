import test from 'node:test';
import assert from 'node:assert/strict';
import {decode, parseCodes, parseTests, limitUsed, parseSoftware, explain, partFor, anatomy, twin} from '../readings.js';

test('decodes readings the car really sent', () => {
  for (const [id, reply, text] of [['0C', '41 0C 0A F8', '702 rpm'], ['05', '41 05 78', '176 °F'], ['0D', '41 0D 4A', '46 mph'], ['10', '41 10 08 96', '21.98 g/s'],
    ['06', '41 06 7E', '−1.6%'], ['04', 'SEARCHING...\r41 04 C4', '77%'], ['03', '41 03 02 02', 'Closed loop']]) assert.equal(decode(id, reply).text, text);
  for (const bad of ['NO DATA', '', '41 0C 0A', '41 0D 00']) assert.equal(decode('0C', bad), null);
});
test('trouble codes', () => {
  assert.deepEqual(parseCodes('43 01 04 30', true), ['P0430']);
  assert.deepEqual(parseCodes('43 00', true), []);
  assert.deepEqual(parseCodes('43 04 30 00 00 00 00', false), ['P0430']);
  assert.deepEqual(parseCodes('NO DATA', true), []);
  assert.deepEqual(parseCodes('00A\r0: 43 04 01 43 01 96\r1: 02 34 02 CD 03 57 0A', true), ['P0143', 'P0196', 'P0234', 'P02CD']);
  assert.equal(parseCodes('', true), null); assert.equal(parseCodes('CAN ERROR', true), null);
});
test('self-tests and how close they are to failing', () => {
  const [t] = parseTests('00A\r0: 46 22 A1 0B 08 E8\r1: 00 00 0B B8 55 55 55');
  assert.deepEqual([t.monitor, t.value, t.high, limitUsed([t])], [0x22, 2280, 3000, .76]);
  const sensor = parseTests('013 \r0: 46 06 9D 0B 00 2B \r1: 00 00 01 A4 06 9E 0B \r2: 00 3B 00 32 FF FF 55');
  assert.equal(sensor.length, 2); assert.equal(Math.round(limitUsed(sensor) * 100), 85);
  const leak = parseTests('01C \r0: 46 3C B4 06 07 19 \r1: 00 00 17 B0 3C B5 83 \r2: 00 00 00 00 00 00 3C \r3: B6 12 00 00 00 00 00 \r4: 00 55 55 55 55 55 55');
  assert.equal(leak.length, 3); assert.equal(Math.round(limitUsed(leak) * 100), 30);
  assert.deepEqual(parseTests('NO DATA'), []); assert.equal(limitUsed([]), null);
});
test('snapshot, pressure, software and unfinished tests', () => {
  assert.equal(decode('0C', '42 0C 00 13 74', true).text, '1,245 rpm'); assert.equal(decode('0C', '42 0C 00 13 74'), null);
  assert.equal(decode('32', '41 32 FF 61').text, '−40 Pa');
  assert.equal(parseSoftware('013 \r0: 49 04 01 33 37 38 \r1: 30 35 2D 52 4B 32 2D \r2: 41 39 36 30 00 00 55'), '37805-RK2-A960');
  assert.equal(decode('41', '41 41 00 07 E1 A5').text, '3 unfinished');
  assert.deepEqual(parseCodes('47 01 03 01', true, '47'), ['P0301']);
});
test('codes point at a part', () => {
  assert.equal(partFor('P0430'), 'cat2'); assert.equal(partFor('P0420'), 'cat1'); assert.equal(partFor('P0304'), 'engine');
  assert.equal(explain('P0304'), 'Cylinder 4 is misfiring'); assert.match(explain('P1234'), /P1234/);
});
test('codes split into parts with a meaning each', () => {
  const texts = c => anatomy(c).map(p => p.text), means = c => anatomy(c).map(p => p.means);
  assert.deepEqual(texts('P0430'), ['P', '0', '4', '30']);
  assert.deepEqual(means('P0430'), ['Engine and gearbox', 'Same on every car', 'Emissions controls', 'Catalyst 2 cleaned less than it should']);
  assert.equal(means('P0301')[3], 'Cylinder 1 is misfiring');
  assert.match(means('P0999')[3], /Look it up/);
  for (const [code, who] of [['P1234', 'Set by the car maker'], ['C1201', 'Set by the car maker'], ['U0100', 'Same on every car'], ['P2135', 'Same on every car'], ['P3400', 'Depends on the code']]) {
    assert.equal(texts(code).length, 3); assert.equal(means(code)[1], who);
  }
  assert.equal(twin('P0430'), 'P0420'); assert.equal(twin('P0171'), 'P0174'); assert.equal(twin('P0301'), null);
});
