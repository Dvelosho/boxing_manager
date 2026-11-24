# @boxing-manager/web-app

Mobile-first PWA (ÉPICA 8) for Boxing Manager. Spanish UI. Depends on `@boxing-manager/sim-core`.

## Run

```bash
# from repo root
pnpm install
pnpm --filter @boxing-manager/sim-core build
pnpm --filter @boxing-manager/web-app dev
# → http://127.0.0.1:5174/
```

## Test

```bash
pnpm --filter @boxing-manager/sim-core test
pnpm --filter @boxing-manager/web-app test
```

## Build

```bash
pnpm --filter @boxing-manager/web-app build
```

## Leftovers / placeholders

- **Sprites**: `/public/sprites/` has generated icon/ring/fighter placeholders. `PixiRenderer` draws procedural graphics until real sheets land. See `public/sprites/README.md`.
- **Audio**: empty stub files under `/public/audio/` — pool wiring documented in `src/render/sprites.ts`.
- **Entrenar / Perfil**: shell tabs; training planner stays on Django for now.
- **Manual checks** (CI limited): Lighthouse PWA, 60fps on mid-range Android, offline after first load, touch targets on a 360px device.
