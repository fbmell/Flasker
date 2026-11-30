// Fælles matcher. build.py sætter window.RULES foran og butikkens scraper bagefter.
// RULES = [[id, søgeord, [must...], [not...], størrelse_cl, mærke], ...] fra products.json.
window.FLASKER_NORM = s => (s || '').toLowerCase().replace(/\d+(?:[.,]\d+)?\s?%(?:\s?vol\.?)?/g, ' ').replace(/\b\d+(?:[.,]\d+)?\s?(?:cl|ml|ltr|liter|l)\b/g, ' ').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Aldrig: gaveæsker, glas, bundter, miniaturer, RTD-dåser, kalendere ...
window.FLASKER_EXCL = /\b(gaveaeske|gaveaske|gave|gaveboks|gaveset|gavesaet|giftbox|gift|glas|glass|glasses|traekasse|kasse|pakke|kit|miniature|mini|cocktail|pocket|daase|dase|can|shot|shots|smagekasse|julekalender|kalender|sampler|tasting|handklaede|kop|krus|magnum|marcipan|chokolade)\b|\b\d+\s?x\b|\bx\s?\d+\b/;
// Størrelse i cl ud fra tekst ("70 cl", "0,7 l", "700 ml", "1 ltr").
window.flaskerSize = function (raw) { const m = (raw || '').toLowerCase().match(/(\d+(?:[.,]\d+)?)\s?(cl|ml|ltr|liter|l)\b/); if (!m) return null; const v = parseFloat(m[1].replace(',', '.')); const u = m[2]; const cl = u === 'cl' ? v : u === 'ml' ? v / 10 : v * 100; return Math.round(cl * 10) / 10; };
// Produkt-id eller null. sizeCl = butikkens egen størrelse (cl) hvis kendt.
window.flaskerMatch = function (name, sizeCl) { const n = FLASKER_NORM(name); if (FLASKER_EXCL.test(n)) return null; const s = sizeCl != null ? sizeCl : flaskerSize(name); for (const [id, , must, not, size] of RULES) { if (!must.every(p => new RegExp(p).test(n))) continue; if (not.some(p => new RegExp(p).test(n))) continue; if (s != null && Math.abs(s - (size || 70)) > 0.6) return null; return id; } return null; };
window.flaskerQueries = r => [...new Set([r[1], r[5]])];
window.flaskerAdd = function (res, id, c) { (res[id] = res[id] || []).push(c); };
// Én linje pr. kandidat: id|enhedspris|trin(antal:stykpris;...)|lager(1/0)|størrelse|url|navn
window.flaskerCompact = function (res) { const lines = []; for (const id of Object.keys(res)) { const seen = new Set(); res[id].sort((a, b) => a.p - b.p).forEach(c => { const k = c.u + c.p; if (seen.has(k)) return; seen.add(k); lines.push([id, c.p, (c.t || []).map(x => x[0] + ':' + x[1]).join(';'), c.s ? 1 : 0, c.z == null ? '' : c.z, c.u, c.n].join('|')); }); } return lines.join('\n') || '(ingen)'; };
window.flaskerStart = function () { window.__flRes = null; window.flaskerRun().then(r => window.__flRes = r).catch(e => window.__flRes = 'ERR ' + e); return 'startet'; };
