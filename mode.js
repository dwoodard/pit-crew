// Decides what the screen should be doing. No drawing and no clock of its own, so it can be tested.

const START = 3000, STOP = 10000, MOVING = 3;  // ms moving before the driving screen, ms stopped before leaving it, mph

// Driving screen on or off. Waits out traffic lights and one-off readings.
export function drivingNext(prev, mph, now){
  const moving = mph > MOVING;
  if (moving === prev.on) return {on: prev.on, since: null};
  const since = prev.since ?? now;
  return now - since >= (moving ? START : STOP) ? {on: moving, since: null} : {on: prev.on, since};
}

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
