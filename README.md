# Flasker

Find den billigste måde at købe en kurv spiritus online i Danmark – inkl. fragt.

**Siden:** https://fbmell.github.io/Flasker/

Vælg flasker (søg fx "bull" → Bulleit Bourbon), angiv antal, og siden viser:

- den billigste løsning inkl. fragt – gerne fordelt på flere butikker, hvis det kan betale sig trods flere fragtbetalinger
- billigste enkelt-butik og besparelsen i forhold til den
- hvad hver butik ville koste for hele kurven (hvis de har alle varer)

108 flasker (klassikere + cocktailbar: amari, likører, bitters og 26 vermouths og aperitiffer) og 16 butikker: Nemlig.com, BilkaToGo, Philipson Wine, Juul's, Whisky.dk, Bevco, Topdrinks, Bottle Hero, Spitus, Barlife, H.J. Hansen Vin, VildMedVin, Uhrskov Vine, Whiskystack, Rombo og Romdeluxe.

Kun hjemmelevering (ingen afhentning/click & collect). Kun standardstørrelsen (70 cl for spiritus, 75 cl for vermouth osv.) – ingen miniaturer, sæt med glas eller bundter. Udsolgte varer bruges ikke.

## Filer

| Fil | Indhold |
|---|---|
| `index.html` | Hele siden (ren JS, ingen afhængigheder) |
| `products.json` | De 108 flasker: navn, mærke, kategori, størrelse, søgeord/aliaser og matchregler. Fjern et produkt ved at slette det. |
| `shops.json` | Butikker og fragtregler (ret her, hvis vilkår ændres) + fravalgte butikker med begrundelse |
| `prices.json` | Priser pr. butik og produkt (pris, mængdepris, url, lager, dato) |
| `scrape/` | Scrapere til den indbyggede browser i Claude-appen, matcher og `assemble.js` |
| `data/raw/` | Rå scraper-output pr. butik; `data/pins/` låste produktsider |
| `SCRAPING.md` | Fremgangsmåde for prisopdatering |

Kurven gemmes i adressen (`#k=bulleit*2,absolut`), så et link kan deles.
