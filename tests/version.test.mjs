import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), page = read('index.html');
const map = JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;

test('every script and the style carry the version on show, so old and new files never mix', () => {
  const v = page.match(/<small>v(\d+)<\/small>/)[1], seen = new Set(), todo = ['./app.js'];
  while (todo.length) for (const [, f] of read(todo.pop()).matchAll(/^import .* from '(\.\/[^']+)'/gm)) if (!seen.has(f)) { seen.add(f); todo.push(f); }
  assert.deepEqual(Object.keys(map).sort(), [...seen].sort());
  for (const f in map) assert.equal(map[f], `${f}?v=${v}`);
  assert.ok(page.includes(`src="app.js?v=${v}"`)); assert.ok(page.includes(`href="style.css?v=${v}"`));
});
