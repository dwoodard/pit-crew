import test from 'node:test';
import assert from 'node:assert/strict';
import {ease, lit, peak, beats, glow, TOP, SPAN} from '../gauge.js';
import {SCENES, answer} from '../demo.js';
import {decode} from '../readings.js';
import {readSupported} from '../vehicle.js';

test('the dial moves towards a reading, never past it, at any frame rate', () => {
  let slow = 700, fast = 700;
  for (let i = 0; i < 6; i++) { const was = slow; slow = ease(slow, 3000, 32); assert.ok(slow > was && slow <= 3000); }
  for (let i = 0; i < 12; i++) fast = ease(fast, 3000, 16);
  assert.ok(Math.abs(slow - fast) < .001); assert.equal(ease(2999.99, 3000, 16), 3000);
});
test('the dial fills in order and stops at its end', () => {
  assert.equal(lit(0, 0), 0); assert.equal(lit(TOP / 2, 31), 1); assert.equal(lit(TOP / 2, 32), 0); assert.equal(lit(TOP * 2, 63), 1);
});
test('the peak forgets revs older than the trace', () => {
  assert.equal(peak([], 0), null);
  assert.equal(peak([[0, 6000], [5000, 3000], [9000, 900]], SPAN + 1000), 3000);
});
test('cylinders never flash faster than twice a second and rest when the engine is off', () => {
  assert.equal(beats(0), 0); assert.ok(beats(700) > 0); assert.equal(beats(20000), 2);
  assert.equal(glow(0, 0, 6), 1); assert.ok(glow(.5, 0, 6) < .01);
});
test('the demo revs, and a sleeping car answers only once it is started', async () => {
  const rpm = (scene, t) => decode('0C', answer(scene, '010C', t))?.value;
  const all = Array.from({length: 160}, (_, i) => rpm('rev', i / 10));
  assert.ok(Math.max(...all) > 5000); assert.ok(Math.min(...all) < 720);
  for (let i = 1; i < all.length; i++) assert.ok(all[i] - all[i - 1] < 1500, 'jump at ' + i / 10);
  assert.equal(rpm('wake', 3), undefined); assert.equal(answer('wake', 'ATRV', 3), '12.6V');
  assert.equal((await readSupported(async c => answer('wake', c, 3))).size, 0);
  assert.ok((await readSupported(async c => answer('wake', c, 13))).has(0x0C)); assert.ok(rpm('wake', 13) > 600);
  assert.ok(SCENES.wake);
});
