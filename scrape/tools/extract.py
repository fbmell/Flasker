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
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.environ.get('RAW', os.path.join(ROOT, 'data', 'raw'))
RESULTS = os.environ.get('RESULTS')
files = glob.glob(os.path.join(RESULTS, '*.txt')) if RESULTS else glob.glob(os.path.expanduser('~/.claude/projects/*/*/tool-results/*.txt'))

shop = sys.argv[1].lower()
merge = '--merge' in sys.argv
best = None
for f in sorted(files, key=os.path.getmtime):  # nyeste blok vinder
    try:
        d = json.load(open(f))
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
    old_n = sum(1 for l in open(path) if l.strip())
    if old_n >= 10 and len(lines) < 0.7 * old_n:
        sys.exit(f'{shop}: kun {len(lines)} linjer mod {old_n} i dag – en delvis kørsel? Brug --merge (flet) eller --force (overskriv).')
if merge and os.path.exists(path):
    new_ids = {l.split('|')[0] for l in lines}
    old = [l for l in open(path).read().split('\n') if l.strip() and l.split('|')[0] not in new_ids]
    lines = old + lines
os.makedirs(RAW, exist_ok=True)
open(path, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
print(shop, len(lines), 'linjer ->', path)
