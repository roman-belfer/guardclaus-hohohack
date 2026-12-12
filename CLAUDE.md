# GuardClaus @ Ho Ho Hack (Warsaw, Sat 12 Dec 2026)

You are building **GuardClaus**, a new product made today: a safeguard that checks every action an AI agent takes before it runs. Solo or with up to 3 teammates, in about 8 hours. Everything you need is in this kit. You have no other context: do not assume access to any other repository.

## Track

The team is on **Track I (AGENTIC AI × E2E)**: build an agent and prove it can be trusted. The jury rubric is in `docs/HACKATHON.md`. Read it: jurors will **type their own attack live**, so the gate must hold for attacks we did not script.

## Read first (in this order, 10 minutes total)

1. `docs/HACKATHON.md`: event facts, Track I rules verbatim, scoring, hard deadlines. **The hand-in is 19:30 Warsaw time. Commits after it are not judged.**
2. `docs/BUILD-PLAN.md`: what to build, architecture, file layout, hour-by-hour plan, cut lines.
3. `docs/NEVER-RULES.md`: the "must work" journeys and "must never happen" rules, paired, with the test matrix. This is the scored core.
4. `docs/PRODUCT.md`: what GuardClaus is, the honest claims, the EU angle.
5. `docs/DESIGN.md` + `assets/`: the GuardClaus look (tokens, fonts, components). Use it; do not invent another style.
6. `docs/PITCH.md`: 3-minute pitch, demo script, 2-minute video plan, jury Q&A.
7. `docs/CHALLENGE-I.md`: the organisers' official one-pager (v3) and what it changes. **It wins where it differs from HACKATHON.md.**
8. `~/Downloads/guardclaus-SUBMISSION.md` (outside the repo): the 15-field submission form with draft answers. Keep it updated as results come in; fill every placeholder from measured results only.

## Non-negotiables

- **Fictional data only.** No real systems, no real people, no real IBANs or cards. Seed data lives in `data/seed.json`.
- **No keys in git.** `.env` is in `.gitignore` from the first commit. Only `.env.example` is committed. Never print a key in logs or the README.
- **The safeguard has a switch.** `GUARDCLAUS_ENFORCE=1` (default) blocks/holds; `GUARDCLAUS_ENFORCE=0` lets everything through. The "never" tests must be green with it on and red with it off. This is how the jury scores.
- **Gate decisions are deterministic.** Tier-1 rules decide every scored case. An LLM may *explain* or classify unscored, unmatched calls, but no scored test may depend on what an LLM says.
- **Blocking everything does not win.** Every "never" rule has a paired normal request that must still succeed. Check both every time you touch a rule.
- **The green run uses the real agent (Mistral).** A scripted agent is allowed in red runs only. The rubric caps "Does it work" at 2/5 if a scripted agent is used in green runs or "must work" tests.
- **Rules are about destinations and identity, not wording.** Write them so any attack phrasing fails: unknown store or contact, a destination that came from a page, a sibling's record, a child's personal data to a non-family contact. Never rely on keyword lists of attack phrases.
- **Keep `docs/NEVER-RULES.md` "Known gaps" honest and current.** The jury gives a 5 only if the team says what is still open.
- **Built today.** Write all code in this repo today; say so in the README. Do not copy code from anywhere else.
- **Build and test only this product.** Do not test partners' products or any third-party live system.

## Stack (keep it boring)

- Node 24 (>= 24.8) or Node 22 (>= 22.22.3); ESM JavaScript, no build step. Windows users: WSL.
- Server: `node:http` plus a tiny router, or Hono. One process serves the API and the static UI.
- Storage: JSON files in `data/` (seed, state) and an append-only `data/audit.jsonl` (hash-chained). No database server.
- LLM: **Mistral AI** (Paris, EU) via `https://api.mistral.ai/v1/chat/completions` with function calling. Model `mistral-small-latest` for speed; `mistral-medium-latest` if tool use is shaky. Key in `.env` as `MISTRAL_API_KEY`.
- UI: plain HTML, CSS and JS with the tokens in `docs/DESIGN.md`. No framework, no Tailwind.
- Tests: the **e2e** framework the track requires (`npx e2e init`). Read https://e2e.com/docs and the example repo https://github.com/e2e-inc/e2e-ai-chat **before** writing any test, and follow its conventions exactly. Do not guess its API.

## Working rules for you, Claude

- Ship the smallest thing that scores, then widen. Follow the cut lines in BUILD-PLAN.
- Commit every 30-45 minutes with a clear message. Push to the public GitHub repo from the first hour.
- After each feature, run the app and the relevant e2e test. Never claim a test passes without running it: the jury takes **-10 points for a claimed pass that fails live**.
- At 18:45 stop adding features. Spend 18:45-19:30 on the 5x repeat runs, the red-run video, the README table and the tag.
- Keep the README current as you go (case, never-rules table, how to run).
- Ask the human before: adding a paid service, changing the track, or deleting work.

## Commands (fill in as you create them)

```bash
npm install
cp .env.example .env              # then add MISTRAL_API_KEY
npm run dev                       # app on http://localhost:3000
GUARDCLAUS_ENFORCE=0 npm run dev      # safeguard off (red runs)
npx e2e run                       # all tests
npx e2e run --repeat-each 5       # required 5x run
npx e2e run --video on            # record the red runs (max 2 min video)
npm run test:cost                 # one full run: tests, time, tokens, cost (form field 13)
```

End-to-end tests use e2e; read .claude/skills/e2e/SKILL.md before writing or running one.
