// WooCommerce-butikker (Spitus) — køres på butikkens forside. Bruger WooCommerce' offentlige
// butiks-API /wp-json/wc/store/v1/products?search= (samme data som butikkens egne sider).
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const dec = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let j; try { j = await (await fetch('/wp-json/wc/store/v1/products?search=' + encodeURIComponent(q) + '&per_page=30')).json(); } catch (e) { continue; }
    if (!Array.isArray(j)) continue;
    for (const p of j) {
      if (seen.has(p.id)) continue; seen.add(p.id);
      const name = dec(p.name);
      const desc = dec((p.short_description || '') + ' ' + (p.description || '')).replace(/<[^>]+>/g, ' ');
      const z = flaskerSize(name) ?? flaskerSize(desc);
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      const mu = Math.pow(10, (p.prices && p.prices.currency_minor_unit) || 2);
      flaskerAdd(res, pid, { n: name + (z ? ' [' + z + ' cl]' : ''), p: +p.prices.price / mu, t: [], s: !!p.is_in_stock && p.is_purchasable !== false, u: p.permalink, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
