# Ship by Mornings værktøjsskabelon

Udgangspunktet for alle klasse A-værktøjer: Vite, React 19, TypeScript strict og Tailwind v4, bygget til en statisk side på Cloudflare Pages. Orchestratoren kopierer skabelonen til nattens repo, skriver `shipbymorning.json` og giver den til builderne.

## Hvad builderne må ændre

- `src/tool/**`: selve værktøjet. Eksporten `Tool` skal blive, og `useLang()` fra `src/shipbymorning/Frame` giver UI-sproget.
- `tests/e2e/**` (undtagen `tests/e2e/skabelon.spec.ts`) og `tests/unit/**`, `src/**/*.test.ts`: egne tests.
- Nye afhængigheder kun efter lockfil-gatens regler (over 90 dage gammel, over 10.000 downloads om ugen, kendt licens, ingen install-scripts).

Alt andet er rammen og må ikke ændres: `src/shipbymorning/**`, `.github/**`, `tests/visuel/**` (med baselines), `playwright.visuel.config.ts`, `scripts/visuel.sh`, `shipbymorning.json`, `public/_headers`, `index.html`, `src/main.tsx`, `tests/e2e/skabelon.spec.ts`, `vite.config.ts`, `.npmrc`, `pnpm-workspace.yaml`, `LICENSE` og `tests/acceptance/**` (hash-låst efter F2). Gates (`static`, `lockfile`, `e2e`) dumper, hvis rammen mangler eller er svækket. e2e-gaten tjekker selv i den viste side, at rammen er synlig, uanset projektets egne tests.

## Rammen

- **Header** med Ship by Morning og AI-mærket "Bygget af AI" (`data-shipbymorning-ai`).
- **Skifteseddel** nederst (`data-shipbymorning-footer`): "Bygget af Ship by Morning, en AI-fabrik.", nattens dato, link til koden og til byggerapporten.
- **Privatliv** (`data-shipbymorning-privacy`): ingen cookies, ingen analytics, ingen persondata. Alt bliver i browseren.
- **Misbrugsknap** (`data-shipbymorning-report`): et `mailto:`-link til misbrugsadressen med værktøjets navn og side i emnet. Intet sendes fra siden selv.
- **AI-genereret indhold**: pak output, der er lavet af en model, ind i `<AiGenerated>` fra `src/shipbymorning/Frame`, og sæt `aiIndhold: true`.
- **Sprog**: dansk og engelsk efter `sprog` i `shipbymorning.json`. Sprogskiftet gemmes ikke (ingen lagring).

## Sikkerhed

- CSP i `public/_headers` (Cloudflare Pages) og som `<meta>` i det byggede `index.html`: `default-src 'self'`, ingen inline scripts, `connect-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'` og `require-trusted-types-for 'script'`. Vite inliner aldrig scripts eller assets (`assetsInlineLimit: 0`).
- `.npmrc` og `pnpm-workspace.yaml` er genereret af `gates/src/npmrc.mjs`: install-scripts slået fra, versioner skal være mindst 7 døgn gamle, låst registry og ingen tillidsfald.
- Kun systemfonte, så der ikke følger fontlicenser med.

## Visuel regression

`tests/visuel/ramme.spec.ts` sammenligner header med AI-mærket, skifteseddelen med privatliv foldet ud og misbrugsknappens fokus med låste baselines i `tests/visuel/baselines/`: desktop og mobil, lys og mørk (12 billeder). Testene kører kun i Playwrights officielle image, pinnet på digest, med `scripts/visuel.sh` lokalt og jobbet `skabelon-visuel` i fabrikkens CI. Så laves baselines og tjek med samme browser og fonte, og tolerancen kan være 0 pixels (ét ændret tegn i skifteseddelen fanges). Ændres rammen bevidst: `scripts/visuel.sh --update` og commit de nye billeder. Testen bygger rammen med en fast config (`vite.visuel.config.ts` og `tests/visuel/shipbymorning.visuel.json`) i stedet for nattens `shipbymorning.json`, så baselines ikke afhænger af nattens dato, sprog eller slug; klasse B har egne skifteseddel-baselines i `skabelon-b/tests/visuel/baselines/` (anden privatlivstekst), som overlayet lægger oven på. De opdateres ved en bevidst rammeændring: saml klasse B med `skabelon-b/scripts/saml.sh <tom-mappe>`, kør `pnpm install` og `scripts/visuel.sh --update` dér, og kopiér `skifteseddel-*.png` tilbage til `skabelon-b/tests/visuel/baselines/`. CI-jobbet `skabelon-b` kører dem og fejler ellers. Gatens e2e og `pnpm e2e` springer mappen over.

## Signeret udgivelse

`.github/workflows/release.yml` kører, når F7 tagger `v0.1.0`. Det bygger `dist` igen fra repoet og laver GitHub Artifact Attestations (Sigstore): build-provenance for `dist.tar` og hver fil i `dist/`, og en attestation af CycloneDX-SBOM'en fra `pnpm sbom --lockfile-only`. Buildet er deterministisk med samme lockfil og Node-version (to builds på samme maskine gav ens sha256 for alle filer 30/11), så en fil fra det live værktøj kan tjekkes med `gh attestation verify index.html -R <ejer>/<repo>`. Alle actions er pinnet på commit-SHA. Workflowet har to jobs: `build` kører `pnpm build` med kun `contents: read`, og `attest` har `id-token: write`, men kører ingen projektkode; det får checksummer og SBOM som job-output og signerer dem med `actions/attest` (red team R7), så builderens kode aldrig kan hente et OIDC-token. `src/shipbymorning/release.test.ts` holder workflowet stramt.

## Design

Farverne er dug om morgenen (lys baggrund), nattehimmel (tekst og mørk tilstand) og natriumlampe (AI-mærket). Lampen bruges kun som fyld bag mørk tekst. Tokens står i `tokens.json` i W3C DTCG-formatet (Design Tokens Format Module 2025.10): farver i OKLCH for lys og mørk, skriftlisten og de farvepar, der skal have mindst 4,5:1 i kontrast. `src/index.css` bruger dem som CSS-variabler og følger `prefers-color-scheme`. `src/shipbymorning/tokens.test.ts` fejler, hvis CSS'en og tokens ikke er ens, eller hvis et par falder under 4,5:1. Ændrer du en farve, så ret den begge steder. Skifteseddelen har en perforeret overkant, som en afrevet seddel fra nattevagten.

## Kommandoer

```sh
pnpm install --frozen-lockfile
pnpm dev          # udviklingsserver (uden meta-CSP, fordi Vite bruger inline scripts i dev)
pnpm build        # typecheck og build til dist/
pnpm test         # Vitest
pnpm e2e          # Playwright lokalt mod vite preview
node ../gates/bin/sbm-gate.mjs all --dir .   # alle gates
```

## shipbymorning.json

| Felt | Indhold |
|---|---|
| `slug` | underdomæne og repo-navn |
| `titel`, `beskrivelse` | overskrift og én linje under den |
| `sprog` | `["da"]`, `["en"]` eller begge; første er standard |
| `nat` | nattens dato, `ÅÅÅÅ-MM-DD` |
| `repoUrl`, `rapportUrl` | https-links til koden og byggerapporten |
| `misbrugEmail` | adressen, misbrugsknappen skriver til |
| `aiIndhold` | om værktøjet viser AI-genereret indhold |
| `routes` | sider, gates tager skærmbilleder af og kører axe på |
