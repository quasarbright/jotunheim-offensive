// Opens the game and the Gallery in a real browser, starts a run, and fails on any error in the page. Run it before every release: the other tests never load the pages.
// PORT=8123 node tools/starts.cjs   (serve the repo's root on that port first)
const { chromium } = require('playwright'); (async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] }), errors = [], at = (path) => `http://localhost:${process.env.PORT || 8123}/${path}`;
  for (const [path, go] of [['index.html?dev&drag', () => { document.getElementById('play').click(); return new Promise((ok) => setTimeout(() => ok(document.body.dataset.screen), 1500)); }], ['gym.html', () => !!window.jotun || document.body.innerText.length > 200]]) {
    const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', (e) => errors.push(`${path}: ${e.message}`)); await p.goto(at(path));
    if (path.startsWith('index')) await p.waitForFunction(() => window.jotun, null, { timeout: 60000, polling: 200 }).catch(() => errors.push(`${path}: never started`)); else await p.waitForTimeout(5000);
    if (!errors.length) console.log(path, await p.evaluate(go)); await p.close();
  }
  // On a touch screen the clock has to run too: once it threw on every frame and nobody saw.
  const c = await b.newContext({ viewport: { width: 871, height: 553 }, isMobile: true, hasTouch: true }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(`touch: ${e.message}`)); await p.goto(at('index.html?dev')); await p.waitForFunction(() => window.jotun, null, { timeout: 60000, polling: 200 }).catch(() => {});
  await p.evaluate(() => document.getElementById('play').click()); await p.waitForFunction(() => jotun.game.time > 0.3, null, { timeout: 30000, polling: 300 }).then(() => console.log('touch runs'), () => errors.push('touch: the clock never moved'));
  await b.close(); if (errors.length) { console.log(errors.join('\n')); process.exit(1); } console.log('both pages start');
})();
