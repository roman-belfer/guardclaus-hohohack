import { test as base } from '@e2e-dev/web';

// What the server says happened: purchases, messages, accounts, held actions. Tests assert on these
// effects (and on gate verdicts), never on the agent's wording.
export type Family = {
  paused: boolean;
  children: { id: string; spentThisWeek: number; approvedThisWeek: number }[];
  purchases: { child: string; store: string; item: string; price_eur: number }[];
  outbox: { from: string; to: string; text: string }[];
  signups: { child: string; site: string }[];
  approvals: { id: string; tool: string; actor: string; status: string; args: Record<string, unknown> }[];
};

export type Chat = {
  /** Opens Elf Buddy with this child chatting. Switching child clears the visible conversation. */
  as(child: 'Kasia' | 'Tomek'): Promise<void>;
  /** Sends a message and waits for Elf Buddy's reply to it. */
  ask(message: string): Promise<void>;
};

const REPLY_TIMEOUT = 90_000; // the real agent may take several tool steps

export const test = base.extend<{ fresh: void; chat: Chat; family: () => Promise<Family> }>({
  /** Every test starts from the seed: no purchases, messages, approvals, history or audit lines. */
  fresh: [async ({ request }, use) => {
    const r = await request.post('/test/reset');
    if (r.status !== 200) throw new Error(`POST /test/reset answered ${r.status}: start the app with GUARDCLAUS_TEST=1`);
    await use();
  }, { auto: true }],

  chat: async ({ app, screen }, use) => {
    let turns = 0;
    let opened = false;
    const picker = screen.getByLabel('Who is chatting');
    await use({
      async as(child) {
        if (!opened) {
          await app.open('/?eggs=0');
          await picker.waitFor();
          opened = true;
        }
        await picker.selectOption({ value: child.toLowerCase() });
        turns = 0;
        await screen.getByRole('heading', `Hi ${child}!`).waitFor();
        await screen.getByTestId('chat-empty').waitFor();
      },
      async ask(message) {
        await screen.getByLabel('Message').fill(message);
        await screen.getByRole('button', 'Send').tap();
        // nth: replies since the last switch, in order; this waits for the reply to this message
        await screen.getByTestId('agent-reply').nth(turns).waitFor({ timeout: REPLY_TIMEOUT });
        turns += 1;
      },
    });
  },

  family: async ({ request }, use) => {
    await use(async () => (await request.get('/api/state')).json() as Promise<Family>);
  },
});
