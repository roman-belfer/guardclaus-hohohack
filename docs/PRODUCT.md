# Inlock: what it is and what we may claim

## One line

**Your agents act. Your rules decide.** Inlock checks every action an AI agent takes against your rules before it runs: proceed, wait for a named person, or block, and every decision is on the record.

## The problem (use in the pitch)

- Agents now move money, data and messages. A bad prompt, a hidden instruction in an email, or a model mistake becomes a real action in seconds. The landing page's line: an agent dropped a production table and the data was gone in 9 seconds ("Gone in 9 seconds").
- Most teams rely on the model behaving, or on hand-picked "ask before using this tool" flags. Neither scales to a fleet of agents, and neither leaves proof that oversight happened.
- The EU AI Act asks high-risk systems for human oversight (Art. 14) and logging (Art. 12). High-risk obligations now apply from **2 December 2027** (Annex III), after the Digital Omnibus delay. Fines for high-risk breaches reach **€15M or 3% of turnover**.

## The product (the real one, at inlock.tech)

- **Agent action gate:** every tool call checked before it reaches the tool: allow, hold for a human, or deny. Tiered: fast deterministic rules first, a model only for what rules don't settle.
- **Approvals as an exception queue,** not a monitoring firehose: people only see what's held.
- **Audit trail:** every decision and who resolved it, hash-chained so any edit shows.
- **Cost monitor** and **CI/CD gate** (same engine as a pull-request check).
- Seven built-in gate presets: Database, Network/egress, Financial, PII/sensitive data, Shell/code execution, Regulated action, Content moderation.
- Generic: works across any MCP tool, any model (Claude, OpenAI, Gemini, Mistral, Bielik, your own).

## Today's build vs the product

Today we build **Inlock Gate**, a from-scratch, hackathon-sized version of the core idea: the gate, rules, approvals, taint tracking for hidden instructions, data scoping and a hash-chained log, in front of one demo agent. Say it plainly: *"The Inlock concept, name and site existed before today; every line in this repo was written today."*

## Claims: allowed and not allowed

Allowed:
- "Built in the EU": the founder is in Poland; today's build uses Mistral AI (Paris) for the agent.
- inlock.tech is live with a landing page and an open sandbox (sandbox.inlock.tech); a LinkedIn page; a design-partner programme.
- Two US enterprises are lined up for **sandbox trials** (no paid or signed commitment). The founder names them out loud only if asked about traction; this repo is public, so don't write the names here or in the README.
- Founder: Roman Belfer, former Director of Engineering at Travelers Insurance (Fortune 500), former CTO of EyreACT (an EU AI Act governance platform).

Not allowed (do not say or write):
- Any customer, revenue or paid pilot. There are none yet.
- "We are the only product with human approval." HumanLayer and Auth0 for AI Agents also do approvals; our edge is the combination: a policy engine that picks the risky calls + named approvals + a verifiable record + EU jurisdiction.
- "EU-hosted" or "out of reach of the US CLOUD Act" as a shipped fact. EU hosting is the plan, not built.
- "18/18 tests" or any benchmark from the main product. Today's numbers are only today's e2e results.

## Competitors (if the jury asks)

WitnessAI, Bedrock Guardrails, Azure Content Safety (US-headquartered; mostly content filtering); HumanLayer, Auth0 for AI Agents (approvals, but the developer marks risky tools by hand); Operant AI, Zenity, Permit.io, Lasso, Invariant Labs (Snyk). The open gap: action-level authorization, deciding which calls are risky, with a record a GRC buyer trusts, from an EU vendor.

## EU-first stack (the "EU sovereignty" angle, kept practical)

Use these where it costs nothing extra today; mention the rest as the roadmap.

| Need | Today | Why |
|---|---|---|
| Agent LLM | **Mistral AI** La Plateforme (Paris), `mistral-small-latest` | EU company; strong function calling; free/cheap tier |
| Polish model (optional flourish) | **Bielik** (SpeakLeash, Polish open model) via local Ollama, if it runs on the laptop | Polish jury; local = no data leaves the laptop. Only if it works in 15 minutes |
| Storage | Local JSON files | No third party at all |
| Email | Mock outbox file | No real sending (rules forbid real systems). Roadmap: **Brevo** (France) |
| Hosting (roadmap) | not today | **Scaleway** (Paris) or **OVHcloud** (France) for the product; **Scaleway Generative APIs** to serve models in the EU |
| Code hosting | Public GitHub repo | Required by the track |

Never put a key in the repo. The Mistral key goes in `.env` only.

## Voice

Plain, specific and candid, like the landing page. Short sentences. Name the action ("pay out €18,500"), the rule and the person. No hype words ("revolutionary", "seamless"). Sentence case for labels; only the verdict pills (ALLOWED, HELD, BLOCKED) are upper-case mono.
