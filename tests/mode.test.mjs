import test from 'node:test';
import assert from 'node:assert/strict';
import {drivingNext, Alerts} from '../mode.js';
import {History, pieces} from '../history.js';
import {Recorder, sampleAt, length} from '../trips.js';

const drive = (speeds, step = 1000) => { let m = {on: false, since: null}; return speeds.map((v, i) => (m = drivingNext(m, v, i * step)).on); };
test('driving starts after 3 s and survives a short stop', () => {
  assert.deepEqual(drive([0, 10, 10, 10, 10]), [false, false, false, false, true]);
  assert.equal(drive([0, 10, 0, 10, 0, 10]).some(Boolean), false);
  const light = [...Array(6).fill(30), ...Array(9).fill(0), ...Array(3).fill(30)];
  assert.ok(drive(light).slice(4).every(Boolean));
  assert.equal(drive([...Array(6).fill(30), ...Array(12).fill(0)]).at(-1), false);
  assert.equal(drive([undefined, undefined, undefined, undefined, undefined]).at(-1), false);
});
test('a problem is announced once, and only if it lasts', () => {
  const a = new Alerts(); a.accept(['P0430']);
  assert.deepEqual(a.fresh(['P0430', 'P0301'], 0), []); assert.deepEqual(a.fresh(['P0430', 'P0301'], 2000), ['P0301']);
  assert.deepEqual(a.fresh(['P0430', 'P0301'], 9000), []);
  a.fresh(['battery'], 10000); a.fresh([], 11000); assert.deepEqual(a.fresh(['battery'], 12500), []);
});
test('history keeps a limited time and shows gaps', () => {
  const h = new History(10000); for (let t = 0; t <= 60000; t += 1000) h.add('0C', t, t);
  assert.ok(h.get('0C').length <= 13); assert.equal(h.get('0C').at(-1)[0], 60000); assert.deepEqual(h.get('x'), []);
  assert.equal(pieces([[0, 1], [1000, 1], [20000, 1]]).length, 2);
});
test('a trip records, survives a short break, and ends', () => {
  const saved = new Map(), save = t => saved.set(t.id, structuredClone(t));
  const now = {'0C': 700, '0D': 60, volts: 13.6}, about = {code: 'X', codes: ['P0430']}, r = new Recorder(save);
  r.tick(() => undefined, about, 0); assert.equal(r.trip, null);
  for (let s = 1; s <= 61; s++) r.tick(f => now[f], about, s * 1000);
  assert.equal(r.trip.samples.length, 61); assert.ok(Math.abs(r.trip.miles - 1) < .01); assert.ok(saved.size === 1);
  r.tick(f => now[f], {code: 'X', codes: ['P0430', 'P0301']}, 62000); assert.deepEqual(r.trip.events, [[61, 'P0301']]);
  assert.deepEqual(r.trip.codes, ['P0430', 'P0301']);
  r.close(); const back = new Recorder(save, [...saved.values()][0]);
  back.tick(f => now[f], about, 100000); assert.equal(saved.size, 1); assert.equal(back.trip.start, 1000);
  back.close(); const later = new Recorder(save, back.last); later.tick(f => now[f], about, 400000); assert.equal(later.trip.start, 400000);
  assert.equal(sampleAt(back.last, 10)['0C'], 700); assert.equal(sampleAt(back.last, 10)['05'], undefined); assert.equal(length(back.last), 99);
});
