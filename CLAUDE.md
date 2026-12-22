# Flasker – instruks til Claude Code

Flasker (https://fbmell.github.io/Flasker/) er en dansk prissammenligning for spiritus: vælg flasker, og siden finder den billigste
måde at få dem leveret på inkl. fragt, gerne fordelt på flere butikker. 256 flasker, 19 butikker. Ejer: Fredrik. **Svar altid på dansk.**

Læs `ARBEJDSGANG.md` (hvordan arbejdet foregår i praksis, faldgruber pr. butik) og `SCRAPING.md` (metode pr. butik, fragt, nye flasker)
før større ændringer. `README.md` beskriver siden.

## Faste regler (ufravigelige)

- Prøv ALDRIG at udtrække API-nøgler fra sider. Brug kun butikkernes egne offentlige søgninger og JSON-endpoints, som `SCRAPING.md`
  beskriver. Skån butikkerne med pauser (scraperne gør det selv).
- Omgå aldrig Cloudflare eller andre robot-udfordringer – spring butikken over og prøv senere.
- Statisk side: ingen server, intet byggetrin, ingen GitHub Actions. `package.json` er KUN til lokale værktøjer.
- Betaling, MitID og oprettelse af konti gør Fredrik selv.
- **En flaske kommer med, hvis den findes i mindst 1 butik** i standardstørrelsen (Fredriks regel fra 21/12-2026). Findes den ingen
  steder, fjernes den igen.
- Nye butikker og nye flasker: når Fredrik beder om det.
- GitHub: push direkte til `main` (repoet hedder `fbmell/Flasker`); Pages bygger fra `main`.

## Arbejdsgang

- Commit og push ofte, med beskrivende danske commit-beskeder.
- Python hedder `python` på Windows (`python3` i andre miljøer).
- Den planlagte opgave i skyen ("Flasker: ugentlig prisopdatering", mandag 8.29) kører stadig med den indbyggede browser som reserve.
  Er priserne allerede hentet samme dag (`prices.json` → `updated`), behøver den ikke køre igen.

## Pipeline (prisopdatering, lokalt)

1. `python scrape/build.py` – bygger `scrape/dist/<scraper>.js` = regler fra `products.json` + låste varer (`data/pins/`) + matcher +
   scraper. Kør det altid efter ændringer i `products.json` eller `data/pins/`.
2. `node tools/scrape_local.mjs [butik …]` – åbner hver butik i et synligt Chrome-vindue (Playwright, fast profil i `tools/cache/`),
   kører scraperen i siden og skriver `data/raw/<butik>.txt` direkte. Uden navne: alle butikker undtagen Topdrinks, højst 7 ad gangen (`FL_PAR`).
   Whisky.dk tager ca. en time og føtex.dk 15–90 min; resten få minutter. Lad vinduet stå.
   - **Topdrinks hentes altid i den indbyggede browser** (robot-kontrollen går i ring i det lokale vindue) – opskrift i `ARBEJDSGANG.md`.
     Viser den en kontrol dér, springes den over.
   - Shopify-butikker (Bevco, Bottle Hero, Rombo, Whiskystack) skjuler udsolgte varer i søgningen; scriptet slår de manglende op på
     `/products/<handle>.js` og beholder dem med dagens pris og lager 0.
   - Giver en butik under 70 % af sidste uges linjer, gemmes resultatet som `data/raw/<butik>.ny.txt` i stedet – find årsagen.
   - Står der ADVARSEL om fejlede søgninger, så hent de berørte varer igen. Varer, der mangler efter fejl, beholder imens deres gamle linje
     med den gamle dato (højst 21 dage).
   - Kun enkelte produkter: `FL_ONLY=id1,id2 node tools/scrape_local.mjs …` fletter linjerne ind i de eksisterende filer.
     Findes en vare ikke, beholdes den gamle linje (står som IKKE FUNDET) – er varen væk fra butikken, så slet linjen selv.
3. `python scrape/tools/compare.py` – manglende varer, prisændringer over 12 % og lagerskift mod sidste commit. Undersøg det, der mangler
   hos ikke-Shopify-butikker (udsolgt → behold den gamle linje med lager 0; væk fra butikken (404) → drop den).
4. Gennemgå nye/ændrede linjer for fejlmatch (smagsvarianter, specialudgaver, gavesæt, forkert størrelse). Ret `not`-listerne i
   `products.json`, tilføj eksempler i `scrape/tools/rule_examples.tsv`, og kør `node scrape/tools/test_rules.js` (0 fejl). Hos føtex.dk
   og BilkaToGo er navnene generiske; lås tvetydige varer i `data/pins/<butik>.json`.
5. `node scrape/assemble.js` → `prices.json` og `data/history.json`. Datoerne kommer fra `# hentet`-linjen i hver `data/raw/`-fil, så en
   butik, der er sprunget over, beholder sin gamle dato. Ret aldrig den linje uden at have hentet butikken igen. Tjek dækningen pr. butik og "gode tilbud".
6. Test siden: `node scrape/tools/test_page.js '<kurv>' [skærmbillede.png]` (starter selv en server på en ledig port)
   – ingen konsolfejl er et krav. Efter ændringer i `index.html`, `shops.json` eller `assemble.js`: `node scrape/tools/test_optimize.js` (0 fejl).
7. Commit `data/ prices.json scrape/dist products.json` m.m. og push. Giv Fredrik et kort resumé: butikker, antal priser, ugens bedste
   tilbud, og hvad der er rettet.

Tilbudsuger: Nemlig mandag–søndag; Bilka/føtex fredag–torsdag (weekendtilbud fre–søn kan stå online til mandag).

## Data

- Første linje i `data/raw/<butik>.txt`: `# hentet ÅÅÅÅ-MM-DD` (seneste fulde hentning).
- Rå linjer: `id|pris|trin(antal:stykpris;…)|lager 1/0|cl|url|navn[|dato|kurv-id]` (se `SCRAPING.md`).
- `shops.json`: butikker, fragt (`fee`, `free_from`, `fee_by_bottles` …), tilbudsugens sidste dag (`offer_week_end`) og fravalgte butikker (`excluded`).
- `products.json`: flasker og regler (`match.must`/`not`, `size_cl`) samt typer (`groups`) som "Billigste gin".
