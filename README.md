# boxing_manager (JuegoBoxeo)

Django foundation for the JuegoBoxeo boxing-manager game.

## Apps

| App | Role |
|-----|------|
| `accounts` | Custom `User` (manager) model |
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

# 4. Create the Postgres database (example)
#    createdb -U boxing boxing_manager
#    or via psql / Docker as you prefer

# 5. Migrate and run
python manage.py migrate
python manage.py createsuperuser   # optional, for /admin/
python manage.py runserver
```

Open http://127.0.0.1:8000/admin/ after creating a superuser.

### Required environment variables

See [`.env.example`](.env.example). Summary:

| Variable | Purpose | Default |
|----------|---------|---------|
| `DJANGO_SECRET_KEY` | Django secret | insecure dev placeholder |
| `DJANGO_DEBUG` | Debug mode | `true` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hosts | `localhost,127.0.0.1` |
| `DJANGO_DB` | `postgres` or `sqlite` | `postgres` |
| `POSTGRES_DB` | Database name | `boxing_manager` |
| `POSTGRES_USER` | Database user | `boxing` |
| `POSTGRES_PASSWORD` | Database password | `boxing` |
| `POSTGRES_HOST` | Database host | `localhost` |
| `POSTGRES_PORT` | Database port | `5432` |

### SQLite fallback (smoke only)

If you need a quick check without Postgres:

```bash
DJANGO_DB=sqlite python manage.py migrate
DJANGO_DB=sqlite python manage.py runserver
```

Prefer PostgreSQL for normal development.

## Models (foundation)

- **User** (`accounts.User`): `AbstractUser` + `display_name`, `balance`, `bio`
- **Gym**: `manager` → User (M:1), `nombre`, `ubicacion`, `nivel`, `recursos`, `fecha_creacion`
- **Boxer**: `gym` → Gym (M:1), `nombre`, `activo`, `fecha_alta`

`AUTH_USER_MODEL = "accounts.User"`.

## License

Private / TBD.
