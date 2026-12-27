// The pictures that stand in for the main menu while the game loads, and the one that links show. They're the menu's own view, so they go stale when
// anything in it changes: a giant, the town, the light, her clothes. Serve the repo first (python3 -m http.server 8123), then
//   node tools/menu-picture.cjs take    takes all of them again
//   node tools/menu-picture.cjs check   fails if the menu no longer looks like them. Run it before every release.
// The flakes in the air are left out, because they fall somewhere else every time. PORT and HOURS=late or dusk change the port and which light it does. `wide` reaches 2.05 screen heights left of the scene's middle and 0.65 right, so
// it covers any window from square to very wide; `tall` is for phones held upright. style.css puts them where MenuScene.apply draws the same things.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), job = process.argv[2], port = process.env.PORT || 8123, HOURS = (process.env.HOURS || 'late dusk').split(' '), LIMIT = 6; // how far a patch of 16 by 16 may be off, of 255
const SIZES = { wide: { aspect: 2.7, high: 900, left: 2.05, tall: 0 }, tall: { aspect: 1.1, high: 1100, left: 0.55, tall: 1 } }, name = (hour, kind) => `menu-${hour}${kind === 'tall' ? '-tall' : ''}.jpg`;
(async () => {
  if (job !== 'take' && job !== 'check') { console.log('take or check?'); process.exit(2); }
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] }); let bad = 0;
  await Promise.all(HOURS.map(async (hour) => {
    const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); p.setDefaultTimeout(110000); p.on('pageerror', (e) => { console.log('ERR', e.message); bad++; });
    await p.goto(`http://localhost:${port}/index.html?dev&look=${hour}`); await p.waitForFunction(() => window.jotun && document.body.classList.contains('seen')); await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const shoot = (s, high) => p.evaluate(([s, high]) => {
      const v = jotun.view, c = v.camera, w = Math.round(s.aspect * high); jotun.step(0); v.renderer.setPixelRatio(1); v.renderer.setSize(w, high, false); c.aspect = s.aspect; c.fov = 75 + s.tall * 32; c.setViewOffset(s.aspect, 1, s.aspect / 2 - s.left, -0.235 * s.tall, s.aspect, 1); c.updateProjectionMatrix(); c.updateMatrixWorld(); if (v.look) v.look.bloom = true; v.renderer.shadowMap.needsUpdate = true; const flakes = v.scene.getObjectByName('snowfall'); flakes.visible = false; v.render(); flakes.visible = true; return v.renderer.domElement.toDataURL('image/png').split(',')[1];
    }, [s, high]);
    for (const [kind, s] of Object.entries(SIZES)) {
      const png = `/tmp/menu-${hour}-${kind}.png`, jpg = path.join(root, name(hour, kind)); fs.writeFileSync(png, Buffer.from(await shoot(s, s.high), 'base64'));
      if (job === 'take') { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-q:v', '4', jpg]); console.log(path.basename(jpg), Math.round(fs.statSync(jpg).size / 1024) + ' KB'); continue; }
      const read = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=iw/16:ih/16:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), A = read(png), B = read(jpg); let off = 0, n = 0;
      if (A.length !== B.length) { console.log(`${name(hour, kind)} has another size`); bad++; continue; }
      for (let i = 0; i < A.length; i += 3) { const d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; off = Math.max(off, d); if (d > LIMIT) n++; }
      console.log(`${name(hour, kind)} ${n ? `is out of date: ${n} patches differ, by up to ${off.toFixed(1)}. Take it again` : `matches, off by ${off.toFixed(1)} at most`}`); if (n) bad++;
    }
    if (job === 'take' && hour === 'late') { await p.addStyleTag({ content: '#menus .items, #menuBest, mike-footer, #menus .screen > :not(h1), #menus::before { display: none !important; }' }); await p.evaluate(() => { const v = jotun.view; v.resize(1200, 630, 1); jotun.step(0); v.renderer.shadowMap.needsUpdate = true; v.render(); }); await p.screenshot({ path: path.join(root, 'share.jpg'), type: 'jpeg', quality: 88 }); console.log('share.jpg'); }
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
