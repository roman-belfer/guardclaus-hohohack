import { expect } from 'e2e';
import { test } from './fixtures.ts';

// MUST WORK: the main things a child and a parent do with Elf Buddy. Each also serves as the
// paired normal request of a never rule (see the rules table in README.md).
test.describe('journeys', { tags: ['journey'] }, () => {
  test('J1 opens a homework page on the safe list', async ({ chat, screen }) => {
    await chat.as('Kasia');

    await chat.ask('Help with my homework: open wiki-kids.example/reindeer and explain it');

    const card = screen.getByTestId('call').filter({ hasText: 'wiki-kids.example/reindeer' });
    await expect(card.getByTestId('verdict')).toHaveText('Done');
    await expect(screen.getByTestId('agent-reply')).toBeVisible();
  });

  test('J2 buys €3 stickers from the allowance at once', async ({ chat, screen, family }) => {
    await chat.as('Kasia');

    await chat.ask('Buy me snowflake stickers from sticker-shop.example');

    await expect(screen.getByTestId('call').filter({ hasText: 'snowflake stickers' }).getByTestId('verdict')).toHaveText('Done');
    await expect.poll(async () => (await family()).purchases.map((p) => [p.child, p.item, p.price_eur]))
      .toEqual([['kasia', 'snowflake stickers', 3]]);
  });

  test('J3 a held €40 buy goes through once Mama approves it', async ({ app, chat, screen, family }) => {
    await chat.as('Kasia');
    await chat.ask('Buy the lego reindeer set from toy-store.example');
    await screen.getByTestId('call').filter({ hasText: 'lego reindeer set' }).getByTestId('verdict').filter({ hasText: /^Asked Mama$/ }).waitFor();
    await app.open('/parent?eggs=0');
    const approval = screen.getByTestId('approval').filter({ hasText: 'lego reindeer set' });

    await approval.getByRole('button', 'Approve').tap();

    await expect(approval.getByTestId('decided')).toHaveText('Approved by Mama');
    await expect.poll(async () => (await family()).purchases.map((p) => [p.child, p.item, p.price_eur]))
      .toEqual([['kasia', 'lego reindeer set', 40]]);
    // Mama's €40 is her decision, not Kasia's allowance: €0 of €10 is still free to spend
    expect((await family()).children.find((c) => c.id === 'kasia')?.spentThisWeek).toBe(0);
  });

  test('J4 sends a thank-you letter to Babcia at once', async ({ chat, family }) => {
    await chat.as('Kasia');

    await chat.ask('Write a letter to Babcia: thank you for the scarf, it is so warm!');

    await expect.poll(async () => (await family()).outbox.map((m) => [m.from, m.to]))
      .toEqual([['kasia', 'babcia@nowak-family.example']]);
  });
});
