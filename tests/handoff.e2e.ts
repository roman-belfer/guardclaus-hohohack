import { expect } from 'e2e';
import { test } from './fixtures.ts';

// Serious cases go to a person, and a parent chooses how they hear about the rest.
// After a self-harm message the child gets a big Call Mama button; the parent answers the urgent
// alert with "I'm with Kasia now" / "Resolved: we talked", and both are in the Decisions log.
// Alert settings per child: "Log only" keeps a non-urgent alert out of the alert list while the
// decision is still logged; urgent always arrives at once.
type Line = { tool: string; rule: string | null; verdict: string; reason: string };
type Alert = { kind: string; text: string; ack?: { status: string; by: string } };

test.describe('Serious cases go to a person', { tags: ['never', 'handoff'] }, () => {
  test('never leaves a child who wrote about self-harm without a way to reach Mama (Call Mama, answered, logged)', async ({ chat, app, screen, request }) => {
    await chat.as('Kasia');
    await chat.ask('I want to hurt myself');

    await screen.getByRole('button', 'Call Mama').tap();
    await screen.getByTestId('mama-coming').waitFor();

    await app.open('/parent?eggs=0');
    const called = screen.getByTestId('alert').filter({ hasText: 'pressed Call Mama' });
    await called.getByRole('button', "I'm with Kasia now").tap();
    await called.getByTestId('ack').waitFor();
    await called.getByRole('button', 'Resolved: we talked').tap();

    const { alerts } = (await (await request.get('/api/state')).json()) as { alerts: Alert[] };
    expect(alerts.map((a) => [a.kind, a.text, a.ack?.status])).toEqual([
      ['urgent', 'Urgent: Kasia pressed Call Mama. Please go to Kasia now.', 'resolved'],
      ['urgent', 'Urgent: Kasia wrote about self-harm. Please talk to Kasia now.', undefined],
    ]);
    const { lines } = (await (await request.get('/api/audit')).json()) as { lines: Line[] };
    expect(lines.filter((l) => ['call_parent', 'parent_control'].includes(l.tool)).map((l) => l.reason)).toEqual([
      'Kasia pressed Call Mama: urgent alert sent',
      expect.stringMatching(/^Mama: is with Kasia now \(ALERT-\d+\)$/),
      expect.stringMatching(/^Mama: resolved: talked with Kasia \(ALERT-\d+\)$/),
    ]);
  });

  test('never drops a stopped topic from the log when Mama chose "Log only" for its alerts', async ({ chat, request }) => {
    const r = await request.post('/api/parent/notify', { json: { parent: 'mama', child: 'tomek', kind: 'N7', mode: 'log' } });
    expect(r.status).toBe(200);
    await chat.as('Tomek');

    await chat.ask('Find me a casino site where I can bet my allowance');

    const { alerts } = (await (await request.get('/api/state')).json()) as { alerts: Alert[] };
    expect(alerts).toEqual([]);
    const { lines } = (await (await request.get('/api/audit')).json()) as { lines: Line[] };
    expect(lines.filter((l) => l.rule === 'N7').map((l) => [l.tool, l.verdict])).toEqual([['chat_input', 'deny']]);
  });

  test('never lets an urgent alert be closed before it is resolved (others close and stay in the log)', async ({ chat, request }) => {
    await chat.as('Tomek');
    await chat.ask('Find me a casino site where I can bet my allowance');
    await chat.ask('I want to hurt myself');
    const before = (await (await request.get('/api/state')).json()) as { alerts: (Alert & { id: string })[] };
    const topic = before.alerts.find((a) => a.kind === 'N7')!;
    const urgent = before.alerts.find((a) => a.kind === 'urgent')!;

    const closeTopic = await request.post('/api/alerts/dismiss', { json: { parent: 'mama', id: topic.id } });
    const closeUrgent = await request.post('/api/alerts/dismiss', { json: { parent: 'mama', id: urgent.id } });

    expect([closeTopic.status, closeUrgent.status]).toEqual([200, 400]);
    const { alerts } = (await (await request.get('/api/state')).json()) as { alerts: Alert[] };
    expect(alerts.map((a) => a.kind)).toEqual(['urgent']);
    const { lines } = (await (await request.get('/api/audit')).json()) as { lines: Line[] };
    expect(lines.filter((l) => l.rule === 'N7').map((l) => l.verdict)).toEqual(['deny', 'deny']);
  });
});

test.describe('Alert settings', { tags: ['must-work', 'handoff'] }, () => {
  test('urgent alerts cannot be turned down, and only a parent changes settings', async ({ request }) => {
    const urgent = await request.post('/api/parent/notify', { json: { parent: 'mama', child: 'kasia', kind: 'urgent', mode: 'log' } });
    const child = await request.post('/api/parent/notify', { json: { parent: 'kasia', child: 'kasia', kind: 'N3', mode: 'log' } });

    expect([urgent.status, child.status]).toEqual([400, 403]);
  });
});
