// Forbered et scraper-bundt til sider, der blokerer eksterne scripts (Nemlig.com, Uhrskov Vine):
// koden skal så indsættes direkte i javascript_tool. Bundtet deles i to kald, fordi RULES-linjen er lang:
//   1) RULES (evt. kun FLASKER_ONLY-produkterne) + et tjeksum-udtryk, der skal give samme tal som her
//   2) resten (PINS, matcher, scraper) – kommentarer fjernet, flaskerStart() til sidst
// Brug: node scrape/tools/inline.js nemlig [IDS.json] > /dev/null   (skriver til scratch-filer og viser tjeksum)
//       node scrape/tools/inline.js nemlig [IDS.json] --print 1|2     (udskriv kald 1 eller 2)
// Bemærk: javascript_tool afkoder \uXXXX i den indsatte tekst – det er uskadeligt (fx [̀-ͯ] i FLASKER_NORM).
global.window = global;
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const [scraper, maybeIds] = process.argv.slice(2);
const idsFile = maybeIds && maybeIds.endsWith('.json') ? maybeIds : null;
const src = fs.readFileSync(path.join(ROOT, 'scrape', 'dist', scraper + '.js'), 'utf8').split('\n');
eval(src[0]);
let rules = RULES;
if (idsFile) { const ids = new Set(JSON.parse(fs.readFileSync(idsFile, 'utf8'))); rules = RULES.filter(r => ids.has(r[0])); }
const s = JSON.stringify(rules); let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
// Lange regelsæt deles i dele på højst ~18.000 tegn (Bash-output afkortes ved ca. 30.000 tegn):
// del 1 sætter window.RULES, de næste tilføjer med push, og den sidste del regner tjeksummen.
const parts = []; let cur = [];
for (const r of rules) { if (cur.length && JSON.stringify([...cur, r]).length > 18000) { parts.push(cur); cur = []; } cur.push(r); }
parts.push(cur);
const check = 'const s=JSON.stringify(RULES); let h=0; for (const c of s) h=(h*31+c.charCodeAt(0))>>>0; [RULES.length, s.length, h]';
const calls1 = parts.map((p, i) => (i === 0 ? 'window.RULES = ' + JSON.stringify(p) + ';' : 'RULES.push(...' + JSON.stringify(p) + ');') + '\n' + (i === parts.length - 1 ? check : 'RULES.length'));
const call1 = calls1.join('\n');
const rest = src.slice(1).filter(l => !/^\s*\/\//.test(l)).join('\n')
  .replace(/^flaskerStart\(\);\s*$/m, '')
  + (idsFile ? '' : '\ndelete window.FLASKER_ONLY;') + '\n[flaskerRules().length, flaskerStart()]';
// --print 1 (hele kald 1, hvis der kun er én del), --print 1a / 1b / … (delene), --print 2 (resten)
const p = process.argv.indexOf('--print');
if (p > 0) {
  const w = process.argv[p + 1];
  if (w === '2') process.stdout.write(rest);
  else if (w === '1') process.stdout.write(calls1.length === 1 ? calls1[0] : (console.error('Kald 1 er delt: brug --print 1a, 1b, …'), ''));
  else process.stdout.write(calls1[w.charCodeAt(1) - 97] || '');
} else console.error(`tjeksum: [${rules.length}, ${s.length}, ${h}]  (kald 1 i ${calls1.length} del(e): ${calls1.map(c => c.length).join(' + ')} tegn, kald 2: ${rest.length} tegn)`);
