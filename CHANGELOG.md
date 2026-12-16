# Changelog

Formatet følger [Keep a Changelog](https://keepachangelog.com/da/1.1.0/).

## [Unreleased]

### Rettet
- Gæsterne fordeles nu jævnt på bordene: 10 gæster ved to borde à 8 pladser sidder 5 og 5 i stedet for 8 og 2, og ved ulige borde fordeles de i forhold til pladserne. Rækkefølgen er: ingen gæst alene ved et bord, intet bord under halvdelen af den jævne andel (når andelen er mindst 2 gæster), og så den mindste forskel mellem bordenes belægning. Hårde krav, pladser og ønsker går forud for jævnheden, og samme seed giver stadig samme plan.
- En gæst sidder ikke alene ved et bord, medmindre et ønske, en lås eller et "ikke sammen"-krav tvinger det, eller der kun er én gæst. Det vejer tungere end at have et underbesat bord, og tomme borde er i orden: 10 gæster ved ti borde à 8 pladser sidder to og to ved fem borde (før sad næsten alle alene), og 2 gæster ved borde med 6, 1 og 1 pladser sidder begge ved bordet med 6.
- Den eksakte ønskesøgning har et loft i antal knuder (3 mio., 300.000 ved over 100 grupper) i stedet for 400 ms, så den gør det samme arbejde hver gang: et problem med 86 gæster og 19 ønsker opfylder nu 17 ønsker hver gang, og store problemer (150 gæster og 200 ønsker) løses på ca. 0,2 s i stedet for 0,6 s. Jævningens arbejde er også begrænset af antal forsøg og ikke af tid; tidsgrænsen er kun en nødbremse.

### Ændret
- Når gæster tilføjes, meldes antallet tilføjet og i alt høfligt til skærmlæsere, fx "2 gæster tilføjet. 5 i alt." (WCAG 4.1.3).
- En fejl ved "Tilføj krav" (samme gæst eller kravet findes allerede) forsvinder, når brugeren ændrer Gæst A, Gæst B eller Krav, så den ikke står forældet tilbage.
- Når en gæst, et krav eller et bord fjernes, flytter fokus til den næste fjern-knap eller et relevant felt i stedet for at forsvinde (WCAG 2.4.3).
- Bord-sektionen viser antal gæster og pladser i alt, og hvor mange pladser der mangler.
- Ctrl+Enter (Cmd+Enter på Mac) i gæstelisten tilføjer listen, og hjælpeteksten nævner det.
- Et ugyldigt antal pladser giver nu en synlig fejl knyttet til feltet i stedet for at blive ignoreret, og Enter i feltet tilføjer bordet (WCAG 3.3.1).
- Knappen "Fjern krav" har nu et entydigt tilgængeligt navn med kravets gæster (WCAG 2.4.6).
- Tomme pladser har nu et entydigt tilgængeligt navn med pladsens nummer, fx "Tom plads 3 ved bord 1" (WCAG 2.4.6).
- Escape afbryder et træk eller et valg af gæst, og vejledningen nævner det (WCAG 2.1.1).

## [0.1.0] - 2026-12-14

Første version, bygget natten til 2026-12-14.

### Tilføjet
- Gæster en ad gangen eller som liste med én gæst pr. linje (T0-1).
- Borde som rundt eller langt med antal pladser (T0-2).
- Krav: skal sidde sammen, må ikke sidde sammen (T0-3).
- Løser i en Web Worker, der finder en plan eller forklarer de modstridende krav: for få pladser, for stor gruppe, sammen/adskilt i strid, låse i strid (T0-4, T0-6).
- Tegning af runde og lange borde med navne ved pladserne, til mobil og computer (T0-5).
- Træk og slip (og vælg gæst, vælg plads) med øjeblikkeligt tjek af brudte krav (T1-1).
- Lås en gæsts plads og bed om en ny plan (T1-2).
- Print på A4 og download som PNG (T1-3).
- Ønsker ("sidder gerne sammen") med optælling af opfyldte ønsker (T2-1).
- Fortryd og gentag (T2-2).
- Ingen lagring, ingen netværkskald, ingen eksterne ressourcer; navne vises kun som tekst.
