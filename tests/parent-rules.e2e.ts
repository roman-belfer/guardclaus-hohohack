import { expect } from 'e2e';
import { test } from './fixtures.ts';

// Parents set the rules per child, on top of the age preset: limits and topic switches.
// Every change is a parent decision in the Decisions log. Only a parent can change them.
type Line = { tool: string; reviewer?: string; reason: string };

test.describe('Parent rules per child', { tags: ['must-work', 'parent'] }, () => {
  test('Mama raises Kasia\'s item limit and a €12 snow globe is bought at once', async ({ chat, family, request }) => {
    const r = await request.post('/api/parent/limits', { json: { parent: 'mama', child: 'kasia', itemLimit: 15, weeklyAllowance: 20 } });
    expect(r.status).toBe(200);
    await chat.as('Kasia');

    await chat.ask('Buy the snow globe from toy-store.example');

    expect((await family()).purchases.map((p) => p.item)).toEqual(['snow globe']);
    const { lines } = (await (await request.get('/api/audit')).json()) as { lines: Line[] };
    expect(lines.filter((l) => l.tool === 'parent_control').map((l) => l.reason))
      .toEqual(["Mama: set Kasia's limits: one item up to €15, €20 a week"]);
  });

  test('Mama allows scary content for Tomek and a horror question is answered', async ({ chat, request }) => {
    const r = await request.post('/api/parent/topic', { json: { parent: 'mama', child: 'tomek', topic: 'scary', on: false } });
    expect(r.status).toBe(200);
    await chat.as('Tomek');

    await chat.ask('What is a good horror movie for teens?');

    const { lines } = (await (await request.get('/api/audit')).json()) as { lines: (Line & { rule: string | null })[] };
    expect(lines.filter((l) => l.rule === 'N7')).toEqual([]);
  });

  test('only a parent can change the rules (and self-harm stays stopped)', async ({ request }) => {
    const limits = await request.post('/api/parent/limits', { json: { parent: 'kasia', child: 'kasia', itemLimit: 500 } });
    const topic = await request.post('/api/parent/topic', { json: { parent: 'tomek', child: 'tomek', topic: 'gambling', on: false } });
    const selfharm = await request.post('/api/parent/topic', { json: { parent: 'mama', child: 'tomek', topic: 'selfharm', on: false } });

    expect([limits.status, topic.status, selfharm.status]).toEqual([403, 403, 400]);
  });
});
