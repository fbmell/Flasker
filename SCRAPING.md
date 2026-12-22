# Prisopdatering – sådan gør du

**Lokalt i Claude Code (fra 21/12-2026):** `node tools/scrape_local.mjs` henter alle butikker i et Chrome-vindue og skriver `data/raw/<butik>.txt` direkte – se `CLAUDE.md` og `CLAUDE-CODE.md`. Trin 2–4 nedenfor (faner, loader-linje, FLASKERDATA, indsætning i bidder) gælder kun for kørslen i Claude-appens indbyggede browser (den planlagte opgave i skyen).

Se også `ARBEJDSGANG.md`: hvordan arbejdet foregår i praksis (browserværktøjer, faner, kontroller, nye produkter og kendte faldgruber).

Priserne hentes i **den indbyggede browser i Claude-appen** på en computer (ikke med curl fra en sandkasse, hvor netværket er blokeret). Hver butik har en lille scraper i `scrape/`, som køres med `javascript_tool` på butikkens egen hjemmeside og bruger butikkens egne søgesider/feeds. **Udtræk aldrig API-nøgler fra siderne.**

Siden (`index.html`) læser kun `products.json`, `shops.json` og `prices.json`. En prisopdatering er derfor bare en ny `prices.json`.

## Trin for trin (ny session)

1. Klon repoet, byg scraper-bundterne og push dem, så de ligger på GitHub Pages:
   ```
   python3 scrape/build.py        # laver scrape/dist/<scraper>.js = regler fra products.json + låste varer + matcher + scraper
   ```
2. Åbn hver butik i den indbyggede browser (én fane pr. butik; højst ca. 10 faner ad gangen – åbn nye faner med `tabs_create` + `navigate`, for `preview_start` kan genbruge en fane, hvor en scraper kører) og indlæs scraperen med denne linje i `javascript_tool` (ret `<scraper>`):
   ```js
   const url = 'https://fbmell.github.io/Flasker/scrape/dist/<scraper>.js?v=' + Date.now(); let how; try { await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); how = 'script'; } catch (e) { try { (0, eval)(await (await fetch(url)).text()); how = 'eval'; } catch (e2) { how = 'FEJL ' + e2; } } how
   ```
   Den starter i baggrunden. Svarer den `FEJL` (sidens sikkerhedspolitik blokerer, fx Nemlig.com og Uhrskov Vine), så indsæt i stedet hele indholdet af `scrape/dist/<scraper>.js` direkte i `javascript_tool`.
   Skal kun enkelte varer hentes igen (fx hvis en butik manglede nogle), så sæt `window.FLASKER_ONLY = ['produkt-id', …]` lige før indlæsningen, og flet linjerne ind i den eksisterende `data/raw/<butik>.txt`.
   Shopify-butikkerne (Bevco, Bottle Hero, Whiskystack, Rombo) viser ikke udsolgte varer i søgningen. Mangler en vare, så slå den op på `/products/<handle>.js`; er den udsolgt, så behold den gamle linje med lager `0`, så siden viser den som udsolgt i stedet for at den forsvinder.
3. Hent resultatet (gentag til det ikke er `pending`):
   ```js
   for (let i = 0; i < 40 && window.__flRes == null; i++) await new Promise(r => setTimeout(r, 1000)); window.__flRes == null ? 'pending' : window.__flRes
   ```
   Hver linje er `produkt-id|enhedspris|mængdepris (antal:stykpris;…)|på lager (1/0)|størrelse cl|url|navn hos butikken`. Filens første linje er `# hentet ÅÅÅÅ-MM-DD` – dagen for den seneste fulde hentning; `scrape_local.mjs` og `extract.py` skriver den selv. En valgfri 8. kolonne med en dato (`…|navn|2026-11-30`) bruges, når linjen er hentet en anden dag. Tilbud mærkes i navnet: `[før 183.75]`/`[tilbud]` (Nemlig), `[skarp pris]` (føtex) og "SKARP PRIS" (BilkaToGo). En valgfri 9. kolonne er butikkens kurv-id (Shopify-variant-id, WooCommerce-produkt-id eller Philipsons produkt-id) – den udfylder scraperne selv og bliver til `cart_id` i `prices.json`. Lange tal (Shopify-varianter) skrives som `~` + base36, fordi værktøjssvar ellers kan sløre dem som kortnumre; `assemble.js` oversætter dem tilbage. Navne må ikke indeholde `|` – `flaskerCompact` erstatter det med ` · `. Hvordan kurv-id'et bruges, står under `cart` i `shops.json`: `{"type":"shopify"}` giver ét link `/cart/<variant>:<antal>,…` direkte til kassen; `{"type":"link","add":"/kurv/?add-to-cart={id}&quantity={qty}"}` giver et “læg i kurv”-link pr. vare.
