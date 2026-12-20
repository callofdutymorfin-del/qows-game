# QOWS

Stage 1 provides the deterministic TypeScript artillery kernel and validated
`qows-2.0` content. Run the reference duel from this directory with Node 24 and npm 11.

```sh
npm ci
npm run reference
```

The command compiles the workspaces, prints all seven Chapter 7 shots and checks
that reloading before Dezh fires back gives exactly the same result. It needs no
accounts, network services or credentials after installation.

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run build
```

The playable browser client is the next milestone. See [DEVELOPMENT.md](DEVELOPMENT.md)
for the current scope, verification evidence and handoff, and
[2-Prompt-Codex.txt](2-Prompt-Codex.txt) for the full specification.
