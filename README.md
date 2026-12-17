# boxing_manager (JuegoBoxeo)

[![CI](https://github.com/Dvelosho/boxing_manager/actions/workflows/ci.yml/badge.svg)](https://github.com/Dvelosho/boxing_manager/actions/workflows/ci.yml)

Boxing-manager game: a mobile-first PWA in a `pnpm` TypeScript monorepo. Spanish UI.

## Packages

| Path | Package | Role |
|------|---------|------|
| `packages/sim-core` | `@boxing-manager/sim-core` | Pure, deterministic game logic: fight simulation, training, economy, gym, sponsors, mail, body/weigh-in, nutrition, rivals, scouting. Tunable numbers live in `packages/sim-core/data/*.json`. |
| `packages/web-app` | `@boxing-manager/web-app` | React + Vite PWA (Firebase Auth, local persistence per user, PixiJS fight screen). See [`packages/web-app/README.md`](packages/web-app/README.md). |
| `packages/functions` | `@boxing-manager/functions` | Firebase Cloud Functions (reloj servidor, stubs de velada, `engineVersion` en `meta/server`). See [`packages/functions/README.md`](packages/functions/README.md). |
| `tools/balance-harness` | `@boxing-manager/balance-harness` | CLI + tests that run thousands of seeded fights to check style balance and determinism. |

## Requirements

- Node.js 22+ (Firebase packages recommend 24.12+); `.nvmrc` suggests 22 LTS, the version CI and the cloud agents use. Tests also pass on Node 25/26.
- pnpm (version pinned in `package.json` → `packageManager`; `corepack enable` picks it up)

## Setup

```bash
git clone https://github.com/Dvelosho/boxing_manager.git
cd boxing_manager
pnpm install
```

### Environment (`packages/web-app/.env`)

The web app reads its Firebase web config from `packages/web-app/.env` (gitignored). Copy the template:

```bash
cp packages/web-app/.env.example packages/web-app/.env
```

[`packages/web-app/.env.example`](packages/web-app/.env.example) holds the public web keys of the Firebase project `boxingmanager-9334e`:

| Variable | Purpose |
|----------|---------|
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Project id |
| `VITE_FIREBASE_STORAGE_BUCKET` | Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender id |
| `VITE_FIREBASE_APP_ID` | Web app id |
| `VITE_DEMO_AUTH` | Optional. `1` skips Firebase and seeds local demo data (screenshots / offline UI) |

Email/Password and Google providers must be enabled in the Firebase console, with `localhost` and the deploy host as authorized domains.

For GitHub Actions deploy secrets, paste **only the value** (e.g. `AIza…`), never a whole `.env` line like `VITE_FIREBASE_API_KEY=AIza…`. Do not set `VITE_DEMO_AUTH` in production.

### Firestore / Cloud Functions (multijugador)

- Rules: [`firestore.rules`](firestore.rules) · indexes: [`firestore.indexes.json`](firestore.indexes.json)
- Functions package: [`packages/functions`](packages/functions) (Node 22, bundled with esbuild)
- Cloud saves: client writes private `saves/{uid}` (debounce ~3s + localStorage cache); Configuración → exportar/importar JSON
- Server clock: callable `getServerNow` → offset in the client; header + velada gates use America/Santiago (no OS clock). Deploy Functions or enrollment stays blocked.
- Deploy (Blaze required): `firebase deploy --only firestore:rules,firestore:indexes,functions --project boxingmanager-9334e`
- CI secret for future Functions/Firestore deploy: the existing `FIREBASE_SERVICE_ACCOUNT` (JSON). No extra Functions runtime secrets in the foundation PR.
- Ops checklist (schedulers, reportes, aviso de privacidad `/aviso-privacidad`): [`docs/multijugador-ops.md`](docs/multijugador-ops.md)
- Rules emulator tests (optional, needs Java): `pnpm test:rules`

## Run

```bash
pnpm --filter web-app dev     # or: pnpm dev:web
# → http://127.0.0.1:5174/
```

`dev`, `build`, `preview` and `test` of the web app first build `sim-core`, so its `dist/` is never stale.

## Test, typecheck, build, balance

```bash
pnpm test       # sim-core + web-app + balance-harness + functions tests
pnpm typecheck  # tsc --noEmit on packages (builds sim-core first)
pnpm build      # sim-core, web-app, functions (esbuild bundle)
pnpm balance    # 10 000 seeded fights → tools/balance-harness/output/balance-report.csv
```

Per package: `pnpm test:sim-core`, `pnpm test:web`, `pnpm test:balance`, `pnpm test:functions`.

## Branches

- `developer` is the working branch: open feature PRs against `developer`.
- `main` holds releases: to ship a version, open a PR `developer` → `main`.
- Pushing to `main` deploys to Firebase Hosting ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)); `developer` never deploys.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on pull requests targeting `developer` or `main` (in-progress runs for the same PR are cancelled). Push-triggered CI is off for now to stay inside the free Actions minutes quota; use **Actions → CI → Run workflow** with `full` if you need a manual Node 26 + 10k balance run.

- `check` (Node 22): `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm build` (includes `@boxing-manager/functions`).
- `test-node-26`: `pnpm test` on Node 26 — only on PRs into `main` (or manual `full` dispatch). Catches Node 25+ differences such as the `localStorage` global.
- `balance` (Node 22): always runs the balance gate (`pnpm test:balance`: no style above 60% winrate, deterministic hash). The 10k `pnpm balance` CSV artifact runs only on PRs into `main` (or manual `full` dispatch).

**Branch protection:** if merges into `developer` wait forever on “Tests (Node 26)”, remove that check from required status checks until the monthly Actions quota resets (or until Node 26 runs again on every PR).

Run the same checks locally before opening a PR: `pnpm install --frozen-lockfile && pnpm typecheck && pnpm test && pnpm build`.

Pushing to `main` still deploys **Hosting only**. Deploy of Firestore rules/indexes + Functions is manual (or a follow-up workflow) until ops wires it; see [`packages/functions/README.md`](packages/functions/README.md).

## License

Private / TBD.
