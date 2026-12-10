// Regressionstest af matchreglerne i products.json: hvert navn i rule_examples.tsv skal give det forventede
// produkt-id (eller ingenting, markeret med -). Kør efter enhver ændring i reglerne, og tilføj nye eksempler,
// når en butik viser et navn, der matchede forkert.
// Brug: node scrape/tools/test_rules.js
global.window = global;
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const prods = JSON.parse(fs.readFileSync(ROOT + '/products.json', 'utf8')).products;
global.RULES = prods.map(p => [p.id, p.match.query, p.match.must, p.match.not, [p.size_cl || 70, ...(p.alt_sizes_cl || [])], p.brand.toLowerCase()]);
eval(fs.readFileSync(ROOT + '/scrape/match.js', 'utf8'));
let n = 0, bad = 0;
for (const row of fs.readFileSync(path.join(__dirname, 'rule_examples.tsv'), 'utf8').split('\n')) {
  if (!row.trim() || row.startsWith('#')) continue;
  const [name, want] = row.split('\t'); n++;
  const got = flaskerMatch(name, null);
  if ((got || '-') !== want) { bad++; console.log('FEJL', JSON.stringify(name), 'gav', got, 'forventet', want); }
}
console.log(n, 'eksempler,', bad, 'fejl');
process.exit(bad ? 1 : 0);
