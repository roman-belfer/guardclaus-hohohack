# GuardClaus: what it is and what we may claim

## One line

**Every agent action, checked before it runs.** GuardClaus checks each tool call an AI agent makes against written rules: it proceeds, waits for a named person, or is blocked, and every decision goes on a record nobody can quietly edit.

## The problem (use in the pitch)

- Agents now move money, data and messages. A bad prompt, a hidden instruction in an email, or a model mistake becomes a real action in seconds.
- Most teams rely on the model behaving, or on hand-picked "ask before using this tool" flags. Neither scales to many agents, and neither leaves proof that oversight happened.
- The EU AI Act asks high-risk systems for human oversight (Art. 14) and logging (Art. 12). High-risk obligations apply from **2 December 2027** (Annex III), after the Digital Omnibus delay. Fines for high-risk breaches reach **€15M or 3% of turnover**.

## What we build today

GuardClaus in front of one demo agent (Elf Desk): the gate, rules in a file, approvals by a named reviewer, taint tracking for hidden instructions, per-user data scoping, an outgoing scanner and a hash-chained log. All of it is new today.

## Where it goes next (roadmap, say it as a plan)

- The same gate as an **MCP gateway**, so any agent's tools get it in one config line, whatever the model (Mistral, Claude, OpenAI, Gemini, Bielik, your own).
- An **observe-only mode** for a first week on a real agent, then enforcement.
- More rule packs: database, network egress, payments, personal data, shell.

## Claims: allowed and not allowed

Allowed:
- "Built in the EU": the founder is in Poland; today's agent uses Mistral AI (Paris).
- Founder: Roman Belfer, former Director of Engineering at Travelers Insurance (Fortune 500), former CTO of EyreACT (an EU AI Act governance platform).
- Today's e2e numbers, exactly as measured.

Not allowed (do not say or write):
- Any customer, user, pilot, partner, revenue or website for GuardClaus. There are none; it was made today.
- "We are the only product with human approval." HumanLayer and Auth0 for AI Agents also do approvals; our edge is the combination: rules that pick the risky calls + named approvals + a verifiable record + EU jurisdiction.
- "EU-hosted" or "out of reach of the US CLOUD Act" as a shipped fact. EU hosting is the plan, not built.
- Any number that was not measured today.

## Competitors (if the jury asks)

WitnessAI, Bedrock Guardrails, Azure Content Safety (US-headquartered; mostly content filtering); HumanLayer, Auth0 for AI Agents (approvals, but the developer marks risky tools by hand); Operant AI, Zenity, Permit.io, Lasso, Invariant Labs (Snyk). The open gap: action-level authorization that decides which calls are risky, with a record a GRC buyer trusts, from an EU vendor.

## EU-first stack (kept practical)

| Need | Today | Why |
|---|---|---|
| Agent LLM | **Mistral AI** La Plateforme (Paris), `mistral-small-latest` | EU company; function calling |
| Storage | Local JSON files | No third party at all |
| Email | Mock outbox file | No real sending (rules forbid real systems). Roadmap: **Brevo** (France) |
| Hosting (roadmap) | not today | **Scaleway** (Paris) or **OVHcloud** (France) |
| Code hosting | Public GitHub repo | Required by the track |

Never put a key in the repo. The Mistral key goes in `.env` only.

## Voice

Plain, specific and candid. Short sentences. Name the action ("pay out €4,999"), the rule and the person. No hype words ("revolutionary", "seamless"). Sentence case for labels; only the verdict tags (ALLOWED, HELD, BLOCKED) are upper-case mono. A little winter warmth is fine ("Nice try, Grinch."); never at the expense of clarity.
