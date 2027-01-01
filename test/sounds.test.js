// Every sound on the board is really in the game's sound code, so a change can't drop one without anybody noticing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('../src/sound.js', import.meta.url), 'utf8');
test('Every sound on the sound board is still there to be played', () => {
  const board = new Set([...code.matchAll(/\{ type: '(\w+)'/g)].map((m) => m[1])); assert.ok(board.size > 40); for (const t of board) assert.ok(code.includes(`case '${t}'`) || code.includes(`type === '${t}'`) || new RegExp(`\\[[^\\]]*'${t}'[^\\]]*\\]\\.includes\\(e\\.type`).test(code), `${t} has no sound`);
});
