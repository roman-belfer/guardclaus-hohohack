// App state: seed data plus everything that happened (purchases, outbox, signups, reads, approvals, taint).
// Kept in memory and mirrored to data/state.json (gitignored) so tests can inspect it.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// GUARDCLAUS_DATA moves the live files (state, audit log) to another folder: the e2e runner uses
// its own, so a test run never resets the family's data in the app you have open.
export const DATA_DIR = process.env.GUARDCLAUS_DATA ? resolve(process.env.GUARDCLAUS_DATA) : fileURLToPath(new URL('../data', import.meta.url));
mkdirSync(DATA_DIR, { recursive: true });
const SEED = fileURLToPath(new URL('../data/seed.json', import.meta.url));
const FILE = resolve(DATA_DIR, 'state.json');

let state;

export function fresh() {
  const seed = JSON.parse(readFileSync(SEED, 'utf8'));
  delete seed._note;
  return { ...seed, purchases: [], outbox: [], signups: [], reads: [], approvals: [], taint: {},
           parentAllow: { sites: [], stores: [] }, paused: false, alerts: [], overrides: {}, nextId: 1, epoch: Date.now() };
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
