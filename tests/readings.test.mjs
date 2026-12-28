import test from 'node:test';
import assert from 'node:assert/strict';
import {AREA_OF, blank, labels, codesSheet, codesPage, codeLabels, storedCodes, urgency, headline, nowSheet, problems, options, alertSheet} from '../views.js';
import {readFileSync} from 'node:fs';
import {decode, parseCodes, parseTests, limitUsed, parseSoftware, explain, partFor, anatomy, useCodes, useDetails, findCodes} from '../readings.js';

test('decodes readings the car really sent', () => {
  for (const [id, reply, text] of [['0C', '41 0C 0A F8', '702 rpm'], ['05', '41 05 78', '176 °F'], ['0D', '41 0D 4A', '46 mph'], ['10', '41 10 08 96', '21.98 g/s'],
    ['06', '41 06 7E', '−1.6%'], ['04', 'SEARCHING...\r41 04 C4', '77%'], ['03', '41 03 02 02', 'Closed loop']]) assert.equal(decode(id, reply).text, text);
  for (const bad of ['NO DATA', '', '41 0C 0A', '41 0D 00']) assert.equal(decode('0C', bad), null);
});
test('trouble codes', () => {
  assert.deepEqual(parseCodes('43 01 04 30', true), ['P0430']);
  assert.deepEqual(parseCodes('43 00', true), []);
  assert.deepEqual(parseCodes('43 04 30 00 00 00 00', false), ['P0430']);
  assert.deepEqual(parseCodes('NO DATA', true), []);
  assert.deepEqual(parseCodes('00A\r0: 43 04 01 43 01 96\r1: 02 34 02 CD 03 57 0A', true), ['P0143', 'P0196', 'P0234', 'P02CD']);
  assert.equal(parseCodes('', true), null); assert.equal(parseCodes('CAN ERROR', true), null);
});
test('self-tests and how close they are to failing', () => {
  const [t] = parseTests('00A\r0: 46 22 A1 0B 08 E8\r1: 00 00 0B B8 55 55 55');
  assert.deepEqual([t.monitor, t.value, t.high, limitUsed([t])], [0x22, 2280, 3000, .76]);
  const sensor = parseTests('013 \r0: 46 06 9D 0B 00 2B \r1: 00 00 01 A4 06 9E 0B \r2: 00 3B 00 32 FF FF 55');
  assert.equal(sensor.length, 2); assert.equal(Math.round(limitUsed(sensor) * 100), 85);
  const leak = parseTests('01C \r0: 46 3C B4 06 07 19 \r1: 00 00 17 B0 3C B5 83 \r2: 00 00 00 00 00 00 3C \r3: B6 12 00 00 00 00 00 \r4: 00 55 55 55 55 55 55');
  assert.equal(leak.length, 3); assert.equal(Math.round(limitUsed(leak) * 100), 30);
  assert.deepEqual(parseTests('NO DATA'), []); assert.equal(limitUsed([]), null);
});
test('snapshot, pressure, software and unfinished tests', () => {
  assert.equal(decode('0C', '42 0C 00 13 74', true).text, '1,245 rpm'); assert.equal(decode('0C', '42 0C 00 13 74'), null);
  assert.equal(decode('32', '41 32 FF 61').text, '−40 Pa');
  assert.equal(parseSoftware('013 \r0: 49 04 01 33 37 38 \r1: 30 35 2D 52 4B 32 2D \r2: 41 39 36 30 00 00 55'), '37805-RK2-A960');
  assert.equal(decode('41', '41 41 00 07 E1 A5').text, '3 unfinished');
  assert.deepEqual(parseCodes('47 01 03 01', true, '47'), ['P0301']);
});
test('codes point at a part', () => {
  assert.equal(partFor('P0430'), 'cat2'); assert.equal(partFor('P0420'), 'cat1'); assert.equal(partFor('P0304'), 'engine');
  assert.equal(explain('P0304'), 'Cylinder 4 is misfiring'); assert.match(explain('P1234'), /P1234/);
});
test('codes nobody listed do not blame the engine', () => {
  assert.equal(partFor('P1234'), null); assert.equal(partFor('C1201'), null); assert.equal(partFor('P0700'), 'gearbox');
  assert.match(explain('P1234'), /car maker/);
});
test('codes split into parts with a meaning each', () => {
  const texts = c => anatomy(c).map(p => p.text), means = c => anatomy(c).map(p => p.means);
  assert.deepEqual(texts('P0430'), ['P', '0', '4', '30']);
  assert.deepEqual(means('P0430'), ['Engine and gearbox', 'Same on every car', 'Emissions controls', 'Catalyst 2 cleaned less than it should']);
  assert.equal(means('P0301')[3], 'Cylinder 1 is misfiring');
  assert.match(means('P0999')[3], /Look it up/);
  for (const [code, who] of [['P1234', 'Set by the car maker'], ['C1201', 'Set by the car maker'], ['U0100', 'Same on every car'], ['P2135', 'Same on every car'], ['P3400', 'Depends on the code']]) {
    assert.equal(texts(code).length, 3); assert.equal(means(code)[1], who);
  }
});

