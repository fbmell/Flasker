# Flasker

Find den billigste måde at købe en kurv spiritus online i Danmark – inkl. fragt.

**Siden:** https://fbmell.github.io/Flasker/

Vælg flasker (søg fx "bull" → Bulleit Bourbon) – eller en type som "Gin", "Rom", "Bourbon" eller "Tør vermouth", hvis du bare vil have den billigste af slagsen – angiv antal, og siden viser:

- den billigste løsning inkl. fragt – gerne fordelt på flere butikker, hvis det kan betale sig trods flere fragtbetalinger
- billigste enkelt-butik og besparelsen i forhold til den
- hvad hver butik ville koste for hele kurven (hvis de har alle varer)

147 flasker (klassikere + cocktailbar: amari, likører, bitters, 35 vermouths og aperitiffer og 34 tequilaer og mezcaler) og 19 butikker: Nemlig.com, BilkaToGo, Philipson Wine, Juul's, Whisky.dk, Bevco, Topdrinks, Bottle Hero, Spitus, Barlife, H.J. Hansen Vin, VildMedVin, Uhrskov Vine, Whiskystack, Rombo, Romdeluxe, Force Majeure (Aarhus), Bebevino (Spanien) og Drinkology (Tyskland).

Kun hjemmelevering (ingen afhentning/click & collect) – undtagen Force Majeure, der kun sender til GLS Pakkeshop. Bebevino (Spanien) sender kun drikke op til 15 %; Bebevino og Drinkology (Tyskland) sælger i euro (omregnet med kurs 7,46), og dansk punktafgift ved køb fra udlandet er ikke regnet med. Kun standardstørrelsen (70 cl for spiritus, 75 cl for vermouth osv.) – ingen miniaturer, sæt med glas eller bundter. Udsolgte varer bruges ikke.

## Filer

| Fil | Indhold |
|---|---|
| `index.html` | Hele siden (ren JS, ingen afhængigheder) |
| `products.json` | De 147 flasker: navn, mærke, kategori, størrelse, søgeord/aliaser og matchregler. Fjern et produkt ved at slette det. Under `groups` står typerne (gin, rom, bourbon, tør vermouth …) og hvilke flasker de omfatter. |
| `shops.json` | Butikker og fragtregler (ret her, hvis vilkår ændres) + fravalgte butikker med begrundelse |
| `prices.json` | Priser pr. butik og produkt (pris, mængdepris, url, lager, dato) |
| `scrape/` | Scrapere til den indbyggede browser i Claude-appen, matcher og `assemble.js` |
| `data/raw/` | Rå scraper-output pr. butik; `data/pins/` låste produktsider |
| `SCRAPING.md` | Fremgangsmåde for prisopdatering |

Under kurven er en **sortliste**: mærker, flasker og butikker på den bruges aldrig i beregningen – heller ikke når siden vælger den billigste af en type (der er også et “aldrig …”-link ved flasker, som siden har valgt for en type). Sortlisten gemmes i browseren (localStorage).

Kurven gemmes i adressen (`#k=bulleit*2,absolut,@gin`; `@` = en type), så et link kan deles.
