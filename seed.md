# Seed accounts — Agrimind

## Current state in this checkout

- **Admin:** no known administrator password is stored or seeded. Password hashes in SQLite cannot reveal a password.
- **Farmer:** an existing farmer account may already exist in `data/agrimind.sqlite`; its password is unknown unless you set it yourself. No known test farmer password is included in project files.
- **No secrets** (API keys, passwords, tokens) are written in `.env.example`, source, `Agrimind.md`, or this file. `.env` is gitignored.
- **Production:** do not seed known/shared credentials. Use your own strong credentials, then rotate/remove test accounts.

## Create an administrator

Uses the existing `npm run seed:admin` script. Environment variables are required; nothing is hardcoded.

```bash
cd /home/nahom/Documents/agrimind

ADMIN_EMAIL="admin@your-domain.example" \
ADMIN_PASSWORD="replace-with-a-strong-password" \
ADMIN_NAME="Agrimind Admin" \
npm run seed:admin
```

- Creates `admin@your-domain.example` with role `admin`, or promotes an existing user with that email.
- Password must be at least 8 characters.
- Login at `http://localhost:3001/login` with the email + password you set.
- Admin pages: `/admin`, `/admin/users`, `/admin/farmers`, `/admin/marketplace`, `/admin/content`, `/admin/reports`, `/admin/settings`, `/admin/ai`.

## Create a farmer

### Option A — register in the app (recommended)

```bash
npm run dev
```

1. Open `http://localhost:3001/register`
2. Choose **Farmer**
3. Enter your name, email, password, region, woreda, phone
4. Choose **English** or **Amharic**
5. Login at `/login`

Farmer can use: `/dashboard`, `/assistant`, `/disease`, `/pre-prediction`, `/farms`, `/weather`, `/marketplace`, `/marketplace/new`, `/marketplace/mine`, `/market-intelligence`, `/notifications`, `/content`, `/profile`.

### Option B — promote/demote roles (admin)

An admin can change an existing user's role in **Administration → User management**. Registration never grants `admin`.

## Suggested local test credentials (not pre-seeded)

These are **not active** in this checkout. If you want a throwaway local test, choose your own values and create the account with the steps above, or run `npm run seed:admin` for admin. Do not reuse them in production.

```text
Admin test email:    admin@agrimind.local
Admin test password: Admin1234!     # set + remember yourself; not created by this repo
Farmer test email:   farmer@agrimind.local
Farmer test password: Farmer1234!   # set + remember yourself; not created by this repo
```

## Demo account in nested MasAI (not Agrimind login)

The original standalone `MasAI/` project has a `/api/demo` seeder in its own codebase. Agrimind's merged Pre-Prediction Farming does **not** use MasAI's separate credentials or login. MasAI test/demo constants (`+15550000000`, PIN `1234`, if you run standalone MasAI separately) are **not Agrimind admin/farmer credentials**.
