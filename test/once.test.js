// A class that has two functions of one name silently keeps only the last. 2027-01-01: a second `hush` in Sound replaced the one the menu calls, and the game didn't load, while every other test passed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('No class has two functions of the same name', () => {
  const src = new URL('../src/', import.meta.url), twice = []; let seen = 0;
  for (const f of readdirSync(src, { recursive: true }).filter((n) => n.endsWith('.js'))) {
    let names = null; for (const line of readFileSync(new URL(f, src), 'utf8').split('\n')) {
      if (/^(export )?(default )?class /.test(line)) { names = new Set(); continue; } if (/^}/.test(line)) names = null; if (!names) continue;
      const m = /^  ((?:static |async |get |set )*)([\w$]+)\(.*\{/.exec(line); if (!m || ['if', 'for', 'while', 'switch'].includes(m[2])) continue; const name = m[1].replace('async ', '') + m[2]; seen++; if (names.has(name)) twice.push(`${f}: ${name}`); names.add(name);
    }
  }
  assert.ok(seen > 300, `${seen}`); assert.deepEqual(twice, []);
});
