# @boxing-manager/web-app

Mobile-first PWA (ÉPICA 8) for Boxing Manager. Spanish UI. Depends on `@boxing-manager/sim-core`.

**Firebase Auth** (Email/Password + Google) and the manager flow (gym → home → boxers → free event → prep → fight → result) with **local persistence** keyed by Firebase `uid`. There is no backend: the game state lives on the device.

## Firebase env

```bash
# from packages/web-app
cp .env.example .env
# fill VITE_FIREBASE_* from Firebase console (project boxingmanager-9334e)
```

Required keys:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Analytics (`measurementId` / `getAnalytics`) is **skipped in v1**. Enable Email/Password and Google providers in the Firebase console. Add authorized domains for local (`localhost`) and your deploy host.

`.env` is gitignored; commit only `.env.example`.

## Run

```bash
# from repo root (works in Git Bash, PowerShell and CMD)
git pull
pnpm install
pnpm --filter web-app dev
# → http://127.0.0.1:5174/
```

`dev`, `build`, `preview` and `test` of web-app first run `pnpm --filter @boxing-manager/sim-core build` (`predev`, `prebuild`, `prepreview`, `pretest`), so `packages/sim-core/dist` is never stale or missing. That build starts by deleting `dist/` with a Node script (`packages/sim-core/scripts/clean.mjs`, no `rm`), so no old files survive. You can also run `pnpm --filter @boxing-manager/sim-core clean` on its own.

## Test

```bash
pnpm --filter @boxing-manager/sim-core test
pnpm --filter @boxing-manager/web-app test
```

## Build

```bash
pnpm --filter @boxing-manager/web-app build
```

## Flow (v1)

1. `/register` or `/login` (email or Google)
2. First gym: name, city, country, logo URL optional (placeholder icon)
3. Home — fixed news placeholder
4. Boxers CRUD (local) + seeded circuit rivals
5. Free event: date + type/rounds + rival → prep → fight → result
6. Training: Home ("Entrenar"), the fight prep screen or the bottom nav tab open `/entrenamiento` (career calendar, 2-session daily agenda, summary)
7. Gym: the "Gym" nav tab opens `/gym` (manager's cash, gym level, boxer slots, gym popularity, weekly finance report, shop). Numbers live in `packages/sim-core/data/gym.json`.

## Leftovers / placeholders

- **Sprites**: `/public/sprites/` placeholders. `PixiRenderer` draws procedural graphics until real sheets land.
- **Audio**: clips under `/public/audio/` (punch, punchf, block, evasion, bell, base music). Intro video: `/public/video/introduccion.mp4`.
- **Manual checks** (CI limited): Lighthouse PWA, 60fps on mid-range Android, offline after first load, touch targets on a 360px device.
