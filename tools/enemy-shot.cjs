// Films the enemies that are only a look so far (the Starer and the witch) in the real town: tools/enemy-stage.js says where they stand and what they do.
//   python3 -m http.server 8123, then   node tools/enemy-shot.cjs <shots.json or a list of names> <folder> [width] [height]
// A still is named `name@second`. A clip is `name:from-to`, 60 frames a second, and its pictures go in <folder>/name.
const { chromium } = require('playwright'), fs = require('fs'); (async () => {
  const [list, out, W = 1280, H = 720] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: +(process.env.SCALE || 1) }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); else if (/^(parried|hit) at/.test(m.text())) console.log(m.text()); });
  await p.addInitScript(() => { const real = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.jotun ? 1 : real(f)); const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return g.call(this, t, { ...o, preserveDrawingBuffer: true }); }; });
  await p.goto(`http://localhost:${process.env.PORT || 8123}/index.html?drag&dev&look=${process.env.LOOK || 'late'}`); await p.waitForFunction(() => window.jotun, null, { timeout: 90000, polling: 200 }); await p.evaluate(() => jotun.view.look?.ready); await p.evaluate(() => document.getElementById('play').click()); await p.waitForTimeout(500);
  await p.evaluate(async () => { window.stage = await import('/tools/enemy-stage.js'); }); const grab = (file) => p.evaluate(() => { jotun.view.render(); return jotun.view.renderer.domElement.toDataURL('image/jpeg', 0.93); }).then((u) => fs.writeFileSync(file, Buffer.from(u.split(',')[1], 'base64')));
  for (const shot of list.split(',')) { const t0 = Date.now(), still = shot.match(/^(.*)@(.*)$/), clip = shot.match(/^(.*):(.*)-(.*)$/), name = (still || clip)[1], from = +(still || clip)[2];
    await p.evaluate(([n, t]) => stage.open(n, t), [name, from]); if (still) await grab(`${out}/${name}-${from}.jpg`); else { fs.mkdirSync(`${out}/${name}`, { recursive: true }); const n = Math.round((+clip[3] - from) * 60); for (let i = 0; i < n; i++) { await grab(`${out}/${name}/${String(i).padStart(4, '0')}.jpg`); await p.evaluate(() => stage.step(1 / 60)); } }
    console.log(shot, (Date.now() - t0) / 1000); }
  await b.close();
})();
