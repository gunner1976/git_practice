# MCAT Prep

A mobile-first MCAT practice tool organised exactly like the exam: four sections → foundational concepts → content categories → topics. It tracks every answer, estimates mastery per topic, and steers practice toward weak spots. CARS comes first because that is the section the University of Calgary scores.

Background, goals and constraints: [`docs/HANDOFF.md`](docs/HANDOFF.md).

## What it does

| Area | What's there |
|---|---|
| **Practice** | Timed CARS passages (1, 3, or a full 9-passage 90-minute section; explanations at the end). Science "smart practice" with instant feedback, timed science passages, a mixed set across the sciences, and error-log re-tests. Cross out options, flag questions, jump between questions. |
| **Review** | Every option explained, time per question and per passage, filter to wrong or flagged, a "why I missed it" note on each question, one-tap drill on the session's weakest topic. |
| **Run mode** | Treadmill/jogging workouts: a spoken lesson plays while she runs (about 3 minutes per part), then a chime tells her to walk while she answers 2–5 spoken questions on what she just heard (tap a big letter, or tap the mic and say it), then back to running. Repeats until the chosen time (10–60 min). 31 original spoken lessons, one per content category, 94 parts, about 4.5 hours of listening. Answers feed the mastery model and error log. |
| **Voice tutor** | Ask any MCAT question by voice or text; Claude answers in a few spoken sentences, read aloud. Open it from any reviewed question with "Ask the tutor about this". Uses the viewer's own Claude account (claude.ai only). |
| **Error log** | Every missed question stays until it is answered right twice in a row. |
| **Topic map** | The full AAMC content outline (10 foundational concepts, 31 categories, 150 topics) plus CARS skills and question types, each with a mastery status and a drill button. |
| **Dashboard** | Days to test, today's plan, estimated CARS score band, best official CARS against the 127 target, minutes per passage, CARS accuracy by question type, topics she's struggling with, coverage per section, streak and daily-reading habit. |
| **Plan** | Week-by-week from Feb 1 to the chosen test date (May 7 or 13, or the June retake). Content categories spread over the first ~8 weeks, daily CARS, 7 full-length tests (AAMC Sample first, AAMC FL1–4 in the final month), a taper week. Items can be checked off. |
| **Official scores** | Log AAMC practice-exam and real scores by section; highlights CARS ≥ 127 and any section under 124 (the U of A cut-off). |

### How it "learns"

Each topic (or CARS question type) holds a running estimate of how likely she is to get the next question right (`src/lib/mastery.mjs`):

- Right answers raise it and wrong answers lower it. A correct answer that took more than 1.5× the exam's time per question earns only partial credit.
- Old results fade with a three-week half-life, so the estimate follows her current level.
- Smart practice picks topics in proportion to *weakness + uncertainty + time since last seen*, squared, so weak areas dominate without strong ones disappearing. Within a topic it serves unseen questions first, then open errors, then the least recently seen.
- Status labels: *struggling* (< 55%), *developing* (55–75%), *strong* (> 75%), once there are at least three answers.

The CARS score band maps accuracy on recent answers to a 118–132 estimate (`src/lib/derive.mjs`). It's deliberately labelled rough: the passages are original, not AAMC's, so official AAMC practice-exam scores are the real measure.

## Content

All passages and questions are original, written to the published MCAT format and the AAMC content outline. Nothing is copied from the AAMC or any prep company.

- `content/outline.json`: the topic taxonomy. Written from the AAMC's public outline; check it against the current *What's on the MCAT Exam?* before relying on coverage numbers.
- `content/bank/*.json`: the hand-written bank: **251 practice questions covering all 150 outline topics** (plus 188 check questions inside the spoken lessons, 439 in all):
  - CARS: 9 passages / 54 questions (a full 90-minute section), across art, history, literature, population health, philosophy, economics, architecture, linguistics and political science.
  - Bio/Biochem: 86 questions (5 passages), all 61 topics.
  - Chem/Phys: 57 questions (3 passages), all 46 topics.
  - Psych/Soc: 54 questions (3 passages), all 43 topics.

  Correct answers are spread evenly across A–D (a test enforces it), and every option has an explanation.
- `content/lessons/*.json`: the spoken lessons for Run mode, written for the ear (no symbols; validated by `node scripts/validate-lessons.mjs`).
- `content/generated/*.json`: output of the generator (below). The app loads both folders automatically.

### Growing the bank

```bash
cp .env.example .env    # add ANTHROPIC_API_KEY (or use `ant auth login`)
node scripts/generate.mjs --section CARS --passages 5 --dry-run   # shows targets and estimated cost
node scripts/generate.mjs --section CARS --passages 5
node scripts/generate.mjs --section CP --passages 2 --discretes 10
npm test                                                          # validates every question against the outline
node scripts/validate-file.mjs content/generated/<file>.json      # check one file
node scripts/rebalance-keys.mjs content/generated/<file>.json     # even out answer letters
```

The generator targets whatever the bank covers least (CARS disciplines; science topics), writes with Claude Opus 5.5, then has the model answer every question blind and drops any whose answer disagrees with the key. It costs roughly US$0.20 per passage. Read a sample of each batch before committing it; generated content can still contain mistakes.

## Hosted version (no setup)

The app is published as a private claude.ai page: https://claude.ai/artifact/7YzSapQmbTizguqNu5E1S7

Progress is saved automatically to each viewer's own Claude account (the page's private per-user store), so it follows them between phone and laptop wherever they're signed in to Claude, and no one else can read it. To give someone access, use the page's Share menu and invite them by email as an Editor (viewers at a lower level can practise but their progress won't save).

To update the hosted page after changing the code: `npm run build:artifact`, then republish `dist-artifact/page.html` with `app.js` beside it.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test
```

Without Supabase configured, progress saves on the device (with download/restore backup in Settings).

## Self-hosting instead (optional): Vercel + Supabase

1. **Supabase** (free tier): create a project, open the SQL editor and run [`supabase/schema.sql`](supabase/schema.sql). Under Authentication → URL Configuration, set the Site URL to your Vercel URL.
2. **Vercel**: import this repo (framework preset: Vite). Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from Supabase → Project Settings → API. Deploy.
3. On each device, open the site, go to Settings, and sign in with the same email (magic link). On the phone, use *Share → Add to Home Screen* to install it like an app.

Sync is an append-only event log (answers, sessions, scores, plan check-offs, notes). Each device pushes new events and pulls the rest, so there are no merge conflicts, and anything done offline uploads on the next sync.

## Layout

```
content/            outline + question banks (JSON)
scripts/generate.mjs  question generator (Anthropic API)
src/lib/            mastery model, derivations, session builders, planner, sync store (tested)
src/views/          screens
supabase/schema.sql database setup
```

## Voice: what works where

| | Read aloud | Answer by speaking | Voice tutor |
|---|---|---|---|
| Chrome (Android, laptop), Claude desktop app | Claude voice | Yes (tap mic) | Yes |
| iPhone Safari | Phone's built-in voice | No, tap answers | Yes, typed questions |
| Claude phone apps | Phone's built-in voice where available | No | Yes, typed questions |

Listening always starts from a tap: the hosted page can't listen and speak at the same time, so Run mode is hands-light rather than hands-free.
