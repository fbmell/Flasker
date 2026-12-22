// WooCommerce-butikker (Spitus, Force Majeure) — køres på butikkens forside. Bruger WooCommerce' offentlige
// butiks-API /wp-json/wc/store/v1/products?search= (samme data som butikkens egne sider).
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const dec = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let j; try { j = await flaskerJSON('/wp-json/wc/store/v1/products?search=' + encodeURIComponent(q) + '&per_page=30'); } catch (e) { flaskerFail(q, e); continue; }
    if (!Array.isArray(j)) { flaskerFail(q, (j && (j.message || j.code)) || 'intet svar'); continue; }
    for (const p of j) {
      if (seen.has(p.id)) continue; seen.add(p.id);
      const name = dec(p.name);
      const desc = dec((p.short_description || '') + ' ' + (p.description || '')).replace(/<[^>]+>/g, ' ');
      // Størrelse: navnet, ellers egenskaben "Indhold"/"Størrelse" (Force Majeure), ellers beskrivelsen.
      const attr = (p.attributes || []).filter(a => /indhold|st(ø|o)rrelse|volumen|flaske|size/i.test(a.name || '')).map(a => (a.terms || []).map(t => dec(t.name)).join(' ')).join(' ');
      const z = flaskerSize(name) ?? flaskerSize(attr) ?? flaskerSize(desc);
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      const mu = Math.pow(10, (p.prices && p.prices.currency_minor_unit) || 2);
      if (+p.prices.price / mu < 1) continue; // fx arrangementer til 0,01 kr.
      flaskerAdd(res, pid, { n: name + (z ? ' [' + z + ' cl]' : ''), p: +p.prices.price / mu, t: [], s: !!p.is_in_stock && p.is_purchasable !== false, u: p.permalink, z, k: p.id }); // k = produkt-id til kurv-link (?add-to-cart=<id>)
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
