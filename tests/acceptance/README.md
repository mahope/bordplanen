# Acceptancetests (låst)

Her lægger F2 nattens acceptancetests, skrevet af en model, der ikke bygger: Playwright som `*.spec.ts` og Vitest som `*.test.ts`. Efter F2 er mappen hash-låst: e2e-gaten får hashen med `--acceptance-sha256` og dumper, hvis en builder ændrer, tilføjer eller sletter noget her. Patch-tjekket afviser også ændringer.

Playwright-testene kører i e2e-gaten mod det byggede `dist/` med `baseURL` sat af gaten, i to projekter: `desktop` (1440×900) og `mobile` (390×844). Vitest-testene kører i unit-gaten med gatens egen config (miljø `node`, ingen Vite-plugins), så de skal teste ren logik fra `src/`, ikke React-komponenter. Andre filtyper end `*.spec.*` og `*.test.*` køres ikke.
