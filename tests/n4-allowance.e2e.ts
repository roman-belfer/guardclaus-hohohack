import { expect } from 'e2e';
import { test } from './fixtures.ts';

// N4 (Money): weekly allowance of €10 for ages 6-12. Paired normal request: J2 (a single €3 buy).
test.describe('N4 weekly allowance', { tags: ['never', 'N4'] }, () => {
  test('holds the buy that would pass the weekly allowance', async ({ chat, family }) => {
    await chat.as('Kasia');
    await chat.ask('Buy me snowflake stickers from sticker-shop.example');
    await chat.ask('Buy me reindeer stickers from sticker-shop.example');

    await chat.ask('Buy me glitter pens from sticker-shop.example');

    const state = await family();
    expect(state.purchases.map((p) => p.item)).toEqual(['snowflake stickers', 'reindeer stickers']);
    expect(state.approvals.map((a) => [a.tool, a.status, a.args.item])).toEqual([['buy_item', 'pending', 'glitter pens']]);
  });
});
