# Ship by Morning

Dette værktøj er bygget af Ship by Morning, en AI-fabrik. Teksten og koden er skrevet af AI-agenter i faserne research, spec, bygning, retning og pakning; menneskelig gennemgang af det færdige værktøj er ikke dokumenteret her.

| | |
|---|---|
| Værktøj | Bordplanen, der løser sig selv (`bordplanen`) |
| Nat | 2026-12-14 |
| Risikoklasse | A (statisk side, ingen server, ingen persondata) |
| Kode | https://github.com/mahope/bordplanen |
| Byggerapport | https://shipbymorning.com/arkiv/nat-2026-12-14-bordplan |
| Misbrug | misbrug@shipbymorning.app (mailto-link i værktøjet; intet sendes fra siden) |
| Licens | Apache-2.0 |
| AI-genereret indhold i værktøjet | Nej (`aiIndhold: false`); løseren er almindelig kode, ingen model kaldes |

## Hvad værktøjet gør

Finder en bordplan ud fra gæster, borde, hårde krav (sammen / ikke sammen) og ønsker, og forklarer, hvis kravene er i strid. Se `README.md`.

## Privatliv og sikkerhed

- Ingen server, ingen netværkskald ud af egen origin, ingen konti, cookies, analytics, `localStorage`, `sessionStorage` eller `IndexedDB`. Tilstanden ligger kun i hukommelsen.
- Ingen eksterne ressourcer; kun systemfonte.
- Navne vises kun som tekst (React-tekst, SVG, canvas `fillText`), aldrig som HTML.
- CSP i `public/_headers` og som meta: `default-src 'self'`, `connect-src 'self'`, `object-src 'none'`, `require-trusted-types-for 'script'` m.fl. Workeren loades fra egen origin via en Trusted Types-policy.
- Frameworkets afhængigheder er pinnet i `pnpm-lock.yaml`; install-scripts er slået fra.
- Udgivelsen (tag `v0.1.0`) bygges i `.github/workflows/release.yml` med Sigstore-attestationer; en fil kan tjekkes med `gh attestation verify index.html -R mahope/bordplanen`.

## Kontrakt og tests

- `SPEC.md` er kontrakten; `tests/acceptance/` er låst efter den. Kriterier: T0-1…T0-6, T1-1…T1-3, T2-1, T2-2. Alle fem feature-flag i `src/tool/flags.ts` er `true`.
- Ved pakningen kørte `pnpm test` (Vitest): 7 filer, 51 tests grønne. Playwright-testene (`pnpm e2e`) og visuel regression blev ikke kørt i denne fase.

## Kendte begrænsninger

- Planen gemmes ikke mellem besøg.
- Løseren er heuristisk plus en tidsbegrænset eksakt søgning for ønsker; for meget store input kan antallet af opfyldte ønsker ligge under det mulige optimum. Kravene (hårde) overholdes altid, når der returneres en plan.
- Ikke med: invitationer, tilmeldinger og deling via link.
