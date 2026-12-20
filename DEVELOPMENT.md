# QOWS development

## Baseline

Branch `work` started at `d1bdad7` with a clean tree. The only files were
`2-Prompt-Codex.txt` and a heading in `README.md`. There were no repository
instructions, packages, tests, previous saves, assets or live rulesets to migrate.
Read all 19 chapters of the root specification before implementation. Use
`qows-2.0` for game rules and version schemas independently.

## Ordered gates

1. **Content and kernel (passed)** — Strict npm workspaces, validate all tables and spawns, build a deterministic fixture, pass every Chapter 7 row and replay the return shot across serialization.
2. **Playable practice** — Play both shots through responsive controls with a reload between turns. Compare settled state. Include local saves, bot response, feedback and original Canvas 2D art behind the Rule 6 provider.
3. **Account and profile** — Test sign-up, verification, persistence choices, recovery, settings and isolation of two accounts against isolated Auth and Firestore emulators.
4. **Online duel** — Finish a duel with two clients, lose an acknowledgement and restart the worker. Verify one mutation and settlement with durable deadlines.
5. **Full combat** — Exercise all weapons and abilities, fields, advanced rules, bots, tutorials and four-seat formats through eliminations and ties.
6. **Production readiness** — Repeat acceptance on a clean build. Verify replay, history, accessibility, performance, balance, rules, indexes and recovery. Document remaining external setup.

## Stage 1 checkpoint

**Stop here. The next unmet gate is Stage 2, playable practice.** The Stage 1
entry point is `npm run reference`. It runs a headless match. There is no browser
screen or running service at this checkpoint.

The reducer supports Classic with the six standard weapons (Core, Trident, Hop,
Drill, Bloom and Ridge), movement, passing, surrender and settled turn results.
It uses 1,201 integer surface samples, fixed 60 Hz flight, swept contact tests,
root damage budgets, ordered impacts and an independent 32-bit wind stream.
It records exact path samples, hits and before/after terrain runs separately from
the snapshot. Terrain is copied at creation and restored from saves. A match can
be run with two or four seats for fixture tests. No online rooms or timers exist yet.

All eight chassis, sixteen abilities, 48 weapons in eight families and six maps
have versioned definitions. The loader checks dimensions, IDs, numeric bounds,
color roles, symmetry, stock, behavior schemas and safe spawns for every chassis.
The 42 additional weapons, abilities, persistent fields and advanced options
still require Stage 5 combat implementation and per-ID evidence. Classic rejects
skills and weapons outside the standard inventory.

### Verified locally

Ran the following in order after cleaning TypeScript outputs with
`node_modules/.bin/tsc -b --clean`. This environment used Node 24.22.3, npm 11.19.1
and a writable npm cache at `/workspace/scratch/npm-cache` because the default home
cache was read-only. On a machine with a writable npm cache, no override is needed.
All commands exit on completion.

| Command | Observed result |
| --- | --- |
| `npm ci` | Installed 199 packages from the lockfile |
| `npm run typecheck` | Passed strict checking of packages, apps and tests |
| `npm run lint` | Passed with zero warnings |
| `npm test` | 93 tests passed in five files, including all seven Chapter 7 rows, the first five winds and both turns across JSON reload |
| `npm run test:integration` | Three tests passed in one file using the pointer adapter, command parser, reducer, snapshot reader and in-process Fastify injection |
| `npm run build` | All five TypeScript projects compiled, and content validation passed for 8 chassis, 48 weapons, 8 families and 6 maps |
| `npm run reference` | Printed the seven independent rows and confirmed identical second-turn state and events across reload |

The original reference tests first failed on the missing simulation module as
expected. A thin-ridge test initially assumed exactly ten units of horizontal
travel while gravity added vertical travel and an extra subdivision. Its fixture
now cancels gravity for that step. A starter validation test initially supplied
four chassis to a duel and hit the roster check first. It now supplies two. The
Chapter 7 expectations and prescribed physics were unchanged.

