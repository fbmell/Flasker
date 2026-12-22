// BilkaToGo — køres på https://www.bilkatogo.dk/s/?query=x
// Søgningen kører i browseren; vi skifter søgeord via sidens egen router og læser produktkortene.
// BilkaToGo's navne er generiske ("Blended Scotch Whisky Johnnie Walker"), så kendte varer er låst til et
// produkt-id i data/pins/bilkatogo.json (window.PINS). Priserne er standardvarehusets (uden login).
window.flaskerRun = async function () {
  const res = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pinById = {}; for (const [pid, p] of Object.entries(window.PINS || {})) pinById[p.split('/')[1]] = pid;
  // Søgeord ud fra produktsidens slug (aar -> år osv.), med produktets almindelige søgeord som reserve.
  const fix = w => ({ aar: 'år', moerk: 'mørk', likoer: 'likør', cremelikoer: 'cremelikør', kaffelikoer: 'kaffelikør', m: '' }[w] ?? w);
  const slugQ = pin => pin.split('/')[0].split('-').map(fix).filter(Boolean).join(' ');
  const found = new Set(), done = new Set(), empty = new Set();
  const qs = r => [...new Set([r[1], r[5]])]; // egne søgeord pr. produkt (dubletter fanges af done)
  const search = async q => {
    if (done.has(q)) return; done.add(q);
    try { const pr = window.$nuxt.$router.push({ path: '/s/', query: { query: q } }); if (pr && pr.catch) await pr.catch(() => {}); } catch (e) { }
    let prev = null, stable = 0;
    // Siden viser 0 varer, mens den venter på svaret – en tom side godtages derfor først efter 6 sek. (ellers tabes varer, når Bilka er langsom)
    const t0 = Date.now(), cards = () => document.querySelectorAll('.product-card a[href*="/produkt/"]').length;
    for (let i = 0; i < 40 && (stable < 2 || (!cards() && Date.now() - t0 < 6000)); i++) {
      await sleep(350);
      const ok = (window.$nuxt.$store.state.search.searchConfig || {}).query === q;
      const sig = ok + [...document.querySelectorAll('.product-card a[href*="/produkt/"]')].map(a => a.href).join();
      stable = (sig === prev && ok) ? stable + 1 : 0; prev = sig;
    }
    if (cards()) empty.delete(q); else empty.add(q);
    readCards();
  };
  const readCards = () => {
    for (const c of document.querySelectorAll('.product-card')) {
      const a = c.querySelector('a[href*="/produkt/"]'); if (!a) continue;
      const txt = c.innerText.replace(/\s+/g, ' ').trim();
      const parts = a.getAttribute('href').split('/'); const slug = parts[2] || '', id = parts[3] || '';
      const pe = c.querySelector('.product-price');
      const pm = pe && pe.innerText.replace(/\s/g, '').match(/(\d+)(?:[,.](\d{2}|-))?/);
      let price = pm ? +pm[1] + (pm[2] && pm[2] !== '-' ? +pm[2] / 100 : 0) : null;
      const zm = txt.match(/(\d+(?:[.,]\d+)?)\s?(cl|ml|l)(?=\d|\b)/i);
      const z = zm ? flaskerSize(zm[1] + ' ' + zm[2]) : null;
      // Udsolgte kort ("UDSOLGT SE LIGN.") har ingen pris – så regnes den ud fra literprisen (ellers ville "70" fra "70 cl" blive prisen).
      if (price == null) { const lm = txt.match(/(\d+(?:\.\d{3})*,\d{2})\/L/); if (lm && z) price = Math.round(parseFloat(lm[1].replace(/\./g, '').replace(',', '.')) * z) / 100; }
      if (price == null) continue;
      let pid = pinById[id];
      if (!pid) {
        pid = flaskerMatch(txt.replace(/\d+[,.]\d+\/L\..*$/, '') + ' ' + slug.replace(/-/g, ' '), z);
        if (!pid || (window.PINS || {})[pid]) continue; // låste varer tages kun fra deres eget produkt-id
      }
      const tiers = [];
      const mb = txt.match(/(\d+)\s*(?:stk\.?|for)\s*(\d+)[,.-]/i);
      if (mb && +mb[1] > 1) tiers.push([+mb[1], Math.round(+mb[2] / +mb[1] * 100) / 100]);
      if (pinById[id]) found.add(pinById[id]);
      flaskerAdd(res, pid, { n: txt.replace(/\s\d+$/, '').slice(0, 110), p: price, t: tiers, s: !/udsolgt|ikke p[åa] lager|midlertidigt/i.test(txt), u: a.href, z });
    }
  };
  for (const r of flaskerRules()) {
    const pin = (window.PINS || {})[r[0]];
    if (pin) { for (const q of [slugQ(pin), ...qs(r)]) { if (found.has(r[0])) break; await search(q); } }
    else for (const q of qs(r)) await search(q);
  }
  // Varer, der var her sidst (FLASKER_KNOWN sættes af scrape_local.mjs), men mangler nu: prøv igen efter en pause.
  // Er søgningen stadig tom, meldes den som fejlet, så den gamle linje beholdes; giver den andre varer, er flasken reelt væk.
  const gone = () => flaskerRules().filter(r => (window.FLASKER_KNOWN || []).includes(r[0]) && !res[r[0]]);
  const words = r => { const pin = (window.PINS || {})[r[0]]; return pin ? [slugQ(pin), ...qs(r)] : qs(r); };
  if (gone().length) {
    await sleep(8000);
    for (const r of gone()) for (const q of words(r)) { if (res[r[0]]) break; done.delete(q); await search(q); await sleep(700); }
  }
  for (const r of gone()) if (words(r).every(q => empty.has(q))) flaskerFail(r[0], 'tom søgning, men varen var her sidst');
  return flaskerCompact(res);
};
flaskerStart();
