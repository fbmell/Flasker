// Shopify-butikker (Bevco, Bottle Hero) — køres på butikkens forside. Bruger butikkens egen
// søge-forslag-JSON (/search/suggest.json), den samme som søgefeltet bruger.
// Størrelse læses fra titel, url-handle, billednavn eller beskrivelse.
window.flaskerRun = async function () {
  const res = {};
  const seen = new Set();
  for (const r of RULES) for (const q of flaskerQueries(r)) {
    let j; try { j = await (await fetch('/search/suggest.json?q=' + encodeURIComponent(q) + '&resources[type]=product&resources[limit]=10&resources[options][unavailable_products]=last')).json(); } catch (e) { continue; }
    for (const p of ((j.resources || {}).results || {}).products || []) {
      if (seen.has(p.handle)) continue; seen.add(p.handle);
      const img = (p.featured_image && p.featured_image.url) || p.image || '';
      const body = (p.body || '').replace(/<[^>]+>/g, ' ');
      const z = flaskerSize(p.title) ?? flaskerSize(p.handle.replace(/-/g, ' ')) ?? flaskerSize(decodeURIComponent(img.split('/').pop() || '').replace(/[-_]/g, ' ')) ?? flaskerSize(body);
      const pid = flaskerMatch(p.title, z);
      if (!pid) continue;
      flaskerAdd(res, pid, { n: p.title + (z ? ' [' + z + ' cl]' : '') + (p.vendor ? ' – ' + p.vendor : ''), p: +p.price, t: [], s: !!p.available, u: location.origin + '/products/' + p.handle, z });
    }
  }
  return flaskerCompact(res);
};
flaskerStart();
