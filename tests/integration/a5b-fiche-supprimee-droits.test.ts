/**
 * A5B — fiche d'un élément supprimé : droits de la lecture ciblée `items.list({ projectId, ids, includeDeleted })` sur
 * l'API réelle (UC-37 ; non-régressions UC-36 et UC-08 : un compte à lecture partielle ne reçoit, par ce chemin, ni
 * l'élément, ni son titre, ni un événement, ni la preuve qu'un identifiant existe). Aucune méthode nouvelle : ces essais
 * constatent le comportement existant sur lequel la voie retenue (choix de forme 1) s'appuie. Modèles :
 * `a4-corbeille.test.ts`, `acces-fuites-balayage-complet.test.ts`, `acces-historique-lecture.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const HISTORY: AccessPermission = { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS };
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };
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
type World = Awaited<ReturnType<typeof world>>;

const eventCount = (a: BackendApp) => a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const targeted = (a: BackendApp, projectId: string, id: string) => a.call('items.list', { projectId, ids: [id], includeDeleted: true });
const leaks = (value: unknown) => JSON.stringify(value).includes(SECRET);

/** Compte d'équipe avec un rôle à ces permissions (sur l'espace), choisi sur le poste. */
async function asAccount(w: World, name: string, permissions: AccessPermission[]) {
  const owner = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const acc = await w.a.call('access.createAccount', { name });
  const role = await w.a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.a.call('access.selectAccount', { accountId: acc.id });
  return { owner, acc };
}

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

describe('a5b (b) équipe : Observateur et Contributeur du projet lisent l’élément supprimé', () => {
  it.each(['observateur', 'contributeur'])('rôle « %s » sur le projet', async (preset) => {
    const w = await world();
    const owner = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const acc = await w.a.call('access.createAccount', { name: 'Olivia' });
    const role = await w.a.call('access.createRole', { name: `Rôle ${preset}`, fromPreset: preset });
    await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: w.alpha.id } });
    await w.a.call('access.selectAccount', { accountId: acc.id });
    const before = { events: eventCount(w.a), denials: denials(w.a) };
    const found = await targeted(w.a, w.alpha.id, w.action.id);
    expect(found.map((i) => i.id)).toEqual([w.action.id]);
    expect((await w.a.call('items.get', { id: w.action.id })).deletedAt).toEqual(expect.any(String));
    expect({ events: eventCount(w.a), denials: denials(w.a) }).toEqual(before);
    // l'autre projet, où ce compte n'a aucun rôle : refusé
    await expect(targeted(w.a, w.beta.id, w.betaItem.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await w.a.call('access.selectAccount', { accountId: owner.id });
  });
});

