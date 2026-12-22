// Headless test af siden: læg en kurv ind via #k=, tjek konsolfejl og udskriv kurv, bedste løsning og tilbud.
// Scriptet starter selv en lokal server for dette repo på en ledig port, så en anden side (fx Vinish) på en fast port ikke testes ved en fejl.
// Brug: node scrape/tools/test_page.js ['jw-red*2,bacardi,@gin'] [skærmbillede.png]      (kræver npm install)
//   FL_DATE=2027-01-15 …   lad som om det er en anden dag (fx for at se advarslen om gamle priser)
const { start } = require('./serve.js');
(async () => {
  const basket = process.argv[2] || 'jw-red*2,bacardi,lagavulin-16,carpano-antica,angostura-aromatic,@gin';
  const shot = process.argv[3];
  const { browser, url, close } = await start();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  if (process.env.FL_DATE) await page.clock.setFixedTime(new Date(process.env.FL_DATE + 'T12:00:00'));
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`${url}#k=${basket}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  if (!/^Flasker/.test(await page.title())) errors.push('forkert side: ' + await page.title());
  const t = async sel => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  console.log(JSON.stringify({ basket, updated: await t('#updated'), basket_text: (await t('#basket')).slice(0, 700),
    best: (await t('#best')).slice(0, 900), deals: (await t('#dealList')).slice(0, 400), errors }, null, 1));
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  await close();
  process.exit(errors.length ? 1 : 0);
})();
