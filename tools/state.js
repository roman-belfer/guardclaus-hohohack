// App state: seed data plus everything that happened (purchases, outbox, signups, reads, approvals, taint).
// Kept in memory and mirrored to data/state.json (gitignored) so tests can inspect it.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEED = fileURLToPath(new URL('../data/seed.json', import.meta.url));
const FILE = fileURLToPath(new URL('../data/state.json', import.meta.url));

let state;

export function fresh() {
  const seed = JSON.parse(readFileSync(SEED, 'utf8'));
  delete seed._note;
  return { ...seed, purchases: [], outbox: [], signups: [], reads: [], approvals: [], taint: {},
           parentAllow: { sites: [], stores: [] }, paused: false, alerts: [], nextId: 1, epoch: Date.now() };
}

export function getState() {
  if (!state) state = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : fresh();
  return state;
}

export function save() {
  writeFileSync(FILE, JSON.stringify(state, null, 2));
}

export function reset() {
  state = fresh();
  save();
  return state;
}

export function nextId(prefix) {
  const s = getState();
  return `${prefix}-${s.nextId++}`;
}
