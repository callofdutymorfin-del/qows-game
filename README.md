# QOWS

Stage 2 ships a local, untimed artillery game. Start a bot duel or pass one
device between two players. Choose from six maps, eight chassis and the six
standard weapons. Everything runs in the browser after the app loads.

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
builds the web client and starts and stops its own test server on port 4173.
The production web bundle is in `apps/web/dist/client`.

[DEVELOPMENT.md](DEVELOPMENT.md) records the current gate and Stage 3 handoff.
[2-Prompt-Codex.txt](2-Prompt-Codex.txt) is the original specification.
