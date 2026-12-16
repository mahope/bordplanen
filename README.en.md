# The self-solving seating plan

Enter your guests, create tables (round or long, with a number of seats), and say who must sit together and who must not. The tool finds a seating plan that satisfies every requirement and as many wishes as possible, spreads the guests evenly over the tables, and draws it with names at the seats. If the requirements cannot all hold, it tells you clearly which ones clash.

Everything runs in your browser. There is no server, no accounts, no cookies, no analytics and no external resources. Names are not stored; close the tab and they are gone.

Built by Ship by Morning, an AI factory (risk class A). See `SHIPBYMORNING.md`.

## How to use it

1. **Guests**: type a name and press Enter (or **Tilføj gæst**), or paste a list with one guest per line and press **Tilføj listen**.
2. **Tables**: pick a shape (round or long) and a number of seats, press **Tilføj bord**.
3. **Rules**: pick Guest A, Guest B and a type:
   - *Must sit together* and *Must not sit together* are hard requirements.
   - *Prefer to sit together* is a wish. The plan shows "x of y wishes met".
4. Press **Find bordplan**. You get either a plan or a list of requirements that cannot hold at once (too few seats, a group larger than the largest table, contradictory rules).
5. Fine-tune:
   - **Drag and drop** a guest to another seat (empty seat: move; occupied: swap). Broken rules show immediately. A mouse-free way exists too: select a guest, then a seat.
   - **Lock** a guest to their table; **Ny plan** (new plan) re-solves the rest.
   - **Undo** and **Redo** (also Ctrl/Cmd+Z) for moves, new plans and locks.
6. **Print** (A4, plan only) or download a **PNG**.

The interface is in Danish by default; English text is available where the frame provides it. The labels above are the Danish ones used by the tests.

## How it works

- `src/tool/bordplan.ts`: pure TypeScript, no DOM: `parseGuestList`, `solve` (synchronous, deterministic for a given seed) and `checkPlan`. Hard requirements are solved first; wishes are then optimised with local search plus an exact search capped in nodes (3 million, 300,000 above 100 groups). For infeasible input a small set of conflicting requirements is reported, so unrelated guests are not named.
- The distribution is evened out last, in this order: (1) no guest sits alone at a table (exactly one guest), unless a wish, a lock or an "apart" requirement forces it, or there is only one guest; (2) no table gets less than half of its even share (guests x the table's seats / total seats) when that even share is at least 2 guests; (3) the difference between the tables' occupancy (guests relative to seats) is made as small as possible. Empty tables are fine: with few guests per table they are grouped in twos rather than sitting alone, so 10 guests at ten tables of 8 seats sit two and two at five tables. 10 guests at two tables of 8 seats sit 5 and 5; with tables of 6 and 10 seats the guests are spread in proportion to the seats. Requirements, seats and wishes come before all of this: a group that must sit together or a chain of wishes can force an uneven table or a lone guest, and seats are never exceeded. The evening-out is local search (moving and swapping groups, including groups held together by met wishes), checked exhaustively for few groups; for very large or tight problems a more even plan than the one found may exist. The searches are capped by attempts and nodes, not by time, so the same seed gives the same plan; the time limit (`timeLimitMs`) is only an emergency brake, and if it is hit the result depends on the machine's speed.
- `src/tool/solver.worker.ts`, `solverClient.ts`: the solver runs in a same-origin Web Worker (with a Trusted Types policy).
- `src/tool/Tool.tsx`, `layout.ts`: the UI and table drawing (HTML/SVG). `png.ts` draws the PNG straight onto a canvas; `print.css` handles A4 printing.
- `src/tool/flags.ts`: feature flags for drag and drop, lock, export, wishes and undo (all on).
- User content is only ever rendered as text, never as HTML.

## Development

```sh
pnpm install --frozen-lockfile
pnpm dev        # dev server
pnpm build      # typecheck and build to dist/
pnpm test       # Vitest (solver, flags, wishes, frame)
pnpm e2e        # Playwright against vite preview
```

Requires Node 24+ and pnpm. Stack: Vite, React 19, strict TypeScript, Tailwind v4. The acceptance tests in `tests/acceptance/` are locked to `SPEC.md` (Danish). The frame (header, footer, privacy, CSP) comes from the Ship by Morning template and must not be changed.

## Out of scope

Invitations and RSVPs, and sharing the plan by link. Plans are not saved between visits; use Print or PNG.

## License

Apache-2.0, see `LICENSE`.
