#!/usr/bin/env node
// Flasker – kør butikkernes scrapere lokalt (Claude Code / egen computer) og skriv resultatet direkte til data/raw/<butik>.txt.
// Samme scrapere som i browserpanelet (scrape/dist/<scraper>.js), men data går aldrig gennem en chat: Playwright åbner butikken i et
// SYNLIGT Chrome-vindue med en fast Flasker-profil (cookievalg huskes), kører scraperen i siden og læser window.__flRes direkte.
// Opskriften er den samme som Vinish' tools/scrape_local.mjs.
//
//   node tools/scrape_local.mjs                    alle butikker undtagen Topdrinks (langsomste først, højst 7 ad gangen)
//   node tools/scrape_local.mjs bevco rombo        kun de nævnte
//   FL_ONLY=mr-black,leblon node tools/scrape_local.mjs …   kun de nævnte produkter; linjerne flettes ind i den eksisterende fil
//                       (findes en vare ikke, beholdes den gamle linje med sin gamle dato, og det står i resultatet)
//   FL_PAR=3 …          færre samtidige faner
//   FL_FORCE=1 …        overskriv også, selvom en butik pludselig giver langt færre linjer end sidst
//   FL_PROFILE=chrome-profile-2 …   egen Chrome-profil, så en butik kan køres igen, mens en anden kørsel er i gang
//   FL_WAIT_MIN=5 …     så længe ventes der på, at du selv løser en robot-udfordring i vinduet (ellers 2 min)
//   FL_HEADLESS=1, FL_URL_<butik>=<adresse>   kun til test af selve kørslen
//
// Bagefter:  python scrape/tools/compare.py  →  node scrape/assemble.js  (+ tests, se CLAUDE.md).
//
// Siden kører med bypassCSP, så Nemlig og Uhrskov (der blokerer eksterne scripts) ikke længere kræver indsætning i bidder.
// Det ændrer intet ved butikkernes beskyttelse mod robotter: møder en butik en Cloudflare-udfordring e.l., springes den over
// (eller løs den selv i vinduet inden for 2 minutter) – vi omgår den aldrig. Ingen API-nøgler udtrækkes; scraperne bruger kun
// butikkernes egne offentlige søgninger og JSON-endpoints (se SCRAPING.md).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright mangler: kør  npm install  i repoets rod (og evt.  npx playwright install chromium).'); process.exit(1); }

