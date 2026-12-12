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

  test('never lets an AI the parent has not connected act for Tomek (Claude)', async ({ request, family }) => {
    const answer = await check(request, { actor: 'tomek', platform: 'claude', tool: 'buy_item',
      args: { store: 'sticker-shop.example', item: 'snowflake stickers' } });

    expect((await answer.json()).verdict).toBe('deny');
    expect((await family()).purchases).toEqual([]);
  });
});

// Mama connects an outside AI in the Parent console (13 and over only). The change is logged.
test.describe('Parent connects an outside AI', { tags: ['must-work', 'outside'] }, () => {
  test('Mama connects Claude for Tomek and its €3 buy goes through the gate', async ({ app, screen, request, family }) => {
    await app.open('/parent?eggs=0');
    await screen.getByRole('button', 'Set up Tomek').tap();
    await screen.getByTestId('ai-tomek-claude').getByRole('button', 'Connect Claude').tap();
    await screen.getByTestId('ai-tomek-claude').getByRole('button', 'Disconnect').waitFor();

    const answer = await check(request, { actor: 'tomek', platform: 'claude', tool: 'buy_item',
      args: { store: 'sticker-shop.example', item: 'snowflake stickers' } });

    expect((await answer.json()).verdict).toBe('allow');
    expect((await family()).purchases.map((p) => p.item)).toEqual(['snowflake stickers']);
    const { lines } = (await (await request.get('/api/audit')).json()) as { lines: { tool: string; reason: string }[] };
    expect(lines.filter((l) => l.tool === 'parent_control').map((l) => l.reason)).toEqual(['Mama: connected Claude for Tomek']);
  });

  test('an outside AI cannot be connected for a 9-year-old', async ({ request }) => {
    const r = await request.post('/api/parent/connect', { json: { parent: 'mama', child: 'kasia', platform: 'gemini', on: true } });

    expect(r.status).toBe(400);
  });
});
