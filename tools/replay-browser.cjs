// Plays a copied clip in Chrome: node tools/replay-browser.cjs paste.txt [folder of the release it was copied from]
// Chrome's sine, cosine and power differ from Node's in the last digit, so tools/replay.mjs can end somewhere else after a few seconds. This one ends where the browser did.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [, , file, from = path.join(__dirname, '..')] = process.argv, root = path.resolve(from), KINDS = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((q, a) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') { a.setHeader('content-type', 'text/html'); const m = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<script type="importmap">[^]*?<\/script>/); return a.end(m ? m[0] : ''); } if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { a.statusCode = 404; return a.end(); } a.setHeader('content-type', KINDS[path.extname(f)] || 'application/octet-stream'); a.end(fs.readFileSync(f)); });
server.listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.error(String(e)));
  await p.goto(`http://localhost:${server.address().port}/`);
  const out = await p.evaluate(async (text) => {
    const { read } = await import('/src/squeeze.js'), { playOn, goOn } = await import('/src/film.js'), { buildCity } = await import('/src/city.js'), { stands } = await import('/src/record.js');
    const c = await read(text); if (!c) return ['No clip in that text.']; const g = playOn(buildCity(), c.clip, 0), log = [], from = g.time;
    goOn(g, c.keys, (events) => { for (const e of events) if (e.type !== 'step') log.push([(g.time - from).toFixed(2), e.type, e.part || e.side || e.kind || e.why || e.how || e.rank || '', e.giant && e.giant.id !== undefined ? `giant ${e.giant.id}` : '', 'at', g.player.pos.toArray().map((n) => n.toFixed(1)).join(', '), `${Math.round(g.player.speed)} m/s`].join(' ')); });
    const now = JSON.stringify(stands(g)), end = JSON.stringify(c.end); return [c.mended ? `Put right in ${c.mended} places.` : c.checked ? 'The text is whole.' : 'No check in this text: it may be broken without saying so.', ...log, JSON.stringify(c.about), `Ends at ${now}`, now === end ? 'The same end as in the browser.' : `The browser had ${end}`];
  }, fs.readFileSync(file, 'utf8'));
  console.log(out.join('\n')); await b.close(); server.close();
});
