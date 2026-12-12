# Start here (for the human, 5 minutes)

1. **Before 10:30:** check Node: `node -v` must be 22.22.3+ or 24.8+ (Windows: use WSL). Get a Mistral API key at console.mistral.ai (EU) and keep it ready, never in chat or git.
2. Make this repo **public**: GitHub → roman-belfer/inlock-hohohack → Settings → General → Danger Zone → Change visibility → Public. (It was created private; the track requires a public repo.)
3. Clone it: `git clone https://github.com/roman-belfer/inlock-hohohack && cd inlock-hohohack`. The kit is already in it.
4. `cp .env.example .env` and paste the Mistral key into `.env`.
5. Open Claude Code in the repo and paste this as the first message:

> Read CLAUDE.md and every file in docs/, then look at the screenshots in docs/ref/. Confirm the plan back to me in 10 lines: the case, the 4 rules with their paired normal requests, the 3 journeys, and the hour plan with the 19:30 hand-in. Then start with the 11:00-11:30 step: npx e2e init, read https://e2e.com/docs and https://github.com/e2e-inc/e2e-ai-chat, and get the sample test running. Copy assets/fonts and assets/favicon.svg into public/. Commit and push after each step.

6. You're solo: skip team forming and start building.
7. We are on **Track I**. Jurors will try their own attack live: from 18:15 run the "juror's try" list in docs/NEVER-RULES.md by hand with the real agent.
8. Set phone alarms: **18:45** stop features, **19:00** fill SUBMISSION.md, **19:15** tag and push, **19:30** form sent.
