import test from 'node:test';
import assert from 'node:assert/strict';
import {partLink, useTag} from '../shop.js';
import {alertSheet, areaSheet, blank, codesSheet, options, problems} from '../views.js';

const car = (codes, mph = 0) => Object.assign(blank(), {codes, vehicle: {name: '2016 Ford F-150'}, values: {'0D': {value: mph, text: mph + ' mph'}}});
const links = html => [...html.matchAll(/href="([^"]+)"/g)].map(m => new URL(m[1].replaceAll('&amp;', '&')));

test('a link searches for the car and part with the tag', () => {
  useTag('test-20');
  const u = new URL(partLink({name: '2016 Ford F-150'}, 'ignition coil'));
  assert.equal(u.origin + u.pathname, 'https://www.amazon.com/s');
  assert.equal(u.searchParams.get('k'), '2016 Ford F-150 ignition coil'); assert.equal(u.searchParams.get('tag'), 'test-20');
  assert.equal(new URL(partLink({name: '2016 Ford F-150', engine: '2.7L V6'}, 'ignition coil')).searchParams.get('k'), '2016 Ford F-150 2.7L V6 ignition coil');
  assert.equal(new URL(partLink({name: 'Demo: V6 car', search: '2013 Acura TL 3.7L V6'}, 'thermostat')).searchParams.get('k'), '2013 Acura TL 3.7L V6 thermostat');
  assert.equal(new URL(partLink({name: 'Demo: V6 car'}, 'thermostat')).searchParams.get('k'), 'thermostat');
  assert.equal(new URL(partLink(null, 'thermostat')).searchParams.get('k'), 'thermostat');
});
test('without a valid tag there are no links and no disclosure', () => {
  for (const bad of ['', undefined, 'nonsense', '"><script>-20']) {
    useTag(bad);
    const html = areaSheet(car(['P0301']), 'engine');
    assert.match(html, /Spark plug/); assert.doesNotMatch(html, /Amazon/);
  }
});
test('links follow the checks, with the disclosure', () => {
  useTag('test-20');
  const parts = (code, area) => links(areaSheet(car([code]), area)).map(u => u.searchParams.get('k').replace('2016 Ford F-150 ', ''));
  assert.deepEqual(parts('P0301', 'engine'), ['spark plugs', 'ignition coil', 'fuel injector']);
  assert.deepEqual(parts('P0430', 'exhaust'), ['downstream oxygen sensor', 'catalytic converter']);
  assert.deepEqual(parts('P0133', 'exhaust'), ['upstream oxygen sensor']);
  assert.deepEqual(parts('P0141', 'exhaust'), ['downstream oxygen sensor']);
  assert.deepEqual(parts('P0128', 'engine'), ['thermostat']);
  assert.deepEqual(parts('P0562', 'engine'), ['alternator', 'car battery']);
  assert.match(areaSheet(car(['P0301']), 'engine'), /Searches for a 2016 Ford F-150\./);
  assert.match(areaSheet({...car(['P0301']), vehicle: null}, 'engine'), /model is not known/);
  assert.match(areaSheet(car(['P0301']), 'engine'), /As an Amazon Associate I earn from qualifying purchases\./);
  // The page of a single code has the same links
  const page = code => links(codesSheet(car([code]))).filter(u => u.host === 'www.amazon.com').map(u => u.searchParams.get('k').replace('2016 Ford F-150 ', ''));
  assert.deepEqual(page('P0301'), ['spark plugs', 'ignition coil', 'fuel injector']); assert.deepEqual(page('P0128'), ['thermostat']); assert.deepEqual(page('P0101'), []);
  const other = areaSheet(car(['P0101']), 'engine');
  assert.match(other, /P0101/); assert.doesNotMatch(other, /Amazon/);
});
test('no links while moving or on an alert', () => {
  useTag('test-20');
  assert.doesNotMatch(areaSheet(car(['P0430'], 30), 'exhaust'), /Amazon/);
  const s = car(['P0430']);
  assert.doesNotMatch(alertSheet(s, problems(s)[0]) + options(s, problems(s)[0]), /Amazon/);
  assert.doesNotMatch(codesSheet(car(['P0301'], 30)), /Amazon/);
});
