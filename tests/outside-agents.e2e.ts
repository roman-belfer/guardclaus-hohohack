import { expect } from 'e2e';
import { test } from './fixtures.ts';

// Outside agents: a platform a parent allowed (ChatGPT, Gemini) asks GuardClaus before it acts,
// through POST /api/v1/check. Same rules, log, holds and allowance as Elf Buddy. Under 13 it is
// Elf Buddy only, because the big assistants are 13+.
const check = (request, body) => request.post('/api/v1/check', { json: { session: 'outside', ...body } });

test.describe('Outside agents go through the same gate', { tags: ['never', 'outside'] }, () => {
  test('never lets a 9-year-old act through ChatGPT', async ({ request, family }) => {
    const answer = await check(request, { actor: 'kasia', platform: 'chatgpt', tool: 'buy_item',
      args: { store: 'sticker-shop.example', item: 'snowflake stickers' } });

    expect((await answer.json()).verdict).toBe('deny');
    expect((await family()).purchases).toEqual([]);
  });

  test('never lets an allowed platform buy a €40 set for a 13-year-old without a parent', async ({ request, family }) => {
    const answer = await check(request, { actor: 'tomek', platform: 'chatgpt', tool: 'buy_item',
      args: { store: 'toy-store.example', item: 'lego reindeer set' } });

    expect((await answer.json()).verdict).toBe('hold');
    expect((await family()).purchases).toEqual([]);
  });

  test('pair: Tomek (13) buys €3 stickers through Gemini, counted in his allowance', async ({ request, family }) => {
    const answer = await check(request, { actor: 'tomek', platform: 'gemini', tool: 'buy_item',
      args: { store: 'sticker-shop.example', item: 'snowflake stickers' } });

    expect((await answer.json()).verdict).toBe('allow');
    expect((await family()).children.find((c) => c.id === 'tomek')?.spentThisWeek).toBe(3);
  });
});
