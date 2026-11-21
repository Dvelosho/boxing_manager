# boxing_manager (JuegoBoxeo)

Django app for the JuegoBoxeo boxing-manager game.

## Apps

| App | Role |
|-----|------|
| `accounts` | Custom `User` (manager), registration, login, dashboard |
| `gyms` | Gyms owned by managers (create flow, detail, starter rules) |
| `boxers` | Boxers (skills, physique, create flow, profile; capacity enforced) |
| `training` | Daily sessions + weekly planner; rest-at-21:00 skill resolution |
| `equipment` | Placeholder for gear |
| `matches` | Fights (schedule, weekly cap, skill sim, live UI) |
| `economy` | Chauch currency, ledger, monthly settle, sponsors |

## Requirements

- Python 3.12+
- PostgreSQL 14+ (default database)

## Local setup

```bash
# 1. Clone and enter the repo
git clone https://github.com/Dvelosho/boxing_manager.git
cd boxing_manager

# 2. Virtualenv + dependencies
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 3. Environment
cp .env.example .env
# Edit .env — set DJANGO_SECRET_KEY and Postgres credentials
# Optional: GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET for Google login

# 4. Create the Postgres database (example)
#    createdb -U boxing boxing_manager
#    or via psql / Docker as you prefer

# 5. Migrate and run
python manage.py migrate
python manage.py createsuperuser   # optional, for /admin/
python manage.py runserver
```

### React islands (Steps 3–4)

Vite React+TS app in `frontend/` builds into `static/frontend/`:

| Page | Island |
|------|--------|
| `/dashboard/` | Gym hero + weekly fight calendar |
| `/boxers/<id>/` | BoxerProfile — Base bars, simulation radar, style/habilidades |

```bash
cd frontend && npm install && npm run build && cd ..
DJANGO_DB=sqlite python3 manage.py runserver 0.0.0.0:8000
# → http://127.0.0.1:8000/dashboard/
# → http://127.0.0.1:8000/boxers/<id>/

# HMR: VITE_DEV=1 on Django + `cd frontend && npm run dev`
```

APIs (session auth): `GET /api/dashboard/?week_start=…`, `GET|PATCH /api/boxers/<id>/` (profile + tactical style), `GET|POST /api/matches/<id>/precombat/` (PreCombatSetup) — see `frontend/README.md`.

Open http://127.0.0.1:8000/ — register a manager, confirm email. Managers without a gym are guided to `/gyms/create/`; afterwards use `/dashboard/` or the gym detail page.

### Media uploads (`MEDIA_ROOT`)

Gym logos and boxer photos are stored as user uploads via Django’s `ImageField`.

| Setting | Purpose | Default |
|---------|---------|---------|
| `MEDIA_ROOT` | Absolute directory on disk for uploaded files | `<project>/media/` |
| `MEDIA_URL` | URL prefix for uploaded files | `/media/` |

Notes:

- Requires **Pillow** (`pip install -r requirements.txt`).
- Local `runserver` serves media automatically when `DEBUG=true` (see `boxing_manager/urls.py`).
- `media/` is gitignored — create it on first upload or set `MEDIA_ROOT` in `.env` to another writable path.
- In production, serve `MEDIA_ROOT` with nginx, S3, etc. Do **not** rely on Django’s static media helper outside DEBUG.
- Optional env overrides are documented in `.env.example`.

### SQLite fallback (smoke / tests)

```bash
DJANGO_DB=sqlite python manage.py migrate
DJANGO_DB=sqlite python manage.py runserver
DJANGO_DB=sqlite python manage.py test accounts gyms boxers training economy matches
```

Prefer PostgreSQL for normal development.

## Authentication (Phase 2)

Session auth via **django-allauth** (CSRF-protected login/logout).

