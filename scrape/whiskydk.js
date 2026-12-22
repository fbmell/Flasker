// Whisky.dk — køres på https://www.whisky.dk. Søgesiden /shop/search-1.html?keyword= er server-renderet (DanDomain).
// Søgningen giver meget støj og svarer tomt ved for mange hurtige søgninger (vandkander, askebægre, uafhængige aftapninger), så kendte varer er låst i data/pins/whiskydk.json.
window.flaskerRun = async function () {
  const res = {}, empty = new Set();
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    // Whisky.dk svarer med en tom resultatside, hvis der søges for hurtigt; derfor pause og ét nyt forsøg.
    let doc = null;
    for (let tries = 0; tries < 2; tries++) {
      await new Promise(ok => setTimeout(ok, tries ? 5000 : 1300));
      try { doc = new DOMParser().parseFromString(await flaskerText('/shop/search-1.html?keyword=' + encodeURIComponent(q)), 'text/html'); } catch (e) { flaskerFail(q, e); break; }
      if (doc.querySelector('form[name^="myform"]')) break;
    }
    if (!doc) continue;
    if (!doc.querySelector('form[name^="myform"]')) empty.add(q);
    for (const f of doc.querySelectorAll('form[name^="myform"]')) {
      const a = f.querySelector('.name a'); if (!a) continue;
      const name = (a.getAttribute('title') || a.textContent).trim();
      const z = flaskerSize(name);
      const href = a.getAttribute('href') || '';
      // Låste varer (data/pins/whiskydk.json) genkendes på produktsiden; ellers matches navnet.
      let pid = Object.keys(window.PINS || {}).find(k => href.endsWith(window.PINS[k]));
      if (!pid) { pid = flaskerMatch(name, z); if (!pid || (window.PINS || {})[pid]) continue; }
      const tiers = [];
      let unit = null;
      for (const li of f.querySelectorAll('ul.Prices_Custom_UL li')) {
        const amt = +((li.querySelector('.amount') || {}).textContent || 1);
        const pe = li.querySelector('[data-unitprice]');
        if (!pe) continue;
        const pr = parseFloat(pe.getAttribute('data-unitprice'));
        if (amt <= 1) unit = unit == null ? pr : Math.min(unit, pr); else tiers.push([amt, pr]);
      }
      if (unit == null) continue;
      const txt = f.textContent.replace(/\s+/g, ' ');
      const soldout = /udsolgt|ikke p[åa] lager|forventes|bestillingsvare|sold out/i.test(txt) || !f.querySelector('input[type=image], .BuyButton_ProductList');
      flaskerAdd(res, pid, { n: name, p: unit, t: tiers, s: !soldout, u: new URL(a.getAttribute('href'), location.origin).href, z });
    }
  }
  // Låste varer, der ikke dukkede op i søgningen (fx skubbet ned af vandkander), hentes direkte fra produktsiden.
  for (const [pid, slug] of Object.entries(window.PINS || {})) {
    if ((res[pid] || []).some(c => c.u.endsWith(slug))) continue;
    let doc; try { doc = new DOMParser().parseFromString(await flaskerText('/shop/' + slug), 'text/html'); } catch (e) { flaskerFail(slug, e); continue; }
    const name = ((doc.querySelector('h1') || {}).textContent || doc.title || '').replace(/\s+/g, ' ').trim();
    const tiers = []; let unit = null;
    for (const li of doc.querySelectorAll('ul.Prices_Custom_UL li')) {
      const amt = +((li.querySelector('.amount') || {}).textContent || 1);
      const pe = li.querySelector('[data-unitprice]'); if (!pe) continue;
      const pr = parseFloat(pe.getAttribute('data-unitprice'));
      if (amt <= 1) unit = unit == null ? pr : Math.min(unit, pr); else tiers.push([amt, pr]);
    }
    if (unit == null) { const pe = doc.querySelector('[data-unitprice]'); if (pe) unit = parseFloat(pe.getAttribute('data-unitprice')); }
    if (unit == null) continue;
    const inStock = /Status:\s*På lager/i.test(doc.body.textContent.replace(/\s+/g, ' '));
    flaskerAdd(res, pid, { n: name + ' [produktside]', p: unit, t: tiers, s: inStock, u: location.origin + '/shop/' + slug, z: flaskerSize(name) });
  }
  // En tom side kan både betyde "findes ikke" og "søgt for hurtigt" – teksten er den samme. Var varen her sidst (FLASKER_KNOWN sættes af
  // scrape_local.mjs), og er den nu væk efter en tom søgning, meldes det som en fejl, så den gamle linje beholdes og kan tjekkes.
  for (const r of flaskerRules()) if ((window.FLASKER_KNOWN || []).includes(r[0]) && !res[r[0]] && [r[1], r[5]].some(q => empty.has(q))) flaskerFail(r[0], 'tom søgning, men varen var her sidst');
  return flaskerCompact(res);
};
flaskerStart();
