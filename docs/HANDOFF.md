# MCAT practice tool — handoff brief

## Goal

Build the ultimate by-section MCAT practice question-and-answer tool so Rayne can:

1. Cover every topic that could appear on the MCAT.
2. Work through it in the same logical segments the exam uses (sections → foundational concepts → content categories → topics).
3. Practise on questions that represent real MCAT questions and answers in format, skill mix and difficulty.
4. Have the tool learn from her answers and guide her to where she is struggling.

"Represent" means original questions written to the public exam format, not copies of AAMC questions (see Constraints).

## Who

- Rayne, Calgary. Has a BSc (Royal Roads/UBCO). Goal: University of Calgary MD.
- Full-time MCAT study Feb–May 2027. Test May 7 or 13, 2027 (scores Jun 8/15); retake Jun 25/26 if needed (score Jul 27). U of C petition due ~Jul 31, application Oct 1.

## What matters

- U of C scores ONLY the CARS section (118–132), using her BEST CARS. Target 127+ (Albertans interviewed avg 126.8, offered 127.4).
- Backup school U of A needs 124+ in every section, so content review matters, but CARS comes first.

## Features (priority order)

1. Timed CARS practice: humanities/social-science passages, 5–7 questions each, ~10 min per passage (real section: 90 min, 53 questions, 9 passages). Track accuracy by question type and time per passage. **Built.**
2. Review mode: explanations for every answer + an error log she can re-test. **Built.**
3. Week-by-week study planner Feb 1 → test date, with scheduled full-length practice tests and a taper week. **Built.**
4. Progress dashboard: CARS accuracy/pace over time, estimated score band, weak question types. **Built.**
5. Science sections: passage-based and discrete questions for Bio/Biochem, Chem/Phys and Psych/Soc mapped to every topic in `content/outline.json`, with per-topic mastery and adaptive selection. **Built. Every one of the 150 topics has at least one question (251 questions total).**
6. Later: spaced-repetition flashcards for Bio/Biochem, Chem/Phys, Psych/Soc. *Not started.*
7. Optional: daily streak + "read one long article a day" habit. **Built.**
8. Voice interaction (requested by Rayne): **Built.** Run mode (spoken lessons while running, spoken quiz while walking, repeating for a chosen time) and a voice tutor. Usable from her phone's home screen via the claude.ai link.

Rayne also shared a Drive folder of Kaplan review books (Biology, Gen Chem, Orgo, Physics and Math, Behavioral Sciences). The plan names the matching book for each content category; no Kaplan content is in the app.

## Constraints

- No copying AAMC/Kaplan/Blueprint/Jack Westin content. Use original passages (hand-written or generated with the Anthropic API) or public-domain texts with original questions. Cache generated content in the repo.
- Rayne's Drive folder "AAMC Study Materials" holds screen recordings of official AAMC tests and question banks. Nothing from it goes into the app; she logs official scores manually. (The recordings couldn't be read from the build session in any case: they're private 150–800 MB videos.)
- Progress must sync between her phone and laptop (not localStorage only). Mobile-first.

## Decisions taken (owner said to proceed without the open questions)

- Stack: Vite + React, Supabase (Postgres + magic-link auth), Vercel. Sync is an append-only event log.
- Question bank: 251 original questions written in-session (no API spend), covering all 150 topics plus a full 9-passage CARS section. A generator (`scripts/generate.mjs`, Claude Opus 5.5 with blind verification) is ready for growing it further.
- Flashcards: not in the first version.

## Still open

- Monthly API budget in CAD, if the bank should grow past the current 251 questions. The highest-value addition is more CARS passages (about US$0.20 each); 100 more would be roughly US$20–25.
- A second human read of the content, especially the questions flagged as close calls in the commit history, before relying on the CARS score estimate.
- Verify `content/outline.json` against the current AAMC outline document.
- Hosting accounts (Supabase project, Vercel project) need to be created by the owner; steps are in the README.
