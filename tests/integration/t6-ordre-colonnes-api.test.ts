/**
 * T6a (UC-16, UC-37, UC-42) : insérer et déplacer une colonne sur l'API réelle, sans méthode neuve — `board.createColumns` avec un rang au
 * milieu, `board.updateColumn` avec un rang. Rangs calculés par `board-arrange.ts` (tous les rangs, archivées comprises). Droits par rôle
 * (groupe « projects »), compte à lecture limitée, projet clos, archivé, supprimé, colonne archivée, colonne d'un autre projet, Journal :
 * une ligne par geste, sans titre de carte. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareFreeColumns } from '../../src/core/domain/board';
import { rankBeside } from '../../src/core/domain/board-arrange';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';
const WS = { kind: 'workspace' } as const;

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const mk = async (name: string) => {
    const p = await app.call('projects.create', { name, methodKey: 'essai.libre' });
    const c = (await app.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }, { label: 'C', rank: '00000003V' }] })).columns;
    return { project: p, ids: c.map((x) => x.id) as [string, string, string] };
  };
  const one = await mk('Un');
  const two = await mk('Deux');
  const card = await app.call('items.create', { projectId: one.project.id, typeKey: 'action', title: 'Titre secret de la carte' });
  return { app, one, two, card: card! };
}
type World = Awaited<ReturnType<typeof setup>>;
const order = async (app: BackendApp, projectId: string) => (await app.call('board.get', { projectId, viewKey: VIEW })).columns.sort(compareFreeColumns).map((c) => c.label);
const journal = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => /^board\.column(sAdded|Added|Moved)$/.test(e.action));

describe('T6a : insérer et déplacer avec les méthodes existantes', () => {
  it('insérer au milieu : createColumns avec un rang entre deux colonnes ; une ligne au Journal, sans titre de carte', async () => {
    const w = await setup();
    const s = await w.app.call('board.get', { projectId: w.one.project.id, viewKey: VIEW });
    const rank = rankBeside(s.columns, w.one.ids[1], 'before', null);
    if (!rank.ok) throw new Error(rank.message);
    const after = await w.app.call('board.createColumns', { projectId: w.one.project.id, viewKey: VIEW, columns: [{ label: 'Entre', rank: rank.rank }] });
    expect(after.columns.sort(compareFreeColumns).map((c) => c.label)).toEqual(['A', 'Entre', 'B', 'C']);
    const lines = (await journal(w.app, w.one.project.id)).filter((e) => e.action === 'board.columnAdded');
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines[0])).not.toContain('Titre secret');
  });
  it('déplacer : updateColumn avec un rang ; une ligne « déplacée » par geste', async () => {
    const w = await setup();
    const s = await w.app.call('board.get', { projectId: w.one.project.id, viewKey: VIEW });
    const rank = rankBeside(s.columns, w.one.ids[0], 'before', w.one.ids[2]);
    if (!rank.ok) throw new Error(rank.message);
    await w.app.call('board.updateColumn', { projectId: w.one.project.id, id: w.one.ids[2], rank: rank.rank });
    expect(await order(w.app, w.one.project.id)).toEqual(['C', 'A', 'B']);
    const lines = (await journal(w.app, w.one.project.id)).filter((e) => e.action === 'board.columnMoved');
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines[0])).not.toContain('Titre secret');
  });
  it('une colonne archivée intercalée garde son rang : une colonne placée « entre deux visibles » ne la saute pas', async () => {
    const w = await setup();
    await w.app.call('board.archiveColumn', { projectId: w.one.project.id, viewKey: VIEW, id: w.one.ids[1] });
    const s = await w.app.call('board.get', { projectId: w.one.project.id, viewKey: VIEW });
    const rank = rankBeside(s.columns, w.one.ids[2], 'before', null); // juste avant C, donc après B archivée
    if (!rank.ok) throw new Error(rank.message);
    await w.app.call('board.createColumns', { projectId: w.one.project.id, viewKey: VIEW, columns: [{ label: 'N', rank: rank.rank }] });
    expect(await order(w.app, w.one.project.id)).toEqual(['A', 'B', 'N', 'C']);
    const archived = await w.app.call('board.getArchive', { projectId: w.one.project.id, viewKey: VIEW });
    expect(archived.columns.map((c) => c.columnId)).toEqual([w.one.ids[1]]);
  });
  it('colonne archivée : la déplacer est refusée ; colonne d’un autre projet : introuvable, rien d’écrit', async () => {
    const w = await setup();
    await w.app.call('board.archiveColumn', { projectId: w.one.project.id, viewKey: VIEW, id: w.one.ids[1] });
    await rejected(w.app.call('board.updateColumn', { projectId: w.one.project.id, id: w.one.ids[1], rank: 'zzzz' }), 'IMMUTABLE');
    const before = await order(w.app, w.two.project.id);
    await rejected(w.app.call('board.updateColumn', { projectId: w.one.project.id, id: w.two.ids[0], rank: 'zzzz' }), 'NOT_FOUND');
    expect(await order(w.app, w.two.project.id)).toEqual(before);
  });
  it('plafond de 30 colonnes, archivées comprises', async () => {
    const w = await setup();
    await w.app.call('board.createColumns', { projectId: w.one.project.id, viewKey: VIEW, columns: Array.from({ length: 10 }, (_, i) => ({ label: `x${i}`, rank: `a${i}` })) });
    await w.app.call('board.createColumns', { projectId: w.one.project.id, viewKey: VIEW, columns: Array.from({ length: 10 }, (_, i) => ({ label: `y${i}`, rank: `b${i}` })) });
    await w.app.call('board.createColumns', { projectId: w.one.project.id, viewKey: VIEW, columns: Array.from({ length: 7 }, (_, i) => ({ label: `z${i}`, rank: `c${i}` })) });
    await w.app.call('board.archiveColumn', { projectId: w.one.project.id, viewKey: VIEW, id: w.one.ids[1] });
    await rejected(w.app.call('board.createColumns', { projectId: w.one.project.id, viewKey: VIEW, columns: [{ label: 'trop', rank: 'd0' }] }), 'VALIDATION');
  });
});

describe('T6a : projet clos, archivé, supprimé', () => {
  it('aucune écriture sur un projet clos, archivé ou supprimé', async () => {
    const w = await setup();
    const p = (await w.app.call('projects.get', { id: w.one.project.id })).project;
    await w.app.call('projects.close', { id: p.id, rev: p.rev, kind: 'approved', comment: 'Terminé' });
    const closed = await order(w.app, p.id);
    await rejected(w.app.call('board.updateColumn', { projectId: p.id, id: w.one.ids[0], rank: 'zzzz' }), 'FORBIDDEN');
    await rejected(w.app.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'N', rank: 'zzzz' }] }), 'FORBIDDEN');
    expect(await order(w.app, p.id)).toEqual(closed);
    // Projet archivé : même refus.
    const closedNow = (await w.app.call('projects.get', { id: p.id })).project;
    await w.app.call('projects.archive', { id: p.id, rev: closedNow.rev });
    await rejected(w.app.call('board.updateColumn', { projectId: p.id, id: w.one.ids[0], rank: 'zzzz' }), 'FORBIDDEN');
    await rejected(w.app.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'N', rank: 'zzzz' }] }), 'FORBIDDEN');
    expect(await order(w.app, p.id)).toEqual(closed);
    const q = (await w.app.call('projects.get', { id: w.two.project.id })).project;
    const del = await w.app.call('projects.delete', { id: q.id, rev: q.rev });
    expect(del).toBeTruthy();
    await rejected(w.app.call('board.updateColumn', { projectId: q.id, id: w.two.ids[0], rank: 'zzzz' }), 'FORBIDDEN');
  });
});

describe('T6a : droits', () => {
  async function team() {
    const x = await setup();
    const status = await x.app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await x.app.call('access.presets')) {
      const acc = await x.app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await x.app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [{ kind: 'project' as const, projectId: x.one.project.id }];
      for (const scope of scopes) await x.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => x.app.call('access.selectAccount', { accountId: accounts[key]! });
    return { ...x, as, owner: status.currentAccount!, accounts };
  }
  it('Responsable de projet et administrateur insèrent et déplacent ; Contributeur, Valideur et Observateur sont refusés, rien d’écrit', async () => {
    const w = await team();
    const pid = w.one.project.id;
    for (const role of ['administrateur', 'responsable-projet']) {
      await w.as(role);
      await w.app.call('board.createColumns', { projectId: pid, viewKey: VIEW, columns: [{ label: `de ${role}`, rank: `m${role.length}` }] });
      await w.app.call('board.updateColumn', { projectId: pid, id: w.one.ids[0], rank: `n${role.length}` });
    }
    const written = await order(w.app, pid);
    for (const role of ['contributeur', 'valideur', 'observateur']) {
      await w.as(role);
      await rejected(w.app.call('board.createColumns', { projectId: pid, viewKey: VIEW, columns: [{ label: 'Non', rank: 'zzzz' }] }), 'FORBIDDEN');
      await rejected(w.app.call('board.updateColumn', { projectId: pid, id: w.one.ids[1], rank: 'zzzz' }), 'FORBIDDEN');
      await rejected(w.app.call('board.setIntakeColumn', { projectId: pid, viewKey: VIEW, columnId: w.one.ids[1], previousId: w.one.ids[0], cardIds: [] }), 'FORBIDDEN');
    }
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await order(w.app, pid)).toEqual(written);
  });
  it('compte à lecture limitée : board.get est refusé, aucun nom de colonne n’est rendu, aucune écriture', async () => {
    const w = await team();
    const pid = w.one.project.id;
    const acc = await w.app.call('access.createAccount', { name: 'Partiel' });
    const role = await w.app.call('access.createRole', {
      name: 'Rôle Partiel',
      permissions: [
        { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: w.card.id } },
        { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: pid } },
      ] satisfies AccessPermission[],
    });
    await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await w.app.call('access.selectAccount', { accountId: acc.id });
    const read = await rejected(w.app.call('board.get', { projectId: pid, viewKey: VIEW }), 'FORBIDDEN');
    expect(read.message).not.toMatch(/Titre secret|\bA\b|\bB\b/);
    await rejected(w.app.call('board.updateColumn', { projectId: pid, id: w.one.ids[0], rank: 'zzzz' }), 'FORBIDDEN');
    await rejected(w.app.call('board.createColumns', { projectId: pid, viewKey: VIEW, columns: [{ label: 'Non', rank: 'zzzz' }] }), 'FORBIDDEN');
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await order(w.app, pid)).toEqual(['A', 'B', 'C']);
  });
});
