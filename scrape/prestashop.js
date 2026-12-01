// PrestaShop-butik (Bebevino, Spanien) — køres på https://www.bebevino.es/es/.
// Søger med butikkens egen søgeside /es/jolisearch?s=… og læser derefter produktsiden:
// pris i euro (itemprop=price), "Botella de" (størrelse), "Graduación alcohólica" og lagerstatus ("Agotado" = udsolgt).
// Butikken sender ikke drikke over 15 % til Danmark, så varer over 15 % (eller uden oplyst styrke) springes over.
// Prisen gemmes i euro; scrape/assemble.js omregner til kroner med kursen i shops.json.
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const MAX_ABV = 15;
  const sz = t => flaskerSize((t || '').replace(/(\d+(?:[.,]\d+)?)\s?litros?\b/gi, '$1 l'));
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let doc; try { doc = new DOMParser().parseFromString(await (await flaskerFetch('/es/jolisearch?s=' + encodeURIComponent(q))).text(), 'text/html'); } catch (e) { continue; }
    for (const e of doc.querySelectorAll('.js-product-miniature')) {
      const a = e.querySelector('.product-name a, .product-title a') || e.querySelector('a[href*=".html"]');
      if (!a) continue;
      const url = a.href.split('?')[0].split('#')[0];
      if (seen.has(url)) continue; seen.add(url);
      const name = [...e.querySelectorAll('.product-name, .product-title, h3, h2'), a].map(x => x.textContent.replace(/\s+/g, ' ').trim()).find(Boolean) || '';
      const nz = sz(name);
      if (!flaskerMatch(name, nz)) continue;
      let pd; try { pd = new DOMParser().parseFromString(await (await flaskerFetch(url)).text(), 'text/html'); } catch (err) { continue; }
      const feat = {};
      pd.querySelectorAll('.data-sheet dt, dl.data-sheet dt').forEach(dt => { feat[dt.textContent.trim().toLowerCase()] = (dt.nextElementSibling ? dt.nextElementSibling.textContent : '').trim(); });
      const fk = re => { const k = Object.keys(feat).find(x => re.test(x)); return k ? feat[k] : null; };
      const abvTxt = fk(/graduaci/); const abv = abvTxt ? parseFloat(abvTxt.replace(',', '.')) : null;
      if (abv == null || !(abv <= MAX_ABV)) continue;
      const z = nz ?? sz(fk(/botella|formato|capacidad|contenido/));
      const pe = pd.querySelector('[itemprop=price]');
      const price = pe ? parseFloat((pe.getAttribute('content') || pe.textContent).replace(/[^\d.,]/g, '').replace(',', '.')) : null;
      if (!price) continue;
      const av = (pd.querySelector('#product-availability') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim();
      const inStock = !/agotado|sin stock|no disponible|fuera de stock/i.test(av);
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      flaskerAdd(res, pid, { n: name + ' [' + (z ?? '?') + ' cl, ' + abv + ' %, ' + price.toFixed(2).replace('.', ',') + ' €]', p: price, t: [], s: inStock, u: url, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
