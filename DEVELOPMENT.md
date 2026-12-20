# QOWS development

**Current checkpoint — Stage 2 passed. Stop here.** Start the next session at
[Stage 3, account and profile](#next-session--stage-3-account-and-profile).
Run `npm run dev:local` and open `/practice` for the working local game.

## Baseline

Branch `work` started at `d1bdad7` with a clean tree. The only files were
`2-Prompt-Codex.txt` and a heading in `README.md`. There were no repository
instructions, packages, tests, previous saves, assets or live rulesets to migrate.
Read all 19 chapters of the root specification before implementation. Use
`qows-2.0` for game rules and version schemas independently.

## Ordered gates

1. **Content and kernel (passed)** — Strict npm workspaces, validate all tables and spawns, build a deterministic fixture, pass every Chapter 7 row and replay the return shot across serialization.
2. **Playable practice (passed)** — Play both shots through responsive controls with a reload between turns. Compare settled state. Include local saves, bot response, feedback and original Canvas 2D art behind the Rule 6 provider.
3. **Account and profile** — Test sign-up, verification, persistence choices, recovery, settings and isolation of two accounts against isolated Auth and Firestore emulators.
4. **Online duel** — Finish a duel with two clients, lose an acknowledgement and restart the worker. Verify one mutation and settlement with durable deadlines.
5. **Full combat** — Exercise all weapons and abilities, fields, advanced rules, bots, tutorials and four-seat formats through eliminations and ties.
6. **Production readiness** — Repeat acceptance on a clean build. Verify replay, history, accessibility, performance, balance, rules, indexes and recovery. Document remaining external setup.

## Stage 1 checkpoint

Completed at `c082ec8`. The Stage 1
entry point is `npm run reference`. It runs a headless match. The browser screen arrived in Stage 2.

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
after receipt lookup and server checks in the future transaction. Stage 1 did not exercise the browser, Firebase emulators, real provider
delivery, workers, deployment, performance or balance. The associated long-running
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

## Stage 2 checkpoint

Started from a clean `work` branch at `c082ec8`. Checked the existing files, the
handoff and the relevant chapters of `2-Prompt-Codex.txt`. The original specification,
shared packages, server, pointer adapter and all Stage 1 tests are unchanged.

### What runs

- `npm ci`, then `npm run dev:local` from the root. Open the Vite origin at
  `/practice`. Both `/` and `/practice` open the current local game. The logo
  opens `/home`. The other client routes are `/settings` and `/hangar`.
- New sessions use Persian RTL, Moon Hill, seed 4717, Kavir versus Cadet Dezh,
  Classic rules and standard ammo. Switch to English with **EN**. New practice
  offers both hot-seat and bot opponents, three difficulty levels, a resettable
  seed, every map and all chassis. Practice is untimed and earns no XP.
- The 1200×600 Canvas uses a 2:1 display, capped DPR, responsive controls, drag,
  keyboard shortcuts and separate Fire confirmation. Playback uses recorded
  path samples, impact order and saved terrain runs. It shows armor and hull
  damage, settling, recoil and synthesized sound. Mute, volume, contrast,
  numerals, reduced motion and fewer particles are local preferences.
- A dedicated worker evaluates legal shots with the unchanged reducer. Cadet,
  Ranger and Surveyor use 24, 96 and 240 candidates and their own RNG. Only the
  standard six weapons are playable. Advanced skill and field reasoning will
  come with those mechanics in Stage 5.
- IndexedDB database `qows-local`, object store `practice`, entry `current`
  contains version 1 of the settled match, both aims, settings, last shot
  reports, handoff, pending turn key and bot memory. The serial writer compares
  the stored sequence in the write transaction. Reload skips playback. A Web
  Lock coordinates bot work where supported. BroadcastChannel and focus refresh
  propagate newer saves. Blocked storage switches to disclosed temporary play.
  Entry `pack` contains the selected manifest and local blobs. Keep all of this
  separate from future online user caches and reward data.
- Rule 6 artwork is procedural Canvas 2D with original inline vector controls.
  All eight chassis have separate tracks, hulls and barrels, four frames at
  12 fps and recoil at 24 fps. No external images are loaded by default. The
  Hangar includes a visual-only selector for 48 projectile designs, landscapes,
  impacts, seams and rings. Graphics Pack supports manifest plus PNG/WebP,
  ZIP, same-origin static packs, IndexedDB, generated guides, reset and
  per-slot fallback. See [the pack guide](apps/web/public/assets/packs/README.md).

### Stage 2 verification

Cleaned TypeScript build outputs before installation. Used Node 24.22.3,
npm 11.19.1, the workspace npm cache from Stage 1 and headless Chromium
156.0.8078.79 on Linux. No remote services or credentials were needed.

| Command | Observed result |
| --- | --- |
| `npm ci` | Installed 202 packages from the lockfile |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed with zero warnings |
| `npm test` | 115 tests passed in seven files, including all 93 original tests |
| `npm run test:integration` | All three existing integration tests passed |
| `npm run reference` | All seven shot rows printed and reloaded return state matched the uninterrupted reducer |
| `npm run build` | Passed both directly and as part of the final clean browser run. TypeScript, content validation, worker and Vite bundle built to `apps/web/dist/client` |
| `npm run test:e2e` | 12 Chromium tests passed in 48.2 seconds. The command starts and stops a local production preview on port 4173 |
| `npm run dev:local` | Started Vite, confirmed HTTP 200 on `/practice`, inspected desktop and 320×620 phone renders, then stopped the long-running server |

**Reference exit evidence.** Choose New practice, Hot-seat, Moon Hill, seed
4717 and the original roster. Fire Core right at 39° and power 82. The UI test
verified tick 124, (1015, 353), 26 armor and 6 hull lost, H[1030] = 384.
Reload at the handoff, press Ready and fire Core left at 39° and power 79.
The reply hit (184, 355) on tick 118. Round 2 had wind −14, Kavir 102 HP and
Dezh 132 HP. Playwright compared the full saved match, including all heights,
against both the uninterrupted UI run and the Stage 1 reducer.

Other browser checks covered reload in flight with two tabs and exactly one
bot reply, one Trident debit from 3 to 2 across reload, movement, pointer and
keyboard aiming, touch cancellation, focus restoration, settings persistence,
unavailable storage and both locales at 320×620, 390×844, 844×390 and 1360×815.
The downloaded template was imported back into the browser. The tests also
loaded a loose PNG with a deliberately missing barrel and a simulated same-origin
static pack. An oversized painted hull left the entire post-shot state identical.

Initial checks revealed a short-screen overflow, Space reactivating a clicked
language button, lost focus on dialog dismissal and settings controls waiting on
storage. Fixed each before the final clean run. A stale Vite preview PID in this
container led to using Vite's command-lock override only for the test preview.
It still requires a free port, uses strict port binding and never reuses a server.
Browser evidence is from Chromium emulation. Real devices, other engines and
production performance remain unverified. No Firebase, online recovery,
deployment or reward testing has been performed.

### Files added or changed in Stage 2

| Area | Files |
| --- | --- |
| Workspace, docs and scripts | `package.json`, `package-lock.json`, `README.md`, `DEVELOPMENT.md`, `apps/web/{package.json,index.html,vite.config.js}` |
| Browser entry and UI | `apps/web/src/{main.tsx,common.tsx,panels.tsx,locale.ts,style.css,env.d.ts}` |
| Local gameplay | `apps/web/src/practice/{Practice.tsx,Field.tsx,use-turn.ts,session.ts,storage.ts,bot.ts,bot.worker.ts,audio.ts}` |
| Procedural drawing and packs | `apps/web/src/art/{assets.ts,chassis.ts,draw.ts,icons.tsx,landscape.ts,scene.ts,packs.ts,template.ts}` |
| Distribution | `apps/web/public/THIRD_PARTY.txt`, `apps/web/public/assets/packs/README.md` |
| Verification | `tests/unit/{graphics,practice}.test.ts`, `tests/e2e/{README.md,playwright.config.ts,practice.spec.ts,graphics.spec.ts}` |

## Next session — Stage 3 account and profile

**First unmet gate.** Two isolated accounts must never see one another's
private profile, and reload must honor the chosen sign-in persistence policy.
Start at Chapters 13, 15 and 18. Keep local practice usable without signing in.

1. Configure an isolated demo Firebase project under `infra` with Auth and
   Firestore emulators, environment templates, restrictive client rules, indexes
   and test fixtures. Fail closed before connecting if test hosts or project
   IDs could reach production. Document provider setup separately.
2. Add the modular browser SDK in `apps/web`, server-only Admin verification in
   `apps/server`, and versioned private profile contracts. Implement idempotent
   bootstrap and authenticated profile reads, allowed updates and deletion.
3. Build identity restoration and `/auth`, `/verify`, `/reset` plus account
   settings and sign-out. Preserve authorized internal return paths, session
   versus trusted-device persistence, and account isolation on identity change.
4. Exercise registration, verification, generic recovery, expired links,
   persistence across refresh, duplicate bootstrap, disabled accounts, slow
   responses during user switching and deletion recovery. Rerun the Stage 1
   and 2 suites. Record exact results and stop at the Stage 3 checkpoint.
