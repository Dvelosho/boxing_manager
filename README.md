# boxing_manager (JuegoBoxeo)

Django app for the JuegoBoxeo boxing-manager game.

## Apps

| App | Role |
|-----|------|
| `accounts` | Custom `User` (manager), registration, login, dashboard |
| `gyms` | Gyms owned by managers |
| `boxers` | Boxers belonging to gyms (stub) |
| `equipment` | Placeholder for gear |
| `matches` | Placeholder for fights |
| `economy` | Placeholder for economy systems |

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

Open http://127.0.0.1:8000/ — register a manager, confirm email, then use `/dashboard/`.

### SQLite fallback (smoke / tests)

```bash
DJANGO_DB=sqlite python manage.py migrate
DJANGO_DB=sqlite python manage.py runserver
DJANGO_DB=sqlite python manage.py test accounts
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
| `/dashboard/` | Manager dashboard (login required) |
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

## Models

- **User** (`accounts.User`): `AbstractUser` + `display_name`, `country`, `terms_accepted`, `terms_accepted_at`, `balance`, `bio`
- **Gym**: `manager` → User (M:1), `nombre`, `ubicacion`, `nivel`, `recursos`, `fecha_creacion`
- **Boxer**: `gym` → Gym (M:1), `nombre`, `activo`, `fecha_alta`

`AUTH_USER_MODEL = "accounts.User"`.

## Dashboard

Logged-in managers see:

- Gym summary (count, level, location, resources)
- Active boxers (names only)
- Available resources (sum of gym `recursos`)
- Upcoming matches (empty-state stub until the matches app has a fight model)

## License

Private / TBD.
