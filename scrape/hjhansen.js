// H.J. Hansen Vin — køres på https://www.hjhansen-vin.dk. Bruger sidens egen søgning
// (/internal/search?phrase=…, JSON), som søgefeltet selv kalder. Priser har mængdetrin (fromQuantity).
// Mangler størrelsen i navnet, hentes produktsiden som JSON (bottleSize, fx "75 cl").
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const getJ = async u => (await fetch(u, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })).json();
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let j; try { j = await getJ('/internal/search?phrase=' + encodeURIComponent(q)); } catch (e) { flaskerFail(q, e); continue; }
    for (const p of (j.products || [])) {
      if (seen.has(p.url)) continue; seen.add(p.url);
      if (p.discontinued) continue;
      let z = flaskerSize(p.name);
      if (!flaskerMatch(p.name, z)) continue;
      if (z == null) { try { const d = await getJ(p.url); const b = d.response && d.response.bottleSize && d.response.bottleSize.value; if (b) z = flaskerSize(b); } catch (e) { } }
      const pid = flaskerMatch(p.name, z);
      if (!pid) continue;
      const prices = (p.prices || []).slice().sort((a, b) => a.fromQuantity - b.fromQuantity);
      if (!prices.length) continue;
      const base = prices[0].price;
      const tiers = prices.filter(x => x.fromQuantity > 1 && x.price < base).map(x => [x.fromQuantity, x.price]);
      flaskerAdd(res, pid, { n: p.name + (z != null && flaskerSize(p.name) == null ? ' [' + z + ' cl]' : ''), p: base, t: tiers, s: (p.stock || 0) > 0, u: location.origin + p.url, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
