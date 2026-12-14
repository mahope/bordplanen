# SPEC: Bordplanen, der løser sig selv

Brugeren skriver gæster, opretter borde (runde eller lange, med antal pladser) og angiver, hvem der skal sidde sammen, og hvem der ikke må. Værktøjet finder en bordplan, der holder alle hårde krav (og så mange ønsker som muligt), eller forklarer, hvilke krav der ikke kan opfyldes samtidig. Planen tegnes med navnene ved pladserne. Alt kører i browseren; løseren kører i en Web Worker.

Risikoklasse A. Stak: Vite, React 19, TypeScript strict, Tailwind v4 (skabelonen).

Acceptancetestene i `tests/acceptance/` er låst efter denne fase. De binder kontrakten nedenfor: modulnavne, typer, labels og `data-*`-attributter. Afviger koden fra kontrakten, er testene røde.

## Forbud (gælder alt)

- Intet gemmes på en server, ingen netværkskald ud af egen origin. Ingen `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` med brugerdata. Workeren loades fra egen origin.
- Ingen konti, login, cookies, analytics, `localStorage`, `sessionStorage` eller `IndexedDB`. Tilstanden lever i hukommelsen.
- Ingen eksterne ressourcer (fonte, scripts, billeder, CDN). Kun systemfonte.
- Brugerindhold (navne) vises kun som tekst: React-tekstnoder, SVG-`<text>` eller `fillText` på canvas. Aldrig `dangerouslySetInnerHTML`, `innerHTML` eller lignende.

Testet af `t0.spec.ts` ("forbud: …" og "T0-1: navne vises som tekst …").

## Logik-kontrakt: `src/tool/bordplan.ts`

Ren TypeScript uden DOM og uden React, så Vitest kan køre den i miljøet `node`. Workeren (`src/tool/*.worker.ts` eller lignende) kalder blot `solve` og sender resultatet tilbage.

```ts
export type Shape = 'round' | 'long';
export interface Guest { id: string; name: string }
export interface Table { id: string; shape: Shape; seats: number }      // seats >= 1
export type Pair = readonly [string, string];                            // to gæste-id'er
export interface Problem {
  guests: Guest[];
  tables: Table[];
  together: Pair[];               // hårdt: samme bord
  apart: Pair[];                  // hårdt: forskellige borde
  wishes?: Pair[];                // blødt (T2-1): gerne samme bord
  locked?: Record<string, string>; // hårdt (T1-2): gæste-id -> bord-id
  seed?: number;                  // ny plan = nyt seed
  timeLimitMs?: number;           // valgfri; standard skal holde T0-6
}
export type Assignment = Record<string, string>;                         // gæste-id -> bord-id
export interface Conflict {
  kind: 'capacity' | 'group-too-large' | 'together-apart' | 'locked' | 'unsatisfiable';
  guests: string[];               // gæste-id'er i de modstridende krav
  message: string;                // kort forklaring, ikke tom
}
export type SolveResult =
  | { ok: true; assignment: Assignment; wishesMet: number; wishesTotal: number }
  | { ok: false; conflicts: Conflict[] };
export interface Violation {
  kind: 'together' | 'apart' | 'capacity' | 'locked';
  guests: string[];
  tableId?: string;
}

export function parseGuestList(text: string): string[];
export function solve(problem: Problem): SolveResult;          // synkron, deterministisk for samme seed
export function checkPlan(problem: Problem, a: Assignment): Violation[];
```

Regler:

