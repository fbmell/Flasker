// Headless test af siden: læg en kurv ind via #k=, tjek konsolfejl og udskriv kurv, bedste løsning og tilbud.
// Start først en lokal server i repoets rod:  python3 -m http.server 8765 --bind 127.0.0.1 &
// Brug: NODE_PATH=$(npm root -g) node scrape/tools/test_page.js ['jw-red*2,bacardi,@gin'] [skærmbillede.png]
// (Playwright og Chromium er forinstalleret i cloud-sandkassen; installér dem ikke igen.)
const { chromium } = require('playwright');
(async () => {
  const basket = process.argv[2] || 'jw-red*2,bacardi,lagavulin-16,carpano-antica,angostura-aromatic,@gin';
  const shot = process.argv[3];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto('http://127.0.0.1:8765/index.html#k=' + basket, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const t = async sel => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  console.log(JSON.stringify({ basket, updated: await t('#updated'), basket_text: (await t('#basket')).slice(0, 700),
    best: (await t('#best')).slice(0, 900), deals: (await t('#dealList')).slice(0, 400), errors }, null, 1));
  if (shot) await page.screenshot({ path: shot });
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
