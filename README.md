# Flasker

Find den billigste måde at købe en kurv spiritus online i Danmark – inkl. fragt.

**Siden:** https://fbmell.github.io/Flasker/

Vælg flasker (søg fx "bull" → Bulleit Bourbon), angiv antal, og siden viser:

- den billigste løsning inkl. fragt – gerne fordelt på flere butikker, hvis det kan betale sig trods flere fragtbetalinger
- billigste enkelt-butik og besparelsen i forhold til den
- hvad hver butik ville koste for hele kurven (hvis de har alle varer)

Kun hjemmelevering (ingen afhentning/click & collect). Kun 70 cl-flasker – ingen miniaturer, gaveæsker eller bundter. Udsolgte varer bruges ikke.

## Filer

| Fil | Indhold |
|---|---|
| `index.html` | Hele siden (ren JS, ingen afhængigheder) |
| `products.json` | De ~50 flasker: navn, mærke, kategori, størrelse, søgeord/aliaser og matchregler. Fjern et produkt ved at slette det. |
| `shops.json` | Butikker og fragtregler (ret her, hvis vilkår ændres) + fravalgte butikker med begrundelse |
| `prices.json` | Priser pr. butik og produkt (pris, mængdepris, url, lager, dato) |
| `scrape/` | Scrapere til den indbyggede browser i Claude-appen, matcher og `assemble.js` |
| `data/raw/` | Rå scraper-output pr. butik; `data/pins/` låste produktsider |
| `SCRAPING.md` | Fremgangsmåde for prisopdatering |

Kurven gemmes i adressen (`#k=bulleit*2,absolut`), så et link kan deles.