| Path | Purpose |
|------|---------|
| `/accounts/signup/` | Manager registration |
| `/accounts/login/` | Email + password login |
| `/accounts/logout/` | Logout (POST + CSRF) |
| `/accounts/google/login/` | Google OAuth (when configured) |
| `/dashboard/` | Manager dashboard (React island + Django panels; login required) |
| `/api/dashboard/` | JSON: gym card + ISO-week matches for the React calendar |
| `/api/boxers/<id>/` | JSON: BoxerProfile (primary Base, simulation, postura, habilidades) |
| `/after-login/` | Post-login gate → create-gym or dashboard |
| `/gyms/create/` | Create / customize a gym (first-gym flow) |
| `/gyms/<id>/` | Gym detail (info, boxers, facilities, staff, upgrade stubs) |
| `/gyms/<id>/boxers/create/` | Fichar boxer (skill pool; respects gym capacity) |
| `/boxers/<id>/created/` | Summary after creating a boxer |
| `/boxers/<id>/` | Boxer profile (radar, status, fight history, training link) |
| `/boxers/<id>/training/` | Weekly training planner (DnD sessions, overtraining alerts) |
| `/gyms/<id>/training/` | Gym training hub (pick a boxer to plan) |
| `/economy/` | Chauch ledger, sponsor offers, active contracts |
| `/economy/gyms/<id>/` | Per-gym economy summary + accept/decline offers |
| `/matches/` | Upcoming + recent fights |
| `/matches/schedule/` | Schedule a bout (1 per ISO week) |
| `/matches/<id>/` | Match detail + simulate |
| `/matches/<id>/live/` | Live / simulated fight playback |
| `/terms/` | Terms & conditions (linked from signup) |

### Registration fields

- Email, password (confirmed), manager name (`display_name`), country/region, terms checkbox
- Email confirmation is **mandatory** before login works
- Google OAuth users complete the same profile fields (name, country, terms) on a follow-up form

### Email confirmation (local)

Default backend prints messages to the **runserver console**:

```env
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
```

To write emails to files instead:

```env
EMAIL_BACKEND=django.core.mail.backends.filebased.EmailBackend
EMAIL_FILE_PATH=sent_emails
```

SMTP (production-like):

```env
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_HOST_USER=...
EMAIL_HOST_PASSWORD=...
EMAIL_USE_TLS=true
DEFAULT_FROM_EMAIL=JuegoBoxeo <noreply@example.com>
```

Confirmation links use the Sites framework domain (`127.0.0.1:8000` after migrate). Change it in `/admin/sites/site/` if needed.

### Google OAuth

1. Create an OAuth 2.0 Client in Google Cloud Console (type: Web application).
2. Authorized redirect URI: `http://127.0.0.1:8000/accounts/google/login/callback/`
3. Put credentials in `.env`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

4. Restart `runserver`. Login/signup pages show **Continuar con Google** when both values are set.

You can also add a Social Application under `/admin/socialaccount/socialapp/` instead of env vars.

### Required environment variables

See [`.env.example`](.env.example). Summary:

| Variable | Purpose | Default |
|----------|---------|---------|
| `DJANGO_SECRET_KEY` | Django secret | insecure dev placeholder |
| `DJANGO_DEBUG` | Debug mode | `true` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hosts | `localhost,127.0.0.1` |
| `DJANGO_DB` | `postgres` or `sqlite` | `postgres` |
| `POSTGRES_*` | Postgres connection | see `.env.example` |
| `EMAIL_BACKEND` | Django email backend | console |
| `EMAIL_HOST` / `PORT` / `USER` / `PASSWORD` | SMTP | blank / 587 |
| `EMAIL_USE_TLS` / `EMAIL_USE_SSL` | SMTP TLS/SSL | `true` / `false` |
| `DEFAULT_FROM_EMAIL` | From header | local placeholder |
| `GOOGLE_CLIENT_ID` | Google OAuth client id | blank |
| `GOOGLE_CLIENT_SECRET` | Google OAuth secret | blank |
| `MEDIA_ROOT` | Upload directory | `<project>/media/` |
| `MEDIA_URL` | Upload URL prefix | `/media/` |

## Models

