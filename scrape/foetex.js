// føtex.dk — køres på en søgeside, fx https://www.foetex.dk/search/?q=whisky (fra forsiden virker sidens router ikke).
// Søgningen kører i browseren (sidens egen søgning), så vi skifter søgeord med sidens router
// ($nuxt.$router.push('/search/?q=…')) og læser produktkortene. Kortenes navne er generiske
// ("Irish Whisky"), så hver ny vare slås op på sin produktside, hvis server-renderede
// schema.org-data giver mærke, navn, beskrivelse (land – % – størrelse), pris og lagerstatus.
// Matchning: "mærke + navn + beskrivelse", ellers første sætning af varebeskrivelsen
// (fx "Johnnie Walker Red Label er …"). Kendte varer kan låses i data/pins/foetex.json (produkt-id -> varenummer).
// Lager: kortets tekst "På lager online" / "Få på lager online"; "Sælges ikke online" og udsolgt = ikke på lager.
window.flaskerRun = async function () {
  // Sidens router viser kun søgeresultater, når man allerede står på en søgeside (fra forsiden skifter adressen, men siden bliver stående).
  if (!/^\/search/.test(location.pathname)) throw new Error('Start føtex-scraperen på https://www.foetex.dk/search/?q=whisky');
  const res = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pinById = {}; for (const [pid, p] of Object.entries(window.PINS || {})) for (const v of [].concat(p)) pinById[String(v)] = pid; // en vare kan have flere varenumre
  const seen = new Set(), done = new Set();
  const qs = r => [...new Set([r[1], r[5]])];
  const cardsNow = () => [...document.querySelectorAll('a.product-card')];
  const search = async q => {
    if (done.has(q)) return []; done.add(q);
    try { const pr = window.$nuxt.$router.push({ path: '/search/', query: { q } }); if (pr && pr.catch) await pr.catch(() => {}); } catch (e) { }
    let prev = null, stable = 0;
    for (let i = 0; i < 40 && stable < 3; i++) {
      await sleep(350);
      const ok = new URLSearchParams(location.search).get('q') === q;
      const sig = ok + '|' + cardsNow().map(a => a.getAttribute('href')).join();
      stable = (sig === prev && ok) ? stable + 1 : 0; prev = sig;
    }
    return cardsNow().map(a => ({ href: a.getAttribute('href'), txt: a.innerText.replace(/\s+/g, ' ').trim(),
      price: ((a.querySelector('.after-price') || {}).innerText || '').trim(), unit: ((a.querySelector('.price-pr-unit') || {}).innerText || '').replace(/\s+/g, ' ').trim() }));
  };
  const firstSentence = t => (t || '').replace(/\s+/g, ' ').split(/(?<=[a-zæøå0-9])\.\s/i)[0].slice(0, 160);
  const look = async (card) => {
    const id = (card.href.match(/\/(\d+)\/?$/) || [])[1] || '';
    let d; try { d = new DOMParser().parseFromString(await flaskerText(card.href), 'text/html'); } catch (e) { flaskerFail(card.href, e); return; }
    const p = [...d.querySelectorAll('script[type="application/ld+json"]')].map(s => { try { return JSON.parse(s.textContent); } catch (e) { return null; } }).find(x => x && x['@type'] === 'Product');
    if (!p) return;
    // Kun varer fra afdelingen Vin & Spiritus (føtex.dk sælger også høretelefoner, legetøj, bøger …)
    const crumbs = [...d.querySelectorAll('script[type="application/ld+json"]')].map(s => { try { return JSON.parse(s.textContent); } catch (e) { return null; } }).filter(x => x && x['@type'] === 'BreadcrumbList').flatMap(x => (x.itemListElement || []).map(i => i.name || ''));
    if (!crumbs.some(c => /vin\s*&\s*spiritus|spiritus|likør/i.test(c))) return;
    const desc = String(p.description || '').split(/<br\s*\/?>/i)[0].replace(/<[^>]+>/g, ' ').trim();
    const main = ((d.querySelector('main') || d.body).textContent || '').replace(/\s+/g, ' ');
    const lang = (main.match(/Beskrivelse\s+Specifikationer\s+Beskrivelse\s+(.+)/) || [])[1] || '';
    // Størrelse: beskrivelsen ("… - 70 cl"), ellers kortets literpris (pris / kr. pr. liter), ellers kortets tekst. Ukendt størrelse = springes over.
    const num = t => { const m = (t || '').replace(/\s/g, '').match(/(\d+(?:[.,]\d{1,2})?)/); return m ? parseFloat(m[1].replace(',', '.')) : null; };
    const cp = num(card.price), perL = num(card.unit);
    const zUnit = cp && perL && /\/\s*L/i.test(card.unit) ? Math.round(cp / perL * 100 * 2) / 2 : null;
    const z = flaskerSize(desc) ?? zUnit ?? flaskerSize(card.txt);
    if (z == null) return;
    const base = `${p.brand || ''} ${p.name || ''}`.trim();
    let pid = pinById[id];
    let n = base + (desc ? ' – ' + desc : '');
    if (!pid) {
      pid = flaskerMatch(`${base} ${desc}`, z);
      if (!pid) { const s1 = firstSentence(lang); pid = flaskerMatch(`${base} ${s1}`, z); if (pid) n = base + ' · ' + s1 + (desc ? ' – ' + desc : ''); } // ' · ' bevares af assemble.js' navnekontrol
      if (!pid || (window.PINS || {})[pid]) return; // låste varer tages kun fra deres eget varenummer
    }
    const price = +((p.offers || {}).price);
    if (!price) return;
    const online = /p[åa] lager online/i.test(card.txt) && !/s[æa]lges ikke online|udsolgt online|ikke p[åa] lager online/i.test(card.txt);
    const offer = /skarp\s*pris/i.test(card.txt) ? ' [skarp pris]' : ''; // mærkatet bruges i assemble.js til at give tilbud en slutdato
    flaskerAdd(res, pid, { n: n.slice(0, 150) + offer, p: price, t: [], s: online, u: 'https://www.foetex.dk' + card.href, z });
  };
  for (const r of flaskerRules()) {
    for (const q of qs(r)) {
      for (const c of await search(q)) { if (seen.has(c.href)) continue; seen.add(c.href); await look(c); }
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
