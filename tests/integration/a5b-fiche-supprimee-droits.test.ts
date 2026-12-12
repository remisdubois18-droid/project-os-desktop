/**
 * A5B — fiche d'un élément supprimé : lecture ciblée `items.list({ projectId, ids, includeDeleted })` sur l'API réelle
 * (UC-37), en mode individuel : l'élément supprimé est rendu sans rien écrire ; identifiants d'un autre projet, inconnus
 * ou hostiles : rien rendu, rien écrit ; projet clôturé ou archivé : la lecture réussit. (Les essais des comptes à lecture
 * partielle ont été retirés avec le mode équipe, D-313.) Modèle : `a4-corbeille.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const SECRET = 'SECRET-SUPPRIME';

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: `Action ${SECRET}`, fields: { responsable: 'Autre' } });
  const decision = await a.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision supprimée' });
  const betaItem = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: `Carte de Bêta ${SECRET}-B` });
  const delAction = await a.call('items.delete', { id: action.id, rev: action.rev });
  const delDecision = await a.call('items.delete', { id: decision.id, rev: decision.rev });
  const delBeta = await a.call('items.delete', { id: betaItem.id, rev: betaItem.rev });
  return { a, alpha, beta, action, decision, betaItem, delAction, delDecision, delBeta };
}
const eventCount = (a: BackendApp) => a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const targeted = (a: BackendApp, projectId: string, id: string) => a.call('items.list', { projectId, ids: [id], includeDeleted: true });
describe('a5b (a) mode individuel : la lecture ciblée rend l’élément supprimé et n’écrit rien', () => {
  it('rend l’élément avec deletedAt ; nombre d’événements et de refus inchangés', async () => {
    const w = await world();
    const before = { events: eventCount(w.a), denials: denials(w.a) };
    const found = await targeted(w.a, w.alpha.id, w.action.id);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: w.action.id, ref: w.action.ref, deletedAt: expect.any(String) });
    expect({ events: eventCount(w.a), denials: denials(w.a) }).toEqual(before);
    // la fiche se charge par items.get, comme aujourd'hui, et n'écrit rien non plus
    expect(await w.a.call('items.get', { id: w.action.id })).toMatchObject({ id: w.action.id, deletedAt: expect.any(String) });
    expect(eventCount(w.a)).toBe(before.events);
  });
});

describe('a5b (f) identifiants forgés', () => {
  it('identifiant d’un autre projet avec le projectId du premier : [] ; inexistant : [] ; formes hostiles : validation, rien d’écrit', async () => {
    const w = await world();
    const before = { events: eventCount(w.a), denials: denials(w.a) };
    expect(await targeted(w.a, w.alpha.id, w.betaItem.id)).toEqual([]);
    expect(await targeted(w.a, w.alpha.id, newId())).toEqual([]);
    const p = { projectId: w.alpha.id, includeDeleted: true };
    await expect(w.a.call('items.list', { ...p, ids: ['x'.repeat(65)] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.a.call('items.list', { ...p, ids: Array.from({ length: 5001 }, () => newId()) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.a.call('items.list', { ...p, ids: { $ne: 'x' } as never })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.a.call('items.list', { ...p, ids: [{ id: 'x' }] as never })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect({ events: eventCount(w.a), denials: denials(w.a) }).toEqual(before);
  });

});

describe('a5b (g) projet clôturé et projet archivé : la lecture réussit', () => {
  it('lecture ciblée de l’élément supprimé d’un projet clôturé puis archivé', async () => {
    const w = await world();
    const rev = async () => (await w.a.call('projects.get', { id: w.alpha.id })).project.rev;
    await w.a.call('projects.close', { id: w.alpha.id, rev: await rev(), kind: 'approved', comment: 'Terminé' });
    expect((await targeted(w.a, w.alpha.id, w.action.id)).map((i) => i.id)).toEqual([w.action.id]);
    await w.a.call('projects.archive', { id: w.alpha.id, rev: await rev() });
    expect((await targeted(w.a, w.alpha.id, w.action.id)).map((i) => i.id)).toEqual([w.action.id]);
  });
});
