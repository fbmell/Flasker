// Nemlig.com — køres på https://www.nemlig.com. Søgesiden /soeg?query= er server-renderet; data ligger i <script id="ng-state">.
window.flaskerRun = async function () {
  const res = {};
  for (const r of flaskerRules()) for (const q of flaskerQueries(r)) {
    let html; try { html = await flaskerText('/soeg?query=' + encodeURIComponent(q)); } catch (e) { flaskerFail(q, e); continue; }
    const m = html.match(/<script id="ng-state" type="application\/json">([\s\S]*?)<\/script>/);
    let st; try { st = JSON.parse(m[1]); } catch (e) { flaskerFail(q, 'ingen søgedata på siden'); continue; }
    let items = [];
    for (const k in st) { const b = st[k] && st[k].b; if (b && b.searchResult) items = b.searchResult.items || []; }
    for (const it of items) {
      if (it.type !== 'product') continue;
      const p = it.product;
      const z = flaskerSize(p.description);
      if (z == null) continue; // ikke en flaske (fx marcipan)
      const pid = flaskerMatch(p.title, z);
      if (!pid) continue;
      // Kampagner (fx "2 stk. 300,-") gemmes som mængdepris, hvis teksten kan tolkes.
      const tiers = [];
      (p.campaignLines || []).forEach(cl => {
        const mm = (cl.text || '').match(/(\d+)\s*stk\.?\s*(\d+(?:[.,]\d+)?)/i);
        if (mm && +mm[1] > 1) tiers.push([+mm[1], Math.round(parseFloat(mm[2].replace(',', '.')) / +mm[1] * 100) / 100]);
      });
      const camp = (p.campaignLines || []).map(c => c.text).filter(t => t && t !== 'Priskup').join(',');
      flaskerAdd(res, pid, {
        n: p.title + ' (' + p.description + ')' + (camp ? ' [' + camp + ']' : '') + (p.priceOriginal > p.price ? ' [før ' + p.priceOriginal / 100 + ']' : (p.campaignLines || []).some(c => c.text === 'Priskup') ? ' [tilbud]' : ''), // førprisen giver tilbuddet en slutdato i assemble.js
        p: p.price / 100, t: tiers, s: !!(p.availability && p.availability.type === 'Available'),
        u: 'https://www.nemlig.com/produkt/' + p.url, z
      });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
