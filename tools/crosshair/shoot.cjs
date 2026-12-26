// Shoots the aiming marks on frozen moments of the running game. Serve the repo on 8123 first (PORT changes it).
//   node tools/crosshair/shoot.cjs /tmp/out 1440x900 [late|dusk] [states] [scale] [touch]
const { chromium } = require('playwright'), fs = require('fs');
const [, , out, size = '1440x900', look = 'late', states = '', scale = '1', touch] = process.argv, [W, H] = size.split('x').map(Number);
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +scale, ...(touch ? { isMobile: true, hasTouch: true } : {}) }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.addInitScript(() => { for (const [k, v] of [['hint', 9], ['kills', 9], ['killed', 1], ['slams', 3], ['focused', 1], ['burst', 1], ['jumped', 1], ['noGpuSeen', 1]]) localStorage.setItem('jotunheim.' + k, v); const real = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.frozen ? 1 : real(f)); const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return g.call(this, t, { ...o, preserveDrawingBuffer: true }); }; });
  await p.goto(`http://localhost:${process.env.PORT || 8123}/index.html?drag&dev&light=sim&look=${look}`); await p.waitForFunction(() => window.jotun && document.body.dataset.screen === 'menu', null, { timeout: 90000 }); await p.evaluate(() => jotun.view.look?.ready);
  await p.evaluate(() => { document.getElementById('play').click(); }); await p.waitForFunction(() => document.body.dataset.screen === 'play'); await p.evaluate(() => { window.frozen = true; }); await p.waitForTimeout(300);
  if (process.env.CSS) await p.addStyleTag({ content: process.env.CSS });
  const all = await p.evaluate(async () => { Object.assign(window, await import('/tools/crosshair/stage.js')); return Object.keys(STATES); });
  for (const s of states ? states.split(',') : all) { console.log(s, JSON.stringify(await p.evaluate((s) => stage(s), s))); await p.waitForTimeout(s === 'farpress' ? 90 : 850); if (s !== 'farpress') await p.screenshot(); await p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* endless */ } })); await p.screenshot({ path: `${out}/${look}-${s}.png`, timeout: 120000 }); }
  await b.close();
})();
