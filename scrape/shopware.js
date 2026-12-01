// Shopware 6-butik (Drinkology, Tyskland) — køres på https://www.drinkology.de/en/.
// Søger med butikkens almindelige søgeside /en/search?search=… og læser produktkortene (.product-box):
// navn med størrelse ("0,7L 40%"), pris i euro (første beløb i .product-price; en evt. førpris ignoreres)
// og lager (kortet har en læg-i-kurv-knap; ellers "No longer available"/udsolgt).
// Prisen gemmes i euro; scrape/assemble.js omregner til kroner med kursen i shops.json.
// Prisen er den samme ved levering til Danmark (afprøvet i kurven 1/12: 43,95 € + 20 € UPS, inkl. dansk moms).
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let doc; try { doc = new DOMParser().parseFromString(await (await flaskerFetch('/en/search?search=' + encodeURIComponent(q))).text(), 'text/html'); } catch (e) { continue; }
    for (const b of doc.querySelectorAll('.product-box')) {
      const a = b.querySelector('a.product-name');
      if (!a) continue;
      const url = a.href.split('?')[0];
      if (seen.has(url)) continue; seen.add(url);
      const name = (a.getAttribute('title') || a.textContent).replace(/\s+/g, ' ').trim();
      const z = flaskerSize(name) ?? flaskerSize((b.querySelector('.price-unit-content') || { textContent: '' }).textContent);
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      const pe = b.querySelector('.product-price');
      const m = pe && pe.textContent.replace(/,/g, '').match(/€\s?(\d+(?:\.\d+)?)/);
      if (!m) continue;
      const price = parseFloat(m[1]);
      const inStock = !!b.querySelector('.btn-buy');
      flaskerAdd(res, pid, { n: name + ' [' + price.toFixed(2).replace('.', ',') + ' €]', p: price, t: [], s: inStock, u: url, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
