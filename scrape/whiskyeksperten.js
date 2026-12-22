// Whiskyeksperten (whiskyeksperten.dk) — køres på butikkens forside.
// Bruger butikkens almindelige søgeside /soeg?q=… (server-renderet, 60 kort pr. side, ?p=2 for næste side).
// Hvert kort er <a class="product"> med .name, .name_extra ("70 cl, 46,9%"), .quantity ("På lager"/"Ikke på lager")
// og .price ("519,00 kr." evt. efterfulgt af .price_before med førprisen, som ignoreres).
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  const num = s => parseFloat(s.replace(/\./g, '').replace(',', '.'));
  const page = async (q, p) => new DOMParser().parseFromString(await (await flaskerFetch('/soeg?q=' + encodeURIComponent(q) + (p > 1 ? '&p=' + p : ''))).text(), 'text/html');
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    for (let p = 1; p <= 3; p++) {
      let doc; try { doc = await page(q, p); } catch (e) { flaskerFail(q, e); break; }
      const cards = [...doc.querySelectorAll('a.product')];
      for (const a of cards) {
        const url = a.href.split('?')[0];
        if (seen.has(url)) continue; seen.add(url);
        const nm = (a.querySelector('.name') || a).textContent.replace(/\s+/g, ' ').trim();
        const extra = ((a.querySelector('.name_extra') || {}).textContent || '').replace(/\s+/g, ' ').trim();
        const z = flaskerSize(extra) ?? flaskerSize(nm);
        const pid = flaskerMatch(nm, z);
        if (!pid) continue;
        const pe = a.querySelector('.price');
        if (!pe) continue;
        const first = [...pe.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ');
        const m = (first || pe.textContent).match(/(\d{1,3}(?:\.\d{3})*(?:,\d{2})?)\s*kr/i);
        if (!m) continue;
        const stock = ((a.querySelector('.quantity') || {}).textContent || '').trim();
        flaskerAdd(res, pid, { n: nm + (extra ? ' (' + extra + ')' : ''), p: num(m[1]), t: [], s: /på lager/i.test(stock) && !/ikke på lager/i.test(stock), u: url, z });
      }
      if (cards.length < 60) break;
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
