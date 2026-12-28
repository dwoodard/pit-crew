import test from 'node:test';
import assert from 'node:assert/strict';
import {Alerts} from '../mode.js';
import {History, pieces} from '../history.js';
import {Recorder, sampleAt, length, openLocal} from '../trips.js';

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
test('trips go to the local database, in pieces, and follow the user', async () => {
  const saved = [], people = [], kept = {}, remember = {getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }};
  const ask = async (path, options) => {
    const body = options && JSON.parse(options.body), ok = data => ({ok: true, json: async () => structuredClone(data)});
    if (path === '/__db') return ok({users: people, trips: [...new Map(saved.map(t => [t.id, {...t, user: people[0]?.id ?? null}])).values()]});
    if (path === '/__db/user') { if (!body.name) return {ok: false, text: async () => 'Give a name'}; people.push({id: 7, name: body.name}); return ok({id: 7, name: body.name}); }
    saved.push(body); return ok(null);
  };
  const trip = (id, n) => ({id, start: +id, end: 9, miles: 1, events: [], codes: [], samples: [...Array(n).keys()].map(i => [i, 1])});
  const db = await openLocal(remember, async () => [trip('5', 2)], ask);
  assert.deepEqual(saved.map(t => t.id), ['5']); assert.equal(kept.copied, '1');
  await db.save(trip('6', 3200)); assert.deepEqual(saved.slice(1).map(t => t.samples.length), [1500, 1500, 200]);
  await db.save(trip('6', 3201)); assert.equal(saved.at(-1).samples.length, 1);
  assert.equal((await db.all()).length, 2); assert.equal(db.people().guest, 2);
  await assert.rejects(db.add(''), /Give a name/);
  await db.add('Sam'); assert.equal(kept.user, '7'); assert.equal((await db.all()).length, 2);
  db.choose(null); assert.equal((await db.all()).length, 0);
  assert.equal(await openLocal(remember, undefined, async () => ({ok: false})), null);
});