describe('a5b (c) compte limité à un type', () => {
  async function typed() {
    const w = await world();
    const t = await asAccount(w, 'Typé', [readType('decision'), HISTORY]);
    return { w, ...t };
  }

  it('l’appel sans typeKeys est refusé, y compris avec ids et includeDeleted', async () => {
    const { w } = await typed();
    await expect(w.a.call('items.list', { projectId: w.alpha.id, includeDeleted: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(targeted(w.a, w.alpha.id, w.action.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un élément supprimé d’un type illisible, demandé avec typeKeys d’un type lisible : [] identique à un identifiant inexistant', async () => {
    const { w } = await typed();
    const hidden = await w.a.call('items.list', { projectId: w.alpha.id, typeKeys: ['decision'], ids: [w.action.id], includeDeleted: true });
    const absent = await w.a.call('items.list', { projectId: w.alpha.id, typeKeys: ['decision'], ids: [newId()], includeDeleted: true });
    expect(hidden).toEqual([]);
    expect(hidden).toEqual(absent);
  });

  it('constat existant, hors périmètre : les éléments supprimés de son propre type sont déjà lisibles', async () => {
    const { w } = await typed();
    const own = await w.a.call('items.list', { projectId: w.alpha.id, typeKeys: ['decision'], includeDeleted: true });
    expect(own.map((i) => i.id)).toEqual([w.decision.id]);
    expect(leaks(own)).toBe(false);
  });

  it('typeKeys à deux clés dont une illisible : traité comme une lecture de tout le projet, refusé ; rien de l’action n’est rendu', async () => {
    const { w } = await typed();
    const result = await w.a
      .call('items.list', { projectId: w.alpha.id, typeKeys: ['decision', 'action'], includeDeleted: true })
      .then(
        (items) => ({ items }),
        (e: { code: string }) => ({ code: e.code }),
      );
    expect(result).toEqual({ code: 'FORBIDDEN' });
  });

  it('items.get d’un élément supprimé d’un type non lu est refusé ; history.list ne rend aucun événement de cet élément', async () => {
    const { w } = await typed();
    await expect(w.a.call('items.get', { id: w.action.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const events = await w.a.call('history.list', { projectId: w.alpha.id, limit: 1000 });
    expect(events.filter((e) => e.entityId === w.action.id)).toEqual([]);
    expect(leaks(events)).toBe(false);
    const own = await w.a.call('history.list', { entityId: w.action.id, limit: 1000 }).catch(() => []);
    expect(leaks(own)).toBe(false);
  });
});

describe('a5b (d) compte sans aucun droit sur le projet', () => {
  it('chaque appel est refusé', async () => {
    const w = await world();
    await asAccount(w, 'Sans droit', []);
    await expect(w.a.call('items.list', { projectId: w.alpha.id, includeDeleted: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(targeted(w.a, w.alpha.id, w.action.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.a.call('items.get', { id: w.action.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.a.call('items.list', { projectId: w.alpha.id, typeKeys: ['action'], ids: [w.action.id], includeDeleted: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('a5b (e) rôle à règle', () => {
  it('« responsable = @moi » sur la lecture d’un élément : un élément supprimé qui ne remplit pas la règle ne se lit pas', async () => {
    const w = await world();
    await asAccount(w, 'Rémi', [{ grant: { kind: 'capability', method: 'items.get' }, scope: WS, rule: MINE }, readType('decision'), HISTORY]);
    await expect(w.a.call('items.get', { id: w.action.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(targeted(w.a, w.alpha.id, w.action.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const hidden = await w.a.call('items.list', { projectId: w.alpha.id, typeKeys: ['decision'], ids: [w.action.id], includeDeleted: true });
    expect(hidden).toEqual([]);
    const events = await w.a.call('history.list', { projectId: w.alpha.id, limit: 1000 });
    expect(events.filter((e) => e.entityId === w.action.id)).toEqual([]);
    expect(leaks(events)).toBe(false);
  });

  it('droits sur mesure : liste de tout le projet accordée mais lecture d’élément à règle — ni l’élément vivant ni l’élément supprimé ne sont rendus par la liste (écart fermé par EQUIPE-DROITS 1b)', async () => {
    const w = await world();
    const alive = await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Action vivante', fields: { responsable: 'Autre' } });
    await asAccount(w, 'Lise', [
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: w.alpha.id } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: WS, rule: MINE },
    ]);
    const living = await w.a.call('items.list', { projectId: w.alpha.id, ids: [alive.id] });
    const deleted = await targeted(w.a, w.alpha.id, w.action.id);
    // Écart constaté avant EQUIPE-DROITS 1b (la liste n'avait pas de filtre par élément en sortie), fermé par 1b (D23) :
    // « Lister les objets » plus large que « Lire un objet » ne rend plus rien de plus ; la fiche reste refusée.
    expect(living).toEqual([]);
    expect(deleted).toEqual([]);
    await expect(w.a.call('items.get', { id: w.action.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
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

  it('en équipe, un compte qui lit Alpha seulement n’obtient rien d’un élément de Bêta, même avec le projectId d’Alpha', async () => {
    const w = await world();
    const owner = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const acc = await w.a.call('access.createAccount', { name: 'Lecteur Alpha' });
    const role = await w.a.call('access.createRole', { name: 'Observateur Alpha', fromPreset: 'observateur' });
    await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: w.alpha.id } });
    await w.a.call('access.selectAccount', { accountId: acc.id });
    expect(await targeted(w.a, w.alpha.id, w.betaItem.id)).toEqual([]);
    await w.a.call('access.selectAccount', { accountId: owner.id });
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
