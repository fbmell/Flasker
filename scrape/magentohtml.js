// Magento-butikker uden åbent GraphQL (Romdeluxe, Uhrskov Vine) — køres på butikkens forside.
// Bruger butikkens almindelige søgeresultatside (/catalogsearch/result/?q=…) og læser produktkortene.
// Pris: data-price-amount (finalPrice) eller teksten "159,00 DKK ved 1 stk." (inkl. evt. mængdetrin).
// Lager: kortets lagerstatus (stock available/unavailable) eller om der er en læg-i-kurv-knap.
// Mangler størrelsen i navnet, læses "Flaskestørrelse/Indhold/Størrelse" på produktsiden.
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const num = s => parseFloat(s.replace(/\./g, '').replace(',', '.'));
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let doc; try { doc = new DOMParser().parseFromString(await flaskerText('/catalogsearch/result/?q=' + encodeURIComponent(q) + '&product_list_limit=36'), 'text/html'); } catch (e) { flaskerFail(q, e); continue; }
    for (const e of doc.querySelectorAll('.product-item')) {
      const a = e.querySelector('a.product-item-link') || e.querySelector('a[href]');
      if (!a) continue;
      const url = a.href.split('?')[0];
      if (seen.has(url)) continue; seen.add(url);
      const ps = a.querySelectorAll('p'); // Hyvä-tema: mærke og navn i hver sin <p>
      const name = (ps.length ? ps[ps.length - 1].textContent : a.textContent).replace(/\s+/g, ' ').trim();
      let z = flaskerSize(name);
      if (!flaskerMatch(name, z)) continue;
      const txt = e.textContent.replace(/\s+/g, ' ');
      let price = null, tiers = [];
      const amt = e.querySelector('[data-price-type="finalPrice"][data-price-amount]') || e.querySelector('[data-price-amount]');
      if (amt) price = parseFloat(amt.getAttribute('data-price-amount'));
      const steps = [...txt.matchAll(/(\d{1,3}(?:\.\d{3})*,\d{2})\s*(?:DKK|kr\.?)\s*ved\s*(\d+)\s*stk/gi)].map(m => [parseInt(m[2]), num(m[1])]);
      if (price == null && steps.length) price = (steps.find(s => s[0] === 1) || steps[0])[1];
      if (price == null) { const m = txt.match(/(\d{1,3}(?:\.\d{3})*,\d{2})\s*(?:DKK|kr)/i); if (m) price = num(m[1]); }
      if (price == null) continue;
      tiers = steps.filter(s => s[0] > 1 && s[1] < price);
      const st = e.querySelector('.stock');
      const inStock = st ? !/unavailable|out-of-stock/.test(st.className) && !/udsolgt|ikke på lager/i.test(st.textContent) : !!e.querySelector('button.tocart, [data-addto="cart"], form[action*="cart/add"] button');
      if (z == null) {
        try {
          const pd = new DOMParser().parseFromString(await flaskerText(url), 'text/html');
          const t = ((pd.querySelector('main') || pd.body).textContent || '').replace(/\s+/g, ' ');
          const m = t.match(/(flaskestørrelse|størrelse|indhold|volumen)\s*:?\s*(\d+(?:[.,]\d+)?\s?(cl|ml|liter|ltr|l))\b/i);
          if (m) z = flaskerSize(m[2]);
        } catch (err) { flaskerFail(url, err); }
      }
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      flaskerAdd(res, pid, { n: name + (z != null && flaskerSize(name) == null ? ' [' + z + ' cl, side]' : ''), p: price, t: tiers, s: inStock, u: url, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
