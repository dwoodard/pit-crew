import test from 'node:test';
import assert from 'node:assert/strict';
import {decode, parseCodes, parseCatalystTest, explain, partFor} from '../readings.js';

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
test('catalyst self-test', () => {
  const t = parseCatalystTest('00A\r0: 46 22 A1 0B 08 E8\r1: 00 00 0B B8 55 55 55');
  assert.deepEqual([t.value, t.limit, t.share], [2280, 3000, 0.76]);
  assert.equal(parseCatalystTest('NO DATA'), null);
});
test('codes point at a part', () => {
  assert.equal(partFor('P0430'), 'cat2'); assert.equal(partFor('P0420'), 'cat1'); assert.equal(partFor('P0304'), 'engine');
  assert.equal(explain('P0304'), 'Cylinder 4 is misfiring'); assert.match(explain('P1234'), /P1234/);
});
