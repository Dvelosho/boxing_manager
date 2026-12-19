# Checklist ops — multijugador (Boxing Manager)

Runbook corto para desplegar Functions/Firestore/schedulers y operar la beta.  
Proyecto Firebase: `boxingmanager-9334e`.

## Antes de prod / beta ampliada

| # | Ítem | Dueño | Estado |
|---|------|-------|--------|
| 1 | **Blaze** + alerta de presupuesto | Daniel | Hecho (plan) |
| 2 | **Aviso de privacidad** mínimo (Auth/email + partida en Firestore/Google Cloud) publicado y enlazado | App + Daniel | **Hecho en app** (`/aviso-privacidad`; login, registro, Configuración). Live tras deploy Hosting desde `main`. |
| 3 | Deploy rules + Functions + indexes | Ops / agente | Tras cada PR MP relevante |
| 4 | Verificar Cloud Scheduler 20:00 / 22:00 `America/Santiago` | Ops | Tras deploy Functions |
| 5 | App Check | Opcional | Solo fuera del círculo íntimo |

> Aviso en app: ruta pública `/aviso-privacidad`. Revisar el texto si se amplía la beta o se añade analítica.

## Deploy (orden)

Desde la raíz del monorepo (Node 22, `pnpm install`):

```bash
node packages/functions/scripts/predeploy.mjs
# Verificar (Git Bash): cat packages/functions/lib/package.json  → sin workspace:
# Verificar: grep source firebase.json → packages/functions/lib
firebase deploy --only "firestore:rules,firestore:indexes,functions" --project boxingmanager-9334e
```

Hosting (SPA) sigue el workflow existente hacia `main` / preview.

### Qué debe quedar activo

| Pieza | Notas |
|-------|--------|
| `firestore.rules` | Saves privados; gyms cosméticos dueño; likes/dailyEvents/quick battle/reports/rateLimits solo Admin |
| `firestore.indexes.json` | Índices de `gyms` (fama / owner) |
| Callables `us-central1` | `ping`, `getServerNow`, `likeGym`, `enrollDailyEvent`, `claimDailyReward`, `reportGym`, `validateGymNameCallable`, `quickBattleJoin`, `quickBattleLeave`, `quickBattleChallenge`, `quickBattleHeartbeat`, `quickBattleTick`, `quickBattleDraft`, `quickBattleReady`, `quickBattleCancel`, `quickBattleClear` |
| Schedulers | `closeDailyRegistration` `0 20 * * *` · `resolveDailyEvents` `0 22 * * *` · TZ Chile |

Detalle de schedulers: `packages/functions/README.md`.

## Secretos CI (no van al repo)

| Nombre | Dónde | Uso |
|--------|-------|-----|
| `FIREBASE_SERVICE_ACCOUNT` | GitHub Actions (`production`) | Deploy Hosting / futuro deploy rules+functions |
| `VITE_FIREBASE_*` | Actions + `packages/web-app/.env` | Cliente Auth/Firestore/Functions |

Functions en runtime usan la identidad del servicio Cloud Functions (sin secretos propios en v1).

## Moderación operativa

1. **Nombres:** denylist ES/LATAM en `@boxing-manager/sim-core/moderation` (cliente al crear gym + publish público; callable `validateGymNameCallable`).
2. **Reportes:** callable `reportGym` → docs `reports/{dayKey}_{uid}_{gymId}` (`status: open`). Revisar en Firebase Console → Firestore `reports`. Rate limit: 1× gym/día + tope diario por uid (`rateLimits/...`).
3. **Ocultar gym:** poner `moderated: "hidden"` en `gyms/{id}` (solo Admin / Console). El hub ya filtra esos docs.
4. **Categorías extra (PR7):** diferido (`mp-6-categorias` pending).

## Smoke manual sugerido

1. Dos cuentas reales: like 1×/día; 2º like falla.
2. Inscribir velada &lt;20:00; tras settle (o job manual) reclamar premio 1×.
3. Reportar un gym ajeno; segundo reporte el mismo día → `alreadyReported`.
4. Crear gym con nombre denylist → error en español.
