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
const call1 = 'window.RULES = ' + s + ';\nconst s=JSON.stringify(RULES); let h=0; for (const c of s) h=(h*31+c.charCodeAt(0))>>>0; [RULES.length, s.length, h]';
const rest = src.slice(1).filter(l => !/^\s*\/\//.test(l)).join('\n')
  .replace(/^flaskerStart\(\);\s*$/m, '')
  + (idsFile ? '' : '\ndelete window.FLASKER_ONLY;') + '\n[flaskerRules().length, flaskerStart()]';
const p = process.argv.indexOf('--print');
if (p > 0) { process.stdout.write(process.argv[p + 1] === '1' ? call1 : rest); }
else console.error(`tjeksum: [${rules.length}, ${s.length}, ${h}]  (kald 1: ${call1.length} tegn, kald 2: ${rest.length} tegn)`);
