/**
 * T4a (UC-16, UC-37, UC-42) : `board.getArchive`, `board.archiveCards` et `board.restoreCards` sur l'API réelle et une base
 * temporaire. L'archive d'une carte est un repère du tableau (D-66) rangé dans `board_archived_cards` : `Item` et `items.*` ne
 * changent pas. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 * Les opérations forgées sont dans `t4-forge`, les deux postes dans `t4-deux-postes`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const VIEW = 'kanban';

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

async function publishFree(app: BackendApp, key: string, withKanban: boolean): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  // Un second type, absent des vues : une carte « note » n'est pas dans le tableau.
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  if (!withKanban) def.views = def.views.filter((v) => v.kind !== 'kanban');
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app, 'essai.libre', true);
  await publishFree(app, 'essai.sansvue', false);
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const sansvue = await app.call('projects.create', { name: 'Sans tableau', methodKey: 'essai.sansvue' });
  const fourni = await app.call('projects.create', { name: 'Tableau fourni', methodKey: 'builtin.board' });
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  return {
    app, libre, autre, sansvue, fourni, card,
    l1: await card(libre.id, 'Carte 1'), l2: await card(libre.id, 'Carte 2'), l3: await card(libre.id, 'Carte 3'),
    a1: await card(autre.id, 'Carte d’un autre projet'), s1: await card(sansvue.id, 'Sans tableau'),
  };
}

const archive = (app: BackendApp, projectId: string, itemIds: string[]) => app.call('board.archiveCards', { projectId, viewKey: VIEW, itemIds });
const restore = (app: BackendApp, projectId: string, cards: { itemId: string; columnId: string | null }[]) => app.call('board.restoreCards', { projectId, viewKey: VIEW, cards });
const getArchive = (app: BackendApp, projectId: string, viewKey: string | null = VIEW) => app.call('board.getArchive', { projectId, ...(viewKey ? { viewKey } : {}) });
const rowsOf = (app: BackendApp) => app.requireSession().db.all<{ item_id: string; project_id: string; archived_by: string }>('SELECT item_id, project_id, archived_by FROM board_archived_cards ORDER BY item_id');
const events = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.action === 'board.cardArchived' || e.action === 'board.cardRestored');
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;

describe('archiver et restaurer (UC-16, UC-37)', () => {
  it('archiver : la carte figure dans l’archive, la fiche est identique (rev, updatedAt), items.list rend les mêmes cartes ; restaurer la ramène', async () => {
    const { app, libre, l1, l2 } = await setup();
    const before = await app.call('items.get', { id: l1.id });
    const listBefore = await app.call('items.list', { projectId: libre.id });
    const res = await archive(app, libre.id, [l1.id]);
    expect(res.cards.map((c) => c.itemId)).toEqual([l1.id]);
    expect(res.cards[0]).toMatchObject({ archivedBy: expect.any(String), columnId: null });
    expect(await app.call('items.get', { id: l1.id })).toEqual(before);
    expect(await app.call('items.list', { projectId: libre.id })).toEqual(listBefore);
    expect((await getArchive(app, libre.id)).cards.map((c) => c.itemId)).toEqual([l1.id]);
    const back = await restore(app, libre.id, [{ itemId: l1.id, columnId: null }]);
    expect(back.cards).toEqual([]);
    expect(rowsOf(app)).toEqual([]);
    expect(await app.call('items.get', { id: l1.id })).toEqual(before);
    expect(l2.id).not.toBe(l1.id);
  });

  it('plusieurs cartes en une opération ; une ligne de Journal par carte, de résumé « REF archivée du tableau », sans titre ni nombre', async () => {
    const { app, libre, l1, l2, l3 } = await setup();
    await archive(app, libre.id, [l1.id, l2.id, l3.id]);
    const ev = await events(app, libre.id);
    expect(ev).toHaveLength(3);
    for (const e of ev) {
      expect(e.entityKind).toBe('board');
      expect(summaryOf(e)).toMatch(/^[A-Z]+-\d+ archivée du tableau$/);
      expect(JSON.stringify(e)).not.toMatch(/Carte [123]/);
    }
    await restore(app, libre.id, [l1.id, l2.id].map((itemId) => ({ itemId, columnId: null })));
    expect((await events(app, libre.id)).filter((e) => e.action === 'board.cardRestored').map(summaryOf).every((s) => /restaurée sur le tableau$/.test(s))).toBe(true);
  });

  it('idempotence : archiver deux fois ou restaurer une carte non archivée ne fait rien, sans erreur ni nouvel événement', async () => {
    const { app, libre, l1 } = await setup();
    await restore(app, libre.id, [{ itemId: l1.id, columnId: null }]);
    expect(await events(app, libre.id)).toHaveLength(0);
    await archive(app, libre.id, [l1.id]);
    const at = rowsOf(app)[0];
    await archive(app, libre.id, [l1.id]);
    expect(rowsOf(app)).toEqual([at]);
    expect(await events(app, libre.id)).toHaveLength(1);
  });

  it('le rang et le rangement ne bougent pas pendant l’archive ; restaurer vers « rien à changer » les retrouve ; vers une colonne : posée en valeur absolue', async () => {
    const { app, libre, l1 } = await setup();
    const [todo, done] = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: done!.id, rank: 'B' });
    const rankBefore = (await app.call('items.get', { id: l1.id })).rank;
    await archive(app, libre.id, [l1.id]);
    expect((await getArchive(app, libre.id)).cards[0]!.columnId).toBe(done!.id);
    expect((await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).placements).toEqual([{ itemId: l1.id, columnId: done!.id }]);
    expect((await app.call('items.get', { id: l1.id })).rank).toBe(rankBefore);
    await restore(app, libre.id, [{ itemId: l1.id, columnId: null }]);
    expect((await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).placements).toEqual([{ itemId: l1.id, columnId: done!.id }]);
    await archive(app, libre.id, [l1.id]);
    await restore(app, libre.id, [{ itemId: l1.id, columnId: todo!.id }]);
    expect((await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).placements).toEqual([{ itemId: l1.id, columnId: todo!.id }]);
  });

  it('la marque « Terminé » et les étiquettes sont intactes ; une carte cochée puis archivée garde sa marque', async () => {
    const { app, libre, l1 } = await setup();
    await app.call('board.setDone', { itemId: l1.id, done: true });
    await archive(app, libre.id, [l1.id]);
    expect((await app.call('board.getDone', { projectId: libre.id })).done.map((d) => d.itemId)).toEqual([l1.id]);
    await restore(app, libre.id, [{ itemId: l1.id, columnId: null }]);
    expect((await app.call('board.getDone', { projectId: libre.id })).done.map((d) => d.itemId)).toEqual([l1.id]);
  });
});

describe('refus dits (UC-37)', () => {
  it('carte d’un type absent de la vue Kanban : refusée en entier avec une phrase, rien n’est écrit', async () => {
    const { app, libre, l1, card } = await setup();
    const doc = await card(libre.id, 'Une note', 'note');
    const e = await rejected(archive(app, libre.id, [l1.id, doc.id]), 'VALIDATION');
    expect(e.message).toMatch(/pas dans ce tableau/);
    expect(rowsOf(app)).toEqual([]);
  });
  it('carte supprimée : refus dit, rien d’écrit', async () => {
    const { app, libre, l1 } = await setup();
    const g = await app.call('items.get', { id: l1.id });
    await app.call('items.delete', { id: l1.id, rev: g.rev });
    const e = await rejected(archive(app, libre.id, [l1.id]), 'IMMUTABLE');
    expect(e.message).toMatch(/supprimée/);
    expect(rowsOf(app)).toEqual([]);
  });
  it('carte supprimée après archivage : absente du panneau ; restaurée de la corbeille, elle revient archivée', async () => {
    const { app, libre, l1 } = await setup();
    await archive(app, libre.id, [l1.id]);
    const g = await app.call('items.get', { id: l1.id });
    await app.call('items.delete', { id: l1.id, rev: g.rev });
    expect((await getArchive(app, libre.id)).cards).toEqual([]);
    await rejected(restore(app, libre.id, [{ itemId: l1.id, columnId: null }]), 'IMMUTABLE');
    const d = await app.call('items.get', { id: l1.id });
    await app.call('items.restore', { id: l1.id, rev: d.rev });
    expect((await getArchive(app, libre.id)).cards.map((c) => c.itemId)).toEqual([l1.id]);
  });
  it('carte archivée : la ranger est refusé (restaurez-la d’abord) ; une colonne inconnue est refusée à la restauration', async () => {
    const { app, libre, l1 } = await setup();
    const [col] = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }] })).columns;
    await archive(app, libre.id, [l1.id]);
    const e = await rejected(app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: col!.id }), 'IMMUTABLE');
    expect(e.message).toMatch(/archivée/);
    await rejected(restore(app, libre.id, [{ itemId: l1.id, columnId: '00000000-0000-4000-8000-000000000000' }]), 'NOT_FOUND');
    expect(rowsOf(app)).toHaveLength(1);
  });
  it('projet sans vue Kanban : archiver est refusé (tableau inconnu) et lire l’archive du projet ne masque rien', async () => {
    const { app, sansvue, s1 } = await setup();
    await rejected(app.call('board.archiveCards', { projectId: sansvue.id, viewKey: VIEW, itemIds: [s1.id] }), 'NOT_FOUND');
    expect((await getArchive(app, sansvue.id, null)).cards).toEqual([]);
  });
  it('projet clos : archiver est refusé, lire reste possible', async () => {
    const { app, libre, l1 } = await setup();
    await archive(app, libre.id, [l1.id]);
    const p = (await app.call('projects.get', { id: libre.id })).project;
    await app.call('projects.close', { id: libre.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(restore(app, libre.id, [{ itemId: l1.id, columnId: null }]), 'FORBIDDEN');
    expect((await getArchive(app, libre.id)).cards).toHaveLength(1);
  });
  it('lecture sans viewKey : toutes les cartes archivées du projet, pour les autres vues', async () => {
    const { app, libre, l1, l2 } = await setup();
    await archive(app, libre.id, [l2.id, l1.id]);
    expect((await getArchive(app, libre.id, null)).cards.map((c) => c.itemId).sort()).toEqual([l1.id, l2.id].sort());
    expect((await getArchive(app, libre.id, null)).viewKey).toBeNull();
  });
});

describe('droits (UC-37)', () => {
  async function team() {
    const x = await setup();
    const { app, libre } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [{ kind: 'project' as const, projectId: libre.id }];
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    return { ...x, as, scoped, owner: status.currentAccount! };
  }
  it('administrateur, Responsable de projet et Contributeur archivent et restaurent ; Valideur et Observateur sont refusés, rien d’écrit', async () => {
    const { app, libre, l1, as } = await team();
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      await archive(app, libre.id, [l1.id]);
      expect((await getArchive(app, libre.id)).cards).toHaveLength(1);
      await restore(app, libre.id, [{ itemId: l1.id, columnId: null }]);
    }
    await as('administrateur');
    await archive(app, libre.id, [l1.id]);
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      await rejected(restore(app, libre.id, [{ itemId: l1.id, columnId: null }]), 'FORBIDDEN');
      await rejected(archive(app, libre.id, [l1.id]), 'FORBIDDEN');
    }
    await as('administrateur');
    expect(rowsOf(app).map((r) => r.item_id)).toEqual([l1.id]);
  });
  it('aperçu des droits (ce que lit l’écran) : écrire est offert à l’administrateur, au Responsable de projet et au Contributeur ; lire l’archive à qui lit le projet', async () => {
    const { app, libre, as } = await team();
    const decision = async (method: string) => (await app.call('access.myPermissions', { projectId: libre.id })).capabilities.find((c) => c.method === method)?.decision;
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      for (const m of ['board.archiveCards', 'board.restoreCards', 'board.getArchive']) expect(['granted', 'always'], `${role} : ${m}`).toContain(await decision(m));
    }
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      expect(['granted', 'always'], `${role}`).not.toContain(await decision('board.archiveCards'));
      expect(['granted', 'always'], `${role} lit`).toContain(await decision('board.getArchive'));
    }
  });
  it('compte à écriture limitée à un type, puis à un objet, liste mêlée de cartes permises et interdites : rien n’est écrit', async () => {
    const { app, libre, l1, l2, scoped, owner } = await team();
    const reads: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }];
    const byType = await scoped('Écrit un type', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'inexistant' } }]);
    const byObject = await scoped('Écrit un objet', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId: l1.id } }]);
    for (const id of [byType, byObject]) {
      await app.call('access.selectAccount', { accountId: id });
      await rejected(archive(app, libre.id, [l1.id, l2.id]), 'FORBIDDEN');
      await rejected(archive(app, libre.id, [l2.id]), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(rowsOf(app)).toEqual([]);
    expect(await events(app, libre.id)).toHaveLength(0);
  });
  it('compte à lecture partielle : l’archive n’est pas lue (refus), et il ne peut pas écrire', async () => {
    const { app, libre, l1, l2, scoped, owner } = await team();
    const partial = await scoped('Partiel', [
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: l2.id } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: libre.id } },
    ]);
    await app.call('access.selectAccount', { accountId: owner.id });
    await archive(app, libre.id, [l1.id]);
    await app.call('access.selectAccount', { accountId: partial });
    await rejected(getArchive(app, libre.id), 'FORBIDDEN');
    await rejected(archive(app, libre.id, [l2.id]), 'FORBIDDEN');
    const perms = (await app.call('access.myPermissions', { projectId: libre.id })).capabilities.find((c) => c.method === 'board.getArchive')?.decision;
    expect(['granted', 'always']).not.toContain(perms);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(rowsOf(app).map((r) => r.item_id)).toEqual([l1.id]);
  });
  it('carte d’un projet où l’on n’a pas le droit d’écrire : refus de droit', async () => {
    const { app, autre, a1, as } = await team();
    await as('contributeur');
    await rejected(archive(app, autre.id, [a1.id]), 'FORBIDDEN');
    await as('administrateur');
    expect(rowsOf(app)).toEqual([]);
  });
  it('mode individuel : aucun droit évalué', async () => {
    const { app, libre, l1 } = await setup();
    await archive(app, libre.id, [l1.id]);
    expect((await getArchive(app, libre.id)).cards).toHaveLength(1);
  });
});