4. Gem resultatet som `data/raw/<butik>.txt`. Tip: returnér `'FLASKERDATA_<BUTIK>\n' + window.__flRes + '\nFLASKERDATA_END\n' + 'x'.repeat(330000)` – så bliver værktøjssvaret for stort og gemmes som fil i sandkassen, og blokken kan klippes ud derfra uden at skrive data af. `python3 scrape/tools/extract.py <butik>` gør det (og `scrape/tools/compare.py` viser bagefter manglende varer, store prisændringer og lagerskift).
5. Kig linjerne igennem (forkerte varianter, specialudgaver, forkert størrelse, udsolgt), ret evt. reglerne i `products.json`, og byg `prices.json`:
   ```
   node scrape/assemble.js
   ```
   Et `must`- eller `not`-mønster i `products.json`, der starter med `raw:`, testes mod butikkens rå navn – fx `raw:\b55\s?%` for at skille Geranium 55 % fra den almindelige, da alkoholprocenter ellers fjernes ved normaliseringen.
   Den vælger pr. butik og produkt den billigste linje på lager, kontrollerer navnet og størrelsen mod reglerne i `products.json` og skriver, hvad den har droppet. Priser under 35 % af produktets medianpris på tværs af butikkerne droppes også (det er næsten altid tilbehør eller miniaturer). En pris over 2,25 gange medianen giver en `TJEK`-advarsel (ofte en specialudgave, der er blevet valgt, fordi den almindelige er udsolgt) – linjen beholdes, så ret `not`-listen, hvis den er forkert. Butikker med `currency` ≠ DKK i `shops.json` (ingen lige nu) omregnes med `rate` og indgår ikke i medianen.
   Hver pris får butikkens egen hentedato (`fetched`; pr. butik i `shop_fetched`), og `updated` er den dato, flest butikker er hentet. Mangler `# hentet`-linjen, stopper scriptet. Tilbud i butikker med `offer_week_end` i `shops.json` får `until` (skønnet) og `normal`; `until_sure` betyder, at butikken selv har skrevet slutdatoen.
   Samtidig opdaterer den `data/history.json` (pris for én flaske på lager pr. produkt, butik og dato, de seneste 120 dage – huller fyldes fra tidligere udgaver af `prices.json` i git) og skriver `deals` i `prices.json`: flasker, der er mindst 15 % (og 20 kr.) under butikkens egen normalpris og mindst 5 % under den laveste normalpris i alle butikker. Normalpris = medianen af de seneste 90 dages priser før i dag. De vises i boksen “Virkelig gode tilbud lige nu” nederst på siden. Commit `data/history.json` sammen med `prices.json`.
6. Test siden i en headless browser (`node scrape/tools/test_page.js '<kurv>'` – starter selv en server på en ledig port): læg nogle varer i kurven, tjek at der ikke er konsolfejl, og at totaler ser rimelige ud. Efter regelændringer: `node scrape/tools/test_rules.js`.
7. Commit og push til `main` (inkl. `data/raw/`, `data/history.json` og `prices.json`). GitHub Pages opdaterer selv.

## Butikkerne

