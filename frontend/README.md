# JuegoBoxeo frontend (React + TypeScript)

Vite app with Django-mounted islands:

1. **Dashboard** — gym hero + weekly fight calendar → `/dashboard/`
2. **BoxerProfile** — Base bars + simulation radar + tactical style → `/boxers/<id>/`
3. **PreCombatSetup** — guardia/postura/2 golpes before a bout → `/matches/<id>/precombat/`

## Commands

```bash
cd frontend
npm install
npm run build    # writes dashboard.js / boxerProfile.js (+ CSS) to ../static/frontend/
npm run dev      # Vite HMR on http://127.0.0.1:5173
```

## Run with Django

**Production-like (built assets):**

```bash
cd frontend && npm run build
cd .. && DJANGO_DB=sqlite python3 manage.py runserver 0.0.0.0:8000
# → http://127.0.0.1:8000/dashboard/
# → http://127.0.0.1:8000/boxers/<id>/
```

**Dev with HMR:**

```bash
# terminal 1 — Django
VITE_DEV=1 DJANGO_DB=sqlite python3 manage.py runserver 0.0.0.0:8000
# terminal 2 — Vite
cd frontend && npm run dev
```

## APIs

- `GET /api/dashboard/?week_start=YYYY-MM-DD` — gym + week matches (+ precombat links)
- `GET|PATCH /api/boxers/<id>/` — profile + tactical FKs/M2M
- `GET|POST /api/matches/<id>/precombat/` — PreCombatSetup / immutable ConfiguracionCombate