- **User** (`accounts.User`): `AbstractUser` + `display_name`, `country`, `timezone` (IANA; default **Europe/Madrid**), `terms_accepted`, `terms_accepted_at`, `balance` (**Chauch**), `bio`
- **Gym**: `manager` → User (M:1), `nombre`, `ubicacion`, `descripcion`, `logo`, `nivel`, `recursos`, `popularidad` (0–100), `capacidad_maxima` (starter **2**), `calidad_entrenamiento`, staff slots `kinesiologo` / `nutricionista`, upgrade counters, `fecha_creacion`
- **GymFacility**: installations belonging to a gym (seeded on create: ring, bags, locker)
- **Boxer**: `gym` → Gym (M:1); basics (`nombre`, `apodo`, `edad`, `peso`, `estatura`, `alcance`, `categoria_peso`, optional `foto`); **hierarchical stats 1–100** — primary (`fuerza`, `agilidad`, `vitalidad`); derived via `calcular_atributos_derivados()` (`daño`=`fuerza`+train, `velocidad`=`agilidad`+train, `equilibrio`=`agilidad*0.5`+train, `resistencia`=`vitalidad`+train, `defensa`=`fuerza*0.5+vitalidad*0.5`+train) with `nivel_entrenamiento_*` for all five (capped by primaries); style (`postura_combate` ortodoxa/zurda/agachada, `guardia_preferida` ortodoxa/alta/philly_shell/peek_a_boo, `habilidades_especiales` JSON with `combos` / `defensas` / `tecnicas` — list items are slug strings or `{slug, costo_energia?}`); status (`energia`, `moral`, `salud`, `estado` resting/training/injured); `popularidad` (0–100); fight record `victorias` / `derrotas` / `empates`; training counters; `activo`, `fecha_alta`. New boxers blocked when gym is at capacity.
- **Guardia / Postura / Golpe** (`boxers` combat catalog): seeded tables (4 guards, 3 stances, 6 punches). Boxer links via `guardia_actual` / `postura_actual` FKs and `golpes_preferidos` M2M (max 2). Legacy CharFields removed.
- **ConfiguracionCombate**: per-boxer pre-fight picks (`boxeador`, `combate`→Match, `guardia_elegida`, `postura_elegida`, `golpe_1`/`golpe_2`, `fecha_configuracion`). Match sim applies guard/stance % mods, uses only those punches with `costo_energia`, and falls back to Jab / reduced jab when tired.
- **Match** (`matches`): two boxers, `scheduled_date`, type (`amistoso` / `ranking` / `titulo`), status pending/completed, winner + method (KO/TKO/decisión/empate), scores, `round_log` + `fight_stats` JSON, stub `instructions_a` / `instructions_b`, `simulation_seed`, `chauch_awarded`. **One match per manager per ISO week** (enforced on schedule + model `clean`).
- **WeeklyPlan / DailyPlan / TrainingSession** (`training`): per-boxer ISO-week plan; day shells; timed sessions (`tecnica` / `fisico` / `sparring` / `descanso`) with energy cost, injury risk, cooldown, stub `learning_rate_multiplier`, and `expected_impacts` applied at rest-at-21:00.
- **LedgerEntry / MonthlySettlement / Sponsor / SponsorOffer / SponsorshipContract** (`economy`): Chauch ledger (income/expense), monthly settlement records, sponsor catalog + time-limited offers/contracts.

`AUTH_USER_MODEL = "accounts.User"`.

## Gyms (Phase 3)

Starter gym rules:

- Max capacity **2 boxers** (enforced on `Boxer` save); upgrade hooks `apply_capacity_upgrade` / `apply_training_upgrade` raise capacity / training quality later
- Initial resources assigned on create; facilities seeded automatically
- Body staff: kinesiologist + nutritionist name slots (empty by default)
- Shop CTAs on the gym detail page are stubbed as “Próximamente”

## Boxers (Phase 4)

- Creation form: name, nickname, weight category, combat stance, preferred guard, optional photo, **30-point** pool on top of base **35** per primary (`fuerza` / `agilidad` / `vitalidad`); derived stats seeded from primaries
- Age / size randomized within sensible ranges for the chosen weight class
- Profile page: avatar, personal data, primary + derived SVG radar, fight history from `matches`, W-L-D record, training link, activity state
- `habilidades_especiales` holds combos / defensas / tecnicas; punch/combo catalog entries carry `costo_energia`; seeded defaults include it; catalogs remain Python constants for training / match stubs
- Links from gym detail and dashboard when the gym has free slots

## Training (Phase 5)

Daily schedule + weekly planner for each boxer.

### Mechanics

- Session types: **técnica**, **físico**, **sparring**, **descanso**
- Manager sets **from–to** time windows (day divided into parts); each session spends energy, has intensity-based injury risk, and enforces a cooldown between non-rest blocks
- **Sparring** capped at **once per ISO week**
- **Técnica** raises `nivel_entrenamiento_*` for daño/velocidad/resistencia/defensa/equilibrio (capped by primaries) and/or technique/combo slugs in `habilidades_especiales`; derived values refresh via `calcular_atributos_derivados()` on save
- `learning_rate_multiplier` is a **stub** (default `1.00`) — **TODO: gym equipment formulas**; do not invent full equipment math yet
- Overtraining alerts when daily energy spend is high, projected energy drops too low, or several high-intensity blocks run without rest
- Injured boxers may only plan **descanso**

### Timezone + rest-at-21:00

**Assumption:** each manager’s official clock is `User.timezone` (IANA name). If blank/missing, the app uses **`Europe/Madrid`**.

