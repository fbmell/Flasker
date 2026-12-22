// Shopify-butikker (Bevco, Bottle Hero) — køres på butikkens forside. Bruger butikkens egen
// søge-forslag-JSON (/search/suggest.json) og produkt-JSON (/products/<handle>.js).
// Størrelse: fra titel/handle; ellers fra produktsidens "Størrelse"/"Indhold"; ellers anslået ud fra variantens vægt.
// Svarer butikken 429 (for mange forespørgsler), ventes der og prøves igen.
// Varianter kaldet "Kasse"/"Pakke" springes over (det er kasser, ikke enkeltflasker).
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const sizeOf = t => flaskerSize(t);
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let j; try { j = await (await flaskerFetch('/search/suggest.json?q=' + encodeURIComponent(q) + '&resources[type]=product&resources[limit]=10&resources[options][unavailable_products]=last')).json(); } catch (e) { flaskerFail(q, e); continue; }
    for (const p of ((j.resources || {}).results || {}).products || []) {
      if (seen.has(p.handle)) continue; seen.add(p.handle);
      let z = sizeOf(p.title) ?? sizeOf(p.handle.replace(/-/g, ' '));
      if (!flaskerMatch(p.title, z)) continue;
      let pj; try { pj = await (await flaskerFetch('/products/' + p.handle + '.js')).json(); } catch (e) { flaskerFail(p.handle, e); continue; }
      const v = (pj.variants || []).find(x => !/kasse|pakke|\d+\s*x|\bstk\b/i.test(x.title)) ;
      if (!v) continue;
      let how = z != null ? 'navn' : '';
      if (z == null) {
        try {
          const html = await (await flaskerFetch('/products/' + p.handle)).text();
          const main = (new DOMParser().parseFromString(html, 'text/html').querySelector('main') || {}).innerText || '';
          const m = main.replace(/\s+/g, ' ').match(/(størrelse|indhold|volumen|flaskestørrelse)\s*:?\s*(\d+(?:[.,]\d+)?\s?(cl|ml|liter|ltr|l))\b/i);
          if (m) { z = sizeOf(m[2]); how = 'side'; }
        } catch (e) { }
      }
      // Whiskystack angiver pakkevægt (ca. 2 kg for en 70 cl-flaske), så vægten kan ikke bruges dér.
      if (z == null && v.weight && !/whiskystack/.test(location.host)) { // 70/75 cl-flasker vejer typisk 1,0–1,65 kg
        const w = v.weight;
        const std = (RULES.find(x => x[0] === flaskerMatch(p.title, null)) || [, , , , [70]])[4][0];
        z = w < 600 ? 20 : w < 1000 ? 50 : w <= 1650 ? (std >= 70 && std <= 75 ? std : 70) : w <= 2200 ? 100 : 150; how = 'vægt ' + w + ' g';
      }
      const pid = flaskerMatch(p.title, z);
      if (!pid) continue;
      flaskerAdd(res, pid, { n: p.title + (z ? ' [' + z + ' cl, ' + how + ']' : ' [størrelse ukendt]') + (p.vendor ? ' – ' + p.vendor : ''), p: v.price / 100, t: [], s: !!v.available, u: location.origin + '/products/' + p.handle, z, k: v.id }); // k = variant-id til kurv-link (/cart/<id>:<antal>)
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
