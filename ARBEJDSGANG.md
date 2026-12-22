# Arbejdsgang – sådan bliver Flasker opdateret og udvidet


> **Lokalt i Claude Code** (`C:\Users\fbmel\flasker`) bruges `node tools/scrape_local.mjs` i stedet for fanerne, loader-linjen, FLASKERDATA-tricket og indsætningen i bidder nedenfor – se `CLAUDE.md`. Kontrollerne (compare, regler, assemble, test) er de samme.

Skrevet til den næste Claude-session (Flaskers ugentlige kørsel, eller et nyt projekt som Vinish, der genbruger metoden). `SCRAPING.md` beskriver *hvad* der køres pr. butik; denne fil beskriver *hvordan* arbejdet foregår i praksis: værktøjer, rækkefølge, kontroller og de fejl, der er gjort undervejs.

## 1. Opsætningen

- **Sessionen kører i skyen** (Claude Code), med repoet klonet i sandkassen. Sandkassens netværk når kun GitHub og pakke-registre – **ikke butikkerne**. `curl` mod en butik nytter ikke.
- **Butikkerne nås gennem den indbyggede browser i Claude-appen på brugerens computer** (værktøjerne `mcp__remote-devices__Claude_Browser__*`). Brugeren skal have computeren tændt og Claude-appen åben. Indlæs skill'en `anthropic-skills:built-in-browser` før første browsertrin.
- Tjek først, om browseren kan nås: `tabs_context`. Svarer den, er alt klar (det er ligegyldigt, om browserpanelet er skjult – siderne kører alligevel). Svarer den ikke, så bed brugeren åbne appen, og stop.
- En side, der ikke er godkendt endnu, giver et svar om manglende adgang: kald `request_access` (scope `site`, så det huskes) og vent på brugerens svar.
- **GitHub:** kun `gh api` (REST). Push virker. Det virker *ikke* herfra: slette grene, styre GitHub Pages, oprette offentlige repoer. Det må brugeren gøre.
- Planlagte opgaver (den ugentlige kørsel) styres med `mcp__claude-code-remote__*_trigger`. En kørsel startet af en planlagt opgave har ingen læser: brug `SendUserMessage` til beskeder og `PushNotification` kun, når noget kræver brugerens opmærksomhed.

## 2. Faner og scrapere

- Første side åbnes med `navigate` (det åbner panelet; fanen hedder `seed`). Flere faner: `tabs_create` og derefter `navigate` med `tabId`. **Brug ikke `preview_start` til nye faner** – den kan genbruge en fane, hvor en scraper kører.
- **Højst ca. 9 faner ad gangen.** Start de langsomme først (føtex.dk ~15–40 min, Whisky.dk ~60 min ved fuld kørsel, BilkaToGo ~25 min), og fyld de ledige faner med nye butikker, efterhånden som de hurtige bliver færdige (Shopify/WooCommerce/Magento: 1–3 min).
- Hver scraper indlæses med loader-linjen fra `SCRAPING.md` i `javascript_tool` på butikkens egen side. Den starter i baggrunden og lægger resultatet i `window.__flRes`.
- **Bundterne hentes fra GitHub Pages.** Efter en push går der ca. 1 minut, før Pages har den nye version. Tjek det, før du kører: `(await (await fetch('https://fbmell.github.io/Flasker/scrape/dist/<scraper>.js?v='+Date.now())).text()).includes('<nyt produkt-id>')`.
- **Kun udvalgte produkter:** sæt `window.FLASKER_ONLY = ['id', …]` i samme kald, lige før loader-linjen. Bruges til at hente manglende varer igen og til nye produkter.
- **Sider, der blokerer eksterne scripts** (Nemlig.com, Uhrskov Vine – loaderen svarer `FEJL TypeError: Failed to fetch`): indsæt koden direkte i to kald. `node scrape/tools/inline.js <scraper> [ids.json] --print 1` giver kald 1 (RULES + et tjeksum-udtryk) og `--print 2` kald 2 (resten). Sammenlign tjeksummen fra siden med den, `inline.js` viser uden `--print` – så ved du, at intet er gået tabt ved indsættelsen. Ved en `FLASKER_ONLY`-kørsel er det nok at indsætte RULES for de valgte produkter (meget kortere).
- `javascript_tool` afbrydes efter ca. 45 sekunder. Vent derfor højst ~40 sekunder i ét kald (`for (let i = 0; i < 40 && window.__flRes == null; i++) await new Promise(r => setTimeout(r, 1000))`), og brug ellers `sleep 240` i Bash mellem tjek af de langsomme butikker i stedet for mange korte kald.
- **Fejlede søgninger:** `window.__flErr` er en liste over søgninger og sider, der fejlede. Er den ikke tom, så hent de berørte varer igen (`tools/scrape_local.mjs` skriver den ud som ADVARSEL).
- **Fremdrift:** `window.__flQ.size` er antallet af søgninger, der er kørt; sammenlign med antallet af unikke søgeord (query + mærke) for de valgte produkter.