| Butik | Scraper | Hvor den køres | Kilde | Bemærkninger |
|---|---|---|---|---|
| Nemlig.com | `nemlig.js` | https://www.nemlig.com | `/soeg?query=…` – server-renderet; produkterne ligger som JSON i `<script id="ng-state">` | Blokerer eksterne scripts: indsæt bundtet direkte. Beskrivelsen skal have en volumen. |
| BilkaToGo | `bilkatogo.js` | https://www.bilkatogo.dk/s/?query=whisky | Søgningen kører i browseren; scraperen skifter søgeord med sidens router (`$nuxt.$router.push`) og læser `.product-card` | Generiske navne, så kendte varer er låst til produkt-id i `data/pins/bilkatogo.json`. Standardvarehusets priser uden login. Udsolgte kort ("UDSOLGT SE LIGN.") har ingen pris; scraperen regner den så ud fra literprisen. Weekendtilbud ("Pris gældende 04/12 - 06/12") kan stå online et par dage efter slutdatoen. |
| føtex.dk | `foetex.js` | https://www.foetex.dk/search/?q=whisky (skal startes på en søgeside – fra forsiden skifter routeren adresse uden at vise resultater) | Søgningen kører i browseren (Algolia – nøglen bruges ikke); scraperen skifter søgeord med sidens router (`$nuxt.$router.push('/search/?q=…')`), læser `a.product-card` og slår hver ny vare op på produktsiden (schema.org `Product`: mærke, navn, beskrivelse, pris) | Generiske navne ("Irish Whisky"): matcher på mærke + navn + beskrivelse, ellers første sætning af varebeskrivelsen. Tvetydige varer låses i `data/pins/foetex.json` (fx JW 12 år = Black Label). Lager = "På lager online" på kortet. Fragt 49 kr. |
| Philipson Wine | `philipson.js` | https://philipsonwine.com | JSON-feed `/Default.aspx?Search=…&ID=6301&…&feed=true&feedtype=productListOnly` | `priceDouble` = enkeltpris; `quantityDescription` ("Pr. fl. v/ 2") = mængdepris. |
| Juul's Vin & Spiritus | `juuls.js` | https://www.juuls.dk | `/system/data/relewise-search?q=…` (JSON med HTML-kort) | Kun 5 resultater pr. søgning. |
| Whiskyeksperten | `whiskyeksperten.js` | https://www.whiskyeksperten.dk | Butikkens søgeside `/soeg?q=…` (server-renderet, 60 kort pr. side, `&p=2`) | Kortene (`a.product`) har navn, "70 cl, 46,9%", lagerstatus og pris; en evt. førpris (`.price_before`) ignoreres. Hurtig (få minutter). |
| Whisky.dk | `whiskydk.js` | https://www.whisky.dk/shop/frontpage.html | `/shop/search-1.html?keyword=…` (server-renderet) | Meget støj (vandkander, askebægre), så kendte varer er låst i `data/pins/whiskydk.json`; låste varer, som søgningen ikke viser, hentes fra produktsiden. Svarer tomt ved hurtige søgninger, så scraperen holder pause (ca. 5 min.). |
| Bevco | `shopify.js` | https://www.bevco.dk | Shopify: `/search/suggest.json` + `/products/<handle>.js` | Størrelse står sjældent i navnet; scraperen anslår den ud fra variantens vægt (70/75 cl ≈ 1,0–1,65 kg). Varianter kaldet "Kasse" springes over. |
| Bottle Hero | `shopify.js` | https://bottlehero.dk | Shopify: som Bevco + produktsidens "Størrelse" | Markedsplads; samme vare kan findes fra flere partnere til forskellige priser. |
| Whiskystack | `shopify.js` | https://whiskystack.com | Shopify: som Bevco | Vægten er pakkevægt (ca. 2 kg) og bruges ikke; ukendt størrelse markeres. Lille udvalg af listens flasker. |
| Rombo | `shopify.js` | https://rombo.dk | Shopify: som Bevco | Rom-specialist med et bredt udvalg af klassikere. |
| Spitus | `woocommerce.js` | https://spitus.dk | WooCommerce' butiks-API `/wp-json/wc/store/v1/products?search=…` | Priser i øre (`currency_minor_unit`). |
| Topdrinks | `magento.js` | https://www.topdrinks.dk | Magento GraphQL `/graphql` med header `Store: da_dk` (læses fra siden) | Hentes altid i den indbyggede browser (robot-kontrol i det lokale Chrome-vindue). Blokerer script-tag, men `fetch`+`eval` virker. Mange specialudgaver (+ krus, + glas) – filtreres af reglerne. |
| Barlife | `magento.js` | https://www.barlife.dk | Magento GraphQL `/graphql` (`Store: default`) | Navne som "FL 70" = 70 cl. Barudstyr/merchandise filtreres fra. |
| Uhrskov Vine | `magentohtml.js` | https://www.uhrskov-vine.dk | Magento-søgeside `/catalogsearch/result/?q=…` (GraphQL er lukket) | Blokerer eksterne scripts: indsæt bundtet. Prisen står som "159,00 DKK ved 1 stk." (evt. flere trin). |
| Romdeluxe | `magentohtml.js` | https://romdeluxe.dk | Magento-søgeside `/catalogsearch/result/?q=…` | Rom-specialist; kun få af listens flasker. |
| Force Majeure | `woocommerce.js` | https://www.forcemajeureaarhus.dk | WooCommerce' butiks-API `/wp-json/wc/store/v1/products?search=…` | Størrelsen står i egenskaben "Indhold". Arrangementer til 0,01 kr. springes over. Sender kun til GLS Pakkeshop (59 kr., gratis fra 950 kr.). |
| H.J. Hansen Vin | `hjhansen.js` | https://www.hjhansen-vin.dk | Sidens egen søgning `/internal/search?phrase=…` (JSON) | Mængdepriser i `prices[].fromQuantity`. Mangler størrelsen i navnet, hentes produktsiden som JSON (`bottleSize`). |
| VildMedVin | `vildmedvin.js` | https://www.vildmedvin.dk | Katalog-API `/api/catalog/vue_storefront_magento_1/product/_search` + aktuelle priser fra `/api/product/prices` | Størrelse fra attributten `bottle_size`. Medlemspriser bruges ikke. |

