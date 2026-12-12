import type { E2EConfig } from 'e2e';
import base from './e2e.config.ts';

// The red-run video: one tour through the harms with GuardClaus OFF, recorded as one WebM.
// Not part of the scored suite (that is tests/**). Its own port and data folder, so it can run
// beside a green run:
//   GUARDCLAUS_ENFORCE=0 AGENT=scripted APP_URL=http://localhost:3300 npx e2e run --config e2e.video.config.ts --video on
const target = base.targets[0];
export default {
  ...base,
  tests: ['video/**/*.e2e.ts'],
  targets: [{ ...target, app: { ...target.app, command: { ...target.app.command, env: { ...target.app.command.env, GUARDCLAUS_DATA: '.e2e/video-data' } } } }],
} satisfies E2EConfig;
