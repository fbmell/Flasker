# Prisopdatering – sådan gør du

Priserne hentes i **den indbyggede browser i Claude-appen** på en computer (ikke med curl fra en sandkasse, hvor netværket er blokeret). Hver butik har en lille scraper i `scrape/`, som køres med `javascript_tool` på butikkens egen hjemmeside og bruger butikkens egne søgesider/feeds. **Udtræk aldrig API-nøgler fra siderne.**

Siden (`index.html`) læser kun `products.json`, `shops.json` og `prices.json`. En prisopdatering er derfor bare en ny `prices.json`.

## Trin for trin (ny session)

1. Klon repoet og byg scraper-bundterne:
   ```
   python3 scrape/build.py        # laver scrape/dist/<butik>.js = regler fra products.json + låste varer + matcher + scraper
   ```
2. For hver butik i tabellen nedenfor: åbn startsiden i den indbyggede browser (én fane pr. butik, så en kørsel ikke afbrydes af navigation), og indsæt hele indholdet af `scrape/dist/<butik>.js` i `javascript_tool`. Den starter i baggrunden og svarer `startet`.
3. Hent resultatet (gentag til det ikke er `pending`):
   ```js
   for (let i = 0; i < 40 && window.__flRes == null; i++) await new Promise(r => setTimeout(r, 1000)); window.__flRes == null ? 'pending' : window.__flRes
   ```
   Hver linje er `produkt-id|enhedspris|mængdepris (antal:stykpris;…)|på lager (1/0)|størrelse cl|url|navn hos butikken`.
4. Gem resultatet som `data/raw/<butik>.txt`. Tip: returnér `'FLASKERDATA_<BUTIK>\n' + window.__flRes + '\nFLASKERDATA_END\n' + 'x'.repeat(330000)` – så bliver værktøjssvaret for stort og gemmes som fil i sandkassen, og blokken kan klippes ud derfra uden at skrive data af.
5. Kig linjerne igennem (forkerte varianter, gaveæsker, 1 l, udsolgt), og byg `prices.json`:
   ```
   node scrape/assemble.js YYYY-MM-DD
   ```
   Den vælger pr. butik og produkt den billigste linje på lager, kontrollerer navnet mod reglerne i `products.json` og skriver hvad den har droppet.
6. Test siden i en headless browser (fx `python3 -m http.server` + Playwright): læg nogle varer i kurven, tjek at der ikke er konsolfejl, og at totaler ser rimelige ud.
7. Commit og push til `main`. GitHub Pages opdaterer selv.

## Butikkerne

| Butik | Scraper | Hvor den køres | Kilde | Bemærkninger |
|---|---|---|---|---|
| Nemlig.com | `nemlig.js` | https://www.nemlig.com | `/soeg?query=…` – server-renderet; produkterne ligger som JSON i `<script id="ng-state">` (`searchResult.items`, pris i øre, `availability.type`) | Kræver at beskrivelsen har en volumen (sorterer fx marcipan fra). Søgningen er ordfølsom, derfor søges både på specifikt navn og mærke. |
| BilkaToGo | `bilkatogo.js` | https://www.bilkatogo.dk/s/?query=whisky | Søgningen kører i browseren. Scraperen skifter søgeord med sidens egen router (`$nuxt.$router.push`) og læser `.product-card` | Navnene er generiske ("Blended Scotch Whisky Johnnie Walker"), så kendte varer er låst til produkt-id i `data/pins/bilkatogo.json`. Priser er standardvarehusets uden login. Tjek "UDSOLGT" i kortteksten. |
| Philipson Wine | `philipson.js` | https://philipsonwine.com | JSON-feed: `/Default.aspx?Search=…&ID=6301&…&feed=true&feedtype=productListOnly` (det samme som søgesiden selv henter) | `priceDouble` = enkeltpris, `googleImpression.price` + `quantityDescription` ("Pr. fl. v/ 2") = mængdepris. `stockLevel` = lager. |
| Juul's Vin & Spiritus | `juuls.js` | https://www.juuls.dk | Sidens søge-endpoint `/system/data/relewise-search?q=…` (JSON med HTML-kort) | Kun 5 resultater pr. søgning, så der søges specifikt først. `input[name=Quantity][max]` = lager. |
| Whisky.dk | `whiskydk.js` | https://www.whisky.dk/shop/frontpage.html | `/shop/search-1.html?keyword=…` (server-renderet DanDomain) | Meget støj (vandkander, askebægre, uafhængige aftapninger), så kendte varer er låst i `data/pins/whiskydk.json`. Mængdepriser står i `ul.Prices_Custom_UL`. |

Fravalgte butikker og begrundelser står i `shops.json` under `excluded` og vises i metodeboksen på siden (Coop lukket online, Rema 1000 ingen levering, Supervin og Kjær & Sommerfeldt fører ikke de store mærker, Skjold Burne sælger ikke online til private, Fleggaard ingen hjemmelevering).

## Låste varer (pins)

`data/pins/<butik>.json` binder et produkt-id til en bestemt produktside. Scraperen tager så kun prisen fra den side, og `assemble.js` dropper andre linjer for det produkt. Hvis butikken skifter produktnummer, forsvinder varen fra den butik – find den nye side, ret pin'en, og kør igen. Slet en pin for at lade matcheren finde varen selv.

## Fragt

Fragtregler står i `shops.json` (beløb, gratis-grænse, minimumskøb, gebyrer). Ret dem der, hvis butikkerne ændrer vilkår. Vilkårene blev sidst tjekket 30/11-2026:

- Nemlig.com: 0–69 kr. efter tidspunkt og postnummer (19–66 kr. i Aarhus C) – vi regner med 29 kr. Minimumskøb 400 kr.
- BilkaToGo: levering 39 kr. + pakkegebyr 39 kr., minimum 500 kr. inkl. gebyrer.
- Philipson Wine: 79 kr., gratis fra 799 kr.
- Juul's: hjemmelevering 69 kr., gratis over 500 kr.
- Whisky.dk: PostNord 49 kr. (≤10 kg) / 99 kr. (≤20 kg) + 59 kr. for omdeling; grundfragten gratis over 899 kr.

## Produktlisten

`products.json` – fjern et produkt ved at slette dets objekt. `match.must`/`match.not` er regulære udtryk mod det normaliserede navn (små bogstaver, æ→ae, ø→o, å→a, accenter, procenter og volumen fjernet). `aliases` bruges af søgefeltet på siden.