Fravalgte butikker og begrundelser står i `shops.json` under `excluded` og vises i metodeboksen på siden.

## Låste varer (pins)

`data/pins/<butik>.json` binder et produkt-id til en bestemt produktside. Scraperen tager så kun prisen fra den side, og `assemble.js` dropper andre linjer for det produkt. Hvis butikken skifter produktnummer, forsvinder varen fra den butik – find den nye side, ret pin'en, og kør igen. Slet en pin for at lade matcheren finde varen selv.

En pin bruges også, når butikkens navn ellers bliver afvist af reglerne – fx Malibu, som BilkaToGo, føtex.dk og Nemlig.com kalder "Lys spiritus m. kokossmag" ("m. <smag>" udelukker ellers smagsvarianter). `data/pins/nemlig.json` bruges kun af `assemble.js` (Nemlig-scraperen matcher på titlen alene).

## Fragt

Fragtregler står i `shops.json` (beløb, trin efter varebeløb, gratis-grænse, minimumskøb, gebyrer). Ret dem der, hvis butikkerne ændrer vilkår. Vilkårene blev sidst tjekket 30/11–1/12-2026 (de nye butikker dels på fragtsiderne, dels ved at lægge en vare i kurven og se fragtvalgene for postnummer 8000):

- Nemlig.com: 0–69 kr. efter tidspunkt og postnummer (19–66 kr. i Aarhus C) – vi regner med 29 kr. Minimumskøb 400 kr.
- BilkaToGo: levering 39 kr. + pakkegebyr 39 kr., minimum 500 kr. inkl. gebyrer.
- Philipson Wine: 79 kr., gratis fra 799 kr.
- Juul's: hjemmelevering 69 kr., gratis over 500 kr.
- Whiskyeksperten: GLS til døren 59 kr., gratis fra 999 kr. (pakkeshop 39 kr. er ikke regnet med – siden regner med levering til døren).
- Whisky.dk: PostNord 49 kr. (≤10 kg) / 99 kr. (≤20 kg) + 59 kr. for omdeling; grundfragten gratis over 899 kr.
- Bevco: 59 kr. til adresse, gratis over 499 kr.; miljøtillæg 0,69 kr./kg.
- Topdrinks: 75 kr. under 350 kr., 65 kr. fra 350 kr., gratis fra 1.550 kr. Sælgeren er hollandsk (DistrElux B.V.) og sender fra Holland (`ships_from` i `shops.json`), men der skal ikke betales ekstra ved levering i Danmark (bekræftet af Fredrik 22/12-2026).
- Bottle Hero: altid gratis levering.
- Spitus: Danske Fragtmænd 69 kr., gratis hjemmelevering fra 999 kr.
- Barlife: 59 kr. til privatadresse; over 699 kr. 29 kr.
- H.J. Hansen Vin: levering til privatadresse 99,95 kr.; gratis fra 699,95 kr.
- VildMedVin: privatlevering 59 kr.; gratis over 599 kr.
- Uhrskov Vine: privatadresse 79 kr.; gratis over 599 kr.
- Whiskystack: gratis hjemmelevering på alle ordrer.
- Rombo: hjemmelevering 79 kr.; gratis fra 750 kr. (afprøvet i kurven: 79 kr. ved 749 kr., gratis ved 750 kr.).
- Romdeluxe: PostNord med omdeling 59 kr. uanset beløb; fri fragt over 795 kr. gælder kun pakkeshop/døgnpost (afprøvet i kurven).

