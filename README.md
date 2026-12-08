# Agrimind

**Intelligent Agriculture for a Smarter Ethiopia.**

Agrimind is a production-oriented agricultural intelligence SaaS for Ethiopian farmers, agricultural businesses, and agricultural professionals. It combines an AI farmer assistant, AI crop disease detection, farm management, real weather intelligence, an agricultural marketplace, market intelligence, notifications, bilingual support (English / Amharic), and a full administration interface.

---

## 1. Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + TypeScript, Vite 8, React Router 7 |
| Styling | Tailwind CSS 4, custom art-directed design system (deep forest green · warm ivory · sage · earth accents; Fraunces + Inter + Noto Sans Ethiopic) |
| Backend | Node.js + Express 5 (TypeScript, ESM), serving API + built SPA in production |
| Database | SQLite (Node.js built-in `node:sqlite`); relational schema with foreign keys; lightweight migrations |
| Charts | Recharts |
| Icons | Lucide |
| AI | Provider-agnostic `server/ai.ts`: **OpenRouter** (preserved) and **Google Gemini**; model `gemini-3.5-flash` / `google/gemini-3.5-flash`, fully configurable |
| Weather | **Open-Meteo** real forecasts (no key); agricultural alerts + irrigation assessment derived from actual forecast data; honest failure states |
| Auth | Session cookies (httpOnly, SameSite=Lax, optional Secure in production); scrypt password hashing; **role-based access control** (`farmer`, `professional`, `business`, `admin`); origin checks; rate limiting on auth; audit log |
| i18n | English + Amharic; Amharic typography; per-conversation language; user preference |

No unnecessary dependencies. No fabricated data: weather comes from a real service; market prices are shown only when real rows exist; AI output is labeled and uncertainty is surfaced; recommendations are clearly sourced.

## 2. Requirements

- Node.js ≥ 20 (Node 22+ recommended; tested on Node 26) with built-in `node:sqlite`
- Network access for real weather + AI (AI optional; everything else works offline once assets are built)

## 3. Setup

```bash
cp .env.example .env        # fill in keys
npm install
npm run dev                 # http://localhost:3001  (Vite middleware + API; hot reload)
```

Production:

```bash
npm run build               # vite build → dist/
npm run start               # NODE_ENV=production, serves API + dist on PORT (default 3001)
```

### Environment

See `.env.example`. Key variables:

- `AI_PROVIDER` — `gemini` | `openrouter`
- `GEMINI_API_KEY` (or `GOOGLE_API_KEY`), `GEMINI_MODEL=gemini-3.5-flash`, `GEMINI_VISION_MODEL`, `GEMINI_BASE_URL`
- `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_VISION_MODEL`, `OPENROUTER_BASE_URL`, `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`
- `DATABASE_PATH`, `DATA_DIR`, `PORT`, `APP_URL`, `APP_NAME`
- Admin runtime (non-secret) overrides are stored in `system_settings`: `ai_model`, `ai_vision_model`, `ai_temperature`, `ai_max_tokens`. API keys are **only** read from server environment; they are never returned to the browser or stored in the database.

### Create an administrator

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='strong-password' ADMIN_NAME='Admin' npm run seed:admin
```

(Existing users can be promoted; nothing is hardcoded.)

## 4. Architecture

```
server/
  index.ts            app wiring, security headers, CSRF origin checks, static + SPA
  db.ts               SQLite connection, schema + migrations, settings, audit
  auth.ts             passwords, sessions, RBAC middleware, cookies
  ai.ts               OpenRouter + Gemini chat (text + vision), JSON mode, retries
  weather.ts          Open-Meteo real weather, agricultural alerts, irrigation
  ethiopia.ts         regions, local crops, seasons, calendar, recommendations
  notifications.ts    notification creation + scheduled checks (weather, schedules,
                      irrigation, crop health, recommendations, marketplace)
  validation.ts       input validation helpers
  routes/
    auth.ts           register / login / logout / me / profile / change-password
    farms.ts          farms + crops + harvest + irrigation + fertilizer + activities
    assistant.ts      conversations + messages; agricultural system prompt; context
    disease.ts        crop photo + symptoms diagnosis; structured output; history
    weather.ts        current + 7-day + alerts + irrigation; region/farm location
    marketplace.ts    listings + search + filters + inquiries + ownership + moderation
    market.ts         price recording + history + trends + regional + comparison
    notifications.ts  list + filters + read + run-checks + delete
    recommendations.ts AI or seasonal-rule recommendations (clearly labeled)
    dashboard.ts      aggregates
    content.ts        published content reading + admin CRUD
    admin.ts          users, farmers, marketplace, analytics, reports (CSV/JSON),
                      settings, AI configuration + test, audit
    search.ts         global search
