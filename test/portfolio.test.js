// The card on Mike's portfolio shows the main menu, and nobody notices when it goes stale. menu-late.jpg follows the menu (tools/menu-picture.cjs check), so when that changes, this fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('The portfolio picture shows the menu as it is now', () => {
  const at = (f) => new URL('../' + f, import.meta.url), { menu } = JSON.parse(readFileSync(at('tools/portfolio-picture.json'))), now = createHash('sha256').update(readFileSync(at('menu-late.jpg'))).digest('hex');
  assert.equal(menu, now, 'The menu looks different now. Run tools/portfolio-picture.cjs, look at the picture, and push it to quasarbright/portfolio');
});