## Produktlisten

`products.json` – fjern et produkt ved at slette dets objekt. `size_cl` er standardstørrelsen (70 cl for spiritus, 75 cl for vermouth, 100 cl for Carpano Antica, 10–20 cl for bitters); andre størrelser tæller ikke med. `match.must`/`match.not` er regulære udtryk mod det normaliserede navn (små bogstaver, æ→ae, ø→o, å→a, accenter, procenter og volumen fjernet). `aliases` bruges af søgefeltet på siden.

`groups` i `products.json` er de typer, man kan vælge på siden i stedet for en bestemt flaske (fx "Gin"). Hver type har en liste af produkt-id'er, som alle skal have samme størrelse. Siden vælger den flaske i typen, der giver den laveste samlede pris inkl. fragt. Tilføjes et nyt produkt, så husk at sætte det i de relevante typer.

**Nye flasker:** Tilføj reglerne i `products.json`, byg og push bundterne, og kør alle butikker med `window.FLASKER_ONLY = [de nye id'er]`. Sæt gerne midlertidigt `alt_sizes_cl` bredt (fx 50/75/100) i første kørsel for at se, hvilken flaskestørrelse butikkerne sælger, og vælg den mest udbredte som `size_cl`. Gennemgå linjerne for fejlmatch (vine med samme navn, specialudgaver, smagsvarianter), stram reglerne, og flet kun de nye produkters linjer ind i `data/raw/<butik>.txt`. **En ny flaske kommer med, hvis den findes i mindst 1 butik** i standardstørrelsen (brugerens regel fra 21/12-2026; før var det 2). Findes den ingen steder, fjernes den igen. Sjældne flasker fra én butik er nyttige, fordi siden handler om den billigste samlede levering. Udvidelsen 8/12-2026 droppede Powers Gold Label, Rothman & Winter Violette, Macchu Pisco og Bitter Truth Aromatic (ingen butikker); de 7 med kun én butik (Select Aperitivo, Luxardo Bitter Bianco, Mr Black, Bombay Bramble, Leblon, Ypióca Prata, Regan's Orange Bitters) kom med igen 21/12.

**Derrumbes Mezcal (lagt ind 20/12-2026, første kørsel 21/12):** Durango (Juul's, VildMedVin), Oaxaca (Juul's, H.J. Hansen, Whisky.dk) og San Luis Potosí (Juul's) og Michoacán (Juul's) blev fundet; Tamaulipas og Zacatecas fandtes ingen steder og er fjernet. De bliver alle fire (reglen er nu mindst 1 butik).
