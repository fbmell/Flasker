#!/usr/bin/env node
// Samler data/raw/<butik>.txt (output fra scraperne) til prices.json.
// Kør: node scrape/assemble.js [YYYY-MM-DD]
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
const date = process.argv[2] || new Date().toISOString().slice(0, 10);
const ids = new Set(prods.map(p => p.id));
const out = [];
const byId = Object.fromEntries(prods.map(p => [p.id, p]));
const valid = []; // { shopObj, rec }
const cleanName = n => (n || '').replace(/\s\[[^\]]*\]/g, '').replace(/\s–\s.*$/, '').replace(/\s(max|lager)\s?=?\s?\d+/g, '').replace(/priser=[\d./]+/, '');
const pinsOf = {};
for (const s of shops) {
  const f = path.join(root, 'data', 'raw', s.id + '.txt');
  if (!fs.existsSync(f)) { console.warn('mangler', f); continue; }
  const pf = path.join(root, 'data', 'pins', s.id + '.json');
  const pins = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')).pins : {};
  pinsOf[s.id] = pins;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    // Felter: id|pris|trin|lager|cl|url|navn[|dato|kurv-id]. Et navn kan selv indeholde '|' (BilkaToGo: "… | før 199,00 149,25"),
    // så dato og kurv-id læses bagfra og kun i deres eget format; resten hører til navnet.
    const parts = line.split('|');
    const [id, price, tiers, stock, size, url] = parts;
    const tail = parts.slice(6), isD = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
    let lineDate, cartId, nTail = tail.length;
    if (nTail >= 3 && (tail[nTail - 2] === '' || isD(tail[nTail - 2])) && /^~?[\w-]+$/.test(tail[nTail - 1])) { lineDate = tail[nTail - 2] || undefined; cartId = tail[nTail - 1]; nTail -= 2; }
    if (cartId && cartId[0] === '~') cartId = String(parseInt(cartId.slice(1), 36)); // langt tal gemt som base36 (se match.js)
    else if (nTail >= 2 && isD(tail[nTail - 1])) { lineDate = tail[nTail - 1]; nTail -= 1; }
    const name = tail.slice(0, nTail).map(x => x.trim()).join(' · ');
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
      in_stock: stock === '1', url, name, ...(cartId ? { cart_id: cartId } : {}), size_cl: size ? +size : (byId[id].size_cl || 70), fetched: lineDate || date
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
  if (!fs.existsSync(path.join(root, 'data', 'raw', s.id + '.txt'))) continue;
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
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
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
for (const r of out) addHist(r, date);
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
const medianOf = a => { const v = [...a].sort((x, y) => x - y); const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const refFrom = dayAdd(date, -REF_DAYS);
const deals = [];
for (const p of ids) {
  const now = out.filter(r => r.product === p && r.in_stock && dkkShop[r.shop] && !r.currency_orig);
  if (!now.length) continue;
  const normal = {}, nObs = {};
  for (const [sid, byDate] of Object.entries(H[p] || {})) {
    const vals = Object.entries(byDate).filter(([d]) => d < date && d >= refFrom).map(([, v]) => v);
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
    // Butikkens egen slutdato, hvis den står i varenavnet (BilkaToGo: "Pris gældende 04/12 - 06/12")
    let until;
    const m = (r.name || '').match(/gældende\s+\d{1,2}\/\d{1,2}\s*-\s*(\d{1,2})\/(\d{1,2})/i);
    if (m) { let y = +date.slice(0, 4); if (+m[2] < +date.slice(5, 7) - 6) y += 1; until = `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; }
    deals.push({ product: p, shop: r.shop, price: r.price, url: r.url, normal_here: own, ...(others.length ? { normal_elsewhere: Math.min(...others) } : {}), normal_best: bestNormal,
      saving_pct: Math.round((1 - r.price / bestNormal) * 1000) / 10, ...(until ? { until } : {}) });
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
  updated: date, currency: 'DKK', history_from: histFrom, deals, prices: out
}, null, 1));
console.log('prices.json:', out.length, 'priser,', deals.length, 'gode tilbud');