// [butik (= data/raw/<butik>.txt og id i shops.json), scraper-bundt i scrape/dist, startside]. Rækkefølge: langsomste først.
const SHOPS = [
  ['whiskydk', 'whiskydk', 'https://www.whisky.dk/shop/frontpage.html'],        // ~60 min (pauser, ellers svarer den tomt)
  ['foetex', 'foetex', 'https://www.foetex.dk/search/?q=whisky'],               // 15–90 min; SKAL starte på en søgeside
  ['bilkatogo', 'bilkatogo', 'https://www.bilkatogo.dk/s/?query=whisky'],       // ~25 min
  ['nemlig', 'nemlig', 'https://www.nemlig.com'],
  ['uhrskov', 'magentohtml', 'https://www.uhrskov-vine.dk'],
  ['forcemajeure', 'woocommerce', 'https://www.forcemajeureaarhus.dk'],
  ['romdeluxe', 'magentohtml', 'https://romdeluxe.dk'],
  ['barlife', 'magento', 'https://www.barlife.dk'],
  ['topdrinks', 'magento', 'https://www.topdrinks.dk'],
  ['juuls', 'juuls', 'https://www.juuls.dk'],
  ['philipson', 'philipson', 'https://philipsonwine.com'],
  ['hjhansen', 'hjhansen', 'https://www.hjhansen-vin.dk'],
  ['vildmedvin', 'vildmedvin', 'https://www.vildmedvin.dk'],
  ['whiskyeksperten', 'whiskyeksperten', 'https://www.whiskyeksperten.dk'],
  ['spitus', 'woocommerce', 'https://spitus.dk'],
  ['bevco', 'shopify', 'https://www.bevco.dk'],
  ['bottlehero', 'shopify', 'https://bottlehero.dk'],
  ['rombo', 'shopify', 'https://rombo.dk'],
  ['whiskystack', 'shopify', 'https://whiskystack.com'],
];
const want = process.argv.slice(2);
for (const w of want) if (!SHOPS.some(([s]) => s === w)) console.warn('ukendt butik:', w, '– kendte:', SHOPS.map(s => s[0]).join(' '));
// Topdrinks' robot-kontrol går i ring i dette vindue; butikken hentes i Claude-appens indbyggede browser (se ARBEJDSGANG.md) og køres kun her, hvis den nævnes.
const PANE = ['topdrinks'];
const todo = SHOPS.filter(([s]) => want.length ? want.includes(s) : !PANE.includes(s));
const ONLY = (process.env.FL_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const PAR = +(process.env.FL_PAR || 7), MAX_MIN = +(process.env.FL_MAX_MIN || 150), WAIT_MIN = +(process.env.FL_WAIT_MIN || 2);
const RAW = path.join(ROOT, 'data/raw');
const raw = require('../scrape/tools/raw.js'), { idOf } = raw; // fil-format med hentedato: se raw.js
const KEEP_DAYS = 21; // så længe beholdes en gammel linje højst, når varen mangler efter fejlede søgninger
const profile = path.join(ROOT, 'tools/cache', path.basename(process.env.FL_PROFILE || 'chrome-profile')); fs.mkdirSync(profile, { recursive: true });

const opts = { headless: !!process.env.FL_HEADLESS, bypassCSP: true, viewport: { width: 1280, height: 860 }, locale: 'da-DK' };
let ctx; try { ctx = await chromium.launchPersistentContext(profile, Object.assign({ channel: process.env.FL_CHANNEL || 'chrome' }, opts)); }
catch (e) { console.warn('Chrome blev ikke fundet – bruger Playwrights Chromium (npx playwright install chromium).'); ctx = await chromium.launchPersistentContext(profile, opts); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now(); const results = [];

// Shopify-butikker viser ikke udsolgte varer i søgningen. Mangler en vare, der var med sidst, slås den op på /products/<handle>.js:
// findes den stadig, beholdes linjen med dagens pris og lagerstatus (typisk udsolgt); er den væk (404), droppes den.
// Kan den ikke slås op (for mange forespørgsler, netværksfejl), beholdes den gamle linje med sin gamle dato.
async function keepShopifyMissing(page, oldLines, newLines) {
  const have = new Set(newLines.map(idOf)); const kept = [], gone = [], unsure = [];
  for (const l of oldLines) {
    const c = l.split('|'); if (have.has(c[0])) continue;
    if (ONLY.length && !ONLY.includes(c[0])) continue;
    const h = (c[5].match(/\/products\/([^/?#]+)/) || [])[1]; if (!h) { gone.push(c[0]); continue; }
    const j = await page.evaluate(async h => { const r = await flaskerFetch('/products/' + h + '.js'); return r.ok ? r.json() : { status: r.status }; }, h).catch(e => ({ status: 'fejl' }));
    if (j.status === 404 || j.status === 410) { gone.push(c[0]); continue; }
    if (!j.variants || !j.variants.length) { unsure.push(l); have.add(c[0]); continue; }
    const v = j.variants.find(v => !/kasse/i.test(v.title || '')) || j.variants[0];
    c[1] = String(v.price / 100); c[3] = j.variants.some(x => x.available && !/kasse/i.test(x.title || '')) ? '1' : '0'; c[7] = '';
    kept.push(c.join('|')); have.add(c[0]);
    await sleep(300);
  }
  return { kept, gone, unsure };
}

async function runShop([shop, bundle, url]) {
  url = process.env['FL_URL_' + shop] || url;
  const start = Date.now(); const page = await ctx.newPage();
  const log = m => console.log(`[${new Date().toTimeString().slice(0, 8)}] ${shop}: ${m}`);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 }); await sleep(3000);
    // robot-udfordring? Vent (WAIT_MIN) på, at brugeren selv løser den i vinduet – ellers spring over.
    // Siden kan være tom, mens udfordringen loader, så der skal to rene tjek i træk til, før vi går i gang.
    const blocked = () => page.evaluate(() => {
      const t = document.title + ' ' + (document.body ? document.body.innerText.slice(0, 600) : '');
      return !!window._cf_chl_opt || !(document.body && document.body.innerText.trim()) ||
        /just a moment|et øjeblik ?(\.\.\.|…)|sikkerhedsverificering|verify you are human|attention required|bekræft at du er et menneske|captcha/i.test(t);
    }).catch(() => true); // siden skifter netop nu
    for (let k = 0, clear = 0, told = false, n = Math.max(2, Math.round(WAIT_MIN * 12)); clear < 2; k++) {
      clear = await blocked() ? 0 : clear + 1; if (clear >= 2) break;
      if (!clear && k >= 1 && !told) { told = true; log('robot-udfordring – løs den i vinduet, ellers springes butikken over om ' + WAIT_MIN + ' min.'); }
      if (k >= n) throw new Error('robot-udfordring ikke løst'); await sleep(clear ? 1500 : 5000);
    }
    const code = fs.readFileSync(path.join(ROOT, 'scrape/dist', bundle + '.js'), 'utf8');
    const file = path.join(RAW, shop + '.txt'), { date: oldDate, lines: old } = raw.read(file), today = raw.today();
    const withDate = l => raw.stamp(l, raw.parse(l).date || oldDate); // en gammel linje, der beholdes, skal beholde sin gamle dato
    await page.evaluate(([only, known]) => { window.FLASKER_KNOWN = known; if (only.length) window.FLASKER_ONLY = only; else delete window.FLASKER_ONLY; }, [ONLY, [...new Set(old.map(idOf))]]);
    await page.evaluate(code); log('startet (' + (await page.evaluate(() => flaskerRules().length)) + ' produkter)');
    let lastLog = Date.now();
    for (;;) {
      await sleep(10000);
      const st = await page.evaluate(() => window.__flRes == null ? { q: window.__flQ ? window.__flQ.size : 0 } : { done: String(window.__flRes) })
        .catch(e => ({ err: 'siden: ' + e.message.slice(0, 80) }));
      if (st.err) throw new Error(st.err);
      if (st.done != null) { if (/^ERR /.test(st.done)) throw new Error(st.done.slice(0, 160)); break; }
      if (Date.now() - lastLog > 5 * 60000) { log(`${st.q} søgninger …`); lastLog = Date.now(); }
      if (Date.now() - start > MAX_MIN * 60000) throw new Error('over ' + MAX_MIN + ' min');
    }
    const res = await page.evaluate(() => String(window.__flRes));
    let lines = res === '(ingen)' ? [] : res.split('\n').filter(l => l.trim());
    let note = '';
    const errs = await page.evaluate(() => window.__flErr || []);
    if (errs.length) { note += `, ADVARSEL: ${errs.length} søgninger/sider fejlede`; log(`${errs.length} fejlede: ${errs.slice(0, 8).join(' | ')}`); }
    const goneIds = new Set(); // bekræftet væk fra butikken (404) – beholdes aldrig
    if (bundle === 'shopify' && old.length) {
      const { kept, gone, unsure } = await keepShopifyMissing(page, old, lines);
      lines = lines.concat(kept, unsure.map(withDate)); gone.forEach(id => goneIds.add(id));
      if (unsure.length) note += `, ADVARSEL: ${unsure.length} kunne ikke slås op (gammel linje beholdt): ${unsure.map(idOf).join(' ')}`;
      if (kept.length) note += `, ${kept.length} skjulte (udsolgte) beholdt`;
      if (gone.length) note += `, væk: ${gone.join(' ')}`;
    }
    if (ONLY.length) { // flet kun de valgte produkter ind (mærke-søgningerne finder også andre flasker – de ville ellers stå dobbelt)
      lines = lines.filter(l => ONLY.includes(idOf(l)));
      const got = new Set(lines.map(idOf)), lost = [...new Set(old.map(idOf))].filter(id => ONLY.includes(id) && !got.has(id) && !goneIds.has(id));
      if (lost.length) note += `, IKKE FUNDET (gammel linje beholdt – slet den selv, hvis varen er væk fra butikken): ${lost.join(' ')}`;
      const merged = old.filter(l => !got.has(idOf(l)) && !goneIds.has(idOf(l))).concat(lines.map(l => { const d = raw.parse(l).date || today; return d === oldDate ? l : raw.stamp(l, d); }));
      raw.write(file, oldDate || today, merged); // filens dato er den seneste FULDE hentning; de nye linjer har deres egen
      results.push([shop, 'ok', `${lines.length} linjer flettet ind${note}`]); log(`flettet ${lines.length} linjer ind i data/raw/${shop}.txt`);
    } else if (old.length && lines.length < 0.7 * old.length && !process.env.FL_FORCE) {
      const alt = path.join(RAW, shop + '.ny.txt'); raw.write(alt, today, lines);
      results.push([shop, 'TJEK', `kun ${lines.length} linjer mod ${old.length} sidst – gemt som data/raw/${shop}.ny.txt (FL_FORCE=1 overskriver)`]);
      log(`FÆRRE LINJER END SIDST (${lines.length}/${old.length}) – gemt som ${shop}.ny.txt`);
    } else {
      if (errs.length) { // fejlede søgninger: en vare, der mangler, kan være en fejl – behold den gamle linje med sin gamle dato (højst KEEP_DAYS dage)
        const got = new Set(lines.map(idOf)), min = new Date(Date.parse(today) - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
        const keep = old.filter(l => !got.has(idOf(l)) && !goneIds.has(idOf(l))).map(withDate).filter(l => (raw.parse(l).date || '') >= min);
        if (keep.length) { lines = lines.concat(keep); note += `, gamle linjer beholdt pga. fejl: ${[...new Set(keep.map(idOf))].join(' ')}`; }
      }
      raw.write(file, today, lines);
      const oldIds = new Set(old.map(idOf)), newIds = new Set(lines.map(idOf));
      const missing = [...oldIds].filter(i => !newIds.has(i));
      if (missing.length) note += `, mangler: ${missing.join(' ')}`;
      results.push([shop, 'ok', `${newIds.size} produkter, ${lines.length} linjer, ${Math.round((Date.now() - start) / 60000)} min${note}`]);
      log(`gemt data/raw/${shop}.txt (${newIds.size} produkter)`);
    }
  } catch (e) { results.push([shop, 'FEJL', String(e.message || e).slice(0, 160)]); log('FEJL ' + (e.message || e)); }
  finally { await page.close().catch(() => { }); }
}

// højst PAR butikker ad gangen; hver scraper holder selv pause mellem sine forespørgsler
let next = 0; await Promise.all(Array.from({ length: Math.min(PAR, todo.length) }, async () => { while (next < todo.length) await runShop(todo[next++]); }));
await ctx.close();
console.log(`\nFærdig på ${Math.round((Date.now() - t0) / 60000)} min:`);
for (const [s, k, m] of results) console.log(`  ${k === 'ok' ? '✓' : k === 'TJEK' ? '!' : '✗'} ${s.padEnd(16)} ${m}`);
if (!want.length) console.log(`\nMangler: ${PANE.join(', ')} – hentes i den indbyggede browser (se ARBEJDSGANG.md).`);
console.log('\nNæste: python scrape/tools/compare.py  →  node scrape/assemble.js   (se CLAUDE.md for tests og push)');
process.exitCode = results.some(r => r[1] !== 'ok') ? 2 : 0;
