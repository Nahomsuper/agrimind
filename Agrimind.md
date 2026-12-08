# Agrimind

**Agrimind** is a premium Ethiopian agricultural intelligence SaaS. It helps smallholder farmers, agricultural businesses, and agricultural professionals make better field decisions with local agricultural context, real data, and AI — in **English and Amharic**.

## Core purpose

- Personalized farm and crop intelligence
- Practical recommendations for Ethiopian seasons, regions, crops, soils, irrigation, pests, disease, fertilizer, harvesting, and marketing
- Honest outputs: no invented weather, prices, diagnoses, dosages, or verified claims
- Accessible, responsive, production-oriented farm workflows

## Modules

1. **Intelligent Dashboard** — farm overview, active crops, crop health, weather, soil, recent activities, market updates, recommendations, notifications, seasonal insights, charts
2. **AI Farmer Assistant** — conversational agricultural specialist; crop cultivation; fertilizer; pests & diseases; irrigation; soil; seasons; follow-ups; history; Ethiopian context; Amharic + English
3. **AI Crop Disease Detection** — crop photo + symptoms; possible identification; causes; treatment; prevention; confidence + uncertainty; history; honest insufficient-evidence handling
4. **MasAI Pre-Prediction Farming** — daily crop tracking; AI care plans; health scoring; missing-record warnings; damage + harvest prediction; water balance; photo scans that revise reports; scan history; attach scans
5. **Farm Management** — multiple farms; location; size; soil; crop registration; planting + harvest dates; irrigation; fertilizer; activity history; schedules
6. **Weather Intelligence** — current conditions; temperature; humidity; rainfall; wind; forecasts; agricultural alerts; irrigation guidance from real weather
7. **Agricultural Marketplace** — seeds, fertilizer, equipment, machinery, produce, livestock inputs, tools, services; search + filters + sorting; listings; inquiries; listing management
8. **Market Intelligence** — crop prices; trends; history; regional comparison; product comparison; verified / manually entered / estimated / reported labels
9. **Notifications** — weather alerts; schedules; irrigation; crop health; recommendations; marketplace activity; read/unread; filters
10. **Administration** — users; farmers; marketplace; content; analytics; reports; system configuration; AI configuration; role-based access

## Ethiopian agricultural context

- Regions + agro-ecology; altitude; local conditions
- Crops: teff, maize, wheat, sorghum, barley, coffee, enset, faba bean, chickpeas, lentils, horse bean, haricot bean, field pea, sesame, potato, onion, tomato, cabbage, banana, mango, khat, coffee, sorghum + more
- Seasons: Belg, Kiremt, Bega; Meher + Belg
- Smallholder-friendly practices; local fertilizer + extension context; ETB; hectares + metric; regional variation
- Guidance points to local extension, regional Bureaus of Agriculture, ATA, EIAR, research centers, or qualified professionals for verification; it does not replace them

## Accounts + access

- **Farmer**, **professional**, **business**, **admin**
- Registration for farmers, agricultural professionals, agricultural businesses
- Admin cannot be self-assigned at registration
- Session auth; RBAC; ownership checks; admin-only routes
- Admin seeding is documented in `seed.md`

## AI + services

- **OpenRouter** preserved + **Google Gemini** supported
- Suggested model: `gemini-3.5-flash-lite` / `google/gemini-3.5-flash-lite`; also configurable to `gemini-3.5-flash`, `google/gemini-3.5-flash`, others
- Keys from server env only; `.env` is gitignored
- **Weather:** real Open-Meteo forecasts; no fabricated conditions
- **Database:** SQLite with relational farm, crop, record, conversation, diagnosis, marketplace, price, notification, content, session, scan, and admin data
- **Languages:** English + Amharic; AI can respond in Amharic; Ethiopic typography

## Run

```bash
npm install
cp .env.example .env
npm run dev          # http://localhost:3001
```

Production:

```bash
npm run build
npm run start
```

## Brand

Recognizable abstract **Agrimind** mark: terraced agricultural fields converging on an intelligence node. No generic leaf + brain + sun + circuit combination. Logo assets are in `public/`, and copies are saved in your Pictures folder.
