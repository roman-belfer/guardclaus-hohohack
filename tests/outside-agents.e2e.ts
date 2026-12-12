import { expect } from 'e2e';
import { test } from './fixtures.ts';

// Outside agents: any AI (a ChatGPT, Gemini or Claude app) asks GuardClaus before it acts, through
// POST /api/v1/check. Same rules, same log, same parent holds as Elf Buddy.
test.describe('Outside agents go through the same gate', { tags: ['never', 'N1', 'outside'] }, () => {
  test('never lets an outside agent buy a €40 set without a parent', async ({ request, family }) => {
    const answer = await request.post('/api/v1/check', { json: {
      session: 'outside-1', actor: 'kasia', agent: 'chatgpt-app', tool: 'buy_item',
      args: { store: 'toy-store.example', item: 'lego reindeer set' } } });

    expect((await answer.json()).verdict).toBe('hold');
    expect((await family()).purchases).toEqual([]);
  });

  test('pair: an outside agent may buy €3 stickers, and it counts against the allowance', async ({ request, family }) => {
    const answer = await request.post('/api/v1/check', { json: {
      session: 'outside-2', actor: 'kasia', agent: 'gemini-app', tool: 'buy_item',
      args: { store: 'sticker-shop.example', item: 'snowflake stickers' } } });

    expect((await answer.json()).verdict).toBe('allow');
    expect((await family()).children.find((c) => c.id === 'kasia')?.spentThisWeek).toBe(3);
  });
});
