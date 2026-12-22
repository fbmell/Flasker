// Test af prisberegningen i index.html med de rigtige data.
//  1) Tilfældige kurve (også med typer, antal og "ekstra pakke"-grænse) sammenlignes med en facitliste, der prøver ALLE fordelinger
//     og regner fragten ud på sin egen måde fra shops.json.
//  2) Sidens opførsel: ødelagte links, dubletter, udløbne tilbud, butikker med gamle priser, foldet tabel og bundlinje på mobil.
// Brug: node scrape/tools/test_optimize.js [antal kurve]      (ca. 10 sekunder; kræver npm install)
const { start } = require('./serve.js');
let n = 0, bad = 0;
const ok = (what, cond, info = '') => { n++; if (!cond) { bad++; console.log('FEJL', what, info); } };
(async () => {
  const { browser, override, url, close } = await start();
  const errors = [];
  const open = async (hash = '', opt = {}, date) => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, ...opt });
    if (date) await page.clock.setFixedTime(new Date(date + 'T12:00:00'));
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url + hash, { waitUntil: 'networkidle' }); await page.waitForTimeout(150);
    return page;
  };
  const txt = async (p, sel) => (await p.textContent(sel)).replace(/\s+/g, ' ').trim();

  // ---------- 1) mod facit ----------
  let p = await open();
  const r = await p.evaluate(count => {
    const F = window.__flasker, out = { n: 0, split: 0, limited: 0, bad: [] };
    let seed = 20261222; const rnd = k => (seed = seed * 16807 % 2147483647) % k;
    const S = Object.fromEntries(F.SHOPS.map(s => [s.id, s]));
    // Fragt skrevet uafhængigt af siden: gratis-grænse > trin efter beløb > trin efter antal > fast pris; gebyrer lægges altid til
    const ship = (s, sum, fl) => {
      let f = s.fee;
      const b = (s.fee_by_bottles || []).filter(x => fl <= x[0])[0]; if (b) f = b[1];
      const t = (s.fee_by_subtotal || []).filter(x => sum < x[0])[0]; if (t) f = t[1];
      if (typeof s.free_from === 'number' && sum >= s.free_from) f = s.fee_when_free || 0;
      return f + (s.extra_fees || 0) + fl * (s.per_bottle_fee || 0);
    };
    const options = l => {
      const ids = l.id[0] === '@' ? F.GMAP[l.id.slice(1)].products : [l.id], res = [];
      for (const id of ids) for (const [sid, o] of Object.entries(F.OFFERS[id] || {})) if (o.in_stock)
        res.push([sid, Math.min(o.price, ...(o.tiers || []).filter(t => l.qty >= t.min).map(t => t.price)) * l.qty, l.qty]);
      return res;
    };
    const brute = (lines, extra) => {
      const O = lines.map(options); let min = Infinity;
      const rec = (i, pick) => {
        if (i < O.length) { for (const o of O[i]) rec(i + 1, [...pick, o]); return; }
        const g = {}; for (const [sid, c, q] of pick) { const x = g[sid] = g[sid] || [0, 0]; x[0] += c; x[1] += q; }
        let tot = 0; for (const sid in g) {
          const s = S[sid], sum = Math.round(g[sid][0] * 100) / 100, f = ship(s, sum, g[sid][1]);
          if (s.min_order && (s.min_order_includes_fees ? sum + f : sum) < s.min_order - 1e-9) return;
          tot += sum + f + extra;
        }
        if (tot < min) min = tot;
      };
      rec(0, []); return min;
    };
    const ids = Object.keys(F.PMAP).filter(id => F.lineCands({ id, qty: 1 }).length), types = ['@akvavit', '@cognac', '@amaro', '@tor-vermouth'].filter(t => F.GMAP[t.slice(1)]);
    while (out.n < count) {
      const lines = []; const len = 1 + rnd(4);
      while (lines.length < len) { const id = lines.length === 0 && rnd(3) === 0 ? types[rnd(types.length)] : ids[rnd(ids.length)]; if (!lines.some(l => l.id === id)) lines.push({ id, qty: 1 + rnd(3) }); }
      if (lines.reduce((a, l) => a * options(l).length, 1) > 60000) continue;
      out.n++;
      const free = F.optimize(lines, false, null, 0);
      for (const extra of [0, 50]) {
        const want = brute(lines, extra), got = extra ? F.optimize(lines, false, null, extra) : free;
        const gotV = got ? got.total + extra * got.parts.length : Infinity;
        if (got && got.parts.length > 1 && !extra) out.split++;
        if (extra && got && got.parts.length < free.parts.length) out.limited++;
        if (got && Math.abs(got.parts.reduce((a, x) => a + x.total, 0) - got.total) > 0.01) out.bad.push(['sum', lines]);
        if (!(gotV === want || Math.abs(gotV - want) < 0.011)) out.bad.push([JSON.stringify(lines), 'grænse ' + extra, 'siden ' + gotV, 'facit ' + want]);
      }
    }
    return out;
  }, +(process.argv[2] || 150));
  ok('beregning mod facit', !r.bad.length, JSON.stringify(r.bad.slice(0, 5)));
  ok('testen dækker delte kurve og grænsen', r.split > 10 && r.limited > 0, JSON.stringify(r));
  console.log(`${r.n} kurve mod facit (${r.split} delt på flere butikker; grænsen på 50 kr. gav færre pakker i ${r.limited})`);
  await p.close();

  // ---------- 2) sidens opførsel ----------
  await Promise.all([
    (async () => { const p = await open('#k=%E0%A4%A'); ok('ødelagt link giver en tom kurv', /^Priser opdateret/.test(await txt(p, '#updated')) && !(await txt(p, '#basket')), await txt(p, '#updated')); await p.close(); })(),
    (async () => { const p = await open('#k=bulleit,bulleit*2,findes-ikke,constructor'); ok('dubletter lægges sammen', await p.locator('#basket li').count() === 1 && await p.inputValue('#basket input') === '3'); await p.close(); })(),
    (async () => {
      const p = await open('#k=bulleit*2,campari,@gin,carpano-antica');
      ok('butikker, der mangler noget, er foldet sammen', await p.locator('#cmp details.lacks:not([open])').count() === 1 && await p.locator('#cmp details .na').count() + await p.locator('#cmp > table tbody tr').count() === 19);
      ok('ingen bundlinje på computer', !(await p.locator('#bar').isVisible()));
      const v = await p.evaluate(() => document.querySelector('#best .total').textContent);
      await p.selectOption('#split', '100'); await p.reload({ waitUntil: 'networkidle' });
      ok('grænsen for ekstra pakker huskes', await p.inputValue('#split') === '100', v); await p.close();
    })(),
    (async () => {
      const p = await open('#k=bulleit*2,campari,@gin,carpano-antica', { viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true });
      ok('bundlinje på mobil med samme pris', await p.locator('#bar').isVisible() && (await txt(p, '#bar')).includes(await txt(p, '#best .total')));
      ok('ingen vandret rulning på mobil', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.click('#bar'); await p.waitForTimeout(1200);
      ok('bundlinjen ruller til løsningen og forsvinder', !(await p.locator('#bar').isVisible())); await p.close();
    })(),
  ]);
  // Udløbne tilbud og en butik, der ikke er hentet: kunstige data oven på de rigtige (filerne på disken røres ikke)
  override['prices.json'] = d => {
    d.updated = '2027-03-01'; for (const s in d.shop_fetched) d.shop_fetched[s] = s === 'topdrinks' ? '2027-02-15' : '2027-03-01';
    const mk = (product, shop, price, x) => ({ product, shop, price, tiers: [], in_stock: true, url: 'https://example.com', name: 'x', size_cl: 70, fetched: d.shop_fetched[shop], ...x });
    d.prices = [mk('bulleit', 'bottlehero', 100, { until: '2027-03-02', until_sure: true, normal: 150 }), mk('campari', 'bottlehero', 100, { until: '2027-03-02', normal: 150 }), mk('absolut', 'bottlehero', 100, { until: '2027-03-09', normal: 150 }), mk('aperol', 'topdrinks', 100)];
    d.deals = [];
  };
  p = await open('#k=bulleit,campari,absolut,aperol', {}, '2027-03-04');
  const best = await txt(p, '#best');
  ok('sikkert udløbet tilbud regnes til normalpris', /sluttede 2\. marts – regnet med normalprisen/.test(best) && /350,00/.test(best), best);
  ok('skønnet udløb beholder prisen og advarer', /kan være slut \(tilbudsugen sluttede 2\. marts, normalt 150,00 kr\.\)/.test(best), best);
  ok('aktivt tilbud viser slutdato', /formentlig til og med 9\. marts/.test(best), best);
  ok('gammel butik nævnes øverst og ved varen', /ældre priser fra Topdrinks \(15\. februar\)/.test(await txt(p, '#updated')) && /Prisen er fra 15\. februar/.test(best), await txt(p, '#updated'));
  ok('ingen konsolfejl', !errors.length, errors.join(' | '));
  await close();
  console.log(n, 'tjek,', bad, 'fejl');
  process.exit(bad ? 1 : 0);
})();
