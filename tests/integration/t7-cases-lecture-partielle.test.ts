/**
 * T7b, étape 8 (leçon L1 et confidentialité de la conversion) : compte à lecture partielle. Les trois résumés (responsable, échéance,
 * carte créée) ne portent ni texte de case ni nom de responsable. Un écrivain de la carte source qui ne lit pas la carte cible reçoit le
 * **même refus** que pour une carte absente (aucun oracle d'existence) ; un lecteur de la source qui ne lit pas la cible ne reçoit **aucune
 * référence** (la case dit seulement qu'une carte a été créée) ; `checklist.counts` ne rend ni échéance ni nombre d'une carte non lue.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let ownerId: string;
const ids: Record<string, string> = {};
let caseId: string;
const WS = { kind: 'workspace' } as const;
const SECRET_CASE = 'CASE-CONFIDENTIELLE-9902';
const SECRET_WHO = 'RESPONSABLE-CONFIDENTIEL-9902';

const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const checklistGroup: AccessPermission = { grant: { kind: 'group', group: 'checklist' }, scope: WS };
const readChecklist: AccessPermission = { grant: { kind: 'group', group: 'checklist', nature: 'read' }, scope: WS };
const readHistory: AccessPermission = { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS };

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
async function rejected(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  ids.source = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Carte source' })).id;
  ids.hidden = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Carte cachée' })).id;
  ids.created = (await app.call('items.create', { projectId, typeKey: 'action', title: SECRET_CASE })).id;
  caseId = (await app.call('checklist.add', { itemId: ids.source!, text: SECRET_CASE })).entries[0]!.id;
  await app.call('checklist.setDetails', { id: caseId, assignee: SECRET_WHO, dueOn: '2026-03-10' });
  await app.call('checklist.markConverted', { id: caseId, itemId: ids.created! });
  const hiddenCase = (await app.call('checklist.add', { itemId: ids.hidden!, text: 'Case cachée' })).entries[0]!;
  await app.call('checklist.setDetails', { id: hiddenCase.id, assignee: null, dueOn: '2026-01-05' });
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

describe('T7b : lecture partielle et confidentialité de la conversion', () => {
  it('trois résumés sans texte ni responsable ; historique du compte partiel sans eux', async () => {
    // Un compte qui ne lit pas la carte source (il lit une autre carte) ne voit rien d'elle dans l'historique du projet.
    await member('Léa', [readObject(ids.hidden!), readChecklist, readHistory]);
    const lines = JSON.stringify(await app.call('history.list', { projectId, limit: 500 }));
    expect(lines).not.toContain(SECRET_CASE);
    expect(lines).not.toContain(SECRET_WHO);
    await app.call('access.selectAccount', { accountId: ownerId });
    const all = (await app.call('history.list', { projectId, limit: 500 })).filter((e) => e.action === 'checklist.detailsSet' || e.action === 'checklist.converted');
    expect(all.length).toBe(3);
    for (const e of all) {
      const summary = String((e.data as { summary: string }).summary);
      expect(summary).not.toContain(SECRET_CASE);
      expect(summary).not.toContain(SECRET_WHO);
      expect(summary).not.toContain('Carte cachée');
    }
  });

  it('écrivain de la carte source mais lecteur partiel de la cible : le refus est identique à celui d’une carte absente', async () => {
    await member('Max', [readObject(ids.source!), checklistGroup]);
    const other = (await app.call('checklist.add', { itemId: ids.source!, text: 'Seconde case' })).entries[1]!;
    const unreadable = await rejected(app.call('checklist.markConverted', { id: other.id, itemId: ids.hidden! }));
    const absent = await rejected(app.call('checklist.markConverted', { id: other.id, itemId: '01990000-0000-7000-8000-00000000000c' }));
    expect(unreadable.code).toBe(absent.code);
    expect(unreadable.message).toBe(absent.message);
    expect(unreadable.details ?? null).toEqual(absent.details ?? null);
    expect((await app.call('checklist.list', { itemId: ids.source! })).entries[1]).toMatchObject({ converted: false });
  });

  it('lecteur de la source qui ne lit pas la cible : « converted » sans aucune référence ; lecteur de la cible : la référence', async () => {
    await member('Léa', [readObject(ids.source!), readChecklist]);
    const blind = (await app.call('checklist.list', { itemId: ids.source! })).entries[0]!;
    expect(blind).toMatchObject({ converted: true, convertedItemId: null });
    expect(JSON.stringify(blind)).not.toContain(ids.created!);
    await member('Zoé', [readObject(ids.source!), readObject(ids.created!), readChecklist]);
    expect((await app.call('checklist.list', { itemId: ids.source! })).entries[0]).toMatchObject({ converted: true, convertedItemId: ids.created });
  });

  it('counts : ni échéance, ni nombre, ni identifiant pour une carte qu’on ne lit pas', async () => {
    await member('Léa', [readObject(ids.source!), readChecklist]);
    const counts = await app.call('checklist.counts', { projectId });
    expect(Object.keys(counts.counts)).toEqual([ids.source]);
    expect(counts.counts[ids.source!]).toMatchObject({ total: 1, nextDue: '2026-03-10', dues: ['2026-03-10'] });
    expect(JSON.stringify(counts)).not.toContain('2026-01-05');
    expect(JSON.stringify(counts)).not.toContain(ids.hidden!);
  });
});
