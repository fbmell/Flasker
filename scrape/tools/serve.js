// Lille lokal server for repoet på en ledig port + en browser – bruges af test_page.js og test_optimize.js.
// override: { 'prices.json': d => ændret data } ændrer en JSON-fil undervejs, uden at filen på disken røres.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
async function start() {
  const override = {};
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, path.normalize(decodeURIComponent(req.url.split('?')[0])));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    const o = override[path.basename(f)];
    if (o) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); return res.end(JSON.stringify(o(d) || d)); }
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  return { browser, override, url: `http://127.0.0.1:${server.address().port}/index.html`, close: async () => { await browser.close(); server.close(); } };
}
module.exports = { start };
