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
for (const s of shops) {
  const f = path.join(root, 'data', 'raw', s.id + '.txt');
  if (!fs.existsSync(f)) { console.warn('mangler', f); continue; }
  const pf = path.join(root, 'data', 'pins', s.id + '.json');
  const pins = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')).pins : {};
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, price, tiers, stock, size, url, name, lineDate, cartId] = line.split('|'); // 9. kolonne: kurv-id (Shopify-variant / WooCommerce-produkt) // valgfri 8. kolonne: dato for en linje overført fra en tidligere kørsel
    if (!ids.has(id)) continue; // produktet er fjernet fra products.json
    // Låst vare: kun linjen fra det faste produkt-id bruges, navnet kontrolleres ikke.
    const pinned = pins[id] && [].concat(pins[id]).some(p => url.includes(p)); // en låst vare kan have flere varenumre
    if (pins[id] && !pinned) { console.warn(`[${s.id}] droppet (ikke den låste vare): ${name}`); continue; }
    // Kontrol: navnet (uden butikkens ekstra info) skal stadig matche produktet
    const clean = (name || '').replace(/\s\[[^\]]*\]/g, '').replace(/\s–\s.*$/, '').replace(/\s(max|lager)\s?=?\s?\d+/g, '').replace(/priser=[\d./]+/, '');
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
    const cur = best[rec.product];
    const better = !cur || (rec.in_stock && !cur.in_stock) || (rec.in_stock === cur.in_stock && rec.price < cur.price);
    if (better) best[rec.product] = rec;
  }
  if (!fs.existsSync(path.join(root, 'data', 'raw', s.id + '.txt'))) continue;
  out.push(...Object.values(best));
  console.log(`${s.name}: ${Object.keys(best).length} produkter (${Object.values(best).filter(r => r.in_stock).length} på lager)`);
}
out.sort((a, b) => a.product.localeCompare(b.product) || a.shop.localeCompare(b.shop));
fs.writeFileSync(path.join(root, 'prices.json'), JSON.stringify({
  _comment: 'Genereres af scrape/assemble.js ud fra data/raw/*.txt. price = pris for én flaske; tiers = mængdepris pr. flaske fra et vist antal af samme vare.',
  updated: date, currency: 'DKK', prices: out
}, null, 1));
console.log('prices.json:', out.length, 'priser');
