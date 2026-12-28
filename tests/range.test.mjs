import test from 'node:test';
import assert from 'node:assert/strict';
import {rated, driven, level, left, entered, enter} from '../range.js';
import {FIELDS} from '../trips.js';

const sample = (t, mph, air) => [t, ...FIELDS.map(f => ({'0D': mph, '10': air})[f] ?? null)];
const drive = (minutes, mph, air, more = {}) => ({code: 'A', samples: Array.from({length: minutes * 60 + 1}, (_, t) => sample(t, mph, air)), ...more});

test('distance left, rounded to 10 miles, with no number near empty', () => {
  assert.equal(left(49, 18.5, 21), 'about 190 mi left'); assert.equal(left(9.9, 18.5, 21), 'Refuel soon');
  assert.equal(left(49, undefined, 21), ''); assert.equal(left(undefined, 18.5, 21), '');
});
test('knows the TL with the 3.7L engine only', () => {
  assert.deepEqual(rated({name: '2013 Acura TL', engine: '3.7L V6'}), {tank: 18.5, mpg: 21});
  assert.deepEqual(rated({name: '2013 Acura TL', engine: '3.5L V6'}), {}); assert.deepEqual(rated(null), {});
});
test('learns miles per gallon from 20 miles of this car, idling included', () => {
  // 60 mph on 20 g/s is 60 x 14.7 x 2820 / (20 x 3600) = 34.5 mpg
  assert.ok(Math.abs(driven([drive(30, 60, 20)], 'A').mpg - 34.5) < .1);
  assert.equal(driven([drive(15, 60, 20)], 'A').mpg, null);
  assert.ok(driven([drive(30, 60, 20), drive(30, 0, 3.3)], 'A').mpg < 34);
  for (const t of [drive(30, 60, 20, {code: 'B'}), drive(30, 60, 20, {example: true}), drive(30, 60, null)]) assert.equal(driven([t], 'A').mpg, null);
  assert.equal(driven([drive(30, 60, 20, {code: null})], null).mpg, null);
});
test('a gap in the recording is not counted', () => {
  assert.equal(driven([{code: 'A', samples: [sample(0, 60, 20), sample(4000, 60, 20)]}], 'A').miles, 0);
});
test('the level is steadied over 90 seconds', () => {
  assert.equal(level([[0, 90], [50000, 48], [100000, 50]], 100000, 50), 49); assert.equal(level([], 0, 40), 40);
});
test('keeps what the driver entered for each car and refuses nonsense', () => {
  const m = new Map(), store = {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v)};
  assert.ok(enter(store, 'A', 'tank', 20)); assert.ok(enter(store, 'A', 'mpg', 25));
  for (const bad of [0, NaN, 500]) assert.equal(enter(store, 'A', 'tank', bad), false);
  assert.deepEqual(entered(store, 'A'), {tank: 20, mpg: 25}); assert.deepEqual(entered(store, 'B'), {});
});
