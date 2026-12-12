/**
 * CAL-c, relance 1 (D-156) — point 4 : export anonymisé (identifiants `n:` des personnes sans compte), en mode individuel.
 * Les autres points de la relance (comptes, droits, coffre, opération forgée) ont été retirés avec le travail en équipe (D-313).
 * Dates écrites en dur.
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { WorkcalSpan } from '../../src/core/contracts/api/workcal';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const day = (d: string, part: WorkcalSpan['part'] = 'day'): WorkcalSpan => ({ from: d, to: d, part });
const empty = { rhythms: [], off: [], worked: [] };
const ids = (a: BackendApp) => a.requireSession().db.all<{ id: string }>('SELECT id FROM workcal_people').map((r) => r.id);

async function individual() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
  await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  return a;
}

describe('relance 1 — point 4 : export anonymisé', () => {
  it('l’empreinte du vrai nom d’une personne sans compte n’est plus dans le fichier exporté', async () => {
    const a = await individual();
    const name = 'Camille Durand';
    await a.call('workcal.setPerson', { account: null, name, ...empty, off: [day('2031-03-10')], rhythms: [{ from: '2031-01-01', rhythm: { weeks: [[1, 2].map((d) => ({ day: d, part: 'day' as const }))], anchor: null } }] });
    const fingerprint = `n:${createHash('sha256').update(name).digest('hex').slice(0, 16)}`;
    expect(ids(a)).toContain(fingerprint);
    const dir = join(env!.root, 'sorties');
    mkdirSync(dir, { recursive: true });
    const dest = join(dir, 'export.json');
    await a.call('backup.exportData', { destination: dest, password: 'mot-de-passe-de-test', privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(dest, { password: 'mot-de-passe-de-test' })).plain.toString('utf8');
    expect(raw).not.toContain(name);
    expect(raw).not.toContain(fingerprint);
    expect(raw).not.toContain(fingerprint.slice(2));
    // Cohérence : la ligne des personnes, ses jours, son rythme et son événement portent le même pseudonyme.
    const tables = JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[];
    const people = tables.find((t) => t.name === 'workcal_people')!.rows;
    const pseudo = String(people.find((r) => r.account === null)!.name);
    expect(pseudo).toMatch(/^Personne \d+$/);
    expect(String(people.find((r) => r.account === null)!.id)).toBe(pseudo);
    for (const r of tables.find((t) => t.name === 'workcal_person_days')!.rows) expect(String(r.person)).toBe(pseudo);
    for (const r of tables.find((t) => t.name === 'workcal_person_rhythms')!.rows) expect(String(r.person)).toBe(pseudo);
  });
});
