#!/usr/bin/env node
// Samler data/raw/<butik>.txt (output fra scraperne) til prices.json.
// Kør: node scrape/assemble.js   (datoerne kommer fra "# hentet"-linjen i hver fil – se scrape/tools/raw.js)
// Hver linje: produkt-id|enhedspris|trin(antal:stykpris;...)|på lager(1/0)|størrelse cl|url|navn hos butikken
// For hvert produkt pr. butik vælges den billigste linje, der er på lager (ellers den billigste udsolgte, markeret udsolgt).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
global.window = global;
const prods = JSON.parse(fs.readFileSync(path.join(root, 'products.json'), 'utf8')).products;
global.RULES = prods.map(p => [p.id, p.match.query, p.match.must, p.match.not, [p.size_cl || 70, ...(p.alt_sizes_cl || [])], p.brand.toLowerCase()]);
eval(fs.readFileSync(path.join(__dirname, 'match.js'), 'utf8'));
const shops = JSON.parse(fs.readFileSync(path.join(root, 'shops.json'), 'utf8')).shops;
const raw = require('./tools/raw.js');
// Hentedato pr. butik. Uden den kan gamle priser ikke skelnes fra nye, så en manglende dato er en fejl.
const files = {}; for (const s of shops) { const f = path.join(root, 'data', 'raw', s.id + '.txt'); if (fs.existsSync(f)) files[s.id] = raw.read(f); }
const noDate = Object.keys(files).filter(id => !files[id].date);
if (noDate.length) { console.error('FEJL: "# hentet ÅÅÅÅ-MM-DD" mangler øverst i data/raw/ for: ' + noDate.join(' ') + ' – skriv den dato, priserne faktisk er hentet.'); process.exit(1); }
const fetchedOf = Object.fromEntries(Object.entries(files).map(([id, f]) => [id, f.date]));
// "Priser opdateret" = den dato, flest butikker er hentet (ved lige mange den nyeste). Ældre butikker nævnes for sig på siden.
const nOn = {}; for (const d of Object.values(fetchedOf)) nOn[d] = (nOn[d] || 0) + 1;
const updated = Object.keys(nOn).sort((a, b) => nOn[b] - nOn[a] || (a < b ? 1 : -1))[0];
// Nyeste dato i data (også enkelte linjer hentet igen) – "i dag" for historik og tilbud.
const date = Object.values(files).flatMap(f => [f.date, ...f.lines.map(l => raw.parse(l).date).filter(Boolean)]).sort().pop();
if (process.argv[2] && process.argv[2] !== updated) console.warn(`BEMÆRK: du skrev ${process.argv[2]}, men de fleste butikker er hentet ${updated} – den dato bruges.`);
for (const [id, d] of Object.entries(fetchedOf)) if (d < updated) console.warn(`[${id}] ikke hentet siden ${d} – priserne beholder den dato`);
const ids = new Set(prods.map(p => p.id));
const out = [];
const byId = Object.fromEntries(prods.map(p => [p.id, p]));
const valid = []; // { shopObj, rec }
const cleanName = n => (n || '').replace(/\s\[[^\]]*\]/g, '').replace(/\s–\s.*$/, '').replace(/\s(max|lager)\s?=?\s?\d+/g, '').replace(/priser=[\d./]+/, '');
const pinsOf = {};
for (const s of shops) {
  if (!files[s.id]) { console.warn('mangler data/raw/' + s.id + '.txt'); continue; }
  const pf = path.join(root, 'data', 'pins', s.id + '.json');
  const pins = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')).pins : {};
  pinsOf[s.id] = pins;
  for (const line of files[s.id].lines) {
    const { id, price, tiers, stock, size, url, name, date: lineDate, cart } = raw.parse(line);
    const cartId = cart && cart[0] === '~' ? String(parseInt(cart.slice(1), 36)) : cart; // langt tal gemt som base36 (se match.js)
    if (!ids.has(id)) continue; // produktet er fjernet fra products.json
    // Låst vare: kun linjen fra det faste produkt-id bruges, navnet kontrolleres ikke.
    const pinned = pins[id] && [].concat(pins[id]).some(p => url.includes(p)); // en låst vare kan have flere varenumre
    if (pins[id] && !pinned) { console.warn(`[${s.id}] droppet (ikke den låste vare): ${name}`); continue; }
    // Kontrol: navnet (uden butikkens ekstra info) skal stadig matche produktet
    const clean = cleanName(name);
    const chk = flaskerMatch(clean, size ? +size : null);
    if (!pinned && chk && chk !== id) { console.warn(`[${s.id}] matcher ${chk}, ikke ${id}: ${name}`); continue; }
    if (!pinned && !chk) { console.warn(`[${s.id}] droppet (matcher ikke reglerne): ${name}`); continue; }
    // Udenlandsk butik (currency ≠ DKK i shops.json): prisen omregnes til kroner med kursen i shops.json; originalprisen gemmes.
    const fx = s.currency && s.currency !== 'DKK' ? s.rate : 1;
    const dkk = v => Math.round(v * fx * 100) / 100;
    valid.push({ s, rec: {
      shop: s.id, product: id, price: dkk(+price),
      ...(fx !== 1 ? { price_orig: +price, currency_orig: s.currency } : {}),
      tiers: (tiers || '').split(';').filter(Boolean).map(t => { const [m, p] = t.split(':'); return { min: +m, price: dkk(+p) }; }),
      in_stock: stock === '1', url, name, ...(cartId ? { cart_id: cartId } : {}), size_cl: size ? +size : (byId[id].size_cl || 70), fetched: lineDate || files[s.id].date
    } });
  }
}
// Fornuftskontrol: en pris under 35 % af produktets medianpris på tværs af butikkerne er næsten altid tilbehør
// (fx en flaskeprop) eller en miniature – den droppes. Almindelige tilbud (fx 89 kr. mod 160 kr.) går igennem.
const median = {};
for (const id of ids) {
  // Udenlandske butikker indgår ikke i medianen og kontrolleres ikke mod den (andre afgifter, fx spansk vermouth til ca. 55 kr.).
  const ps = valid.filter(v => v.rec.product === id && v.rec.in_stock && !v.rec.currency_orig).map(v => v.rec.price).sort((x, y) => x - y);
  if (ps.length >= 3) median[id] = ps[Math.floor(ps.length / 2)];
}
for (const s of shops) {
  const best = {};
  for (const { s: vs, rec } of valid) {
    if (vs !== s) continue;
    if (!rec.currency_orig && median[rec.product] && rec.price < 0.35 * median[rec.product]) { console.warn(`[${s.id}] droppet (urimeligt lav pris ${rec.price} mod median ${median[rec.product]}): ${rec.name}`); continue; }
    if (rec.in_stock && !rec.currency_orig && rec.price > 2.25 * median[rec.product]) console.warn(`[${s.id}] TJEK (usædvanligt høj pris ${rec.price} mod median ${median[rec.product]} – specialudgave?): ${rec.name}`);
    const cur = best[rec.product];
    const better = !cur || (rec.in_stock && !cur.in_stock) || (rec.in_stock === cur.in_stock && rec.price < cur.price);
    if (better) best[rec.product] = rec;
  }
  if (!files[s.id]) continue;
  out.push(...Object.values(best));
  console.log(`${s.name}: ${Object.keys(best).length} produkter (${Object.values(best).filter(r => r.in_stock).length} på lager)`);
}
out.sort((a, b) => a.product.localeCompare(b.product) || a.shop.localeCompare(b.shop));

