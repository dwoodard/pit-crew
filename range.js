// How far the fuel left will go: fuel level x tank size x miles per gallon. Always an estimate.
import {FIELDS} from './trips.js';

const GRAMS = 14.7 * 2820;  // air burned with one gallon of gasoline: 14.7 to 1 by weight, 2,820 g in a gallon
export const LEARN = 20;  // recorded miles before the car's own average replaces the rated one
const ENOUGH = 300, AIR = FIELDS.indexOf('10') + 1, MPH = FIELDS.indexOf('0D') + 1;

// Tank in gallons and rated combined mpg, where they are known. The 3.7L TL is the all-wheel-drive one, rated 21 as an automatic
const RATED = [{name: '2013 Acura TL', engine: /^3\.7L/, tank: 18.5, mpg: 21}];
export function rated(vehicle){
  if (vehicle?.tank) return {tank: vehicle.tank, mpg: vehicle.mpg};
  const r = RATED.find(r => r.name === vehicle?.name && r.engine.test(vehicle.engine || ''));
  return r ? {tank: r.tank, mpg: r.mpg} : {};
}

// Miles and gallons over the newest recorded driving of one car, from speed and the air the engine took in
export function driven(trips, code){
  let miles = 0, gallons = 0;
  for (const t of code ? trips : []) {
    if (t.example || t.code !== code) continue;
    if (miles >= ENOUGH) break;
    for (let i = 1; i < t.samples.length; i++) {
      const s = t.samples[i], dt = s[0] - t.samples[i - 1][0];
      if (dt <= 0 || dt > 5 || typeof s[AIR] !== 'number' || typeof s[MPH] !== 'number') continue;  // a gap says nothing about fuel
      miles += s[MPH] * dt / 3600; gallons += s[AIR] * dt / GRAMS;
    }
  }
  return {miles, mpg: miles >= LEARN && gallons > 0 ? miles / gallons : null};
}

// Fuel moves around in the tank, so the level is the average of the last 90 seconds
export function level(points, now, latest){
  const recent = points.filter(p => p[0] >= now - 90000).map(p => p[1]);
  return recent.length ? recent.reduce((a, b) => a + b) / recent.length : latest;
}

// Near empty a gauge is least reliable, so there is no number to count on
export function left(percent, tank, mpg){
  if (percent === undefined || !tank || !mpg) return '';
  return percent < 10 ? 'Refuel soon' : `about ${Math.round(percent / 100 * tank * mpg / 10) * 10} mi left`;
}

// What the driver entered, for each car
const KEYS = {tank: [1, 60], mpg: [1, 150]}, key = code => 'range:' + (code || 'no-vin');
export function entered(store, code){ try { return JSON.parse(store.getItem(key(code))) || {}; } catch (e) { return {}; } }
export function enter(store, code, what, value){
  const [low, high] = KEYS[what];
  if (!(value >= low && value <= high)) return false;
  store.setItem(key(code), JSON.stringify({...entered(store, code), [what]: value}));
  return true;
}
