/**
 * T4b, étape 5 (UC-16, UC-37, UC-42) : archiver et restaurer une colonne du tableau Kanban (`board.archiveColumn`,
 * `board.restoreColumn`), `board.getArchive` qui rend les colonnes archivées, et le sort de `board.removeColumn` (D-87 : refusé à
 * l'origine, accepté au rejeu d'un poste ancien). Une colonne archivée est une ligne de `board_archived_columns` : son nom, sa
 * place, sa limite et ses rangements ne bougent pas, `Item` et `items.*` non plus (D-66). Essai écrit dans la même passe que le
 * code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BoardState } from '../../src/core/contracts/api/boards';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { rankFromIndex } from '../../src/core/domain/rank';
import { replayAsOldPost } from './t4-poste-ancien';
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

async function publishFree(app: BackendApp, key: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app, 'essai.libre');
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const card = async (projectId: string, title: string) => (await app.call('items.create', { projectId, typeKey: 'action', title }))!;
  const three = async (projectId: string) =>
    (await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  const [a, b, c] = await three(libre.id);
  const [oa, ob, oc] = await three(autre.id);
  return { app, libre, autre, card, a: a!, b: b!, c: c!, oa: oa!, ob: ob!, oc: oc!, l1: await card(libre.id, 'Carte 1'), l2: await card(libre.id, 'Carte 2'), l3: await card(libre.id, 'Carte 3') };
}

const archiveColumn = (app: BackendApp, projectId: string, id: string) => app.call('board.archiveColumn', { projectId, viewKey: VIEW, id });
const restoreColumn = (app: BackendApp, projectId: string, id: string) => app.call('board.restoreColumn', { projectId, viewKey: VIEW, id });
const getArchive = (app: BackendApp, projectId: string, viewKey: string | null = VIEW) => app.call('board.getArchive', { projectId, ...(viewKey ? { viewKey } : {}) });
const get = (app: BackendApp, projectId: string): Promise<BoardState> => app.call('board.get', { projectId, viewKey: VIEW });
const place = (app: BackendApp, itemId: string, columnId: string) => app.call('board.placeCard', { itemId, viewKey: VIEW, columnId });
const rows = (app: BackendApp) => app.requireSession().db.all<{ column_id: string; project_id: string; view_key: string; archived_by: string }>('SELECT column_id, project_id, view_key, archived_by FROM board_archived_columns ORDER BY column_id');
const events = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => /^board\.(column(Archived|Restored)|cardMoved)$/.test(e.action));
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;

describe('archiver et restaurer une colonne (UC-16, UC-37)', () => {
  it('archiver : la colonne garde son nom, sa place, sa limite et ses rangements ; les cartes qui y sont rangées sont rendues ; la fiche d’une carte est identique', async () => {
    const { app, libre, b, c, l1, l2, l3 } = await setup();
    await place(app, l1.id, c.id);
    await place(app, l2.id, c.id);
    await app.call('board.setLimit', { projectId: libre.id, viewKey: VIEW, columnKey: c.id, limit: 4 });
    const boardBefore = await get(app, libre.id);
    const cardBefore = await app.call('items.get', { id: l1.id });
    const listBefore = await app.call('items.list', { projectId: libre.id });
    const res = await archiveColumn(app, libre.id, c.id);
    expect(res.columns).toEqual([{ columnId: c.id, archivedAt: expect.any(String), archivedBy: expect.any(String), cardIds: [l1.id, l2.id].sort() }]);
    expect(res.cards).toEqual([]);
    // board.get rend toujours la colonne (rien n'est modifié) : c'est l'écran qui l'écarte
    expect(await get(app, libre.id)).toEqual(boardBefore);
    expect(await app.call('items.get', { id: l1.id })).toEqual(cardBefore);
    expect(await app.call('items.list', { projectId: libre.id })).toEqual(listBefore);
    expect((await getArchive(app, libre.id)).columns.map((x) => x.columnId)).toEqual([c.id]);
    expect((await getArchive(app, libre.id, null)).columns.map((x) => x.columnId)).toEqual([c.id]);
    expect(b.id).not.toBe(c.id);
    expect(l3.id).not.toBe(l1.id);
  });

  it('restaurer : la colonne revient avec ses cartes, sauf celles archivées une à une avant', async () => {
    const { app, libre, c, l1, l2 } = await setup();
    await place(app, l1.id, c.id);
    await place(app, l2.id, c.id);
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [l2.id] });
    const archived = await archiveColumn(app, libre.id, c.id);
    expect(archived.columns[0]!.cardIds).toEqual([l1.id]);
    const back = await restoreColumn(app, libre.id, c.id);
    expect(back.columns).toEqual([]);
    expect(back.cards.map((x) => x.itemId)).toEqual([l2.id]);
    expect(rows(app)).toEqual([]);
    expect((await get(app, libre.id)).placements.map((p) => p.itemId).sort()).toEqual([l1.id, l2.id].sort());
  });

  it('une ligne de Journal par colonne, rattachée au projet, « Colonne « X » archivée » sans nombre de cartes ni titre ; nom coupé de façon idempotente', async () => {
    const { app, libre, c, l1 } = await setup();
    await place(app, l1.id, c.id);
    await archiveColumn(app, libre.id, c.id);
    await restoreColumn(app, libre.id, c.id);
    const ev = await events(app, libre.id);
    // l'historique est rendu du plus récent au plus ancien
    expect(ev.map((e) => [e.action, e.entityKind, e.entityId, summaryOf(e)])).toEqual([
      ['board.columnRestored', 'board', libre.id, 'Colonne « Fait » restaurée'],
      ['board.columnArchived', 'board', libre.id, 'Colonne « Fait » archivée'],
    ]);
    expect(JSON.stringify(ev)).not.toMatch(/Carte 1|\d+ carte/);
  });

  it('idempotence : archiver deux fois ou restaurer une colonne non archivée ne fait rien, sans erreur ni nouvel événement', async () => {
    const { app, libre, b } = await setup();
    await restoreColumn(app, libre.id, b.id);
    expect(await events(app, libre.id)).toHaveLength(0);
    await archiveColumn(app, libre.id, b.id);
    const at = rows(app);
    await archiveColumn(app, libre.id, b.id);
    expect(rows(app)).toEqual(at);
    expect(await events(app, libre.id)).toHaveLength(1);
  });

  it('règles d’origine : la première colonne (celle des cartes nouvelles) et la dernière colonne visible sont refusées, avec leur phrase ; une colonne inconnue ou d’un autre projet est introuvable', async () => {
    const { app, libre, autre, a, b, c, oa } = await setup();
    expect((await rejected(archiveColumn(app, libre.id, a.id), 'VALIDATION')).message).toBe('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
    await archiveColumn(app, libre.id, b.id);
    await archiveColumn(app, libre.id, c.id);
    expect((await rejected(archiveColumn(app, libre.id, a.id), 'VALIDATION')).message).toBe('Gardez au moins une colonne visible.');
    await rejected(archiveColumn(app, libre.id, '11111111-1111-4111-8111-111111111111'), 'NOT_FOUND');
    await rejected(archiveColumn(app, libre.id, oa.id), 'NOT_FOUND');
    await rejected(archiveColumn(app, autre.id, c.id), 'NOT_FOUND');
    await rejected(restoreColumn(app, libre.id, oa.id), 'NOT_FOUND');
    expect(rows(app).map((r) => r.column_id).sort()).toEqual([b.id, c.id].sort());
  });

  it('méthodes existantes face à une colonne archivée : placer une carte, renommer, régler la limite sont refusés ; le plafond de 30 compte les archivées', async () => {
    const { app, libre, b, c, l1 } = await setup();
    await archiveColumn(app, libre.id, c.id);
    await rejected(place(app, l1.id, c.id), 'IMMUTABLE');
    await rejected(app.call('board.updateColumn', { projectId: libre.id, id: c.id, label: 'Autre nom' }), 'IMMUTABLE');
    await rejected(app.call('board.setLimit', { projectId: libre.id, viewKey: VIEW, columnKey: c.id, limit: 2 }), 'IMMUTABLE');
    await place(app, l1.id, b.id);
    for (let i = 0; i < 27; i++) await app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: `C${i}`, rank: `zzz${rankFromIndex(i + 1)}` });
    expect((await get(app, libre.id)).columns).toHaveLength(30);
    const e = await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Trente et une', rank: 'zzzz' }), 'VALIDATION');
    expect(e.message).toBe('Un tableau compte 30 colonnes au plus. Les colonnes archivées comptent.');
    await restoreColumn(app, libre.id, c.id);
    expect((await get(app, libre.id)).columns).toHaveLength(30);
  });

  it('removeColumn : refusé à l’origine, même sur une colonne archivée, rien d’écrit ; rejoué d’un poste ancien, il emporte aussi la ligne d’archive de la colonne', async () => {
    const { app, libre, b, c } = await setup();
    await archiveColumn(app, libre.id, c.id);
    const before = JSON.stringify([await get(app, libre.id), rows(app)]);
    await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c.id, destinationId: b.id, cardIds: [] }), 'VALIDATION');
    expect(JSON.stringify([await get(app, libre.id), rows(app)])).toBe(before);
    const s = await replayAsOldPost(app, 'board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c.id, destinationId: b.id, cardIds: [] });
    expect(s.columns.map((x) => x.id)).not.toContain(c.id);
    expect(rows(app)).toEqual([]);
    expect((await getArchive(app, libre.id)).columns).toEqual([]);
  });

  it('un autre projet, un tableau autre, un projet sans colonne archivée : l’archive d’un projet ne se lit pas dans un autre', async () => {
    const { app, libre, autre, c } = await setup();
    await archiveColumn(app, libre.id, c.id);
    expect((await getArchive(app, autre.id)).columns).toEqual([]);
    expect(rows(app).every((r) => r.project_id === libre.id && r.view_key === VIEW)).toBe(true);
  });

  it('projet clos : archiver et restaurer une colonne sont refusés, lire reste possible', async () => {
    const { app, libre, b, c } = await setup();
    await archiveColumn(app, libre.id, c.id);
    const p = (await app.call('projects.get', { id: libre.id })).project;
    await app.call('projects.close', { id: libre.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(archiveColumn(app, libre.id, b.id), 'FORBIDDEN');
    await rejected(restoreColumn(app, libre.id, c.id), 'FORBIDDEN');
    expect((await getArchive(app, libre.id)).columns.map((x) => x.columnId)).toEqual([c.id]);
  });
});

describe('droits (UC-37) : archiver ou restaurer une colonne est une configuration du projet', () => {
  async function team() {
    const x = await setup();
    const { app, libre } = x;
    await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [{ kind: 'project' as const, projectId: libre.id }];
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    return { ...x, as: (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! }) };
  }
  it('administrateur et Responsable de projet archivent et restaurent ; Contributeur, Valideur et Observateur sont refusés (rien d’écrit) mais lisent l’archive', async () => {
    const { app, libre, c, as } = await team();
    for (const role of ['administrateur', 'responsable-projet']) {
      await as(role);
      await archiveColumn(app, libre.id, c.id);
      expect((await getArchive(app, libre.id)).columns).toHaveLength(1);
      await restoreColumn(app, libre.id, c.id);
    }
    await as('administrateur');
    await archiveColumn(app, libre.id, c.id);
    for (const role of ['contributeur', 'valideur', 'observateur']) {
      await as(role);
      await rejected(restoreColumn(app, libre.id, c.id), 'FORBIDDEN');
      await rejected(archiveColumn(app, libre.id, c.id), 'FORBIDDEN');
      expect((await getArchive(app, libre.id)).columns.map((x) => x.columnId), role).toEqual([c.id]);
    }
    await as('administrateur');
    expect(rows(app).map((r) => r.column_id)).toEqual([c.id]);
  });
});
