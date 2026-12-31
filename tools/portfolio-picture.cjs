// The picture on Mike's portfolio card: the main menu's scene with nothing on it, no logo and no buttons. Mike: "you could just have the picture itself". It's square, and a 4:3 slot cuts its top and bottom off, so she and the giant stay in the middle of its height.
//   node tools/portfolio-picture.cjs <where to write the png>
// It shoots the live game, or this checkout with PORT set (python3 -m http.server 8123, PORT=8123). Look at the picture, then put it in quasarbright/portfolio as screenshots/jotunheim-offensive.png and push that.
// It also writes down which menu it shows (portfolio-picture.json). When the menu looks different, test/portfolio.test.js fails until this has run again.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { createHash } = require('crypto');
// `span`: how much of the scene it shows, in heights of the menu's own view at 4:3. `right`: how far it looks to the right of that, so the two of them are in the middle now that there are no words on the left.
const root = path.join(__dirname, '..'), out = process.argv[2], SPAN = 1.3, RIGHT = 0.1, SIZE = 1250, url = process.env.PORT ? `http://localhost:${process.env.PORT}/index.html` : 'https://quasarbright.github.io/jotunheim-offensive/';
const swap = async (page, file, change) => page.route(`**/${file}*`, async (r) => { const was = await (await r.fetch()).text(), now = change(was); if (now === was) { console.log(`${file} has changed, so fix how this script patches it`); process.exit(1); } r.fulfill({ body: now, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }); });
(async () => {
  if (!out) { console.log('where to?'); process.exit(2); }
  const b = await chromium.launch({ args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 4 / 3 });
  p.on('console', (m) => { if (/light/i.test(m.text()) && m.type() !== 'log') { console.log('the light did not load:', m.text()); process.exitCode = 1; } });
  await p.addInitScript(() => localStorage.setItem('jotunheim.noGpuSeen', '1'));
  await swap(p, 'src/menu-scene.js', (t) => { const u = t.replace('a = c.aspect; c.position', 'a = c.aspect = 4 / 3; c.position'), v = u.replace(/c\.setViewOffset\(a, 1, slide \/ 2.*?\); c\.updateMatrixWorld/, `const k = ${SPAN}; c.setViewOffset(a, 1, slide / 2 - (k - a) / 2 + ${RIGHT}, -(k - 1) / 2, k, k); c.updateMatrixWorld`); return u === t || v === u ? t : v; });
  await p.goto(url + '?look=late', { timeout: 90000 }); /* the hour is picked at random otherwise, and share.jpg uses this one */ await p.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 60000, polling: 200 }); await p.waitForTimeout(4000);
  await p.addStyleTag({ content: 'body>*:not(#view){visibility:hidden!important}body>* *{visibility:hidden!important}' }); await p.waitForTimeout(800);
  const shot = await p.screenshot({ timeout: 60000 }); await b.close(); if (process.exitCode) return;
  fs.writeFileSync(out, shot); fs.writeFileSync(path.join(__dirname, 'portfolio-picture.json'), JSON.stringify({ menu: createHash('sha256').update(fs.readFileSync(path.join(root, 'menu-late.jpg'))).digest('hex'), taken: new Date().toISOString().slice(0, 10) }) + '\n'); console.log(out);
})();
