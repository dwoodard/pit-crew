// Records each drive on this device. Nothing leaves it, and the VIN is never saved.

export const FIELDS = ['0C', '0D', '04', '11', '10', '05', 'volts', '2F', '0B'];
const EVERY = 1000, END_AFTER = 120000, SAVE_EVERY = 15000;

export class Recorder {
  // save(trip) keeps it. last is the newest saved trip, continued if we come back within 2 minutes.
  constructor(save, last = null){ this.save = save; this.last = last; this.trip = null; this.ran = 0; this.sampled = 0; this.saved = 0; }

  // read(field) gives the current number or undefined. about: {code, name, kind, codes}
  tick(read, about, now){
    const on = read('0C') > 0;
    if (!this.trip) {
      if (!on) return;
      const l = this.last;
      if (l && now - l.end < END_AFTER && l.code === about.code) this.trip = l;
      else this.trip = {id: String(now), start: now, end: now, miles: 0, samples: [], events: [], codes: about.codes || [], code: about.code};
      this.last = null; this.ran = now; this.saved = now;
    }
    const t = this.trip;
    if (on) this.ran = now;
    else if (now - this.ran > END_AFTER) return this.close();
    if (!on || now - this.sampled < EVERY) return;
    const mph = read('0D') || 0, dt = Math.min(5, (now - (this.sampled || now)) / 1000);
    this.sampled = now;
    t.miles += mph * dt / 3600;
    t.samples.push([Math.round((now - t.start) / 1000), ...FIELDS.map(f => { const v = read(f); return v === undefined ? null : Math.round(v * 100) / 100; })]);
    t.end = now;
    for (const c of about.codes || []) if (!t.codes.includes(c)) { t.codes = [...t.codes, c]; t.events.push([Math.round((now - t.start) / 1000), c]); }
    if (about.name) t.name = about.name;
    if (about.kind) t.kind = about.kind;
    if (about.parts) t.parts = about.parts;
    if (about.tests) t.tests = about.tests;
    if (now - this.saved >= SAVE_EVERY) { this.saved = now; this.save(t); }
  }
  // Saves now. The trip stays ready to continue for 2 minutes.
  close(){ if (this.trip) { this.last = this.trip; this.save(this.trip); this.trip = null; } }
}

// The sample in effect at a time, as {field: number}
export function sampleAt(trip, seconds){
  let lo = 0, hi = trip.samples.length - 1;
  while (lo < hi) { const mid = lo + hi + 1 >> 1; if (trip.samples[mid][0] <= seconds) lo = mid; else hi = mid - 1; }
  const s = trip.samples[lo], out = {};
  if (s) FIELDS.forEach((f, i) => { if (s[i + 1] !== null && s[i + 1] !== undefined) out[f] = s[i + 1]; });
  return out;
}
export const length = trip => trip.samples.length ? trip.samples.at(-1)[0] : 0;

const KEEP = 50;
// Trips in IndexedDB, or only in memory where the browser does not allow it
export async function openTrips(){
  const memory = new Map();
  let db = null;
  try {
    db = await new Promise((ok, no) => {
      const r = indexedDB.open('pit-crew', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('trips', {keyPath: 'id'});
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    });
  } catch (e) { db = null; }
  const run = (mode, act) => new Promise((ok, no) => {
    const x = db.transaction('trips', mode), q = act(x.objectStore('trips'));
    x.oncomplete = () => ok(q && q.result); x.onerror = x.onabort = () => no(x.error);
  });
  const all = async () => (db ? await run('readonly', s => s.getAll()) : [...memory.values()]).sort((a, b) => b.start - a.start);
  const remove = async id => db ? run('readwrite', s => s.delete(id)) : memory.delete(id);
  return {
    kept: !!db, all, remove,
    async save(trip){
      if (!trip.samples.length) return;
      if (db) await run('readwrite', s => s.put(trip)); else memory.set(trip.id, structuredClone(trip));
      for (const old of (await all()).slice(KEEP)) await remove(old.id);
    },
  };
}

const CHUNK = 1500;
// Trips and users in pitcrew.db, kept by the local server (tools/serve.py). null when that server is not there.
// Without a user, trips belong to the guest. old: trips this browser kept before, copied over once.
export async function openLocal(remember, old = async () => [], ask = (path, options) => fetch(path, options)){
  const post = async (path, data) => {
    const r = await ask(path, {method: 'POST', body: JSON.stringify(data), keepalive: true});
    if (!r.ok) throw new Error(await r.text() || 'Could not save');
    return r.json();
  };
  let users = [], trips = new Map(), user = null;
  const sent = new Map();  // trip -> its last second in the database
  const load = async () => {
    const r = await ask('/__db');
    if (!r.ok) throw new Error('No database');
    const all = await r.json();
    users = all.users; trips = new Map(all.trips.map(t => [t.id, t]));
    for (const t of all.trips) sent.set(t.id, t.samples.at(-1)?.[0] ?? -1);
  };
  try { await load(); } catch (e) { return null; }
  const choose = id => { user = users.some(u => u.id === id) ? id : null; remember.setItem('user', String(user ?? '')); };
  choose(Number(remember.getItem('user')) || null);
  const save = async trip => {
    if (!trip.samples.length) return;
    const owner = trips.has(trip.id) ? trips.get(trip.id).user : user;
    trips.set(trip.id, {...trip, user: owner});
    // Only the new samples travel, in pieces the server accepts
    for (;;) {
      const from = sent.get(trip.id) ?? -1, fresh = trip.samples.filter(s => s[0] > from), some = fresh.slice(0, CHUNK);
      await post('/__db/trip', {...trip, user: owner, samples: some});
      if (some.length) sent.set(trip.id, some.at(-1)[0]);
      if (fresh.length <= CHUNK) return;
    }
  };
  if (!remember.getItem('copied')) {
    try { for (const t of await old()) if (!trips.has(t.id)) await save({...t, user: null}); remember.setItem('copied', '1'); } catch (e) {}  // tried again next time
  }
  return {
    kept: true, save,
    all: async () => [...trips.values()].filter(t => t.user === user).sort((a, b) => b.start - a.start),
    async remove(id){ await post('/__db/delete-trip', {id}); trips.delete(id); },
    people: () => ({users, user, guest: [...trips.values()].filter(t => t.user === null).length}),
    choose,
    async add(name){ const made = await post('/__db/user', {name}); await load(); choose(made.id); return made; },
  };
}
