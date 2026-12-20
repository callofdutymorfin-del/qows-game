# Chromium tests

From the repository root run `npm run test:e2e`. This compiles the workspaces,
validates content, builds the browser client and runs Playwright against a local
Vite preview on 127.0.0.1:4173. Free that port before testing. No Firebase
project, accounts or external image requests are needed.

- `practice.spec.ts` covers the two-shot reference match with and without a
  reload, pending bot recovery in two tabs, limited ammo, keyboard, touch,
  accessibility controls, storage failure, both languages and four screen sizes.
- `graphics.spec.ts` covers the generated sprite template and guide PNGs,
  ZIP, loose files, static pack routing, Hangar, slot fallback, reset and
  identical full-state physics with an oversized painted hull.

Failures keep traces under the ignored `test-results` directory. Run
`npx playwright show-trace <path-to-trace.zip>` to inspect one.
