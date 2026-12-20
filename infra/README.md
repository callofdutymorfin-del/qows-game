# Service boundary

Stage 1 runs the simulation in memory. It requires no network services, accounts,
credentials or database access. The Fastify factory exposes only health and kernel
readiness. Its command calculation is internal and assumes the caller has already
authorized a new command.

Stage 3 will add isolated Firebase Auth and Firestore emulators here. Use a demo
project and reject production destinations in tests before initializing either SDK.
