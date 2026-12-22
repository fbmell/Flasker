# Flasker

Find den billigste måde at købe en kurv spiritus online i Danmark – inkl. fragt.

**Siden:** https://fbmell.github.io/Flasker/

Vælg flasker (søg fx "bull" → Bulleit Bourbon) – eller en type som "Gin", "Rom", "Bourbon" eller "Tør vermouth", hvis du bare vil have den billigste af slagsen – angiv antal, og siden viser:

- den billigste løsning inkl. fragt – gerne fordelt på flere butikker, hvis det kan betale sig trods flere fragtbetalinger
- billigste enkelt-butik og besparelsen i forhold til den
- hvad hver butik ville koste for hele kurven (hvis de har alle varer)

256 flasker (klassikere + cocktailbar: 55 whiskyer – heraf 17 bourbons, 10 rye, 15 single malts og irsk og japansk whisky – 33 rom, 24 gin, 8 vodkaer, 33 likører og amari, 34 vermouths og aperitiffer, 38 tequilaer og mezcaler, cognac, pisco og bitters) og 19 butikker: Nemlig.com, BilkaToGo, føtex.dk, Philipson Wine, Juul's, Whisky.dk, Whiskyeksperten, Bevco, Topdrinks, Bottle Hero, Spitus, Barlife, H.J. Hansen Vin, VildMedVin, Uhrskov Vine, Whiskystack, Rombo, Romdeluxe og Force Majeure (Aarhus).

Kun hjemmelevering (ingen afhentning/click & collect) – undtagen Force Majeure, der kun sender til GLS Pakkeshop. Kun standardstørrelsen (70 cl for spiritus, 75 cl for vermouth osv.) – ingen miniaturer, sæt med glas eller bundter. Udsolgte varer bruges ikke.

## Filer

| Fil | Indhold |
|---|---|
| `index.html` | Hele siden (ren JS, ingen afhængigheder) |
| `products.json` | De 256 flasker: navn, mærke, kategori, størrelse, søgeord/aliaser og matchregler. Fjern et produkt ved at slette det. Under `groups` står typerne (gin, rom, bourbon, tør vermouth …) og hvilke flasker de omfatter. |
| `shops.json` | Butikker og fragtregler (ret her, hvis vilkår ændres) + fravalgte butikker med begrundelse |
| `prices.json` | Priser pr. butik og produkt (pris, mængdepris, url, lager, dato) |
| `scrape/` | Scrapere til den indbyggede browser i Claude-appen, matcher og `assemble.js` |
| `data/raw/` | Rå scraper-output pr. butik; `data/pins/` låste produktsider |
| `SCRAPING.md` | Fremgangsmåde for prisopdatering |
| `CLAUDE.md`, `CLAUDE-CODE.md` | Instruks til Claude Code og opsætning af lokal kørsel (Windows) |
| `tools/scrape_local.mjs` | Henter alle butikker lokalt med Playwright og skriver `data/raw/` direkte |
| `ARBEJDSGANG.md` | Hvordan arbejdet foregår i praksis: browserværktøjer, faner, kontroller, nye produkter, faldgruber |
| `scrape/tools/` | Hjælpescripts: `extract.py` (data ud af værktøjssvar), `compare.py`, `check_new.js`, `inline.js`, `test_rules.js` + `rule_examples.tsv`, `test_page.js`, `test_optimize.js` (prisberegningen mod en facitliste), `raw.js` (filformatet i `data/raw/`), `serve.js` |

Under kurven er en **sortliste**: mærker, flasker og butikker på den bruges aldrig i beregningen – heller ikke når siden vælger den billigste af en type (der er også et “aldrig …”-link ved flasker, som siden har valgt for en type). Sortlisten gemmes i browseren (localStorage).

**Virkelig gode tilbud lige nu:** Nederst på siden vises flasker, der lige nu er mindst 15 % billigere end butikkens normale pris og samtidig mindst 5 % billigere end den laveste normalpris i alle butikkerne (normalpris = medianen af de priser, Flasker har set, højst 90 dage tilbage – siden viser, hvornår historikken begynder, og butikkens egen normalpris kræver mindst 3 tidligere hentninger; historikken ligger i `data/history.json`). Flasker og butikker på sortlisten vises ikke, og et tilbud med en kendt slutdato forsvinder, når den er passeret.

**Butikker, der sender fra udlandet** (Topdrinks, Holland), er med, fordi der ikke skal betales ekstra ved levering i Danmark. De er mærket i resultatet og kan slås fra under kurven.

**Færre pakker:** Under kurven kan man vælge, at kurven kun deles, hvis hver ekstra pakke sparer mindst 25, 50 eller 100 kr. (standard: 0 kr. = altid billigst). Siden skriver så, hvad den billigste løsning ville have sparet. Valget gemmes i browseren.

**Tilbud med slutdato:** Mærker Nemlig, BilkaToGo eller føtex en pris som tilbud, og ligger den under butikkens egen tidligere pris, viser siden, hvornår tilbuddet formentlig slutter (tilbudsugens sidste dag). Bagefter regnes prisen stadig med, men med en advarsel, for tilbud bliver tit forlænget. Kun hvis butikken selv har skrevet en slutdato, skiftes til normalprisen.

**Gamle priser:** Er priserne over 10 dage gamle, advarer siden øverst og skjuler tilbudsboksen. Hver butik har sin egen hentedato: kom en butik ikke med i den seneste hentning, står det øverst og ved dens varer.

**Kurv-links:** Ved hver butik i resultatet er der, hvor butikken tillader det, et link der lægger varerne i butikkens egen kurv. Shopify-butikkerne (Bevco, Bottle Hero, Whiskystack, Rombo) får én knap, der åbner kassen med alle varerne og antal. Hos Spitus, Force Majeure (WooCommerce) og Philipson Wine er der et “læg i kurv”-link ved hver vare; de samles i samme kurv. De øvrige butikker (Magento-butikkerne, Nemlig, BilkaToGo, føtex med MitID-alderstjek m.fl.) kan ikke fyldes via et link, så der linkes til varesiderne.

Kurven gemmes i adressen (`#k=bulleit*2,absolut,@gin`; `@` = en type), så et link kan deles.
