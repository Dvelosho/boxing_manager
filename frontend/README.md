# JuegoBoxeo frontend (React + TypeScript)

Vite app that mounts a **dashboard island** (gym hero + weekly fight calendar) into the Django `/dashboard/` page.

## Commands

```bash
cd frontend
npm install
npm run build    # writes to ../static/frontend/
npm run dev      # Vite HMR on http://127.0.0.1:5173
```

## Run with Django

**Production-like (built assets):**

```bash
# terminal 1
cd frontend && npm run build
# terminal 2
cd .. && DJANGO_DB=sqlite python3 manage.py runserver 0.0.0.0:8000
# open http://127.0.0.1:8000/dashboard/ (logged in)
```

**Dev with HMR:**

```bash
# terminal 1 — Django
VITE_DEV=1 DJANGO_DB=sqlite python3 manage.py runserver 0.0.0.0:8000
# terminal 2 — Vite
cd frontend && npm run dev
# open http://127.0.0.1:8000/dashboard/ (scripts load from :5173)
```

## API

`GET /api/dashboard/?week_start=YYYY-MM-DD` (session auth) — gym card + ISO week matches for the manager’s boxers. Fight display time defaults to `20:00` until Match gains a time field.
