// A class that has the same method twice quietly loses the first one. That once kept the game from opening.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('No class has two methods of the same name', () => {
  const root = new URL('../src/', import.meta.url), twice = [];
  for (const f of readdirSync(root, { recursive: true }).filter((n) => n.endsWith('.js'))) for (const body of readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8').split(/^(?:export )?class /m).slice(1)) {
    const seen = new Set(); for (const line of body.split(/^\}/m)[0].split('\n')) { const m = /^  (?:(static) )?(?:(get|set) )?(\w+)\([^)]*?.*\) \{/.exec(line); if (!m) continue; const k = `${m[1] || ''} ${m[2] || ''} ${m[3]}`; if (seen.has(k)) twice.push(`${f}: ${body.split(/\s/)[0]}${k}`); seen.add(k); }
  }
  assert.deepEqual(twice, []);
});
