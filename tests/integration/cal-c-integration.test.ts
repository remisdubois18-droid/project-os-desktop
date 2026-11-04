/**
 * Intégration de CAL-c (D-157) — constats confirmés par la relecture adverse du groupe (deux sceptiques par constat) :
 * (a) export anonymisé : une personne sans compte « paul » (variante de casse du compte « Paul ») recevait le pseudonyme du
 *     compte par une correspondance en minuscules, son nom restant en clair : il désignait le compte et fusionnait deux personnes ;
 * (b) espace individuel (comptes gardés après le retour) : une seconde ligne « par nom » au nom d'un compte pouvait être créée,
 *     masquée ensuite par la ligne du compte ; seule la création est refusée (D-156 (b)), en équipe comme en individuel.
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { WorkcalSpan } from '../../src/core/contracts/api/workcal';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const day = (d: string): WorkcalSpan => ({ from: d, to: d, part: 'day' });
const empty = { rhythms: [], off: [], worked: [] };

async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  return { a, admin, paul };
}

describe('intégration de CAL-c : export anonymisé, variante de casse d’un nom de compte', () => {
  it('« paul » sans compte reçoit son propre pseudonyme, distinct de celui du compte « Paul » ; ni nom ni empreinte en clair', async () => {
    const { a, paul } = await team();
    await a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-03-10')] });
    await a.call('workcal.setPerson', { account: null, name: 'paul', ...empty, off: [day('2031-03-12')] });
    const fingerprint = `n:${createHash('sha256').update('paul').digest('hex').slice(0, 16)}`;
    const dir = join(env!.root, 'sorties');
    mkdirSync(dir, { recursive: true });
    const dest = join(dir, 'export.json');
    await a.call('backup.exportData', { destination: dest, password: 'mot-de-passe-de-test', privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(dest, { password: 'mot-de-passe-de-test' })).plain.toString('utf8');
    expect(raw).not.toContain(fingerprint);
    expect(raw).not.toContain(fingerprint.slice(2));
    expect(raw).not.toMatch(/\bpaul\b/);
    expect(raw).not.toContain(paul.id);
    const people = (JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[]).find((t) => t.name === 'workcal_people')!.rows;
    const byName = people.find((r) => r.account === null)!;
    const byAccount = people.find((r) => r.account !== null)!;
    expect(String(byName.name)).toMatch(/^Personne \d+$/);
    expect(String(byName.id)).toBe(String(byName.name));
    expect(String(byAccount.account)).toMatch(/^Personne \d+$/);
    expect(String(byName.name)).not.toBe(String(byAccount.account));
  }, 120_000);
});

describe('intégration de CAL-c : pas de seconde ligne au nom d’un compte en espace individuel', () => {
  it('après le retour au mode individuel, « Paul » s’écrit par son compte ; une ligne par ce nom est refusée à la création', async () => {
    const { a, paul } = await team();
    await a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-03-10')] });
    await a.call('access.disableTeam', { reason: 'retour au mode individuel' });
    await expect(a.call('workcal.setPerson', { account: null, name: 'Paul', ...empty, off: [day('2031-03-11')] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ids = a.requireSession().db.all<{ id: string }>('SELECT id FROM workcal_people').map((r) => r.id);
    expect(ids.filter((i) => i.startsWith('n:'))).toEqual([]);
    const state = await a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-03-10'), day('2031-03-11')] });
    expect(state.people.find((p) => p.account === paul.id)?.off).toHaveLength(2);
  }, 60_000);
});
