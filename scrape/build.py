#!/usr/bin/env python3
"""Bygger scrape/dist/<butik>.js = RULES (fra products.json) + match.js + <butik>.js.
Indholdet af en dist-fil indsættes i javascript_tool i den indbyggede browser på butikkens side."""
import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
prods = json.load(open(root / "products.json", encoding="utf-8"))["products"]
rules = [[p["id"], p["match"]["query"], p["match"]["must"], p["match"]["not"], [p.get("size_cl", 70)] + p.get("alt_sizes_cl", []), p["brand"].lower().replace("'", "")] for p in prods]
head = "window.RULES = " + json.dumps(rules, ensure_ascii=False, separators=(",", ":")) + ";\n"
match = (root / "scrape" / "match.js").read_text(encoding="utf-8")
dist = root / "scrape" / "dist"; dist.mkdir(exist_ok=True)
for f in sorted((root / "scrape").glob("*.js")):
    if f.name in ("match.js", "assemble.js"):
        continue
    pins_file = root / "data" / "pins" / (f.stem + ".json")
    pins = json.load(open(pins_file, encoding="utf-8"))["pins"] if pins_file.exists() else {}
    pins_js = "window.PINS = " + json.dumps(pins, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (dist / f.name).write_text(head + pins_js + match + "\n" + f.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")
    print("dist/" + f.name, len(head + match) + f.stat().st_size, "tegn")
