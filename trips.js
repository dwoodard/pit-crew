// Records each drive on this device. Nothing is sent anywhere, and the VIN is never saved.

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
