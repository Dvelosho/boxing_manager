# `@boxing-manager/functions`

Cloud Functions (Node 22) del multijugador. **PR1 fundación**: callables/`scheduled` stubs, `engineVersion` en `meta/server`, sin UX.

## Qué exporta

| Función | Tipo | Notas |
|---------|------|--------|
| `ping` | Callable | Smoke autenticado |
| `getServerNow` | Callable | Reloj `America/Santiago` + `engineVersion` / `engineVersionMin` |
| `closeDailyRegistration` | Schedule 20:00 CL | Stub (PR5) |
| `resolveDailyEvents` | Schedule 22:00 CL | Stub (PR5/PR6) |

El build (esbuild) empaqueta `@boxing-manager/sim-core` dentro de `lib/index.js` para que el deploy de Firebase no dependa de `workspace:*`.

## Scripts

```bash
pnpm --filter @boxing-manager/functions typecheck
pnpm --filter @boxing-manager/functions test          # smoke + ensureMetaServer
pnpm --filter @boxing-manager/functions build
pnpm --filter @boxing-manager/functions test:rules    # emulator Firestore + rules
```

`test:rules` necesita Java (Firestore emulator) y el CLI de Firebase (`firebase-tools` en devDependencies).

## Deploy (prod)

Requisitos previos (ya cumplidos o a cargo de ops):

1. **Blaze** activo en `boxingmanager-9334e` + alerta de presupuesto.
2. Cuenta de servicio con permisos de deploy (mismo `FIREBASE_SERVICE_ACCOUNT` del Hosting, o uno con Functions/Firestore Admin).
3. Desde la raíz del monorepo (con `pnpm install` y Node 22):

```bash
pnpm --filter @boxing-manager/functions build
firebase deploy --only firestore:rules,firestore:indexes,functions --project boxingmanager-9334e
```

**PR3 — hora de servidor:** el cliente llama `getServerNow` (region `us-central1`). Sin Functions desplegadas, el reloj del header muestra `—:—` y la inscripción a la velada diaria queda bloqueada con mensaje claro. Tras el deploy, la app cachea el offset ~5 min.

Si CI aún no despliega Functions/Firestore, el secret necesario es el mismo JSON de service account (`FIREBASE_SERVICE_ACCOUNT`). No hace falta un secret nuevo de Functions salvo que separes staging/prod más adelante.

### Secretos / config (no van al repo)

| Nombre | Dónde | Uso |
|--------|-------|-----|
| `FIREBASE_SERVICE_ACCOUNT` | GitHub Actions (repo / environment `production`) | Deploy Hosting (ya) y futuro deploy rules/functions |
| `VITE_FIREBASE_*` | GitHub Actions + `packages/web-app/.env` | Cliente web (ya documentados en el README raíz) |

No hay secretos de runtime propios de Functions en PR1 (Admin SDK usa la identidad del entorno Cloud Functions).

## Emulators locales

```bash
# desde la raíz
pnpm --filter @boxing-manager/functions build
firebase emulators:start --only firestore,functions --project boxingmanager-9334e
```