## 3. Resultater ud af browseren

- Et stort værktøjssvar gemmes automatisk som fil. Udnyt det: returnér
  `'FLASKERDATA_<BUTIK>\n' + window.__flRes + '\nFLASKERDATA_END\n' + 'x'.repeat(330000)`.
  Så skal data aldrig skrives af i hånden (det giver fejl).
- `python3 scrape/tools/extract.py <butik>` finder den nyeste blok for butikken og skriver `data/raw/<butik>.txt`. Med `--merge` flettes linjerne ind (samme produkt-id erstattes). Med `RAW=<mappe>/` skrives et andet sted (staging). Scriptet nægter at overskrive en fuld fil med en delvis kørsel – det skete én gang, og git reddede den.
- Lange tal (Shopify-variant-id'er) sløres som kortnumre i værktøjssvar; scraperne skriver dem derfor som `~` + base36, og `assemble.js` oversætter tilbage. Navne må ikke indeholde `|`.

## 4. Kontrol – stol ikke blindt på en kørsel

1. `python3 scrape/tools/compare.py <butikker>`: manglende/nye produkt-id'er i forhold til sidste commit, prisændringer over 12 % og lagerskift.
2. **Mangler en butik varer**, så find årsagen, før du accepterer det:
   - Kør igen med `FLASKER_ONLY` (forbigående fejl, fx en side der svarede tomt).
   - Shopify-butikker (Bevco, Bottle Hero, Whiskystack, Rombo) viser ikke udsolgte varer i søgningen: slå varen op på `/products/<handle>.js` (fetch i butikkens fane). Er den udsolgt, så behold den gamle linje med lager `0`.
   - Se produktsiden med `get_page_text` – det er hurtigt og viser, hvad kunden ser (pris, "UDSOLGT", tilbudsperiode).
3. **Store prisændringer**: tjek, om det er et tilbud, der er startet/slut (Nemlig og Bilka/føtex har ugeaviser; se etilbudsavis.dk for perioderne), eller en fejl i scraperen. Eksempel: BilkaToGos udsolgte kort har ingen pris, og scraperen tog "70" fra "70 cl" – det viste sig som Grey Goose til 70 kr.
4. `node scrape/assemble.js` (hentedatoen står i første linje af hver `data/raw/`-fil) og læs advarslerne (droppede linjer, forkerte matches). Målet er 0 advarsler; en advarsel betyder, at en regel eller en låst vare skal rettes.
5. `node scrape/tools/test_rules.js` efter enhver regelændring (regressionstest i `rule_examples.tsv`; tilføj navne, der har matchet forkert).
6. Test siden headless: `NODE_PATH=$(npm root -g) node scrape/tools/test_page.js '<kurv>' <skærmbillede.png>` (starter selv en server på en ledig port). Kig på skærmbilledet med Read. Ingen konsolfejl er et krav. `node scrape/tools/test_optimize.js` tjekker prisberegningen mod en facitliste.
7. Commit med en dansk besked, der siger, hvad der er ændret, og hvad der er usikkert. Push til `main`.

## 5. Nye produkter (udvidelse af sortimentet)

1. Skriv reglerne (query, must, not, størrelse, mærke, aliaser, kategori) – helst i et script, så de kan genskabes. Test dem mod typiske butiksnavne i `rule_examples.tsv`.
2. Første kørsel med **brede størrelser** (`alt_sizes_cl` 50/75/100), så du kan se, hvilken flaskestørrelse butikkerne faktisk sælger. Byg og push bundterne, vent på Pages.
3. Kør alle butikker med `FLASKER_ONLY = [nye id'er]`. Scraperne finder også eksisterende produkter (fra mærke-søgningerne) – dem skal du **ikke** flette ind; de er allerede hentet i den almindelige kørsel.
4. Hent resultaterne til en staging-mappe (`RAW=<mappe>/ python3 scrape/tools/extract.py <butik>`), og læs linjerne igennem. Typiske fejlmatch: vine/andre varer med samme navn (Châteauneuf "Clos du Bélvèdere", Galliano-mousserende vin, en Barbie-"Malibu"-dukke), specialudgaver (Extra Marriage, 100 Years, uafhængige aftapninger som Adelphi), smagsvarianter (Spiced, Peated, Citron), andre mærker af samme slags (Bitter Truth Golden Falernum). Stram reglerne.
5. Vælg standardstørrelsen ud fra data, sæt de endelige regler, og kør `node scrape/tools/check_new.js <staging> <ids.json>`. **Et produkt kommer med, hvis det findes i mindst 1 butik** i standardstørrelsen (brugerens regel; før 21/12-2026 var det 2). `--write` fletter de godkendte linjer ind.
6. Supermarkedernes generiske navne ("Lys spiritus m. kokossmag") kan afvises af reglerne: lås varen i `data/pins/<butik>.json` og hent igen.
7. Opdatér typerne (`groups`), README-tallene og `SCRAPING.md`.

## 6. Kendte faldgruber (pr. butik)

- **føtex.dk:** scraperen skal startes på en søgeside (`/search/?q=whisky`), ellers viser routeren ingen resultater.
- **BilkaToGo/føtex:** generiske navne → låste varer. "Skarp pris" er ofte ikke et ugetilbud: 12 af 27 varer lå 21/12-2026 ikke under butikkens egen tidligere pris, så kun priser under butikkens egen tidligere pris får en slutdato. Weekendtilbud (fre–søn) kan stå online til mandag; aviserne gælder fre–tor. Udsolgte kort hos BilkaToGo har ingen pris (scraperen regner den ud fra literprisen). Viser BilkaToGo en tom søgeside, mens den venter på svaret, tabes varer (22/12-2026: 42 af 67) – scraperen venter derfor op til 6 sek. på tomme sider og prøver varer fra sidst igen; en fuld kørsel tager ca. 28 min.
- **Nemlig.com:** server-renderet søgning (data i `<script id="ng-state">`); blokerer eksterne scripts. Ugeavis man–søn. Lille spiritussortiment.
- **Bevco:** størrelsen anslås ud fra vægten – forkert for 50 cl-flasker (Nikka From the Barrel blev "70 cl"). Ret linjen eller lås størrelsen.
- **Whisky.dk:** svarer tomt ved hurtige søgninger, så scraperen holder pauser (teksten er den samme, som når varen ikke findes; var varen der sidst, meldes det som fejl); fuld kørsel tager omkring en time.
- **Topdrinks:** viser en Cloudflare-kontrol i det lokale Chrome-vindue (`tools/scrape_local.mjs`, set 22/12-2026). Omgå den aldrig. Fredrik prøvede at løse den i vinduet 22/12-2026, men den kom igen i ring, så brug ikke flere forsøg dér, når det sker. Indtil da har butikken svaret normalt i den indbyggede browser; viser den også en kontrol dér, så spring butikken over og prøv en anden dag. Butikken er billigst på omkring halvdelen af flaskerne, så sig det tydeligt, hvis nye priser bygges uden den (siden viser selv, at dens priser er ældre). I den indbyggede browser: blokerer script-tag, men `fetch`+`eval` virker (loaderen klarer det selv). Kør butikken alene, når Fredrik sidder ved computeren: `FL_WAIT_MIN=10 node tools/scrape_local.mjs topdrinks` venter 10 minutter; `FL_PROFILE=chrome-profile-2` gør, at den kan køre ved siden af en anden kørsel.
- **Uhrskov Vine:** blokerer eksterne scripts; størrelsen hentes fra produktsiden, når den ikke står i navnet.

## 7. Samarbejdet med brugeren

- Alt på dansk. Korte statusbeskeder; ingen lange forklaringer af hvert trin.
- Spørg kun, når en beslutning er brugerens (fx hvilke produkter, regler for at droppe noget). Ellers: træf det fornuftige valg, gør det, og sig kort, hvad du valgte.
- Vær ærlig om usikkerhed og fejl (fx "min bemærkning var forkert", "det her er et estimat").
- Scrap aldrig rating-tjenester (Vivino, CellarTracker) og udtræk aldrig API-nøgler fra sider. Brug butikkernes egne offentlige søgninger og feeds, og skån dem med pauser.
