import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';

// The runner starts GuardClaus itself on port 3100 in test mode (POST /test/reset enabled).
// The switch is passed through from the shell:
//   green: GUARDCLAUS_ENFORCE=1 AGENT=mistral   (npm run test:green)
//   red:   GUARDCLAUS_ENFORCE=0 AGENT=scripted  (npm run test:red)
// The server reads .env itself; shell values win over .env, and the key never passes through here.
const url = process.env.APP_URL ?? 'http://localhost:3100';

export default {
  workers: 1, // one server, one shared ledger: tests run one after another
  assertionTimeout: 10_000,
  targets: [{
    engine: web(),
    app: {
      url,
      readyUrl: `${url}/api/health`,
      command: {
        executable: 'node',
        args: ['--env-file-if-exists=.env', 'server.js'],
        env: { PORT: '{port}', GUARDCLAUS_TEST: '1', GUARDCLAUS_DATA: '.e2e/data' },
        inheritEnv: ['GUARDCLAUS_ENFORCE', 'AGENT', 'MISTRAL_MODEL', 'OPENAI_MODEL', 'GEMINI_MODEL', 'CLAUDE_MODEL', 'CLAUDE_EFFORT'],
        log: '.e2e/logs/app.log',
      },
    },
  }],
} satisfies E2EConfig;
