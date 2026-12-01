// føtex — køres på https://www.foetex.dk/search/?q=gin
// Søgningen kører i browseren; vi skifter søgeord via sidens egen router (/search/?q=…) og læser produktdata
// fra produktkortenes egne Vue-komponenter (mærke, navn, kort beskrivelse, indhold, pris og lager).
// Lager: på lager online eller i mindst ét varehus (føtex regnes uden fragt – man henter selv).
window.flaskerRun = async function () {
  const res = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const done = new Set(), seen = new Set();
  const read = () => [...document.querySelectorAll('.product-card')].map(el => {
    let vm = el.__vue__; for (let i = 0; i < 6 && vm; i++) { if (vm.$props && vm.$props.product) return vm.$props.product; vm = vm.$parent; }
    return null;
  }).filter(Boolean);
  const search = async q => {
    if (done.has(q)) return; done.add(q);
    try { const pr = window.$nuxt.$router.push({ path: '/search/', query: { q } }); if (pr && pr.catch) await pr.catch(() => {}); } catch (e) { }
    let prev = null, stable = 0;
    for (let i = 0; i < 30 && stable < 2; i++) {
      await sleep(400);
      const ok = new URLSearchParams(location.search).get('q') === q;
      const sig = ok + read().map(p => p.id).join();
      stable = (sig === prev && ok) ? stable + 1 : 0; prev = sig;
    }
    for (const p of read()) {
      if (seen.has(p.id)) continue; seen.add(p.id);
      const summary = (p.summary || '').replace(/<[^>]+>/g, ' ');
      const name = [p.brand, p.name, summary].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      const unit = (p.net_content_unit_of_measure || '').toLowerCase();
      const z = p.net_content && /^(cl|ml|l)$/.test(unit) ? flaskerSize(p.net_content + ' ' + unit) : flaskerSize(summary);
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      const price = +p.sales_price;
      if (!price) continue;
      const inStock = !!p.is_in_stock_online || (p.in_stock_stores_count || 0) > 0;
      flaskerAdd(res, pid, { n: name.slice(0, 110), p: price, t: [], s: inStock, u: 'https://www.foetex.dk' + (p.canonical_url || '/produkter/x/' + p.id + '/'), z });
    }
  };
  for (const r of flaskerRules()) for (const q of [...new Set([r[1], r[5]])]) await search(q);
  return flaskerCompact(res);
};
flaskerStart();
