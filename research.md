# Research: Bordplanen, der løser sig selv

Kilde: `/in/research/1.json` (9 kilder). Konklusion: **findes delvist**. Anbefalet stak: **vite-react-ts-tailwind** (som skabelonen).

## Hvad findes

| Værktøj | Licens | Har | Mangler ift. opgaven |
|---|---|---|---|
| [dejoski/seating-chart-maker](https://github.com/dejoski/seating-chart-maker) | ukendt | Kun browser, keep-together/keep-apart, låste pladser, auto-arrange | Licens ikke verificeret; tættest på opgaven |
| [jmigual/wedding-seating-optimizer](https://github.com/jmigual/wedding-seating-optimizer) | ukendt | Optimering, træk og slip, live score, lås, viser kompatibilitet ved flytning | Rust/egui desktop, CSV-input, ikke web |
| [ajdincatic/wedding-seats](https://github.com/ajdincatic/wedding-seats) | MIT | Next.js/TS/Tailwind, dnd-kit, runde og rektangulære borde, PDF/CSV/JSON-eksport, ingen login | Ingen løser for krav; bruger localStorage |
| [gabriel1ll7/Seating-Planner](https://github.com/gabriel1ll7/Seating-Planner) | MIT | React/TS, dnd-kit, zoom/pan-lærred | Kun manuel placering |
| [OR-Tools wedding_optimal_chart_sat.py](https://github.com/google/or-tools/blob/stable/examples/python/wedding_optimal_chart_sat.py) | Apache-2.0 | CP-SAT-model (Bellows & Peterson): gæst×bord-booleans, kapacitet, hårde og bløde krav | Python; issue #2106 melder mulig fejl i en regel |
| [Bordplan (workers.dev)](https://bordplan.old-poetry-1636.workers.dev/) | ukendt | Dansk, indsæt gæster, runde og lange borde, print, data i browseren | Ingen automatisk løser (efter beskrivelsen) |
| [TablePlanner](https://tableplanner.app/en/) | proprietær | Træk og slip | Login; gratis kun 3 borde/20 gæster; 89 kr. eller 139 kr./md. |
| [Maitre'd](https://maitredseats.com/) | proprietær | CP-SAT, flager brudte regler, ca. 200 gæster/20 borde på sekunder (sidens påstand) | Lukket webtjeneste |
| [MySeatPlan](https://myseatplan.com/da/tools) | proprietær | Gratis op til 25 gæster/10 borde | For lille til 80 gæster |

## Hullet vi udfylder

Ingen af kilderne samler det hele i en gratis, åben webapp uden login og uden lagring: hårde krav (sammen/ikke sammen) med en løser, tydelig forklaring af modstridende krav, bløde ønsker med optælling, lås + ny plan, live-tjek ved træk og slip, fortryd/gentag og print/PNG. De kommercielle har løser eller træk og slip, men kræver konto eller har små loft. Det danske workers.dev-værktøj er tættest i ånd, men løser ikke.

## Hvad vi kan låne (idéer, ikke kode)

- **Model fra OR-Tools-eksemplet**: tildel hver gæst ét bord; kapacitet pr. bord; "sammen" = samme bord, "ikke sammen" = forskellige borde; ønsker som point. Kun formuleringen genbruges, ikke koden (Python). Pas på reglen nævnt i issue #2106; skriv egne tests for hvert krav.
- **UX fra jmigual og Maitre'd**: vis straks brudte krav ved flytning og en samlet score.
- **dnd-kit** bruges af begge MIT-React-projekter; kan overvejes, hvis den består lockfil-gaten (alder, downloads, licens, ingen install-scripts). Ellers native pointer events, som også virker på touch.
- Kode fra repos med ukendt licens må ikke kopieres.

## Anbefalinger til løseren (Web Worker)

1. **Forbehandling**: slå "sammen"-par sammen til grupper med union-find. Gruppe større end største bord → umuligt. "Ikke sammen" inden for samme gruppe → konflikt. Det giver præcise forklaringer til T0-4 ("A og B skal sammen, B og C skal sammen, men A og C må ikke").
2. **Søgning**: backtracking over grupper sorteret efter størrelse (største først), med kapacitets- og "ikke sammen"-tjek og forward checking. Det er bin packing med konflikter, så 80 gæster/10 borde er hurtigt i praksis; tilføj tidsgrænse (fx 1,5 s) for T0-6.
3. **Bløde ønsker (T2-1)**: efter en gyldig plan, lokal søgning (byt/flyt grupper, simulated annealing) inden for tidsbudgettet; maksimér opfyldte ønsker. Vis "x af y ønsker opfyldt".
4. **Hvis ingen løsning**: find et lille sæt modstridende krav (fjern krav ét ad gangen og se, om det stadig er umuligt) og vis det som tekst.
5. **Lås (T1-2)**: låste gæster er faste tildelinger før søgningen; ny plan bruger et nyt seed, så den faktisk ændrer sig.
6. **Pladser ved bordet**: krav gælder pr. bord. Rækkefølge rundt om bordet kan placere "sammen"-par/ønsker side om side som ekstra.

## Øvrige noter til builderne

- Ingen localStorage i krav, men forbuddet er "intet på server" og "ingen cookies"; skabelonen siger "ingen lagring". Hold alt i hukommelsen; import/eksport som fil er ikke et krav.
- Navne vises kun som tekst (React-tekstnoder, aldrig `dangerouslySetInnerHTML`); også i SVG/canvas til PNG.
- PNG: tegn planen i SVG og rasterisér lokalt via canvas (ingen eksterne fonte; systemfonte). Print: `@media print` med A4-layout.
- CSP har `require-trusted-types-for 'script'` og `connect-src 'self'`; worker skal loades fra egen origin via Vites `new Worker(new URL(...), { type: 'module' })`.
- Mobil: borde i et responsivt gitter; træk og slip skal virke med touch, og der bør være et alternativ (vælg gæst, tryk på plads) for tilgængelighed.
