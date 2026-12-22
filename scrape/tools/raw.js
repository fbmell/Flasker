// Fælles læsning og skrivning af data/raw/<butik>.txt (bruges af assemble.js, scrape_local.mjs og check_new.js).
// Første linje er "# hentet ÅÅÅÅ-MM-DD": dagen for den seneste fulde hentning af butikken. Linjer, der er hentet en anden dag
// (enkelte varer hentet igen, eller gamle linjer der er beholdt efter en fejl), har deres egen dato i 8. kolonne.
// Så får en butik, der springes over, aldrig dagens dato på gamle priser.
const fs = require('fs');
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const idOf = l => l.split('|')[0];
// Felter: id|pris|trin|lager|cl|url|navn[|dato|kurv-id]. Et navn kan selv indeholde '|' (BilkaToGo: "… | før 199,00 149,25"),
// så dato og kurv-id læses bagfra og kun i deres eget format; resten hører til navnet.
function parse(line) {
  const parts = line.split('|'), tail = parts.slice(6);
  let date, cart, n = tail.length;
  if (n >= 3 && (tail[n - 2] === '' || isDate(tail[n - 2])) && /^~?[\w-]+$/.test(tail[n - 1])) { date = tail[n - 2] || undefined; cart = tail[n - 1]; n -= 2; }
  else if (n >= 2 && isDate(tail[n - 1])) { date = tail[n - 1]; n -= 1; }
  const [id, price, tiers, stock, size, url] = parts;
  return { id, price, tiers, stock, size, url, name: tail.slice(0, n).map(x => x.trim()).join(' · '), date, cart };
}
// Samme linje med en bestemt hentedato
function stamp(line, date) {
  const r = parse(line);
  return [r.id, r.price, r.tiers, r.stock, r.size, r.url, r.name, ...(r.cart ? [date, r.cart] : date ? [date] : [])].join('|');
}
function read(file) {
  const all = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').map(l => l.trimEnd()).filter(Boolean) : [];
  const h = all.map(l => (l.match(/^# hentet (\d{4}-\d{2}-\d{2})/) || [])[1]).find(Boolean) || null;
  return { date: h, lines: all.filter(l => !l.startsWith('#')) };
}
const write = (file, date, lines) => fs.writeFileSync(file, ['# hentet ' + date, ...lines].join('\n') + '\n');
module.exports = { isDate, today, idOf, parse, stamp, read, write };