src/
  pages/              landing, auth, dashboard, assistant, disease, farms,
                      farm detail, weather, marketplace, market intelligence,
                      notifications, content, profile, admin/*
  components/         reusable UI (buttons, fields, modals, confirm, toasts,
                      skeletons, empty/error states, logo…)
  layouts/AppLayout   responsive sidebar + topbar + mobile nav + notifications +
                      search + language + user menu
  i18n/               en + am dictionaries
  lib/                api client, auth context, toast, formatting, types
  styles.css          design system
```

### Database relationships

- `users 1—n farms`, `farms 1—n crops | farm_activities | irrigation_records |
  fertilizer_records | harvest_schedules`, `crops (n—1 farm; nullable links from
  activities/irrigation/fertilizer/harvest; FK ON DELETE SET NULL where history
  must survive)`
- `users 1—n conversations 1—n messages`; `users 1—n diagnoses`; `users 1—n
  notifications`
- `users 1—n marketplace_listings 1—n marketplace_inquiries (n—1 from_user)`
- `market_prices (n—1 user recorded_by nullable; verification_status)`
- `content (n—1 author nullable)`; `sessions (n—1 user, ON DELETE CASCADE)`
- `system_settings`, `audit_log`

### Roles

- `farmer`, `professional`, `business`: authenticated members; farm + records;
  assistant; diagnosis; marketplace publishing; market observations (non-verified);
  notifications; content reading.
- `admin`: all of the above + user management, farmer management, marketplace
  moderation, content CRUD, analytics, reports, system configuration, AI
  configuration, verified market data; last-admin + self-protection; audit.

Registration never grants `admin`. Session + ownership checks are enforced
**server-side** on every route; admin routes are wrapped in `requireRole('admin')`.

## 5. AI Farmer Assistant

- One-on-one conversations; persistent history; titles; rename/delete; new chat.
- Context injection: user name, region, woreda, farm names + regions, active
  crops, current Ethiopian season, date, language.
- Agricultural specialist system prompt: Ethiopian crops + seasons + regions +
  altitude; crop cultivation; fertilizer (organic + inorganic; UREA/DAP/NPS(NPSB)/
  MOP; soil-test guidance; no invented pesticide product names or dosages; IPM;
  scouting; irrigation; water management; soil; harvest + storage; market
  planning; verify with local extension / regional Bureau of Agriculture / ATA /
  EIAR / qualified professionals; honesty + uncertainty; no invented weather or
  prices; safe pesticide practice (label, PPE, re-entry + pre-harvest intervals,
  spraying conditions); Amharic + English; smallholder + low-bandwidth framing.
- Follow-up questions; conversation history sent (bounded); loading + error
  states; retry; honest `ai_not_configured` when no key; honest provider errors
  (auth / rate-limit / network / provider); no fabricated answers.

## 6. AI Crop Disease Detection

- Upload JPEG / PNG / WebP (magic-byte checked, ≤ 5 MB) + optional symptoms +
  crop; symptoms-only allowed.
- Structured output: `status`, `crop`, `observedSymptoms`, `identification`
  (possible, not certain), `scientificName`, `confidence`
  (insufficient/low/medium/high + model-estimated score + note),
  `evidence`, `possibleCauses`, `treatment`, `prevention`, `severity`,
  `recommendedNextSteps`, `uncertainty`, `disclaimer`.
- Honest `insufficient_evidence` / `uncertain` / `unavailable`; nothing invented;
  when an image or description can't support identification it says so + what
  extra evidence would help; treatment recommendations are IPM-first; chemical
  suggestions require local registered products + label + professional
  confirmation; never invents dosages; not a substitute for a plant clinic /
  extension officer / lab test.
- Image stored privately under `data/uploads/diagnoses`, served only to the
  owner; diagnosis history (owner-scoped); delete with confirmation.
- Works symptoms-only; without an AI key it records history + reports honestly
  that no diagnosis could be generated.

## 7. Farm Management

Multiple farms; registration + edit + delete (cascade, confirmation); name;
Ethiopian region; zone / woreda / kebele / village; GPS lat/lon; altitude;
land size (hectares); ownership; description; **soil type / pH / organic matter /
notes**; crop registration (crop type + variety + area + planting date + expected
harvest + season + status + health + notes; suggested Ethiopian crops); crop
status + health; harvest schedules (+ completion); irrigation records (date /
method / amount / duration / source / notes); fertilizer records (date / type /
kg-ha / total kg / method / notes); activity history (planting, sowing, weeding,
fertilizer, irrigation, pest & disease control, pruning, harvest, land
preparation, soil test, scouting, transplanting, mulching, other); links between
crop + records. Local crops incl. teff, maize, wheat, sorghum, barley, coffee,
enset, faba bean, chickpeas, lentils, horse bean, haricot bean, field pea, sesame,
potato, onion, tomato, cabbage, banana, mango, khat, sorghum…; Ethiopian
regions; seasons (Belg / Kiremt / Bega; Meher / Belg); land units (hectare;
1 quintal = 100 kg; optional local measures); agro-ecology context.

## 8. Weather Intelligence

Real Open-Meteo data for farm GPS / region capital / chosen region; current
temperature, conditions, humidity, rainfall, wind; 7-day forecast (min/max,
rainfall, conditions, wind); agricultural alerts (heavy rain, waterlogging,
dry spell, heat, frost/low temperature, wind, thunderstorm, elevated fungal /
bacterial disease pressure); irrigation recommendation (irrigate / reduce /
delay / monitor) from actual forecast rainfall + temperature, with the caveat to
check real soil moisture; per-crop adjustments left to the assistant. Source
attribution + fetch time; honest error when unavailable. **No fabricated
weather.** Location priority: explicit coordinates → chosen farm → user's first
farm → user's region → region selection; regional coordinates are real regional
capital coordinates, labeled.

## 9. Agricultural Marketplace

Listings; categories (seeds, fertilizer, equipment, machinery, produce,
livestock inputs, tools, services); price (ETB default); unit; quantity; region;
location; description; image URL; contact phone + email; publish; edit status
(active / sold / withdrawn / removed); withdraw; delete (owner / admin,
confirmation); search (title / description / location); category + region +
price-range filters; sort (newest / oldest / price); product details; inquiries
("find potential buyers": message + seller notification + contact details on the
listing); manage my listings; admin moderation. Validation server + client;
no fabricated listings.

## 10. Market Intelligence

Recorded `market_prices`; crop; region; market; price per unit; unit
(quintal/kg/tonne/…); currency (ETB default); price date; source; notes;
verification status **verified (admin, authoritative source) / manually entered /
reported / estimated** — always labeled; filters (crop / region / market /
verification / date / unit); price history + chart; trends (90-day change,
first→last, volume, source mix); regional comparison (latest per region, vs.
regional average); product comparison (crop↔crop, region↔region); summary
counts; empty states. **No invented prices**; local Ethiopian staples + regional
market context; honest note that prices are shown only when real data exists.
Users can record observations as *manual/reported/estimated*; only admins can
mark *verified*. (External market-data feeds can be plugged in; none is
configured, and nothing is simulated.)

## 11. Notifications

Types: weather alerts, farming schedules, irrigation reminders, crop health,
AI recommendations, marketplace activity, system. Scheduled `runChecks`:
- harvest schedules + expected harvest within 7 days; crop health flags;
- real weather alerts (non-info) per located farm; irrigation recommendation
  when forecast + no recent irrigation; current seasonal recommendation;
- marketplace inquiries create notifications; listing events.
Dedupe keys prevent repeats; daily run on dashboard + manual refresh + cron-able
`POST /api/notifications/run-checks`. Filters (type / read); mark read / unread;
mark all read; delete; clear read; unread count + bell dropdown; links.

**Cron (optional):** `curl -X POST .../api/notifications/run-checks` per user,
or schedule a per-user digest job server-side. No background worker is required
for correctness; checks are idempotent.

## 12. Administration

Overview + analytics (users by role, farmers, farms + hectares by region, crop
mix, marketplace, diagnosis, conversations, market verification, content,
activities; registrations over time); user management (search, role change,
activate/deactivate, delete; last-admin + self protection); farmer management
(list, search, farm + crop counts, land, contact, detail, activity; filters);
marketplace management (list, search, status, moderation, inspect inquiries);
agricultural content (bilingual English/Amharic; category; publish; CRUD);
system configuration (app name, tagline, support, region, language, registration
open, marketplace enabled, notices); **AI configuration** (provider status,
model overrides, temperature, max tokens; suggested models; env var names;
"test connection"; **no secrets ever returned**); reports (users, farms, crops,
activities, marketplace, market prices, diagnoses, notifications; CSV + JSON;
audit logging). Admin navigation in sidebar + mobile; route + API guards.

## 13. UX

Responsive (mobile / tablet / desktop; mobile nav + drawer; no horizontal
overflow; wide tables scroll inside containers); accessible (labels, keyboard,
focus-visible, roles, aria, color + text not color-only, reduced-motion;
screen-reader friendly); toasts; confirmation dialogs for destructive actions;
form validation (client + server + field errors); loading (skeletons, spinners);
empty states; error states + retry; search + filters; meaningful interactions;
subtle purposeful transitions; consistent spacing + hierarchy; bilingual
Ethiopic + Latin layout; art-directed editorial landing; real photography with
attribution (Wikimedia Commons; see `public/photos/credits.json`); distinctive
geometric Agrimind mark (terraced fields + intelligence node); no AI-slop
(gradients restrained, no random decorative shapes, no glassmorphism, no emoji
icons, no repetitive card grids, no placeholder content); every control performs
a real action.

## 14. Quality checks performed

- `npm run typecheck`, `npm run build`
- API smoke tests: auth register/login/logout + protection; RBAC (farmer 403 /
  unauthenticated 401 / admin); CSRF origin rejection; validation; farm + crop +
  harvest + irrigation + fertilizer + activity CRUD; dashboard aggregation;
  real weather + irrigation; real Gemini assistant incl. Amharic + follow-ups +
  farm context; real Gemini disease diagnosis (+ history); marketplace
  publish + inquiry + notification + owner/admin checks; market recording +
  verification rules + history + trends + regional + compare; notifications
  run-checks + dedupe + read; content admin + public; reports CSV/JSON; admin
  AI test; seed admin.
- Browser (Chromium) e2e: full farmer journey incl. real AI; diagnosis; market
  publish; weather; notifications; admin pages; navigation; no console errors;
  responsive 375 / 768 / 1440 no horizontal overflow; fonts + images verified;
  code splitting.

## 15. Security notes

- Keys only from server env; `.env` gitignored; `.env.example` contains no
  secrets; no secrets in client bundle; admin never returns key material.
- httpOnly session cookies; SameSite=Lax; Secure in production; session expiry;
  password scrypt + per-user salt; logout; change password; RBAC server-side;
  ownership checks; admin protections; CSRF origin checks; CORS not loosened;
  upload validation; path traversal protection on diagnosis image serving;
  input length limits; output rendered safely (no raw HTML injection); API keys
  never logged; error responses don't leak internals; security headers.

## 16. Ethiopian agricultural context

Regions; altitude / agro-ecology; local crops; Belg / Kiremt / Bega + Meher /
Belg calendar; land + measurement conventions (hectare; quintal; ETB; timad /
kert references); smallholder practices; local inputs (UREA, DAP, NPS/NPSB, MOP,
compost, manure, bio-fertilizer); extension (Development Agents, local extension
officers, regional Bureaus of Agriculture, ATA, EIAR, research centers e.g.
JARC); marketplaces (Merkato, regional markets, cooperatives); Amharic +
English; verify locally; honesty about regional + seasonal variation; no claims
of official verification without a real source.
