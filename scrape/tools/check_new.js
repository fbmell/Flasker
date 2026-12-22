// Tjek linjer for nye produkter, før de flettes ind i data/raw – samme kontrol som assemble.js
// (låste varer, navn + størrelse mod reglerne i products.json), og vis dækningen pr. produkt.
// Brug:
//   node scrape/tools/check_new.js STAGING-MAPPE IDS.json          # vis droppede linjer og dækning
//   node scrape/tools/check_new.js STAGING-MAPPE IDS.json --write  # flet de godkendte linjer ind i data/raw/<butik>.txt
// STAGING-MAPPE indeholder <butik>.txt fra extract.py (RAW=STAGING-MAPPE/), IDS.json er en liste af de nye produkt-id'er.
// Linjer for andre produkter springes over (de hentes i den almindelige ugentlige kørsel).
global.window = global;
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const [stage, idsFile] = process.argv.slice(2);
const prods = JSON.parse(fs.readFileSync(ROOT + '/products.json', 'utf8')).products;
global.RULES = prods.map(p => [p.id, p.match.query, p.match.must, p.match.not, [p.size_cl || 70, ...(p.alt_sizes_cl || [])], p.brand.toLowerCase()]);
eval(fs.readFileSync(ROOT + '/scrape/match.js', 'utf8'));
const NEW = new Set(JSON.parse(fs.readFileSync(idsFile, 'utf8')));
const raw = require('./raw.js');
const byId = Object.fromEntries(prods.map(p => [p.id, p]));
const write = process.argv.includes('--write');
const shops = {}, kept = {}, dropped = [];
for (const f of fs.readdirSync(stage).filter(f => f.endsWith('.txt'))) {
  const shop = f.replace('.txt', '');
  const pf = ROOT + '/data/pins/' + shop + '.json';
  const pins = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')).pins : {};
  for (const line of fs.readFileSync(path.join(stage, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('|'), id = parts[0];
    if (!NEW.has(id)) continue;
    const tail = parts.slice(6);
    let nTail = tail.length;
    const isD = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (nTail >= 3 && (tail[nTail - 2] === '' || isD(tail[nTail - 2])) && /^~?[\w-]+$/.test(tail[nTail - 1])) nTail -= 2;
    const name = tail.slice(0, nTail).map(x => x.trim()).join(' · ');
    const clean = name.replace(/\s\[[^\]]*\]/g, '').replace(/\s–\s.*$/, '').replace(/\s(max|lager)\s?=?\s?\d+/g, '').replace(/priser=[\d./]+/, '');
    const size = parts[4] ? +parts[4] : null;
    const pinned = byId[id] && pins[id] && [].concat(pins[id]).some(p => parts[5].includes(p));
    if (pins[id] && !pinned) { dropped.push(`[${shop}] ${id} (ikke den låste vare): ${name}`); continue; }
    const chk = pinned ? id : flaskerMatch(clean, size);
    if (chk !== id) { dropped.push(`[${shop}] ${id} -> ${chk}: ${name} (${size} cl, ${parts[1]} kr.)`); continue; }
    const r = raw.read(path.join(stage, f)); // linjen får stagingfilens hentedato, så den ikke arver den gamle fils
    (kept[shop] = kept[shop] || []).push(raw.stamp(line, raw.parse(line).date || r.date || raw.today()));
    (shops[id] = shops[id] || {})[shop] = Math.min(shops[id][shop] || 1e9, +parts[1]);
  }
}
console.log('DROPPET:\n' + dropped.join('\n'));
console.log('\nDÆKNING (butikker i standardstørrelsen; !! = højst én butik → fjern produktet):');
for (const id of NEW) {
  if (!byId[id]) continue;
  const s = shops[id] || {}, n = Object.keys(s).length;
  console.log(`${n < 1 ? '!!' : '  '} ${String(n).padStart(2)} ${id.padEnd(26)} ${byId[id].size_cl} cl  ${Object.entries(s).map(([k, v]) => k + ' ' + v).join(', ')}`);
}
if (write) for (const [shop, lines] of Object.entries(kept)) {
  const f = ROOT + '/data/raw/' + shop + '.txt';
  const old = raw.read(f);
  raw.write(f, old.date || raw.today(), [...old.lines.filter(l => !NEW.has(raw.idOf(l))), ...lines]);
  console.log('skrev', shop, lines.length, 'nye linjer');
}
