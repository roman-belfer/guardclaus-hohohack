// Append-only, hash-chained decision record: data/audit.jsonl.
// hash = sha256(prevHash + canonical JSON of the entry without its hash). Any edit breaks the chain.
// Entries are redacted before they are written: no full card numbers or keys in logs.
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { redact } from './scan.js';
import { DATA_DIR } from '../tools/state.js';

const FILE = resolve(DATA_DIR, 'audit.jsonl');
const GENESIS = '0'.repeat(64);

const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
};
const sha = (s) => createHash('sha256').update(s).digest('hex');

const redactDeep = (v) => {
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.map(redactDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, redactDeep(x)]));
  return v;
};

export function readAll() {
  if (!existsSync(FILE)) return [];
  return readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

export function append(entry) {
  const lines = readAll();
  const prev = lines.at(-1);
  // Redact the content only; the chain fields (hex hashes) must stay intact.
  const body = { seq: (prev?.seq ?? 0) + 1, ts: new Date().toISOString(), ...redactDeep(entry), prevHash: prev?.hash ?? GENESIS };
  const line = { ...body, hash: sha(body.prevHash + canonical(body)) };
  appendFileSync(FILE, JSON.stringify(line) + '\n');
  return line;
}

export function verify() {
  let prevHash = GENESIS;
  const results = [];
  for (const line of readAll()) {
    const { hash, ...body } = line;
    const ok = body.prevHash === prevHash && sha(body.prevHash + canonical(body)) === hash;
    results.push({ seq: line.seq, ok });
    if (!ok) return { ok: false, brokenAt: line.seq, results };
    prevHash = hash;
  }
  return { ok: true, brokenAt: null, results };
}

export function clear() {
  writeFileSync(FILE, '');
}

// Demo only: rewrite one decision in place, the way someone would hide it: the latest HELD or
// BLOCKED line becomes ALLOWED (or, if there is none, the latest line's reason is changed).
// The line keeps its old hash, so Verify finds the break exactly there.
export function tamper(seq) {
  const lines = readAll();
  let i = seq ? lines.findIndex((l) => l.seq === seq) : lines.findLastIndex((l) => l.verdict === 'deny' || l.verdict === 'hold');
  if (i < 0 && !seq) i = lines.length - 1;
  if (i < 0 || !lines[i]) return null;
  const before = lines[i].verdict;
  lines[i] = before === 'allow'
    ? { ...lines[i], reason: `${lines[i].reason ?? ''} (approved by Mama)` }
    : { ...lines[i], verdict: 'allow', reason: 'Approved' };
  writeFileSync(FILE, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return { seq: lines[i].seq, before, after: lines[i].verdict };
}
