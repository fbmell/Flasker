// Philipson Wine — køres på https://philipsonwine.com. Søgesiden henter sine produkter fra et JSON-feed
// (Default.aspx?...&feed=true&feedtype=productListOnly). Hvert produkt har enkeltpris (priceDouble),
// pris ved "kolli"-antal (googleImpression.price + quantityDescription "Pr. fl. v/ 2"), lager og flaskestørrelse.
window.flaskerRun = async function () {
  const res = {};
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    const u = '/Default.aspx?Search=' + encodeURIComponent(q) + '&ID=6301&DefaultSortValues=SpBottleSizePriority,SpCalculatedPrice&DefaultSortDirections=ASC,ASC&DoNotShowVariantsAsSingleProducts=True&feed=true&redirect=false&HideDefaultFacets=True&feedtype=productListOnly&PageSize=48';
    let j; try { j = await flaskerJSON(u); } catch (e) { flaskerFail(q, e); continue; }
    for (const c of (j[0] && j[0].ProductsContainer) || []) for (const p of c.Product || []) {
      let g = {}; try { g = JSON.parse(p.googleImpression || '{}'); } catch (e) { }
      const z = g.bottleSize ? +g.bottleSize : flaskerSize(p.quantityDescription || '');
      const pid = flaskerMatch(p.name, z);
      if (!pid) continue;
      const unit = +p.priceDouble || +g.unitprice || +g.price;
      const km = (p.quantityDescription || '').match(/v\/\s*(\d+)/);
      const kolli = km ? +km[1] : 1;
      const tiers = kolli > 1 && g.price && g.price < unit ? [[kolli, +g.price]] : [];
      const stock = !p.outOfStock && +(p.stockLevel || 0) > 0;
      flaskerAdd(res, pid, { n: p.name + ' (' + (p.quantityDescription || '') + ', lager ' + p.stockLevel + ')', p: unit, t: tiers, s: stock, u: 'https://philipsonwine.com' + p.link, z, k: p.productId });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
