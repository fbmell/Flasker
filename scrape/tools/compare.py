#!/usr/bin/env python3
"""Sammenlign nye data/raw/<butik>.txt med den seneste commit (HEAD): manglende/nye produkt-id'er,
store prisændringer (>12 %) og lagerskift. Brug efter extract.py for at se, om en butik mangler varer.

Brug: python3 scrape/tools/compare.py bevco rombo …   (uden navne: alle ændrede filer)
"""
import os, subprocess, sys

sys.stdout.reconfigure(encoding='utf-8')  # Windows bruger ellers cp1252, så æ/ø/å bliver forkerte

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ROOT)
shops = sys.argv[1:] or [os.path.basename(f)[:-4] for f in subprocess.run(['git', 'diff', '--name-only', 'HEAD', '--', 'data/raw'], capture_output=True, text=True).stdout.split()]

def parse(lines):
    d = {}
    for l in lines:
        p = l.split('|')
        if len(p) >= 6 and p[0]:
            d[(p[0], p[5])] = (float(p[1]), p[3])
    return d

for s in shops:
    old_txt = subprocess.run(['git', 'show', f'HEAD:data/raw/{s}.txt'], capture_output=True, encoding='utf-8').stdout.split('\n')
    new_txt = open(f'data/raw/{s}.txt', encoding='utf-8').read().split('\n')
    old_txt, new_txt = ([l for l in t if not l.startswith('#')] for t in (old_txt, new_txt))  # uden '# hentet'-linjen
    old_ids = {l.split('|')[0] for l in old_txt if l.strip()}
    new_ids = {l.split('|')[0] for l in new_txt if l.strip()}
    o, n = parse(old_txt), parse(new_txt)
    print(f'== {s}: før {len(old_ids)} id\'er, nu {len(new_ids)}')
    if old_ids - new_ids: print('  mangler:', ' '.join(sorted(old_ids - new_ids)))
    if new_ids - old_ids: print('  nye:    ', ' '.join(sorted(new_ids - old_ids)))
    for k, v in n.items():
        if k in o and (abs(v[0] - o[k][0]) / o[k][0] > 0.12 or v[1] != o[k][1]):
            print(f'  {k[0]}: {o[k][0]}({o[k][1]}) -> {v[0]}({v[1]})  …{k[1][-55:]}')