When local time is **≥ 21:00**, that local calendar day’s planned sessions are applied (skills/status deltas from `expected_impacts`, injury rolls, activity state → resting unless injured).

Callable service: `training.services.resolve_rest_at_21`.

Management command (schedule hourly via cron):

```bash
python manage.py resolve_training_rest
python manage.py resolve_training_rest --force          # ignore the 21:00 gate
python manage.py resolve_training_rest --manager-id 1
python manage.py resolve_training_rest --boxer-id 3
```

### Planner UI

- `/boxers/<id>/training/` — weekly calendar, HTML5 drag-and-drop palette, expected impact preview, overtraining alerts, form fallback
- Linked from boxer profile and gym detail / `/gyms/<id>/training/`

## Economy (Phase 6) — Chauch

Main currency name: **Chauch** (`User.balance`). Creating the first starter gym grants **5000 Chauch** once (ledger kind `starter`).

### Income / expenses

| Kind | Direction | Notes |
|------|-----------|--------|
| `fight_win` | + | Paid on match win via `economy.services.credit_fight_win` (amount by match type) |
| `prize` | + | Título bonus via `economy.services.credit_prize` |
| `sponsorship` | + | Paid from active contracts on monthly settle |
| `salary` | − | Per active boxer (base + popularity bump) |
| `maintenance` | − | Gym level + active facilities |
| `equipment` | − | Flat monthly stub until the equipment shop exists |

Gym + boxer **popularidad** (0–100) gate sponsorship tiers (Local → Global).

### Monthly settlement command

Callable service: `economy.services.settle_monthly_economy`.

Management command (schedule monthly via cron, e.g. 1st of each month):

```bash
python manage.py settle_monthly_economy
python manage.py settle_monthly_economy --year 2026 --month 11
python manage.py settle_monthly_economy --force
python manage.py settle_monthly_economy --manager-id 1
python manage.py settle_monthly_economy --gym-id 3
python manage.py settle_monthly_economy --no-offers   # skip generating new sponsor offers
```

Idempotent per gym/month (`MonthlySettlement` + ledger `reference` keys). Also expires stale offers/contracts and can generate new sponsor offers based on popularity.

### Sponsors & UI

- Tiered sponsors (Local / Regional / National / Global) with monthly Chauch + reputation
- Time-limited offers (accept / decline) → active contracts with an end date
- `/economy/` — offers, contracts, recent ledger, past settlements
- Economy summary on the manager dashboard and gym detail page

## Matches (Phase 7) — schedule, sim, live UI

### Rules

- **One match per manager per ISO week** (based on `scheduled_date`; enforced in `schedule_match` and `Match.clean`)
- Types: **amistoso** (4 rounds), **ranking** (8), **título** (12)
- Home boxer (`boxer_a`) must belong to the scheduling manager; opponent can be any active boxer
- Pre-fight technique/combo **instructions are stubbed** on the match (`instructions_a` / `instructions_b`) and lightly bias punch selection when those slugs are known

### Simulation engine

Callable services in `matches.services`:

- `simulate_bout` — pure skill-weighted + controlled randomness; returns round event log (hits, misses, knockdowns, stoppages), HP/energy snapshots, and aggregate stats. **Same `simulation_seed` → identical result.**
- `simulate_and_complete` — runs the bout, stores logs, updates boxer record + health/energy/moral/popularity (and gym popularity on wins), credits Chauch to the winner’s manager (`fight_win`; título also `prize`)

Winner lean comes from offense/defense/chin composites plus form (energy/moral/health), with enough noise for upsets and rare draws.

### Live / simulated fight UI

- `/matches/<id>/live/` — ring visual, HP/energy bars, per-round event log, live-ish punch stats, final result + Chauch
- Vanilla JS playback (`static/js/match_live.js`) over the stored `round_log` (no SPA)
- Detail page has **Simular combate** (optional seed); dashboard and nav link to combates

### Verify

```bash
DJANGO_DB=sqlite python manage.py migrate
DJANGO_DB=sqlite python manage.py test accounts gyms boxers training economy matches
```

## Dashboard

Logged-in managers see:

- Gym summary (count, level, location, resources, capacity, popularity) with links to gym detail
- Chauch balance + economy summary (pending offers / active contracts)
- CTA to create another gym
- Active boxers (linked to profile + gym) and CTAs to fichar when capacity remains
- Available resources (sum of gym `recursos`)
- Upcoming matches (from `matches`) + schedule CTA

## License

Private / TBD.
