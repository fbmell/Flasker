# Kør Flasker i Claude Code (Windows)

Engangsopsætning, ca. 5 minutter – Git, Node.js, Python, GitHub CLI og Claude Code er allerede installeret til Vinish på samme
computer. Bagefter kører prisopdateringen lokalt, og data går direkte til disk i stedet for gennem chatten.

## 1. Hent projektet

Åbn Kommandoprompt (cmd):

```
cd %USERPROFILE%
git clone https://github.com/fbmell/Flasker.git flasker
cd flasker
npm install
```

Projektet ligger så i `C:\Users\fbmel\flasker` ved siden af `C:\Users\fbmel\vinish`. Scriptet bruger din installerede Google Chrome;
mangler den, så kør `npx playwright install chromium`.

## 2. Start Claude Code

```
cd %USERPROFILE%\flasker
claude
```

(I PowerShell hedder mappen `$HOME\flasker` i stedet for `%USERPROFILE%\flasker`.)

Claude Code læser selv `CLAUDE.md` (reglerne for projektet) og henter det nyeste fra GitHub, når en samtale starter
(`.claude/settings.json`, samme opsætning som Vinish, med medium effort). Start en ny samtale pr. opgave – fx "opdater priserne" eller
"læg Derrumbes Ensamble ind" – så samtalerne holder sig korte. Skru op til high effort ved større ting (ny butik, en scraper der er gået i
stykker).

## 3. Prisopdatering lokalt

Skriv "opdater priserne" i Claude Code. Eller selv:

```
python scrape/build.py
node tools/scrape_local.mjs          # alle butikker undtagen Topdrinks (den henter Claude i den indbyggede browser); et Chrome-vindue åbner sig – lad det stå (ca. en time pga. Whisky.dk)
python scrape/tools/compare.py
node scrape/assemble.js
git add -A && git commit -m "Priser 28/12" && git push
```

Første gang: afvis/accepter cookiebannere i vinduet, hvis en butik spørger – profilen (`tools/cache/`) husker valget. Møder en butik en
"Er du et menneske?"-side, kan du klikke den inden for 2 minutter; ellers springes butikken over.

## 4. Den planlagte opgave i skyen

Den ugentlige opgave (mandag 8.29) kører fortsat i Claude-appen med den indbyggede browser, som reserve. Når den lokale kørsel har virket
et par gange, kan du slå den fra i appens planlagte opgaver – eller bede Claude om det.
