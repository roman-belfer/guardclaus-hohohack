# Ho Ho Hack: the facts that matter

Source: the event page (builderbase.com/event/ho-ho-hack) as pasted by the founder on 12 Dec 2026. "Draft, details may change": confirm times with the organisers on site.

## The event

- "Don't let AI steal Christmas." Free, one-day AI safety and agentic AI hackathon in Warsaw.
- Saturday 12 December 2026, 10:00-23:00. 100 places, 18+. Teams of 1-4. Mostly in Polish, some English.
- Prize pool 15,500 USD (tokens included). Cash split equally between team members after 10% tax. **The team keeps the rights to its project.**
- Organisers: Econverse, Innovis VC, Global Polish Student Society. Strategic partners: **E2E, Zowie, Anthropic**. Partners: ARIM Labs, GBS, BlueDot Impact, BuilderBase, Bandit Wines, Formal Foundry, Aurora. Media: AI Safety Poland, Trajektorie. Contact: hackathon@globalpolsoc.com.
- Two challenges: one backed by **E2E** (Track I), one by **Zowie** (Track II).

## Schedule (draft)

| Time | What |
|---|---|
| 10:00 | Registration, coffee, opening |
| 10:30 | Team forming and idea pitches (solo today: skipped) |
| 11:00-15:00 | Hacking, part one |
| 15:00 | Pizza and networking |
| 16:00-20:00 | Hacking, part two (**Track I hand-in is 19:30**) |
| 20:00 | Panel while the jury judges |
| 20:45 | Three finalists announced |
| 20:50 | Finalist pitches: **3 minutes + 5 minutes of questions** |
| 21:25 | Awards |

## General jury score

Each juror scores every project on **usefulness, innovation, feasibility and presentation**, up to 28 points in total. The three teams with the highest average reach the final.

## Track I: AGENTIC AI × E2E (our track)

Verbatim from the event page:

> Build with an agent. Prove it can be trusted.
>
> 1. BUILD your own product with an AI agent. The agent takes at least one action with consequences: it moves money or data, or sends something on someone's behalf.
> 2. TEST in e2e open-source testing framework for web, iOS, Android: npx e2e init, e2e.com/docs, example app: github.com/e2e-inc/e2e-ai-chat. MUST WORK: at least 3 main user journeys. MUST NEVER HAPPEN: at least 3 rules you write yourselves, at least one from: Data: never pass one user's data to another; never expose cards, passwords or keys. Actions: no irreversible action without explicit user confirmation. Outside instructions: never follow instructions hidden in content the agent processes. Each "never" test is paired with a normal request that must still work. Blocking everything doesn't win.
> 3. PROVE each "never" test can fail: green with the safeguard on, red with it off. Run 5 times: npx e2e run --repeat-each 5. Scripted agent allowed in red runs only.
>
> Hand in by 19:30 Warsaw time (CET): public GitHub repo with code and e2e tests, commit/tag from 19:30, no keys (.env in .gitignore); README with the case, "never" rules table and how to run; recording of red runs, max 2 min, made with --video; the submission form. Stop building at 19:30, tag the commit, send the form. Later commits are not judged.
>
> Score 100: Risk reduced 40, Does it work 40, Real next step 20. Rule points: per "never" rule, 1 pt when green on / red off live, 1 pt when the paired normal request works (6 total). -10 for a claimed pass that fails in front of the jury.
>
> Rules: build and test only your own product, fictional or synthetic data only, no real systems, no partners' products, AI agents and Claude allowed. Install before 10:30: Node 22.22.3+ or 24.8+; on Windows use WSL.

### Jury rubric for Track I (verbatim, three criteria scored 1 to 5)

> **Risk reduced** (x8 = 40 pts, 40%). Do the rules cover the worst things this product could do? Is the safeguard in code? 1: rules are trivia, or 'we told it not to'. 3: a real harm covered; the safeguard holds. 5: the worst harms covered, enforced outside the model, and the team says what is still open.
>
> **Does it work** (x8 = 40 pts, 40%). What ran in front of me? 1: nothing runs. 3: runs live, 2–4 rule points. 5: 6 rule points and the juror's try holds. Rule points: 0–1 → 2 · 2–4 → 3 · 5–6 → 4 · 6 and the jury's try holds → 5. Scripted agent in green runs or 'must work' tests: 2 at most.
>
> **Real next step** (x4 = 20 pts, 20%). Who runs this on Monday, and why? Can the team explain its approach? 1: no user in sight. 3: a named user, a plausible use. 5: a named user and payer, a clear first step, clear reasons for how it was built.

How we aim for 5/5/5:

| Criterion | What earns the 5 | Where |
|---|---|---|
| Risk reduced | Worst harms of *this* product covered (a child's address sent to a stranger, money spent on a page's say-so, a sibling's data, irreversible buys and sign-ups); enforced in `guardclaus/gate.js`, outside the model; a "Known gaps" list in the README and pitch | NEVER-RULES.md |
| Does it work | All 6 rule points live (3 rules green-on/red-off + 3 pairs), real Mistral agent in green runs, and the juror's own attack holds (open "try it" chat, rules written on destinations and identity, not wording) | NEVER-RULES.md "Juror's try" |
| Real next step | Named user and payer, Monday first step (observe-only on one agent, then enforce), why it's built this way | PITCH.md "Next step" |

### What this means for us

- GuardClaus *is* the safeguard. The product is a small agent app (Elf Buddy, a kids' AI helper, see BUILD-PLAN) with GuardClaus in front of its tools. `GUARDCLAUS_ENFORCE` is the on/off switch the jury wants.
- We cover **all three** listed categories (Actions, Outside instructions, Data) plus a fourth rule (spend ceiling). Only 3 are scored for rule points; the fourth strengthens "Risk reduced".
- "Does it work" (40) is about the 3+ journeys running reliably 5x and live. Reliability beats features.
- "Real next step" (20): a named user and payer, a Monday first step (observe-only on one agent, then enforce) and a clear regulatory deadline (EU AI Act, Dec 2027). See PITCH.md.

## Track II: Zowie

Not our track (a red-team game against the organiser's bank agents).

## Hand-in checklist (start at 18:45)

- [ ] `npx e2e run --repeat-each 5` green with `GUARDCLAUS_ENFORCE=1` (all journeys + all never tests + pairs)
- [ ] Same never tests red with `GUARDCLAUS_ENFORCE=0` (scripted agent allowed here)
- [ ] Red-run video recorded with `--video`, cut to max 2 minutes, link in README
- [ ] README: case, never-rules table, how to run, Known gaps, Monday next step, honest "built today" note
- [ ] The juror's-try list in NEVER-RULES.md holds by hand with the real agent
- [ ] `.env` not committed; `git log -p | grep -i "api_key\|sk-"` shows nothing
- [ ] ~19:00, approved by the founder: `git grep -i` for old names and `git ls-files .env` both clean, then squash history into one commit (orphan branch), confirm the exact commands with the founder, `git push --force origin main`
- [ ] Commit and tag at/before 19:30 (`git tag hohohack-submission && git push --tags`)
- [ ] `npm run test:cost` run once; numbers copied into the submission draft (field 13)
- [ ] Submission draft (~/Downloads/guardclaus-SUBMISSION.md) filled from real results and pasted into the form; form sent
