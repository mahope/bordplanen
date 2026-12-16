# Bordplanen, der løser sig selv

Skriv gæsterne, opret borde (runde eller lange, med antal pladser), og angiv hvem der skal sidde sammen, og hvem der ikke må. Værktøjet finder en bordplan, der holder alle krav og så mange ønsker som muligt, fordeler gæsterne jævnt på bordene og tegner planen med navnene ved pladserne. Kan kravene ikke opfyldes, siger det tydeligt hvilke der er i strid.

Alt kører i din browser. Der er ingen server, ingen konti, ingen cookies, ingen analytics og ingen eksterne ressourcer. Navnene gemmes ikke; lukker du fanen, er de væk.

Bygget af Ship by Morning, en AI-fabrik (risikoklasse A). Se `SHIPBYMORNING.md`.

## Sådan bruges det

1. **Gæster**: skriv ét navn og tryk Enter (eller **Tilføj gæst**), eller indsæt en liste med én gæst pr. linje og tryk **Tilføj listen**.
2. **Borde**: vælg form (rundt eller langt) og antal pladser, tryk **Tilføj bord**.
3. **Krav**: vælg Gæst A, Gæst B og type:
   - *Skal sidde sammen* og *Må ikke sidde sammen* er hårde krav.
   - *Sidder gerne sammen* er et ønske. Planen viser "x af y ønsker opfyldt".
4. Tryk **Find bordplan**. Resultatet er enten en plan eller en liste over krav, der ikke kan gå op samtidig (fx for få pladser, en gruppe større end det største bord, eller krav i modstrid).
5. Finpuds planen:
   - **Træk og slip** en gæst til en anden plads (tom plads: flyt; optaget: byt). Brudte krav vises med det samme. Det kan også gøres uden mus: vælg gæst, vælg plads.
   - **Lås {navn}** holder en gæst på sit bord; **Ny plan** løser resten igen.
   - **Fortryd** og **Gentag** (også Ctrl/Cmd+Z) for flytninger, ny plan og låse.
6. **Print** (A4, kun planen) eller **Hent PNG**.

## Hvordan det virker

- `src/tool/bordplan.ts`: ren TypeScript uden DOM: `parseGuestList`, `solve` (synkron og deterministisk for samme seed) og `checkPlan`. Hårde krav løses først; ønsker optimeres bagefter med lokal søgning og en eksakt søgning med loft i antal knuder (3 mio., 300.000 ved over 100 grupper). Ved umulige krav findes en lille mængde modstridende krav, så uvedkommende gæster ikke nævnes.
- Fordelingen jævnes til sidst, i denne rækkefølge: (1) ingen gæst sidder alene ved et bord (præcis én gæst), medmindre et ønske, en lås eller et "ikke sammen"-krav tvinger det, eller der kun er én gæst; (2) intet bord får under halvdelen af den jævne andel (gæster x bordets pladser / pladser i alt), når den jævne andel er mindst 2 gæster; (3) forskellen mellem bordenes belægning (gæster i forhold til pladser) gøres så lille som muligt. Tomme borde er i orden: med få gæster pr. bord samles de to og to hellere end at sidde alene, så 10 gæster ved ti borde à 8 pladser sidder to og to ved fem borde. 10 gæster ved to borde à 8 pladser sidder 5 og 5; ved borde med 6 og 10 pladser fordeles gæsterne i forhold til pladserne. Krav, pladser og ønsker går forud for alt dette: en gruppe, der skal sidde sammen, eller en kæde af ønsker kan give et skævt bord eller en enlig gæst, og pladserne overskrides aldrig. Jævningen er lokal søgning (flyt og byt af grupper, også grupper, der hænger sammen i opfyldte ønsker), og for få grupper tjekkes den udtømmende; i meget store eller stramme problemer kan en jævnere plan findes end den, løseren når. Søgningerne er begrænset af antal forsøg og knuder, ikke af tid, så samme seed giver samme plan; tidsgrænsen (`timeLimitMs`) er en nødbremse, og rammes den, afhænger resultatet af maskinens fart.
- `src/tool/solver.worker.ts` og `solverClient.ts`: løseren kører i en Web Worker fra egen origin (med Trusted Types-policy).
- `src/tool/Tool.tsx`, `layout.ts`: grænsefladen og tegningen af borde (HTML/SVG). `png.ts` tegner PNG direkte på canvas; `print.css` styrer A4-udskrift.
- `src/tool/flags.ts`: feature-flag for træk og slip, lås, eksport, ønsker og fortryd (alle slået til).
- Brugerindhold vises kun som tekst, aldrig som HTML.

## Udvikling

```sh
pnpm install --frozen-lockfile
pnpm dev        # udviklingsserver
pnpm build      # typecheck og build til dist/
pnpm test       # Vitest (løser, flag, ønsker, ramme)
pnpm e2e        # Playwright mod vite preview
```

Kræver Node 24 eller nyere og pnpm. Stak: Vite, React 19, TypeScript strict, Tailwind v4. Acceptancetestene i `tests/acceptance/` er låst efter `SPEC.md`. Rammen (header, skifteseddel, privatliv, CSP) kommer fra Ship by Morning-skabelonen og må ikke ændres.

## Afgrænsning

Ikke med: invitationer og tilmeldinger, og deling af planen via link. Planen kan ikke gemmes mellem besøg; brug Print eller Hent PNG.

## Licens

Apache-2.0, se `LICENSE`.
