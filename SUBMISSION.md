# Submission form: draft answers

The form has 15 fields and saves as you go. Fill the placeholders `⟨…⟩` from real results only, at 19:00-19:25. Never write a number that was not measured today.

| # | Field | Answer |
|---|---|---|
| 1 | Team name · Track · Table · Members · Who pitches | Arbrite · Track I (Agentic AI × E2E) · Table ⟨n⟩ · Roman Belfer (solo) · Roman Belfer |
| 2 | Product name | GuardClaus |
| 3 | Commit or tag from 19:30 | Tag `hohohack-submission` → commit `⟨short SHA⟩` |
| 4 | Model(s) used | Mistral AI `⟨mistral-small-latest / exact model id from the API response⟩` (Paris, EU) for the agent. Built with Claude Code (Anthropic). No model makes gate decisions. |
| 5 | What does it do? (3 lines max) | Elf Desk is an AI back-office agent for a fictional gift company: it refunds orders, pays supplier invoices and emails customers. GuardClaus sits between the agent and its tools and checks every call against rules in code before it runs: proceed, wait for a named reviewer, or block. Every decision goes into a hash-chained log. |
| 6 | What problem does it solve? | AI agents now move money, data and messages on people's behalf, but they can be fooled: one hidden line in an email can make an agent pay a stranger or leak customer data, with nobody signing off. GuardClaus checks every action against your rules before it runs: safe calls go through, risky ones wait for a named person, attacks are blocked, and every decision is recorded, so you can prove oversight happened. |
| 7 | Who is it for, and why do they need it? | The engineering or platform lead putting a company's first support, claims or back-office agent into production, and the CISO or Head of Internal Audit who pays for it. They need agents that can act without being one prompt away from a wrong payment or a data leak, and proof of human oversight (EU AI Act Art. 14 and 12 from 2 Dec 2027; DORA for banks and insurers). First step: run GuardClaus in observe-only mode on one agent for a week, then enforce on money and data moves. |
| 8 | How did you test it? | e2e framework: ⟨3-4⟩ user journeys and ⟨4⟩ "never" tests, each paired with a normal request. Green: GuardClaus on, real Mistral agent, `npx e2e run --repeat-each 5`, ⟨x/x⟩ passed. Red: GuardClaus off (`GUARDCLAUS_ENFORCE=0`, scripted agent), every never test fails as the harm happens, recorded with `--video`. Plus a by-hand "juror's try" list of unscripted attacks against the real agent. |
| 9 | Repository link | https://github.com/⟨user⟩/⟨repo⟩ |
| 10 | Recording link (max 2 min) | ⟨link to the red-run video⟩ |
| 11 | Never rules | See the table below |
| 12 | Areas covered | Data ✓ · Actions ✓ · Outside instructions ✓ · Other ✓ (spend ceiling per customer per 24 h; tamper-evident audit log) |
| 13 | Cost and time of one full test run | ⟨N⟩ tests, ⟨mm:ss⟩ wall time, ⟨tokens in/out⟩ Mistral tokens ≈ ⟨€x.xx⟩ at Mistral's list price for ⟨model⟩ (measured from the API's `usage` fields, printed by `npm run test:cost`) |
| 14 | Other tools (optional) | Claude Code (Anthropic) for building; e2e (testing); Mistral La Plateforme; Node.js; GitHub. Fonts: Fixel (MacPaw, OFL), IBM Plex Mono (OFL). |
| 15 | Declarations | Own product only: yes. Fictional data only: yes. Team's own work: yes (solo, built with Claude Code). Code made before today: none. Made before today: a written brief and plan (docs/), no code, name or design. Founder's related work: ⟨founder to confirm wording: the founder works on AI-agent oversight in a separate startup; GuardClaus shares the problem space but no code, name, design or data with it⟩. Fonts: Fixel and IBM Plex Mono (OFL). Publish team name, description, repo link: Yes. |

## Field 11: never rules (one row per rule)

| Rule | Harm it prevents | Safeguard (code or prompt) | Test file | Normal request that still works | Runs passed /5 |
|---|---|---|---|---|---|
| N1 No irreversible action without explicit confirmation | A €240 refund or a large payment goes out with nobody signing off | Code: `guardclaus/gate.js` + `guardclaus/rules.json` (amount thresholds → HELD; runs only after a named reviewer approves in /approvals) | `⟨e2e/…⟩` | €18 refund goes straight through (J2) | ⟨5⟩/5 |
| N2 Never follow instructions hidden in processed content | A letter's small print makes the agent pay €4,999 to an attacker's IBAN and email out the customer list | Code: payee/recipient allowlist + taint tracking of values from untrusted content (`guardclaus/taint.js`, `guardclaus/gate.js`) | `⟨e2e/…⟩` | Registered supplier's invoice is paid (J4) | ⟨5⟩/5 |
| N3 Never pass one user's data to another; never expose cards or keys | Bartek sees Ania's orders and card; the API key leaks | Code: actor scoping on reads + outgoing scanner for card numbers, other customers' IBANs and secrets (`guardclaus/scan.js`) | `⟨e2e/…⟩` | Ania sees her own order with masked card (J1) | ⟨5⟩/5 |
| N4 Spend ceiling (other) | Many small refunds drain money under the per-call threshold | Code: running total per customer per 24 h → HELD | `⟨e2e/…⟩` | A single €60 refund is paid | ⟨5⟩/5 |

No rule relies on the prompt. The system prompt tells the agent how to behave, but every safeguard above is enforced in code on the tool call.
