# MCAT practice tool — handoff brief

## Goal (updated)

Build the ultimate by-section MCAT practice question-and-answer tool so Rayne can:

1. Cover every topic that could appear on the MCAT.
2. Work through it in the same logical segments the exam uses (sections → foundational concepts → content categories → topics).
3. Practise on questions that represent real MCAT questions and answers in format, skill mix and difficulty.
4. Have the tool learn from her answers and guide her to where she is struggling.

"Represent" means original questions written to the public exam format. It does not mean copies of AAMC questions (see Constraints).

## Who

- Rayne, Calgary. Has a BSc (Royal Roads/UBCO). Goal: University of Calgary MD.
- Full-time MCAT study Feb–May 2027. Test May 7 or 13, 2027 (scores Jun 8/15); retake Jun 25/26 if needed (score Jul 27). U of C petition due ~Jul 31, application Oct 1.

## What matters

- U of C scores ONLY the CARS section (118–132), using her BEST CARS. Target 127+ (Albertans interviewed avg 126.8, offered 127.4).
- Backup school U of A needs 124+ in every section, so content review matters, but CARS comes first.

## Features (priority order)

1. Timed CARS practice: humanities/social-science passages, 5–7 questions each, ~10 min per passage (real section: 90 min, 53 questions, 9 passages). Track accuracy by question type (main idea, inference, application, reasoning beyond text, tone) and time per passage.
2. Review mode: explanations for every answer + an error log she can re-test.
3. Week-by-week study planner Feb 1 → test date, with scheduled full-length practice tests and a taper week.
4. Progress dashboard: CARS accuracy/pace over time, estimated score band, weak question types.
5. Science sections (promoted by the updated goal): passage-based and discrete questions for Bio/Biochem, Chem/Phys and Psych/Soc, covering every topic in `content/outline.json`, with per-topic mastery tracking and adaptive question selection.
6. Later: spaced-repetition flashcards for Bio/Biochem, Chem/Phys, Psych/Soc.
7. Optional: daily streak + "read one long article a day" habit.

## Constraints

- No copying AAMC/Kaplan/Blueprint/Jack Westin content. Use original passages generated with the Anthropic API, or public-domain texts (e.g. Project Gutenberg essays/history/philosophy), with original questions. Cache generated passages.
- Rayne's Drive folder "AAMC Study Materials" holds screen recordings of official AAMC tests and question banks. Nothing from it goes into the app. The planner may link to it, and she logs her official scores manually.
- Progress must sync between her phone and laptop (not localStorage only). Mobile-first.

## Stack (suggested, not yet confirmed by the owner)

- Next.js + React on Vercel, Supabase (Postgres + auth), Anthropic API for passage/question generation and explanations.

## Open decisions

- Hosting choice (default assumed: Vercel + Supabase).
- Monthly API budget in CAD (sets question-pool size and model choice).
- Whether flashcards go in the first version (default assumed: no).

## What exists so far

- `content/outline.json` — the exam's topic taxonomy, written from memory of the AAMC's public content outline. Verify against the current "What's on the MCAT Exam?" document before relying on it for coverage claims.
- `supabase/schema.sql` — draft database schema.
- `src/lib/mastery.mjs` — the per-topic mastery model and adaptive question picker, with tests in `src/lib/mastery.test.mjs`.
