// Juul's Vin & Spiritus — køres på https://www.juuls.dk. Sidens egen søge-endpoint /system/data/relewise-search?q= returnerer JSON med HTML-kort (max 5 pr. søgning).
window.flaskerRun = async function () {
  const res = {};
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let j; try { j = await flaskerJSON('/system/data/relewise-search?q=' + encodeURIComponent(q)); } catch (e) { flaskerFail(q, e); continue; }
    for (const p of j.products || []) {
      const doc = new DOMParser().parseFromString(p.searchItemHtml, 'text/html');
      const a = doc.querySelector('a[href*="/varekort/"]') || doc.querySelector('a[href]');
      const nameEl = [...doc.querySelectorAll('a')].find(x => x.querySelector('small'));
      if (!nameEl) continue;
      const small = nameEl.querySelector('small').textContent.replace(/\s+/g, ' ').trim();
      const name = nameEl.childNodes[0].textContent.replace(/\s+/g, ' ').trim();
      const z = flaskerSize(small.replace(/(\d+)CL/i, '$1 cl'));
      const pid = flaskerMatch(name, z);
      if (!pid) continue;
      const prices = [...doc.querySelectorAll('.e-price-price')].map(e => parseFloat(e.textContent.replace(/\./g, '').replace(',', '.')));
      const txt = doc.body.textContent.replace(/\s+/g, ' ');
      const inp = doc.querySelector('input[name=Quantity]');
      const max = inp ? +(inp.getAttribute('max') || 0) : 0;
      // Mængdepris ("v/ 6 stk.") hvis der er flere priser
      const tiers = [];
      const vm = [...txt.matchAll(/(\d+(?:\.\d{3})*,\d{2})\s*DKK\s*v\/\s*(\d+)\s*stk/gi)].map(m => [+m[2], parseFloat(m[1].replace(/\./g, '').replace(',', '.'))]);
      vm.filter(t => t[0] > 1).forEach(t => tiers.push(t));
      const unit = (vm.find(t => t[0] === 1) || [1, Math.max(...prices)])[1];
      flaskerAdd(res, pid, { n: name + ' (' + small + ')' + (prices.length > 1 ? ' priser=' + prices.join('/') : ''), p: unit, t: tiers, s: max > 0 && !/udsolgt/i.test(txt), u: 'https://www.juuls.dk' + a.getAttribute('href'), z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
