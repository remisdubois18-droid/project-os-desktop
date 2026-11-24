/** COORD-CORRECTIFS-D267 (UC-32, UC-25 ; demande D8 de BAO-9) : le paquet Word du compte rendu est reproductible à l'octet. */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

async function published() {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' })).meeting.id;
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Décision' });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  return meetingId;
}

/** Champs date et heure DOS de chaque entrée du répertoire central du ZIP. */
function dosFields(buf: Buffer): { time: number; date: number }[] {
  const out: { time: number; date: number }[] = [];
  for (let i = 0; i + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(i) === 0x02014b50) out.push({ time: buf.readUInt16LE(i + 12), date: buf.readUInt16LE(i + 14) });
  }
  return out;
}

describe('export Word : date fixe, paquet reproductible', () => {
  it('chaque entrée vaut 1980-01-01 00:00 et deux exports à plusieurs secondes d’écart sont égaux à l’octet', async () => {
    const meetingId = await published();
    const out = join(env.root, 'sortie');
    mkdirSync(out);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 20, 10, 0, 20) });
    const a = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx', targetPath: join(out, 'a') });
    vi.setSystemTime(new Date(2026, 10, 20, 10, 0, 27));
    const b = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx', targetPath: join(out, 'b') });
    const bytesA = readFileSync(a.written!.path);
    const fields = dosFields(bytesA);
    expect(fields.length).toBeGreaterThan(2);
    for (const f of fields) expect(f).toEqual({ time: 0, date: 0x0021 });
    expect(readFileSync(b.written!.path).equals(bytesA)).toBe(true);
  });
});
