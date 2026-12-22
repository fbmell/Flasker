#!/usr/bin/env python3
"""Klip en scraper-kørsel ud af et gemt værktøjssvar og skriv den som data/raw/<butik>.txt.

Scraperens resultat hentes i browseren med
    'FLASKERDATA_<BUTIK>\\n' + window.__flRes + '\\nFLASKERDATA_END\\n' + 'x'.repeat(330000)
Svaret er så stort, at det gemmes som fil i sessionens tool-results-mappe
(~/.claude/projects/<projekt>/<session>/tool-results/*.txt). Dette script finder den nyeste
blok for butikken i de filer og skriver linjerne ud – uden at data skal skrives af i hånden.

Brug:
  python3 scrape/tools/extract.py BUTIK            # erstatter data/raw/BUTIK.txt
  python3 scrape/tools/extract.py BUTIK --merge    # fletter: linjer for de samme produkt-id'er erstattes, resten beholdes
  RAW=/sti/til/staging/ python3 scrape/tools/extract.py BUTIK   # skriv et andet sted (fx ved nye produkter)
  RESULTS=/sti/til/tool-results python3 ...        # hvis mappen ikke findes automatisk
"""
import datetime, glob, json, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.environ.get('RAW', os.path.join(ROOT, 'data', 'raw'))
RESULTS = os.environ.get('RESULTS')
files = glob.glob(os.path.join(RESULTS, '*.txt')) if RESULTS else glob.glob(os.path.expanduser('~/.claude/projects/*/*/tool-results/*.txt'))

shop = sys.argv[1].lower()
merge = '--merge' in sys.argv
best = None
for f in sorted(files, key=os.path.getmtime):  # nyeste blok vinder
    try:
        d = json.load(open(f, encoding='utf-8'))
    except Exception:
        continue
    for item in d if isinstance(d, list) else [d]:
        t = item.get('text', '') if isinstance(item, dict) else ''
        if not t.startswith('"FLASKERDATA_'):
            continue
        try:
            s = json.loads(t[: t.rindex('"') + 1])  # værktøjet sætter "(captured at origin …)" efter JSON-strengen
        except Exception:
            continue
        m = re.match(r'FLASKERDATA_(\w+)\n', s)
        if m and m.group(1).lower() == shop:
            best = s[m.end(): s.index('\nFLASKERDATA_END')]
if best is None:
    sys.exit('ingen FLASKERDATA_%s-blok fundet' % shop.upper())
lines = [l for l in best.split('\n') if l.strip() and l != '(ingen)']
path = os.path.join(RAW, shop + '.txt')
# Sikring: den nyeste blok kan være en delvis kørsel (FLASKER_ONLY). Overskriv ikke en fuld fil med langt færre linjer.
if not merge and '--force' not in sys.argv and os.path.exists(path):
    old_n = sum(1 for l in open(path, encoding='utf-8') if l.strip() and not l.startswith('#'))
    if old_n >= 10 and len(lines) < 0.7 * old_n:
        sys.exit(f'{shop}: kun {len(lines)} linjer mod {old_n} i dag – en delvis kørsel? Brug --merge (flet) eller --force (overskriv).')
# Første linje i filen er datoen for den seneste fulde hentning; flettede linjer får deres egen dato i 8. kolonne (se raw.js).
today = head = datetime.date.today().isoformat()
def stamp(l):
    p = l.split('|')
    if len(p) >= 9 and (p[-2] == '' or re.fullmatch(r'\d{4}-\d{2}-\d{2}', p[-2])):  # … |navn|dato|kurv-id
        p[-2] = p[-2] or today
    elif not re.fullmatch(r'\d{4}-\d{2}-\d{2}', p[-1]):
        p.append(today)
    return '|'.join(p)
if merge and os.path.exists(path):
    new_ids = {l.split('|')[0] for l in lines}
    old = [l for l in open(path, encoding='utf-8').read().split('\n') if l.strip()]
    head = next((l[9:19] for l in old if l.startswith('# hentet ')), today)
    if head != today:
        lines = [stamp(l) for l in lines]
    lines = [l for l in old if not l.startswith('#') and l.split('|')[0] not in new_ids] + lines
os.makedirs(RAW, exist_ok=True)
open(path, 'w', encoding='utf-8', newline='\n').write('\n'.join(['# hentet ' + head] + lines) + '\n')
print(shop, len(lines), 'linjer ->', path)
