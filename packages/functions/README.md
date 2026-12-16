# `@boxing-manager/functions`

Cloud Functions (Node 22) del multijugador. PR1–5 + PR8 ops/mod.

Checklist de deploy / secretos / privacidad: [`docs/multijugador-ops.md`](../../docs/multijugador-ops.md).

## Qué exporta

| Función | Tipo | Notas |
|---------|------|--------|
| `ping` | Callable | Smoke autenticado |
| `getServerNow` | Callable | Reloj `America/Santiago` + `engineVersion` / `engineVersionMin` |
| `likeGym` | Callable | 1 like/gym/día Santiago |
| `enrollDailyEvent` | Callable | Inscripción velada (&lt;20:00 CL) |
| `claimDailyReward` | Callable | Premio reclamable idempotente |
| `reportGym` | Callable | Reportes + rate limit diario |
| `validateGymNameCallable` | Callable | Denylist / normalize nombres |
| `closeDailyRegistration` | Schedule 20:00 CL | Cierra cupos, NPC fill, bracket |
| `resolveDailyEvents` | Schedule 22:00 CL | `simulateBout` autoritativo + rewards |

El build (esbuild) empaqueta `@boxing-manager/sim-core` dentro de `lib/index.js` y genera `lib/package.json` solo con deps npm reales (`firebase-admin`, `firebase-functions`). `sim-core` **no** va en `package.json` (ni `workspace:*`): se resuelve por alias/plugin en build y tests. `firebase.json` apunta el source a `packages/functions/lib`, y el predeploy corre `assert:deploy` para abortar si queda `workspace:` o el source es incorrecto.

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
# Preferido (también lo corre el predeploy de firebase.json; solo usa node, no pnpm):
node packages/functions/scripts/predeploy.mjs
# Verificación manual (Git Bash):
#   cat packages/functions/lib/package.json   # sin workspace:
#   grep -n '"source"' firebase.json          # packages/functions/lib
firebase deploy --only "firestore:rules,firestore:indexes,functions" --project boxingmanager-9334e
```

Si en Windows el predeploy antiguo fallaba con `spawn pnpm ENOENT`, actualiza `developer` (este script) o, con el artefacto ya validado (`assert:deploy` OK), puedes desplegar una vez con `"predeploy": []` temporal en `firebase.json`.

**PR3 — hora de servidor:** el cliente llama `getServerNow` (region `us-central1`). Sin Functions desplegadas, el reloj del header muestra `—:—` y la inscripción a la velada diaria queda bloqueada con mensaje claro. Tras el deploy, la app cachea el offset ~5 min.

**PR5 — schedulers de velada:** tras `firebase deploy --only functions`, Cloud Scheduler crea (o actualiza) dos jobs en `us-central1` con `timeZone: America/Santiago`:

| Job (función) | Cron | Efecto |
|---------------|------|--------|
| `closeDailyRegistration` | `0 20 * * *` | Cierra bandas `open` del `dayKey` de hoy, rellena NPC (`npc:…`), escribe bracket + pelea seeds |
| `resolveDailyEvents` | `0 22 * * *` | Simula cada bout con `simulateBout`, marca `settled`, crea `rewards/{uid}/items/{id}` pendientes |

Sin este deploy, la UI de velada MP no cierra ni reparte premios (solo demo local). Verifica en Firebase Console → Functions / Cloud Scheduler que ambos jobs existan y no estén en pausa. App Check sigue opcional (círculo íntimo).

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