test('every problem opens into choices, causes and readings', () => {
  const s = {...blank(), codes: ['P0301', 'P0430', 'P1234'], volts: 12, values: {'0C': {value: 800, text: '800 rpm'}, '05': {value: 246, text: '246 °F'}, '2F': {value: 7, text: '7%'}}};
  const found = problems(s);
  assert.deepEqual(new Set(found.map(p => p.kind)), new Set(['hot', 'battery', 'misfire', 'fuel', 'code']));
  for (const p of found) for (const html of [options(s, p), alertSheet(s, p)]) {
    assert.match(html, /What can I do now/); assert.match(html, /What could it be/); assert.match(html, /What does the car report/);
    assert.doesNotMatch(html, /undefined|null|<details[^>]* open/);
  }
  assert.match(options(s, found.find(p => p.key === 'P0301')), /Ignition coil/);
});
// Last, because the list stays loaded
test('the full list gives every shared P-code a title and a known part', () => {
  const all = JSON.parse(readFileSync(new URL('../codes.json', import.meta.url)));
  useCodes(all);
  assert.ok(Object.values(all).reduce((n, codes) => n + Object.keys(codes).length, 0) > 7000);
  for (const part in all) assert.ok(part === 'none' || AREA_OF[part], part);
  for (const [code, part] of Object.entries({P0101: 'air', P0118: 'coolant', P0121: 'throttle', P2136: 'throttle', P2122: 'pedal', P0131: 'mix1', P0174: 'mix2', P0141: 'o2a', P0132: 'mix1', P0138: 'o2a', P0152: 'mix2', P012A: 'air', P008A: 'fuel', P0157: 'o2b', P0205: 'engine', P0340: 'engine', P0401: 'egr', P0411: 'exhaust', P0420: 'cat1', P0430: 'cat2', P0455: 'vapor', P0463: 'fuel', P0500: 'speed', P0562: 'battery', P0606: 'computer', P0650: 'light', P0741: 'gearbox', P2002: 'exhaust', P26D9: 'coolant', P2775: 'gearbox', P0A80: null, P0534: null}))
    assert.equal(partFor(code), part, code);
  assert.equal(explain('P0420'), 'Catalyst 1 cleaned less than it should'); assert.match(explain('P0741'), /Torque Converter/); assert.match(anatomy('P0741')[3].means, /Torque Converter/);
});
test('screens hold up with a code that is not drawn', () => {
  const s = {...blank(), codes: ['P1234', 'P0741']};
  assert.deepEqual(labels(s, 'now', null, false).map(l => [l.part, l.value]), [['gearbox', 'P0741']]);
  assert.match(codesSheet(s), /Not on the drawing/); assert.doesNotMatch(codesSheet(s), /undefined/);
  assert.match(headline(s)[1], /^2 parts/); assert.match(nowSheet(s, true), /P1234/);
});
test('any code can be looked up by number or by word', () => {
  assert.deepEqual(findCodes('P0420').codes, ['P0420']); assert.deepEqual(findCodes(' 0420 ').codes, ['P0420']); assert.deepEqual(findCodes('p042').codes[0], 'P0420');
  assert.ok(findCodes('misfire cylinder 3').codes.includes('P0303')); assert.ok(findCodes('gearbox', {gearbox: 'Gearbox'}).more > 500);
  assert.deepEqual(findCodes('x').codes, []); assert.deepEqual(findCodes('zzzz').codes, []);
  for (const name of new Set(Object.values(JSON.parse(readFileSync(new URL('../codes.json', import.meta.url)))).flatMap(p => Object.keys(p)).map(c => c.slice(0, 3)))) useDetails(JSON.parse(readFileSync(new URL(`../details/${name}.json`, import.meta.url))));
  const s = {...blank(), codes: ['P0741']};
  for (const html of [codesSheet(s), codesSheet(blank(), {find: true, query: 'P0741'})]) { assert.match(html, /What could cause it|Likely causes/); assert.match(html, /burnt fluid/); assert.doesNotMatch(html, /undefined|null|<details[^>]* open/); }
  assert.match(codesSheet(blank(), {find: true, query: 'P1234'}), /own meaning/); assert.match(codesSheet(blank(), {find: true, query: '<img src=x>'}), /&lt;img/);
  assert.match(options(s, problems(s)[0]), /burnt fluid/);
});
test('codes are grouped by how soon they matter, and never said to wait unless listed', () => {
  for (const [code, how] of Object.entries({P0301: 'soon', P0300: 'soon', P0217: 'soon', P0524: 'soon', P0562: 'soon', P0171: 'wait', P0430: 'wait', P0455: 'wait', P0128: 'wait', P0172: 'check', P0121: 'check', P0741: 'check', P0606: 'check', P1234: 'check', C1201: 'check', U0100: 'check', P2135: 'check'})) assert.equal(urgency(code), how, code);
  const s = {...blank(), codes: ['P0455', 'P0741', 'P0171', 'P0301'], values: {'01': {value: 1, text: 'On'}}};
  assert.deepEqual(storedCodes(s).map(p => p.key), ['P0301', 'P0741', 'P0455', 'P0171']);
  const html = codesSheet(s); assert.match(html, /light is on/); assert.match(html, /Fix soon/); assert.match(html, /Have it checked/); assert.match(html, /Can wait/); assert.match(html, /Check first: fuel cap missing/);
  assert.deepEqual(codeLabels(s).filter(l => l.bad).map(l => [l.label, l.value]), [['Cylinder 1', 'P0301']]);
  assert.deepEqual(codeLabels({...s, codes: ['P0301', 'P0302', 'P0303']}).map(l => l.value), ['P0301 +2']);
  assert.match(codesSheet({...s, codes: ['P0524']}), /switch the engine off/);
});
test('one stored code opens by itself, several show a list', () => {
  const one = {...blank(), codes: ['P0430']}, two = {...blank(), codes: ['P0430', 'P0301']};
  assert.equal(codesPage(blank()), 'find'); assert.equal(codesPage({...blank(), codes: []}), 'list'); assert.equal(codesPage(one), 'P0430'); assert.equal(codesPage(two), 'list');
  assert.equal(codesPage(two, {code: 'P0301'}), 'P0301'); assert.equal(codesPage(two, {code: 'P0420'}), 'list'); assert.equal(codesPage(one, {find: true}), 'find');
  assert.match(codesSheet({...one, pending: ['P0301']}), /P0301<\/b> seen once/);
  assert.match(codesSheet(two, {find: true, query: 'misfire'}), /Stored in your car/);
  assert.match(codesSheet({...two, connected: true}, {find: true, query: 'P0420'}), /Show on the car/);
  assert.doesNotMatch(codesSheet(one) + codesSheet(two) + codesSheet({...blank(), codes: []}), /undefined|null|NaN/);
});
