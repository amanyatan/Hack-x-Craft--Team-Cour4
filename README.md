<div align="center">

<img src="frontend/public/logo.svg" alt="NuroCare logo" width="84" height="84" />

# NuroCare

**An AI healthcare navigator for patients in Tier 2 and Tier 3 India.**<br/>
Find the right doctor, see the likely cost, and keep track of care, by voice, in your own language, before you walk in.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs) ![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black) ![Node](https://img.shields.io/badge/Node-%E2%89%A5%2020.9-339933?logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express-4-000000?logo=express) ![Postgres](https://img.shields.io/badge/Neon-Postgres-00e599?logo=postgresql&logoColor=white) ![Gemini](https://img.shields.io/badge/Google-Gemini-4285f4?logo=google&logoColor=white) ![Sarvam](https://img.shields.io/badge/Sarvam-Voice%20agents-ff6a00) ![Vercel](https://img.shields.io/badge/Web-Vercel-000000?logo=vercel) ![Render](https://img.shields.io/badge/API-Render-46e3b7?logo=render&logoColor=black)

Hackathon project by **Team Cour4 (HackXCraft)** &middot; Repository: `Hack-x-Craft--Team-Cour4`

</div>

> NuroCare is a navigation aid. It does **not** diagnose, prescribe or give medicine doses, and it never replaces a doctor. Cost figures are indicative, and the hospital prices, statistics and news in this build are **synthetic demo data** until real sources are connected. In an emergency call **108** or **112**.

---

## Contents

1. [The problem](#1-the-problem)
2. [What NuroCare does](#2-what-nurocare-does)
3. [Feature guide](#3-feature-guide)
4. [Voice and phone agents](#4-voice-and-phone-agents)
5. [Architecture](#5-architecture)
6. [Tech stack](#6-tech-stack)
7. [Repository layout](#7-repository-layout)
8. [Data model](#8-data-model)
9. [How the main algorithms work](#9-how-the-main-algorithms-work)
10. [API reference](#10-api-reference)
11. [Run it locally](#11-run-it-locally)
12. [Configuration](#12-configuration)
13. [Scripts and tools](#13-scripts-and-tools)
14. [Deployment](#14-deployment)
15. [Security, privacy and responsible AI](#15-security-privacy-and-responsible-ai)
16. [Business model](#16-business-model)
17. [Testing and quality](#17-testing-and-quality)
18. [Known limitations](#18-known-limitations)
19. [Roadmap](#19-roadmap)
20. [Credits](#20-credits)

---

## 1. The problem

Outside the big cities, choosing care is mostly guesswork.

- **Price is invisible.** A family does not know what a treatment may cost until the bill arrives.
- **Quality is hard to compare.** Hospitals are listed by name and address, not by results, experience or cost.
- **Most tools expect English and typing.** Many patients, and many elderly parents, are more at ease speaking in Hindi, Marathi, Gujarati, Tamil and other languages.
- **Follow-up is missed.** Medicines are forgotten, reports are not understood, and an elderly parent who lives alone may go a day without anyone checking in.

## 2. What NuroCare does

| Need | What NuroCare gives |
| --- | --- |
| "Which doctor should I see, and where?" | A voice assistant that names the specialty and finds real clinics nearby, with a booking button |
| "What will it cost?" | An itemised cost range with a confidence level, the data source and likely extra costs |
| "Which hospital is better for me?" | Hospitals ranked by cost, results, distance and experience, side by side, with the reasons |
| "What does my lab report say?" | A plain-language summary in 10 Indian languages, a comparison with an older report, and a voice walkthrough |
| "Did my father take his medicines? Is he okay?" | Phone calls in his language: medicine reminders, and safety check-ins that call an emergency contact if he does not pick up |
| "Where is my money going?" | An expense calendar with monthly budgets, a lab-test budget and a care-plan tracker |
| "Is this an emergency?" | Emergency word detection, 108 / 112 at once, and the nearest 24x7 facilities |

## 3. Feature guide

Every screen below is a real route in the app.

### Public website

| Route | What it is |
| --- | --- |
| `/` | Landing page with an animated loader, an "iris" scroll reveal, a features-with-panel walkthrough, a voice and reminder-call section, a scroll-expanding video and an FAQ |
| `/why-we-are-better` | Feature map (animated node diagram), feature cards and an honest comparison table (some rows common to others, some partial, some only NuroCare) |
| `/about` | Mission, values, how it works and what NuroCare is not |
| `/pricing` | Plans for families and for clinics and organisations, a monthly or yearly toggle, and a waitlist and pilot request form |
| `/login`, `/signup` | Email and password, or Google Sign-In, with an animated background |

### Patient workspace (after login)

| Route | Feature | Details |
| --- | --- | --- |
| `/dashboard` | Dashboard | Bento layout with animated counters and charts: spend this month, budget left, reminder calls (14 days), appointments, spending trend, medicine reminders, reports |
| `/emergency` | Emergency and safety check-ins | 108 / 112 numbers, nearest 24x7 facilities, and the safety check-in setup (see section 4) |
| `/ask-ai` | AI voice assistant | Talk to Asha (female, nurse mascot) or Kamran (male). Live captions, clinic search with animated results, appointment booking |
| `/find-doctor` | Find a doctor | Demo doctors for any location, filtered by specialty and facility type (government, private, corporate, small clinic) and sorted by nearest, cheapest, earliest slot, top rated or most booked, with analytics and news |
| `/appointments` | Appointments | Upcoming and past, confirm or cancel, reminders |
| `/reports` | Report summary | Three modes: upload and summary, compare with an older report, answer with the voice agent. English and Hindi chips plus 8 more languages |
| `/reports/history` | Past reports | Every saved report with its original file, saved comparisons and saved voice conversations |
| `/expenses` | Medical expenses | Calendar view, categories, monthly budget, CSV export |
| `/tests` | Lab tests and budget | Test-price comparison across labs (demo labs for any location) and a monthly test plan |
| `/reminders` | Medicine reminders | Up to 4 phone calls a day in 10 languages, with call history |
| `/compare` | Hospital comparison | Three steps (treatment, where, what matters most), a top pick with reasons, a top-3 side-by-side table, outcome charts and news |
| `/estimate` | Cost estimator | Four tiles (treatment, kind of place, hospital type, room), a range bar, itemised costs, extras and confidence |
| `/hospitals` | Hospital directory | 120 hospitals across 20 cities with filters and details |
| `/plans` | Care plans | Budget, visits, tests and expenses per plan |
| `/verify` | Verify a quote | Paste what a hospital told you: it flags pressure and hidden-charge wording and compares a quoted price with the estimate |
| `/assistant` | Text assistant | Symptom to specialty guidance with emergency detection |
| `/profile` | Health profile | Age, city, live location, existing conditions and allergies as chips, all behind explicit consent |
| `/admin` | Admin panel | Stats, hospital and treatment management, users, and pricing-page leads (admins only) |

### Highlights

- **Live location.** "Use my location" starts a live position feed, shows the place name, coordinates and accuracy and a map, and fills the city. Nothing is stored unless the user saves it with consent.
- **Everything is saved per user.** Reports (with the original file), comparisons, voice transcripts, expenses, plans and appointments live in the user's account and can be deleted by the user.
- **Mascots.** The voice assistant uses the open-source [`page-mascot`](https://www.npmjs.com/package/page-mascot) component with a nurse (Asha) and a male guide (Kamran); the sprites follow the cursor and react to clicks.
- **Light theme only** in the workspace, with a sidebar of foldable sections that never needs a visible scrollbar.

## 4. Voice and phone agents

NuroCare uses voice in two different ways.

### 4.1 In the browser: the voice assistant (Gemini Live)

```
Microphone ──(PCM 16 kHz, 20 ms frames)──► WebSocket /ws/voice ──► Express ──► Gemini Live API
Speaker   ◄──(PCM 24 kHz, binary frames)──                       ◄── audio + captions + tool calls
```

- Model: `gemini-4-live` (configurable with `GEMINI_LIVE_MODEL`). Voices: Kore (Asha) and Charon (Kamran).
- The assistant listens, replies in the user's language, and calls one tool, `find_nearby_doctors`, which searches real clinics (OpenStreetMap Overpass) and falls back to demo data.
- On an appointment request it first says it is looking (confirm-then-search), the screen shows a "finding clinics" step, then the results animate in one by one, and it offers to look again for something closer, cheaper or better rated.
- The same WebSocket also explains a saved lab report (optionally compared with an older one) in the user's chosen language.
- Live captions are streamed to the screen. Finished calls are saved as text transcripts in the user's account (`voice_sessions`).

### 4.2 On the phone: Sarvam voice agents

Real outbound phone calls are placed through [Sarvam](https://www.sarvam.ai) voice agents, using one caller number.

| Agent family | Languages | What it does |
| --- | --- | --- |
| Medicine reminder agents | 10 (hi, en, gu, pa, ml, mr, bn, ta, te, kn) | Phones the user at up to 4 saved times a day and says it is time for the medicine, then handles "taken", "cannot now" and "not well" |
| Safety check-in agents | hi, en | "Am I speaking with {name}? Are you well? Did you take your medicines?" then thanks and ends the call |
| Emergency contact agents | hi, en | After the user missed every try: "{name}, your {relation}, did not pick up our calls, please check on them" |

**Safety check-in flow**

1. The user chooses every 12 or 24 hours, a first call time, and one emergency contact (name, relation, number), and confirms both consents.
2. A scheduler (every 30 seconds, India time) starts a check-in at each saved time.
3. If nobody really picks up, it tries again **10 minutes later, up to 3 tries**. A pick-up is judged from Sarvam's analytics (a connected call with at least one reply), not from the call being placed.
4. After the third miss the contact agent calls the **emergency contact** (up to 2 tries, 5 minutes apart).
5. A call that could not even be placed (a provider error) never counts as a miss and never triggers a call to the contact.

All agents never diagnose and never name medicines or doses.

## 5. Architecture

```mermaid
flowchart LR
  U[Browser] -->|HTML, JS, images| V[Vercel<br/>Next.js frontend]
  U -->|REST /api| R[Render<br/>Express API]
  U -->|WSS /ws/voice| R
  R --> N[(Neon Postgres)]
  R --> G[Google Gemini<br/>Live, vision, text]
  R --> S[Sarvam<br/>outbound calls + analytics]
  R --> O[OpenStreetMap<br/>Overpass, Nominatim]
  R --> Q[Groq optional]
  S -->|phone call| P[Patient / emergency contact]
```

- The **frontend** is almost entirely client-rendered and pre-built; all 31 routes are static, so Vercel needs no serverless functions.
- The **backend** is one long-running Node process: REST API, WebSocket voice server and two timers (reminders and check-ins). It must stay awake, so it runs on a paid always-on Render instance.
- **Neon** holds all data. On every start the backend creates and updates its own tables (`db.js` plus the files in `backend/sql/`), and seeds demo data when the database is empty.

Full deployment architecture and settings: [DEPLOYMENT.md](DEPLOYMENT.md).

## 6. Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router, Turbopack), React 19, plain CSS (design tokens in `fernly.css`), `lucide-react` icons |
| Motion | GSAP + ScrollTrigger, Lenis smooth scroll, `motion` (Framer Motion), CSS animations, custom "iris scroll" |
| UI components | Custom, ported from 21st.dev patterns (features with panel, scroll media expansion, pricing, animated beams); `page-mascot` |
| Backend | Node.js 20+, Express 4, `ws`, `helmet`, `cors`, `express-rate-limit`, `jsonwebtoken`, `bcryptjs`, `google-auth-library`, `pg` |
| Database | Neon (serverless PostgreSQL), plain SQL migrations |
| AI | Google Gemini (Live voice, vision for reports, text summaries with a model fallback chain), optional Groq for text replies |
| Voice calls | Sarvam voice agents (outbound API and analytics API), created through Sarvam's MCP server |
| Maps and places | OpenStreetMap (Overpass for clinics, Nominatim for place names), OSM embed for maps |
| Hosting | Vercel (web), Render (API), Neon (data) |

## 7. Repository layout

```
.
├── README.md                  this file
├── DEPLOYMENT.md              architecture, settings and steps for Vercel + Render + Neon
├── render.yaml                Render Blueprint for the API
├── package.json, server.js    root entry so the API also builds and starts from the repository root
├── docs/
│   └── PRICING_AND_GTM.md     pricing model, unit economics and how to pitch each client
├── backend/
│   ├── server.js              Express app: REST routes, auth, schedulers start-up
│   ├── db.js                  base schema, then every backend/sql/*.sql, then seed
│   ├── seed.js                demo hospitals, treatments, stats, news (synthetic)
│   ├── lib/
│   │   ├── cost.js            cost estimator and calibration from reported bills
│   │   ├── insights.js        outcome statistics, news, extra cities, oncology data
│   │   ├── places.js          nearby clinics from OpenStreetMap, with a database fallback
│   │   ├── mockDoctors.js     demo doctors for Find a doctor
│   │   ├── assistant.js       symptom to specialty text assistant with emergency detection
│   │   ├── labs.js            lab test price comparison
│   │   ├── reportAI.js        report reading, summaries, comparison (Gemini)
│   │   ├── reportStore.js     report loading and normalising
│   │   ├── voice.js           WebSocket voice server (Gemini Live), transcripts
│   │   ├── voicePrompt.js     system prompt of the assistant (Asha and Kamran)
│   │   ├── voiceReportPrompt.js  prompt for explaining a report by voice
│   │   ├── reminders.js       medicine reminder scheduler and Sarvam calls
│   │   ├── reminderCopy.js    reminder agent text per language
│   │   ├── checkin.js         safety check-in scheduler, retries, contact call
│   │   └── checkinCopy.js     check-in and contact agent prompts
│   ├── sql/                   additive migrations, safe to run more than once
│   └── scripts/
│       ├── publishSarvamAgents.js    create the 10 reminder agents on Sarvam
│       ├── publishCheckinAgents.js   create the check-in and contact agents
│       ├── checkin.selftest.js       state-machine self-test with a fake Sarvam
│       └── seedDemoAccount.js        fill one account with sample data for demos
└── frontend/
    ├── app/                   one folder per route (see section 3), globals and fernly.css
    ├── components/            Shell (workspace frame), AuthForm, LiveLocation, ChipInput, VoiceCall, charts, pickers
    ├── components/landing/    Landing, Iris, ExpandHero, FeaturePanel, Marketing, Why, About and Pricing pages
    ├── lib/api.js             fetch wrapper with token, friendly offline messages and read retries
    ├── public/                logo, landing images and video, mascot sprites
    └── vercel.json            Vercel settings and headers
```

## 8. Data model

PostgreSQL on Neon. Tables are grouped by purpose; every user-owned table deletes with the user (`ON DELETE CASCADE`).

| Group | Tables |
| --- | --- |
| Accounts | `users`, `profiles` (consent-gated health details and saved location) |
| Reference data (synthetic) | `hospitals` (120 across 20 cities and 14 states), `treatments` (50 across 17 specialties), `doctors`, `hospital_stats` (monthly outcome statistics), `hospital_news` (296 items) |
| Costs | `bill_reports` (bills used to calibrate estimates), `monthly_budgets`, `expenses`, `test_plans` |
| Care | `appointments`, `plans`, `plan_items`, `chat_messages` |
| Reports | `reports` (values, summary and the original file), `report_comparisons`, `voice_sessions` (transcripts) |
| Calls | `med_reminders`, `reminder_calls`, `voice_agents` (Sarvam agent ids per language and kind), `checkin_settings`, `checkin_runs`, `checkin_calls` |
| Business | `leads` (waitlist and pilot requests from the pricing page) |

Migrations live in [`backend/sql`](backend/sql) and run at every start:

| File | Adds |
| --- | --- |
| `2026-12-reports-history.sql` | original report files, saved comparisons, voice sessions |
| `2026-12-checkin.sql` | safety check-in settings, runs and calls |
| `2026-12-profile-location.sql` | saved location on the profile |
| `2026-12-leads.sql` | pricing-page requests |

## 9. How the main algorithms work

### Cost estimator

```
estimate = base cost of the treatment
         × city tier factor      (Tier 1 = 1.00, Tier 2 = 0.75, Tier 3 = 0.60)
         × hospital type factor  (government 0.15, private 0.70, corporate 1.10)
         × room factor           (general 0.85, semi-private 1.00, private 1.30, ICU 1.80)
         × calibration           (learned from reported bills)
```

- The **calibration** is the mean log-ratio of reported bills to the formula for the same tier and type, shrunk toward zero when there are few bills (`n / (n + 10)`), so real data corrects the formula without letting a handful of bills swing it.
- The result is a **range** (low, likely, high) split into itemised components, plus likely extra costs, with a **confidence level** (high, medium, low) and the data sources.
- Users can share a bill amount (no personal details) to improve future estimates.

### Hospital comparison and ranking

- Filter by treatment, location (near me with a radius, a city, or anywhere), hospital type and bed availability.
- Each hospital gets a 0 to 100 score from seven weighted factors: **cost, distance, rating, facilities, outcomes, experience (case volume) and recent news**.
- Five presets set the weights (a bit of everything, best results, lowest cost, closest to me, most experienced), and sliders fine-tune them.
- Every result explains itself in plain words (reasons and trade-offs against the top pick), with charts for success rate, complications, cases per year, 30 and 60 day activity, a 6-month trend, cost, beds and news.

### Report reading and comparison

1. A photo or PDF (up to 6 MB) is sent to Gemini only to read the values, units and reference ranges.
2. Each value is classed low, normal or high against its range. A summary is written in the chosen language (headline, what needs attention, what is fine, lifestyle, questions for the doctor). Medicines are only repeated if the report itself lists them.
3. To compare two reports, common tests are matched by name, each is judged improved, worse or stable by its distance from the normal range, and an overall verdict (better, worse, mixed) is given with a narrative.
4. If the AI is unavailable, a rule-based reader still handles pasted text in English.

### Nearby clinics

Overpass queries (with mirror servers and caching) for doctors, clinics and hospitals around the user's location, matched to a specialty, ranked by distance, with the database as a fallback. A listing may be incomplete, and the app says so.

## 10. API reference

Base path `/api`. JSON in and out. Protected routes need `Authorization: Bearer <token>`. The voice server is `wss://<api>/ws/voice?token=…&voice=female|male`.

<details>
<summary><b>Authentication and account</b></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | Email and password (bcrypt), returns a 7 day JWT |
| POST | `/auth/google` | Google Sign-In (ID token) |
| GET | `/auth/me`, `/config` | Current user, public config (Google client id) |
| GET, PUT | `/profile` | Consent-gated health profile and saved location |
| GET | `/geo/reverse` | Coordinates to a place name |
| GET | `/me/export` | All the user's data as JSON |
| DELETE | `/me` | Delete the account and all its data |
| GET | `/health` | Health check |
</details>

<details>
<summary><b>Costs, hospitals and doctors</b></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/treatments`, `/cities`, `/hospitals`, `/hospitals/:id` | Reference data |
| POST | `/estimate` | Cost range, breakdown, extras, confidence |
| POST | `/bills` | Share a bill amount to calibrate estimates |
| POST | `/compare` | Rank hospitals for a treatment with weights |
| POST | `/verify-claim` | Flag risky wording in a quote and compare a quoted price with the estimate |
| GET | `/find-doctors`, `/find-doctors/options` | Demo doctors with filters and analytics |
| GET | `/emergency` | Nearest 24x7 facilities |
| GET | `/tests`, `/test-clinics`, `/test-plan` (PUT to save) | Lab test prices (demo labs) and the monthly test plan |
</details>

<details>
<summary><b>Care tracking</b></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST, PATCH, DELETE | `/appointments`, `/appointments/:id` | Appointments |
| GET, POST, PUT, DELETE | `/expenses`, `/expenses/:id`, PUT `/expenses-budget` | Expenses and monthly budget |
| GET, POST, DELETE | `/plans`, `/plans/:id`, POST `/plans/:id/items`, PATCH or DELETE `/plan-items/:id`, GET `/plan-reminders` | Care plans |
| GET | `/dashboard` | One call for every number and chart on the home screen |
| POST, GET | `/assistant`, `/assistant/history` | Text assistant |
</details>

<details>
<summary><b>Reports, history and voice</b></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/reports/analyze` | Read a photo, PDF or text, save the report and its file |
| GET | `/reports`, `/reports/:id`, `/reports/:id/file` | List, open, original file |
| PUT, DELETE | `/reports/:id` | Change the report date, delete |
| POST | `/reports/:id/narrate` | Write the summary in another language |
| POST | `/reports/compare` | Compare two reports (saved automatically) |
| GET, DELETE | `/report-comparisons`, `/report-comparisons/:id` | Saved comparisons |
| GET, DELETE | `/voice-sessions`, `/voice-sessions/:id` | Saved voice conversations |
| GET | `/report-languages` | The 10 languages |
</details>

<details>
<summary><b>Phone calls</b></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| GET, PUT | `/reminders` | Medicine reminder settings and history |
| POST | `/reminders/test` | Call me now (3 a day) |
| GET, PUT | `/checkin` | Safety check-in settings, recent check-ins |
| POST | `/checkin/test` | Call me now to hear the check-in (3 a day, never calls the contact) |
</details>

<details>
<summary><b>Business and admin</b></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/leads` | Waitlist or pilot request from the pricing page (public, rate limited, honeypot) |
| GET | `/admin/stats`, `/admin/users`, `/admin/hospitals`, `/admin/leads` | Admin views |
| POST, PUT, DELETE | `/admin/hospitals`, `/admin/hospitals/:id` | Manage hospitals |
| PUT | `/admin/treatments/:id` | Edit a treatment |
</details>

## 11. Run it locally

Requirements: **Node.js 20.9 or newer**, a free **Neon** database, and (optional but recommended) a **Gemini** key.

```bash
git clone https://github.com/amanyatan/Hack-x-Craft--Team-Cour4.git
cd Hack-x-Craft--Team-Cour4

# 1. API
cd backend
cp .env.example .env        # fill in DATABASE_URL and JWT_SECRET at least
npm install
npm start                   # http://localhost:5000, creates tables and seeds demo data on first start

# 2. Website (new terminal)
cd frontend
cp .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:5000
npm install
npm run dev                 # http://localhost:3000
```

Without a Gemini key the voice assistant and AI report reading are off, and the rest of the app still works. Without Sarvam keys, phone calls are off.

To fill your own account with sample data (expenses, budgets, appointments, plans, three reports, comparisons, conversations) for a demo:

```bash
cd backend
node scripts/seedDemoAccount.js you@example.com          # refuses if the account already has data
node scripts/seedDemoAccount.js you@example.com --reset  # replaces that account's data
```

## 12. Configuration

**Backend** (`backend/.env`, see `.env.example`)

| Variable | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon connection string (keep `?sslmode=require`) |
| `JWT_SECRET` | yes | Long random string that signs login tokens |
| `FRONTEND_URL` | yes | Allowed website address(es) for CORS, comma separated, no slash at the end |
| `PORT` | no | Defaults to 5000 locally |
| `GOOGLE_CLIENT_ID` | for Google login | OAuth web client id |
| `ADMIN_EMAILS` | no | Emails that become admins |
| `GEMINI_API_KEY`, `GEMINI_LIVE_MODEL` | for voice and reports | Voice assistant and report AI |
| `REPORT_MODEL` | no | Preferred model for reports (a fallback chain follows) |
| `GROQ_API_KEY`, `GROQ_MODEL` | no | Optional text assistant replies |
| `SARVAM_API_KEY`, `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_CONNECTION_ID`, `SARVAM_AGENT_PHONE_NUMBER` | for phone calls | Sarvam workspace and caller number |

**Frontend** (`frontend/.env.local`)

| Variable | Meaning |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | The API address (the voice WebSocket address is derived from it) |
| `NEXT_PUBLIC_SITE_URL` | The public website address, for link previews |

Secrets stay in `.env` files, which are git-ignored. Only variable **names** are in the repository.

## 13. Scripts and tools

| Command | What it does |
| --- | --- |
| `npm start` (backend) | Start the API and both schedulers |
| `npm run dev` / `build` / `start` (frontend) | Next.js development, production build, production server |
| `node backend/scripts/publishSarvamAgents.js [langs]` | Create the medicine reminder agents (needs a one-time Sarvam sign-in in the browser; the token is cached in a git-ignored file) |
| `node backend/scripts/publishCheckinAgents.js [langs]` | Create the safety check-in and contact agents |
| `node backend/scripts/checkin.selftest.js` | Test the check-in state machine against a fake Sarvam (no real calls); creates and removes a throw-away user |
| `node backend/scripts/seedDemoAccount.js <email> [--reset]` | Fill one account with demo data |

## 14. Deployment

Website on **Vercel** (root directory `frontend`), API on **Render** (`render.yaml`), data on **Neon**.

- The Vercel build runs `next build`; all 31 routes are static.
- The Render service runs `node server.js`, checks `/api/health`, and must be an **always-on** instance because the call schedulers live inside the process. A free instance sleeps and then places no calls.
- Set `NEXT_PUBLIC_API_URL` on Vercel and `FRONTEND_URL` on Render to each other's address, and add the Vercel address to the Google OAuth client's authorised JavaScript origins.

Everything, including a post-deploy checklist and rollback, is in [DEPLOYMENT.md](DEPLOYMENT.md).

## 15. Security, privacy and responsible AI

**Responsible AI**

- Never diagnoses. Says which kind of doctor to see and flags emergencies.
- Never prescribes or gives doses. Medicines are only repeated if a report lists them.
- Emergency words (for example chest pain, trouble breathing, stroke signs) interrupt the normal flow and show 108 / 112 at once.
- Every estimate is an indicative range with its source and confidence; every report summary carries a disclaimer.
- Emergency help is free and never behind a paywall; hospital rankings are never for sale.

**Privacy**

- Health profile details, the saved location, calls and the emergency contact all need explicit consent, which can be withdrawn. Unticking the profile consent and saving erases the details.
- A person can delete their own reports, comparisons and conversations. Account deletion removes everything (`ON DELETE CASCADE`).
- Voice audio is streamed to Google Gemini for processing and is not stored. Captions are saved as text in the user's own account only.
- The safety check-in contact is only called if the user confirmed that the contact knows and agrees. A call that could not be placed never alarms the contact.
- No ads and no selling of data.

**Application security**

- Passwords hashed with bcrypt, 7 day signed tokens, role checks for admin routes.
- `helmet` headers, CORS allow-list from `FRONTEND_URL`, rate limits (general, stricter for login, registration and the public pricing form with a honeypot field).
- Parameterised SQL everywhere; uploads checked for type and size; report files are only served to their owner.
- Security headers and a `Permissions-Policy` (microphone and location for the site itself only) on the website.

## 16. Business model

Free to start; paid plans for voice help and phone calls; pilots for organisations. Full proposal with unit economics, pitches for each client type and a 90 day plan: [docs/PRICING_AND_GTM.md](docs/PRICING_AND_GTM.md).

| Segment | Offer |
| --- | --- |
| Families | Free, Plus (₹199 a month) and Family Care (₹449 a month): the adult child pays for daily check-in calls to a parent |
| Clinics and hospitals | Clinic Connect (₹2,999 a month per location), Hospital Pro (₹14,999 a month): follow-up and reminder calls, verified profile |
| Employers, insurers, programmes | From ₹149 per member a year, with a pilot |

Billing is not switched on yet: every feature is free during the pilot, and the pricing page says so.

## 17. Testing and quality

- `backend/scripts/checkin.selftest.js` covers the safety check-in state machine: answered on the first call, three misses then a contact call, provider errors never alarm the contact, and no contact set.
- The frontend production build (`next build`) passes for all routes.
- Pages were checked in the browser on desktop and phone widths, and the live deployment was checked for CORS, sign-in and Google button rendering.
- There is no automated unit or end-to-end test suite yet. See the roadmap.

## 18. Known limitations

- **Synthetic data.** Hospital prices, outcome statistics and news are demo data, and demo doctors are fictional. Nearby clinics from OpenStreetMap may be incomplete or out of date.
- **No billing.** Plans and quotas are not enforced in code yet; the pricing page is a proposal.
- **Phone calls are real calls.** Only enable reminders and check-ins for numbers whose owners agreed. A call is judged picked up from Sarvam analytics, which can lag by a minute or two.
- **AI can be wrong.** Report values are read by a model and should be checked against the paper report; the summary is not a diagnosis.
- **Free hosting sleeps.** A free Render instance sleeps when idle, so the first request can take up to a minute and scheduled calls would be missed.
- **Languages.** The assistant and reports cover 10 Indian languages; the check-in and contact agents are published for Hindi and English so far.

## 19. Roadmap

1. Real data: hospital price lists, accreditation, outcomes and news from trusted sources.
2. Billing (Razorpay or Cashfree), per-plan quotas and usage caps for voice minutes and calls.
3. Clinic portal: verified profiles, an appointment inbox, follow-up call dashboards and patient lists.
4. More check-in and contact languages, WhatsApp reminders, and family profiles under one account.
5. Automated tests (unit, API and end-to-end) and CI.
6. Offline-friendly lite mode for low bandwidth, and a mobile app wrapper.

## 20. Credits

- Voice and AI: Google Gemini. Phone agents: Sarvam. Maps and places: OpenStreetMap contributors.
- UI patterns ported from [21st.dev](https://21st.dev) components (features with panel, scroll media expansion hero, pricing, animated beams, floating gradient) and re-built in plain CSS.
- Mascots: [`page-mascot`](https://github.com/nilbuild/page-mascot) (MIT) by Kamran Ahmed.
- Stock video clip: Mixkit free licence.
- Built by Team Cour4 for HackXCraft.
