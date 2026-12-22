// Magento-butikker (Topdrinks, Barlife) — køres på butikkens forside. Bruger butikkens offentlige
// GraphQL-endpoint (/graphql), som storefronten selv bruger. Butikskoden (dansk butik/DKK) læses fra siden.
window.flaskerRun = async function () {
  const res = {};
  const m = document.documentElement.innerHTML.match(/STORE_CODE\s*=\s*'([^']+)'|"storeCode":"([^"]+)"/);
  const store = m ? (m[1] || m[2]) : 'default';
  const gql = async q => { const j = await flaskerJSON('/graphql?query=' + encodeURIComponent(q), { headers: { Store: store } }); if (!j.data) throw new Error((j.errors && j.errors[0] && j.errors[0].message) || 'intet svar'); return j.data; };
  const cfg = (await gql('{ storeConfig { product_url_suffix default_display_currency_code } }')).storeConfig;
  if (cfg.default_display_currency_code !== 'DKK') return 'ERR valuta ' + cfg.default_display_currency_code + ' (butikskode ' + store + ')';
  const suf = cfg.product_url_suffix || '';
  const seen = new Set();
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let d; try { d = await gql('{ products(search: ' + JSON.stringify(q) + ', pageSize: 30) { items { name url_key stock_status price_range { minimum_price { final_price { value } } } price_tiers { quantity final_price { value } } } } }'); } catch (e) { flaskerFail(q, e); continue; }
    for (const p of (d && d.products && d.products.items) || []) {
      if (seen.has(p.url_key)) continue; seen.add(p.url_key);
      const z = flaskerSize(p.name);
      const pid = flaskerMatch(p.name, z);
      if (!pid) continue;
      const price = p.price_range.minimum_price.final_price.value;
      const tiers = (p.price_tiers || []).filter(t => t.quantity > 1 && t.final_price.value < price).map(t => [t.quantity, t.final_price.value]);
      flaskerAdd(res, pid, { n: p.name, p: price, t: tiers, s: p.stock_status === 'IN_STOCK', u: location.origin + '/' + p.url_key + suf, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