- `parseGuestList`: splitter på `\n` og `\r\n`, trimmer hver linje, dropper tomme linjer. Ens navne bevares (to gæster kan hedde det samme; id'et skelner dem). Ingen HTML-behandling.
- `solve` returnerer `ok: true` med en tildeling af **alle** gæster, hvor ingen bord har flere gæster end `seats`, alle `together`- og `apart`-par og alle `locked` holder. `wishesTotal = wishes.length` (0 uden ønsker), `wishesMet` = antal ønskepar ved samme bord i den returnerede plan.
- Findes der ingen plan, returneres `ok: false` med mindst én `Conflict`:
  - flere gæster end pladser i alt: `kind: 'capacity'`, og `message` nævner begge tal ("5 gæster, men kun 4 pladser");
  - ellers en lille mængde modstridende krav (fx union-find over `together`, `apart` inde i en gruppe, en gruppe større end største bord, låse i strid, og til sidst et deletion filter over kravene). `guests` indeholder gæsterne i de modstridende krav **og ikke uvedkommende gæster**.
- `checkPlan` returnerer et `Violation` pr. brudt `together`-par (`kind: 'together'`, `guests: [a, b]`), pr. brudt `apart`-par (`'apart'`), pr. overfyldt bord (`'capacity'`) og pr. brudt lås (`'locked'`). Tom liste, når planen holder.

## Feature-flag: `src/tool/flags.ts`

```ts
export const FLAGS = {
  dragDrop: true,    // T1-1 træk og slip med live-tjek
  lockReroll: true,  // T1-2 lås plads + ny plan
  export: true,      // T1-3 print A4 og PNG
  wishes: true,      // T2-1 bløde ønsker med optælling
  undoRedo: true,    // T2-2 fortryd og gentag
};
```

Præcis disse fem nøgler, alle `boolean`. Et flag sættes til `false`, hvis funktionen ikke er færdig; så skjules den i UI'et, og testene for den springes over. Værktøjets rod har `data-flags` med navnene på de flag, der er `true`, adskilt af mellemrum (fx `data-flags="dragDrop lockReroll export"`). T0 har ingen flag.

## UI-kontrakt

Sproget er dansk som standard (første sprog i `shipbymorning.json`); engelske tekster må gerne findes, men testene kører på dansk. Værktøjet starter **tomt**: ingen eksempelgæster, ingen borde, ingen krav.

| Element | Krav |
|---|---|
| Rod | ét element med `data-bordplan` og `data-flags` (se ovenfor) |
| Én gæst | tekstfelt med tilgængeligt navn **Gæst** og knap **Tilføj gæst**; Enter i feltet tilføjer også. Navnet trimmes; tomt eller kun mellemrum tilføjer intet. Feltet tømmes efter tilføjelse |
| Liste | `<textarea>` med navn **Gæsteliste** og knap **Tilføj listen** (bruger `parseGuestList`) |
| Gæsteliste | hver gæst er et element med `data-guest`, som indeholder et element med `data-guest-name`, hvis tekst er præcis navnet. Rækkefølge = tilføjelsesrækkefølge |
| Bord | native `<select>` **Form** med `<option value="round">Rundt</option>` og `<option value="long">Langt</option>` (i den rækkefølge), `<input type="number">` **Pladser** og knap **Tilføj bord** |
| Krav | native `<select>` **Gæst A**, **Gæst B** (option-tekst = gæstens navn, ingen deaktiverede gæster) og **Krav** med `value="together"` "Skal sidde sammen", `value="apart"` "Må ikke sidde sammen" og (når `wishes`) `value="wish"` "Sidder gerne sammen". Knap **Tilføj krav**. A = B afvises (tilføjes ikke) |
| Kravliste | hvert krav er et element med `data-rule` og `data-kind="together|apart|wish"`, hvis tekst indeholder begge navne |
| Løs | knap **Find bordplan** |
| Status | efter første kørsel findes ét element med `data-plan-status`, `data-state="solving|ok|infeasible"` og `data-run="<n>"`, hvor n tæller færdige kørsler (1, 2, …) og sættes samtidig med den endelige `data-state` |
| Konflikter | ved `infeasible`: ét element med `data-conflict` og `data-kind` (= `Conflict.kind`) pr. konflikt, med navnene (ikke id'er) i teksten; for `capacity` begge tal. Ingen `data-conflict` ved `ok` |
| Tegning | hvert bord er ét element med `data-table="<n>"` (1, 2, … i oprettelsesrækkefølge), `data-shape="round|long"`; det tegnes, så snart bordet er oprettet. Inde i det præcis `seats` elementer med `data-seat`. En tom plads har `data-empty`. En besat plads indeholder ét element med `data-seat-name`, hvis tekst er præcis gæstens navn. `data-table`/`data-seat` bruges ikke andre steder i DOM'en (fx ikke i en skjult print- eller PNG-kopi) |

Tegningen kan være HTML eller inline SVG. Runde borde tegnes runde med pladserne rundt om, lange borde aflange med pladser på langsiderne.

### T1/T2-elementer

| Flag | Element |
|---|---|
| `dragDrop` | en `[data-seat-name]` kan trækkes med mus og touch (pointer events eller HTML5 dnd) og slippes på en `[data-seat]`. Tom plads: gæsten flytter dertil. Optaget plads: de to bytter. Brudte krav vises straks som elementer med `data-violation` og `data-kind="together|apart|locked"` med navnene i teksten (fra `checkPlan`). Bør også kunne gøres uden mus (vælg gæst, vælg plads) |
| `lockReroll` | i hver besat plads en toggle-knap med tilgængeligt navn **Lås {navn}** og `aria-pressed="true|false"`; en låst plads har `data-locked`. Knap **Ny plan** (synlig, når der findes en plan) løser igen med nyt seed og de låste gæster låst til deres bord (og helst samme plads) |
| `export` | knap **Print** (`window.print()`) og knap **Hent PNG** (download af en `.png`, tegnet lokalt via canvas). `@media print`: A4 (`@page { size: A4; }`), kun planen; formularer, knapper og knappen Print er skjult |
| `wishes` | kravtypen `wish`; ved `ok` et element med `data-wishes`, `data-met`, `data-total` og teksten "{met} af {total} ønsker opfyldt" |
| `undoRedo` | knapper **Fortryd** og **Gentag** for ændringer i planen (flytning, ny plan, lås). Ctrl/Cmd+Z og Shift+Ctrl/Cmd+Z må gerne virke |

### Tekniske noter til builderne

- CSP'en har `require-trusted-types-for 'script'`: `new Worker(url)` er en Trusted Types-sink. Lav en policy (`trustedTypes.createPolicy('bordplan-worker', { createScriptURL: (s) => s })`) og giv workeren `policy.createScriptURL(url)`, når `trustedTypes` findes.
- Hent workerens URL med `import workerUrl from './worker.ts?worker&url'` (Vite kompilerer den så til en separat `.js`-fil). **Ikke** `new URL('./worker.ts', import.meta.url)` uden for et direkte `new Worker(...)`-kald: så kopierer Vite den rå `.ts`-fil som asset, workeren svarer aldrig, og alle løsninger hænger (set under verifikationen af testene). Ingen inline- eller blob-workers.
- `img-src 'self' data:`: billeder fra `blob:` blokeres. PNG kan laves ved at tegne direkte på canvas (`fillText`) og hente med `canvas.toBlob` + `<a download>`; et blob-link til download er navigation, ikke `img-src`.
- Navne i PNG/SVG skrives som tekst (`fillText`, SVG-`<text>`), aldrig som parset markup.

## Kriterier

### T0-1: Indtast gæster en ad gangen eller indsæt en liste med én gæst pr. linje

- **Given** et tomt værktøj, **when** brugeren skriver "Anna" i **Gæst** og klikker **Tilføj gæst**, og skriver "Bo" og trykker Enter, **then** gæstelisten viser Anna, Bo, og feltet er tomt.
- **Given** feltet kun indeholder mellemrum, **when** brugeren trykker Enter, **then** tilføjes ingen gæst.
- **Given** **Gæsteliste** indeholder `"  Carl  \n\nDitte\r\n\n  \nErik Ørsted\n"`, **when** brugeren klikker **Tilføj listen**, **then** tilføjes Carl, Ditte og Erik Ørsted (trimmet, tomme linjer sprunget over) efter de eksisterende.
- **Given** et navn som `<img src=x onerror=…><b>Fed</b>`, **when** det tilføjes og placeres, **then** vises det bogstaveligt som tekst, og intet script kører.

Tests: `t0.spec.ts` (T0-1 ×2), `t0-solver.test.ts` (T0-1 ×3).

### T0-2: Opret borde med form (rundt eller langt) og antal pladser

- **Given** et tomt værktøj, **when** brugeren vælger Rundt/8, Langt/10 og Rundt/3 og klikker **Tilføj bord** hver gang, **then** tegnes tre borde `data-table="1|2|3"` med `data-shape` round/long/round og hhv. 8, 10 og 3 tomme pladser.
- **Given** borde med pladser, **when** der løses, **then** får intet bord flere gæster end pladser, uanset form.

Tests: `t0.spec.ts` (T0-2), `t0-solver.test.ts` (T0-2).

### T0-3: Angiv par, der skal sidde ved samme bord, og par, der ikke må

- **Given** gæster, **when** brugeren vælger Gæst A, Gæst B og Krav "Skal sidde sammen" eller "Må ikke sidde sammen" og klikker **Tilføj krav**, **then** vises kravet i kravlisten med type og begge navne.
- **Given** krav, der kan opfyldes, **when** brugeren klikker **Find bordplan**, **then** sidder alle sammen-par ved samme bord og alle ikke-sammen-par ved forskellige borde, og alle gæster er placeret præcis én gang.
- **Given** grupper, hvor en grådig placering går i stå (grupper 4, 3, 3, 2 ved to borde à 6), **when** der løses, **then** findes den eneste plan ({4,2} og {3,3}).
- **Given** en plan, **when** `checkPlan` kaldes, **then** returneres ét `Violation` pr. brudt par.

Tests: `t0.spec.ts` (T0-3), `t0-solver.test.ts` (T0-3 ×3).

### T0-4: Find en plan, der overholder alle krav, eller vis tydeligt hvilke krav der ikke kan opfyldes samtidig

- **Given** Anna og Bo skal sammen, Bo og Carl skal sammen, Anna og Carl må ikke, **when** der løses, **then** er `data-state="infeasible"`, og et `[data-conflict]` nævner Anna, Bo og Carl, men ikke den uvedkommende Ditte.
- **Given** 5 gæster og ét bord med 4 pladser, **when** der løses, **then** vises en konflikt med `data-kind="capacity"`, der nævner 5 og 4.
- **Given** en sammen-gruppe på 3 og kun borde à 2, **when** der løses, **then** nævner konflikten gruppens navne.
- **Given** tre gæster, der alle skal holdes adskilt, ved kun to borde, eller grupper, der ikke kan pakkes (3+3+3 ved borde 4, 4, 1), **when** der løses, **then** returneres `ok: false` med konflikter (og for de adskilte: de tre gæster, ikke den fjerde).
- **Given** en umulig plan, **when** brugeren retter den (tilføjer et bord) og løser igen, **then** er `data-state="ok"`, `data-run="2"`, og der vises ingen konflikter.

Tests: `t0.spec.ts` (T0-4 ×4), `t0-solver.test.ts` (T0-4 ×6).

### T0-5: Tegn bordene med navnene ved pladserne, læsbart på mobil og computer

- **Given** 12 gæster ved et rundt bord (6), et langt (6) og et rundt (4), **when** planen er fundet, **then** står hvert navn præcis én gang ved en plads, synligt, med mindst 12px skrift og mindst 10px høj boks, helt inden for skærmens bredde, uden at navne ved samme bord overlapper hinanden, og uden vandret rulning af siden. Gælder både desktop (1440×900) og mobil (390×844).

Tests: `t0.spec.ts` (T0-5).

### T0-6: Løsningen tager under to sekunder for 80 gæster og 10 borde

- **Given** 80 gæster, 10 borde à 8 (fuldt hus), fem grupper på tre og fire ikke-sammen-krav, **when** brugeren klikker **Find bordplan**, **then** er `data-state="ok"` under 2000 ms efter klikket, og alle krav holder.
- **Given** løsbare tilfældige problemer med 80 gæster og 10 borde (20–25 sammen-par, 20–40 ikke-sammen-par, fuldt hus eller 90 pladser), **when** `solve` kaldes, **then** returneres en gyldig plan på under 2000 ms. Et umuligt problem af samme størrelse svarer også på under 2000 ms.

Tests: `t0.spec.ts` (T0-6), `t0-solver.test.ts` (T0-6 ×8).

### T1-1: Flyt en gæst med træk og slip og se med det samme, om et krav brydes (flag `dragDrop`)

- **Given** en plan, hvor Anna og Bo skal sammen og sidder ved bord X, og bord Y har en tom plads, **when** Anna trækkes til den tomme plads ved Y, **then** sidder Anna ved Y inden for 1 s, Bo bliver ved X, og et `[data-violation][data-kind="together"]` nævner Anna og Bo.
- **Given** samme plan, **when** Anna slippes på Carls plads, **then** bytter Anna og Carl plads, og bruddene vises.

Tests: `t1-t2.spec.ts` (T1-1 ×2).

### T1-2: Lås en gæsts plads og bed om en ny plan for resten (flag `lockReroll`)

- **Given** en plan, **when** brugeren klikker **Lås Anna**, **then** er knappen `aria-pressed="true"` og pladsen `data-locked`.
- **Given** Anna er låst, **when** brugeren klikker **Ny plan** flere gange, **then** sidder Anna ved samme bord hver gang (`data-run` tæller op), og alle krav holder.
- **Given** Anna er trukket til et andet bord og låst (kræver også `dragDrop`), **when** **Ny plan**, **then** bliver Anna ved det nye bord.
- **Given** to gæster, der skal sammen, er låst til hvert sit bord, **when** `solve`, **then** `ok: false` med begge i konflikten.

Tests: `t1-t2.spec.ts` (T1-2 ×2), `t1-t2-solver.test.ts` (T1-2 ×3).

### T1-3: Print planen pænt på A4 eller hent den som PNG (flag `export`)

- **Given** en plan, **when** brugeren klikker **Hent PNG**, **then** hentes en fil, hvis navn ender på `.png`, som starter med PNG-signaturen og er over 1000 byte.
- **Given** en plan, **when** siden vises som print, **then** er bordene og alle navne synlige, mens **Find bordplan**, **Gæsteliste** og **Print** er skjult; `@page { size: A4 }`.

Tests: `t1-t2.spec.ts` (T1-3 ×2).

### T2-1: Ønsker som bløde krav med optælling (flag `wishes`)

- Ønsker kan tilføjes som kravtype "Sidder gerne sammen". Løseren maksimerer antal opfyldte ønsker uden at bryde hårde krav, og planen viser "{met} af {total} ønsker opfyldt" i `[data-wishes]`.

Tests: `t1-t2.spec.ts` (T2-1), `t1-t2-solver.test.ts` (T2-1 ×3).

### T2-2: Fortryd og gentag (flag `undoRedo`)

- **Fortryd** sætter planen tilbage til før sidste ændring (flytning, ny plan), **Gentag** lægger den på igen.

Tests: `t1-t2.spec.ts` (T2-2, kræver også `dragDrop`).

## Testfiler

| Fil | Kører i | Indhold |
|---|---|---|
| `tests/acceptance/t0.spec.ts` | e2e-gaten (desktop + mobile) | T0-1 … T0-6 og forbud |
| `tests/acceptance/t1-t2.spec.ts` | e2e-gaten | T1/T2, springes over pr. flag |
| `tests/acceptance/t0-solver.test.ts` | unit-gaten (node) | løser og parser for T0 |
| `tests/acceptance/t1-t2-solver.test.ts` | unit-gaten | flag, lås og ønsker |
| `tests/acceptance/helpers.ts`, `fixtures.ts` | hjælpere | importeres af testene |

`tests/e2e/skabelon.spec.ts` tester skabelonens eksempelværktøj (ordtælleren) og er rammens fil; den bliver rød, når værktøjet udskiftes, og er ikke en del af denne kontrakt.