// ---------- Prishistorik og "virkelig gode tilbud" ----------
// data/history.json: produkt -> butik -> dato -> pris (kun på lager, kun danske butikker), de seneste HIST_DAYS dage.
// Huller fyldes fra tidligere udgaver af prices.json i git, så historikken overlever en kørsel, hvor history.json ikke blev gemt.
const HIST_DAYS = 120, REF_DAYS = 90;
const OWN_DROP = 0.15, OWN_MIN_KR = 20, MARKET_DROP = 0.05, MIN_OBS = 3; // se kommentaren ved tilbudsberegningen
const dayAdd = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const isDate = raw.isDate;
const dkkShop = Object.fromEntries(shops.filter(x => !x.currency || x.currency === 'DKK').map(x => [x.id, true]));
const histFile = path.join(root, 'data', 'history.json');
let H = {}; try { H = JSON.parse(fs.readFileSync(histFile, 'utf8')).prices || {}; } catch (e) { }
const addHist = (r, fallbackDate) => {
  if (!r || !r.in_stock || !ids.has(r.product) || !dkkShop[r.shop] || r.currency_orig || !(r.price > 0)) return;
  const d = isDate(r.fetched) ? r.fetched : fallbackDate;
  if (!isDate(d)) return;
  ((H[r.product] = H[r.product] || {})[r.shop] = H[r.product][r.shop] || {})[d] = r.price;
};
// En gammel linje, som reglerne nu afviser (fx en specialudgave), må ikke komme tilbage i historikken fra git.
const stillMatches = r => [].concat((pinsOf[r.shop] || {})[r.product] || []).some(p => (r.url || '').includes(p)) || flaskerMatch(cleanName(r.name), r.size_cl) === r.product;
try {
  const { execFileSync } = require('child_process');
  const git = a => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const hashes = git(['log', '--since=' + dayAdd(date, -HIST_DAYS), '--format=%H', '--', 'prices.json']).split('\n').filter(Boolean).reverse();
  for (const h of hashes) { try { const snap = JSON.parse(git(['show', h + ':prices.json'])); for (const r of snap.prices || []) if (stillMatches(r)) addHist(r, snap.updated); } catch (e) { } }
} catch (e) { /* ingen git-historik (fx en flad klon) – så bruges kun history.json */ }
for (const r of out) addHist(r, r.fetched);
const cutoff = dayAdd(date, -HIST_DAYS);
for (const p of Object.keys(H)) {
  if (!ids.has(p)) { delete H[p]; continue; }
  for (const sid of Object.keys(H[p])) {
    for (const d of Object.keys(H[p][sid])) if (d < cutoff || d > date) delete H[p][sid][d];
    if (!Object.keys(H[p][sid]).length) delete H[p][sid];
  }
  if (!Object.keys(H[p]).length) delete H[p];
}
// Tilbud: en flaske er et "virkelig godt tilbud", når den billigste pris på lager lige nu (pris for én flaske) er
//  - mindst 15 % og mindst 20 kr. under butikkens egen normalpris, og
//  - mindst 5 % under den laveste normalpris i alle butikker (så et "tilbud" til en pris, man altid kan få andre steder, ikke tæller).
// Butikkens egen normalpris skal bygge på mindst MIN_OBS tidligere hentninger.
// Normalpris = medianen af de priser, Flasker har set i butikken de foregående REF_DAYS dage (kun dage før i dag).
const curOf = {}; for (const r of out) curOf[r.product + '|' + r.shop] = r;
const medianOf = a => { const v = [...a].sort((x, y) => x - y); const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : v[m - 1]; }; // lige antal: den laveste af de to midterste – et gennemsnit ville være en pris, butikken aldrig har haft
const refFrom = dayAdd(date, -REF_DAYS);
// ---------- Tilbud med slutdato ----------
// Kun priser, butikken selv mærker som tilbud (BilkaToGo/føtex "Skarp pris", Nemlig "Priskup" med førpris), OG som ligger under
// butikkens egen tidligere pris, får en slutdato. Mange "Skarp pris"-varer koster det samme i måneder (fx Absolut 89 kr.) og er ikke tilbud.
//  - until + until_sure: butikken skriver selv slutdatoen ("Pris gældende 04/12 - 06/12").
//  - until alene: sidste dag i butikkens tilbudsuge (offer_week_end i shops.json, 1 = mandag … 7 = søndag) – et skøn, da tilbud kan blive forlænget.
//  - normal: butikkens pris uden tilbud (førpris fra butikken, ellers den seneste højere pris, Flasker har set).
const weekEnd = (from, wd) => { for (let i = 0; i < 7; i++) { const d = dayAdd(from, i); if ((new Date(d + 'T12:00:00Z').getUTCDay() || 7) === wd) return d; } };
const statedEnd = r => { const m = (r.name || '').match(/gældende\s+\d{1,2}\/\d{1,2}\s*-\s*(\d{1,2})\/(\d{1,2})/i); if (!m) return; let y = +r.fetched.slice(0, 4); if (+m[2] < +r.fetched.slice(5, 7) - 6) y += 1; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
const shopOf = Object.fromEntries(shops.map(s => [s.id, s]));
for (const r of out) {
  const end = statedEnd(r), wd = shopOf[r.shop].offer_week_end;
  if (!r.in_stock || !(end || (wd && /skarp pris|\[før |\[tilbud\]/i.test(r.name)))) continue;
  const before = +((r.name.match(/\[før (\d+(?:\.\d+)?)\]/) || [])[1] || 0);
  const higher = Object.entries((H[r.product] || {})[r.shop] || {}).filter(([d, v]) => d < r.fetched && d >= refFrom && v > r.price * 1.03).sort().map(([, v]) => v); // ældste først
  const normal = before > r.price ? before : higher.length ? higher[higher.length - 1] : null;
  if (!end && !normal) continue;
  Object.assign(r, { until: end || weekEnd(r.fetched, wd), ...(end ? { until_sure: true } : {}), ...(normal ? { normal } : {}) });
}
const deals = [];
for (const p of ids) {
  const now = out.filter(r => r.product === p && r.in_stock && dkkShop[r.shop] && !r.currency_orig && r.fetched >= dayAdd(date, -3)); // ikke tilbud ud fra gamle priser
  if (!now.length) continue;
  const normal = {}, nObs = {};
  for (const [sid, byDate] of Object.entries(H[p] || {})) {
    const cur = curOf[p + '|' + sid], before = cur ? cur.fetched : date; // den nuværende pris tæller ikke med i sin egen normalpris
    const vals = Object.entries(byDate).filter(([d]) => d < before && d >= refFrom).map(([, v]) => v);
    if (vals.length) { normal[sid] = Math.round(medianOf(vals) * 100) / 100; nObs[sid] = vals.length; }
  }
  if (!Object.keys(normal).length) continue;
  const bestNormal = Math.min(...Object.values(normal));
  const cheapestNow = Math.min(...now.map(r => r.price));
  for (const r of now) {
    const own = normal[r.shop];
    if (own == null || nObs[r.shop] < MIN_OBS || r.price > cheapestNow + 0.5) continue;
    if (r.price > own * (1 - OWN_DROP) || own - r.price < OWN_MIN_KR) continue;
    if (r.price > bestNormal * (1 - MARKET_DROP)) continue;
    const others = Object.entries(normal).filter(([sid]) => sid !== r.shop).map(([, v]) => v);
    // Slutdato: butikkens egen eller skønnet ovenfor; et prisfald i en butik med tilbudsuge regnes altid som et ugetilbud.
    const wd = shopOf[r.shop].offer_week_end, until = r.until || (wd ? weekEnd(r.fetched, wd) : undefined);
    deals.push({ product: p, shop: r.shop, price: r.price, url: r.url, normal_here: own, ...(others.length ? { normal_elsewhere: Math.min(...others) } : {}), normal_best: bestNormal,
      saving_pct: Math.round((1 - r.price / bestNormal) * 1000) / 10, ...(until ? { until, ...(r.until_sure ? { until_sure: true } : {}) } : {}) });
    break; // én række pr. flaske
  }
}
// Første dato, normalpriserne bygger på (vises på siden, så perioden ikke lyder længere, end den er).
const histFrom = Object.values(H).flatMap(x => Object.values(x)).flatMap(x => Object.keys(x)).filter(d => d >= refFrom && d < date).sort()[0] || null;
deals.sort((a, b) => b.saving_pct - a.saving_pct || a.product.localeCompare(b.product));
fs.writeFileSync(histFile, '{\n "_comment": "Genereres af scrape/assemble.js: pris for én flaske på lager pr. produkt, butik og dato (de seneste ' + HIST_DAYS + ' dage). Bruges til \'Virkelig gode tilbud lige nu\'.",\n "prices": {\n' +
  Object.keys(H).sort().map(p => '  ' + JSON.stringify(p) + ': ' + JSON.stringify(Object.fromEntries(Object.keys(H[p]).sort().map(sid => [sid, Object.fromEntries(Object.keys(H[p][sid]).sort().map(d => [d, H[p][sid][d]]))])))).join(',\n') + '\n }\n}\n');

fs.writeFileSync(path.join(root, 'prices.json'), JSON.stringify({
  _comment: 'Genereres af scrape/assemble.js ud fra data/raw/*.txt. price = pris for én flaske; tiers = mængdepris pr. flaske fra et vist antal af samme vare. deals = flasker der lige nu er markant billigere end normalt (se assemble.js).',
  updated, shop_fetched: fetchedOf, currency: 'DKK', history_from: histFrom, deals, prices: out
}, null, 1));
console.log('prices.json:', out.length, 'priser,', deals.length, 'gode tilbud');