**Reproduction.** Start `createReferenceDuel()` on kiln, seed 4717. For Core at
39° right, power 82, the first wind is −16. Contact is (1015, 353) at tick 124
after 125 steps. Dezh loses 26 armor and 6 HP, settling at y 367 with 132 HP.
H[1015] is 385, H[1030] is 384, and Core remains −1. Save the returned state
and pass the parsed JSON to `loadMatch`. Dezh fires Core left at 39°, power 79.
Contact is (184, 355) at tick 118. Kavir has 102 HP and zero armor, H[170] is 386,
H[1030] remains 384, and round 2 starts with wind −14.

**Evidence boundary.** Trident decrements one root round in the local reducer.
Network acknowledgement recovery, durable receipts and reward settlement are
Stage 4 work. The server adapter assumes a new, authorized command. Use it only
after receipt lookup and server checks in the future transaction. No browser
E2E suite, Firebase emulators, real provider delivery, worker, deployment,
performance or balance run has been exercised. The associated long-running
commands will be added with their services.

### Implemented files

| Area | Files and responsibilities |
| --- | --- |
| Root | `package.json`, `package-lock.json`, `.nvmrc`, `.gitignore`, `.prettierrc.json`, `tsconfig.json`, `tsconfig.base.json`, `tsconfig.check.json`, `eslint.config.js`, `vitest.config.ts`, `README.md`, `DEVELOPMENT.md` |
| Build and fixture | `scripts/validate.mjs`, `scripts/reference.mjs` |
| Workspace configuration | `package.json` and `tsconfig.json` under each of `packages/contracts`, `packages/content`, `packages/sim`, `apps/web` and `apps/server` |
| `packages/contracts/src` | `ids.ts` versions and IDs, `actions.ts` strict inputs and command parser, `state.ts` snapshots and roster schemas, `index.ts` exports |
| `packages/content/src` | `arsenal.ts` weapon definitions and limits, `roster.ts` chassis, skills, maps and validation, `terrain.ts` interpolation and spawn search, `index.ts` checked frozen catalog and fresh surfaces |
| `packages/sim/src` | `match.ts` fixture builder, wind, reducer and save reader, `flight.ts` motion, contact and guide dots, `geometry.ts` movement and surface edits, `damage.ts` defenses, `volley.ts` projectile and blast ordering, `index.ts` public API |
| App boundaries | `apps/web/src/index.ts` pointer and aim math, `apps/server/src/index.ts` pure new-command adapter and Fastify health/readiness factory, `infra/README.md` service scope |
| Unit suite | `tests/unit/{actions,content,physics,reference,turns}.test.ts` |
| Integration and browser setup | `tests/integration/kernel.test.ts`, `tests/e2e/package.json`, `tests/e2e/README.md` |

### Start the next session at Stage 2

1. Build the React/Vite `/practice` entry in `apps/web`. Use the default Persian
   RTL locale and an English catalog. Connect `pointerWorld`, `aimFromDrag`,
   `center`, `guideDots` and `reduceTurn` to accessible pointer, touch and keyboard
   controls. Start with the Moon Hill reference shot and an untimed hot-seat handoff.
2. Keep the 1200×600 Canvas 2D renderer behind client-only `VisualAssetProvider`
   and `SpritePackRegistry` interfaces. Create all default art procedurally with
   zero external image dependencies. Preserve Rule 6 and Chapter 17 for the optional
   Settings graphics importer, static packs, IndexedDB, preview, template,
   reset, fallback and tests proving no physics changes. Graphics and pack import
   have not been implemented yet.
3. Save the settled state, settings, last aim and pending bot turn in one IndexedDB
   transaction before playback. Use a revision check across tabs and isolate the
   worker's bot RNG from wind. Animate recorded paths and edits without reapplying
   combat. Add the legal bot response, impact feedback and reload handling.
4. **Exit test** — Through actual browser controls fire the two reference shots,
   reload between them and compare the entire final snapshot against uninterrupted
   play. Cover both locales and the four specified viewports in Playwright. Keep
   all Stage 1 checks passing and update this log before the next checkpoint.
