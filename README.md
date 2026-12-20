# QOWS

QOWS has private accounts and a local, untimed artillery game. Start a bot duel or pass one
device between two players. Choose from six maps, eight chassis and the six
standard weapons. Practice runs in the browser after the app loads. Online duels are the next milestone.

## Play

Use Node 24 and npm 11 from the repository root.

```sh
npm ci
npm run dev:local
```

Open the Vite address at `/practice` (normally `http://localhost:5173/practice`).
The server runs until stopped with Ctrl+C. The default language is Persian.
Choose **EN** in the top bar for English. **New practice** sets the map, roster,
opponent, bot level and seed. The first shot on Moon Hill is ready to fire.

Drag in the sky to aim, then press **Fire**. A and D move. Up and Down adjust
elevation. Left and Right adjust power. F changes facing, W opens the arsenal,
Space fires, and Escape dismisses the picker. Open **?** to pass or restart.
Local progress lives in IndexedDB for the current browser and origin.

All built-in artwork is drawn from source. **Settings → Graphics Pack** offers
a downloadable template, local ZIP or loose-file import, static pack loading,
Hangar preview and a reset. See the [pack guide](apps/web/public/assets/packs/README.md)
and [third-party notices](apps/web/public/THIRD_PARTY.txt).

## Try accounts

With Java 25 available, run `npm run dev:accounts` after installation and open
`http://127.0.0.1:5173/`. This runs Fastify, the built web app and isolated
Firebase Auth and Firestore emulators until Ctrl+C. Register a fictional
address. See the [service guide](infra/README.md) for action links, ports,
the standalone practice fallback, and hosted provider setup. No production
credentials are needed for local play or tests.

## Verify

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run reference
npm run build
npm run test:e2e
```

Playwright uses `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` when supplied, then
`/usr/bin/chromium` if installed, otherwise its managed Chromium. Install the
latter once with `npx playwright install chromium` when needed. The browser suite
builds the web client and starts and stops Fastify on port 4173. Both integration
and browser scripts use isolated emulators. Run `npm run test:practice` for the
practice and graphics browser checks without Java or Firebase.
The production web bundle is in `apps/web/dist/client`.

[DEVELOPMENT.md](DEVELOPMENT.md) records the current gate and Stage 4 handoff.
[2-Prompt-Codex.txt](2-Prompt-Codex.txt) is the original specification.
