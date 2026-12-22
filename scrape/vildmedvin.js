// VildMedVin — køres på https://www.vildmedvin.dk. Storefronten (Vue Storefront) søger i sit eget
// katalog-API (/api/catalog/…/product/_search) og henter aktuelle priser fra /api/product/prices.
// Størrelsen læses fra attributten bottle_size (oversat via katalogets attributliste), ellers fra navnet.
// Medlemspriser (tier_prices for kundegrupper) bruges ikke; kun normalpris eller tilbudspris i gyldig periode.
window.flaskerRun = async function () {
  const res = {};
  const api = '/api/catalog/vue_storefront_magento_1/';
  const post = async (u, body) => (await fetch(api + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  const attr = await post('attribute/_search?from=0&size=5', { query: { bool: { filter: { terms: { attribute_code: ['bottle_size'] } } } } });
  const opts = {};
  for (const h of (attr.hits && attr.hits.hits) || []) for (const o of (h._source.options || [])) opts[o.value] = o.label;
  const seen = new Map();
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let j; try { j = await post('product/_search?from=0&size=40&_source_include=sku,name,url_path,bottle_size,stock.is_in_stock,status,visibility', { query: { bool: { must: [{ match: { name: { query: q, operator: 'and' } } }], filter: [{ terms: { visibility: [2, 3, 4] } }, { terms: { status: [1] } }] } } }); } catch (e) { flaskerFail(q, e); continue; }
    for (const h of (j.hits && j.hits.hits) || []) {
      const p = h._source;
      if (seen.has(p.sku)) continue;
      const label = opts[p.bottle_size];
      const z = (label && flaskerSize(label)) ?? flaskerSize(p.name);
      const pid = flaskerMatch(p.name, z);
      if (!pid) continue;
      seen.set(p.sku, { pid, p, z });
    }
  }
  const items = [...seen.values()];
  const now = new Date();
  for (let i = 0; i < items.length; i += 20) {
    const chunk = items.slice(i, i + 20);
    let pr; try { pr = await (await fetch('/api/product/prices?skus=' + chunk.map(x => encodeURIComponent(x.p.sku)).join('%2C') + '&currencyCode=DKK&storeId=1&storeCode=default')).json(); } catch (e) { flaskerFail('priser', e); continue; }
    const bySku = {}; for (const it of (pr.result && pr.result.items) || []) bySku[it.sku] = it;
    for (const { pid, p, z } of chunk) {
      const it = bySku[p.sku]; if (!it || !it.price) continue;
      let price = it.price;
      const okFrom = !it.special_from_date || new Date(it.special_from_date) <= now, okTo = !it.special_to_date || new Date(it.special_to_date) >= now;
      if (it.special_price != null && it.special_price > 0 && okFrom && okTo) price = Math.min(price, it.special_price);
      flaskerAdd(res, pid, { n: p.name + (z != null ? ' [' + z + ' cl]' : ''), p: price, t: [], s: !!(p.stock && p.stock.is_in_stock), u: location.origin + '/' + p.url_path, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
