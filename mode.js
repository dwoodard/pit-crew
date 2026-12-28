// Remembers which problems were already shown. A problem must last 2 s to count.
export class Alerts {
  known = new Set(); waiting = new Map();
  // Problems that were there when we connected are not news
  accept(keys){ for (const k of keys) this.known.add(k); }
  fresh(keys, now){
    for (const k of [...this.waiting.keys()]) if (!keys.includes(k)) this.waiting.delete(k);
    const out = [];
    for (const k of keys) {
      if (this.known.has(k)) continue;
      if (!this.waiting.has(k)) this.waiting.set(k, now);
      if (now - this.waiting.get(k) >= 2000) { this.known.add(k); this.waiting.delete(k); out.push(k); }
    }
    return out;
  }
}
