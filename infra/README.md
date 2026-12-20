# Account services

## Local use

Use Node 24, npm 11 and a current Java runtime (tested with Java 25).
Run `npm ci` in the repository root. No AI service, Google account, real
project or service key is needed. Leave production variables unset.

| Command | Lifetime and services |
| --- | --- |
| `npm run dev:local` | Vite until Ctrl+C. Open `/practice` for local play without Java or Firebase. Account pages show the service status. |
| `npm run dev:accounts` | Builds the client and starts both emulators plus Fastify until Ctrl+C. Use `http://127.0.0.1:5173/` exactly. |
| `npm run test:integration` | Starts a fresh pair of emulators, runs Vitest against Fastify and stops both. |
| `npm run test:e2e` | Builds and runs the browser tests with both emulators and Fastify on port 4173, then shuts down. |
| `npm run test:practice` | Builds and runs just the original Chromium suite against a temporary Vite preview on 4173. |

Run these commands separately. The local project is `demo-qows-local` and
the disposable test project is `demo-qows-test`. Both require Auth on
`127.0.0.1:9099` and Firestore on `127.0.0.1:8180`. Keep the Firebase hub
and auxiliary ports 4400, 4500 and 9150 free. Do not expose emulators or
demo servers publicly. Their data disappears on shutdown. The test scripts
name the project explicitly. Before Admin initialization, the service checks
the project, both emulator hosts, other project hints and absence of an
explicit credentials file. Missing or mismatched settings abort the run.
The browser receives only the public configuration from the same server.
A demo project without the loopback emulator is rejected.

Use fictional addresses. For interactive verification, open the Auth emulator's
local link and then **Check verification** in the original tab. To exercise
the in-app action handler, open the link's query string on the local app's
`/verify` or `/reset` page instead. The Playwright fixtures use the emulator's
OOB API to do this automatically. Never share action links or debug logs.
No email leaves the emulator.

Firebase CLI normally downloads its own Firestore JAR on first use. When
that host is unavailable, the official Google Cloud CLI component
`cloud-firestore-emulator` of the same version works too. For a component
without a Main-Class manifest, create a launcher next to its
`cloud-firestore-emulator.jar` using JDK 25. Put the following in
`launcher.mf`, including a final newline.

```text
Manifest-Version: 1.0
Class-Path: cloud-firestore-emulator.jar
Main-Class: com.google.cloud.datastore.emulator.firestore.CloudFirestore

```

Run `jar --create --file launcher.jar --manifest launcher.mf` in that directory.
Set `FIRESTORE_EMULATOR_BINARY_PATH` to the launcher's absolute path and put
Java 25 on PATH. The launcher and emulator are external tools. Keep them out
of version control.

## Configure a separate hosted environment

1. Create a dedicated Firebase project for each environment. Enable
   Authentication → Email/Password, configure a password policy, enable
   email enumeration protection, and review provider email and sign-in quotas.
   Add only the intended web domains to Authorized domains. Register a web app.
2. In the email template settings, set the custom action handler URL to
   `https://YOUR_HOST/verify`. The app dispatches `mode=resetPassword` to
   `/reset`. Only same-origin `/verify` and `/reset` continuation URLs and
   recognized internal return paths are accepted. Test both templates,
   including a new tab, a reused link and an expired link with real staging mail.
3. Create a native Firestore database. Review and deploy the deny-all client
   rules and indexes with `npx firebase deploy --config infra/firebase.json --only firestore:rules,firestore:indexes --project YOUR_STAGING_ID` in the
   intended environment. Verify the TTL policy on `closedAccounts.expiresAt`.
   Admin bypasses these rules. Give the service identity only the needed
   Firestore read/write and Firebase Authentication user read/delete permissions.
4. Copy `.env.example` to an ignored root `.env` or inject variables at runtime.
   Supply the exact HTTPS `WEB_ORIGIN`, `FIREBASE_PROJECT_ID`, and public
   `FIREBASE_WEB_API_KEY` for that same project. Use Application Default
   Credentials only on the server, preferably a managed service identity.
   Never add a service key to the web build. Unset all emulator variables.
5. Run `npm run build`, then `npm start` (long-running). Terminate TLS at a
   trusted proxy and restrict direct access to the Node port. Keep the web
   client and API on one origin. Disable URL query, Authorization header and
   request-body logging. Check `/health` and `/ready` for process and content
   readiness, then smoke-test two separate accounts. Test sign-out, session
   reload, verification, settings, direct Firestore denial, reset and deletion
   against staging before any rollout. The health endpoints alone do not prove
   provider connectivity.

## Data and recovery

The authenticated API reads and writes only the caller's `profiles/{uid}` and
`reservations/{uid}`. Profile schema 1 is independent of the simulation version.
Bootstrap uses a transaction. An idle reservation has kind `none` and a null
target. The server reconciles a candidate target against ownership or its
participant list. Practice and graphics packs remain on the device and earn
no XP. Account settings take precedence while signed in. Name drafts live in
session storage only until bootstrap succeeds or that identity leaves.

A confirmed deletion requires a provider sign-in within five minutes. Settings
reauthenticates with the current password first. A durable `deletions/{uid}`
job blocks account access and removes the private profile, reservation and
open ticket transactionally. Provider deletion runs after commit. A missing
provider user counts as success. Fastify retries outstanding jobs on startup
and every minute. A closure marker keyed by a SHA-256 digest of the UID blocks
already-admitted bootstrap requests. The marker contains only an expiry one
hour ahead and is removed asynchronously by Firestore TTL. No match history,
aggregate statistics or reward data are produced online in Stage 3.

There are no live online seats in this checkpoint. A future live seat puts
the job into `releaseSeat` before erasure. The Stage 4 worker must surrender
at a legal boundary, anonymize retained participant references and release
the seat transactionally. The next cleanup sweep can then finish deletion.
Keep pending jobs in backups and monitor their age. Back up before changing
schemas, rehearse a restore into an isolated environment, and reconcile
deletions against Auth before serving restored data. For rollback retain the
previous build and compatible schema readers. Do not overwrite newer records
with an older snapshot. No production migration is needed for local saves.
