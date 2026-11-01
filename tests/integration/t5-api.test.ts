/**
 * T5a, étape 1 (UC-16, UC-37, UC-42) : `board.moveCards` et `label.setOnCards` sur l'API réelle et une base temporaire. Déplacer ou
 * étiqueter des cartes choisies est un rangement : `Item`, `items.*`, l'étape et `rev` ne changent pas (D-66). Tout ou rien.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche) ; les opérations
 * forgées sont dans `t5-forge`, les deux postes dans `t5-deux-postes`, la lecture partielle dans `t5-comptes`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { call as rawCall, relayKit, type RelayKit } from './f3-montage';
import { seedTableauLibre } from './f1a-montage';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let kit: RelayKit | null = null;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  kit = null;
});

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

async function publishFree(app: BackendApp, key: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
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
  const cols = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fini', rank: '00000003V' }] })).columns;
  const [todo, doing, fini] = ['À faire', 'En cours', 'Fini'].map((l) => cols.find((c) => c.label === l)!);
  const otherCols = (await app.call('board.createColumns', { projectId: autre.id, viewKey: VIEW, columns: [{ label: 'Ailleurs', rank: '00000001V' }] })).columns;
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  const place = (itemId: string, columnId: string, rank: string) => app.call('board.placeCard', { itemId, viewKey: VIEW, columnId, rank });
  const c1 = await card(libre.id, 'Carte 1 TITRE-SECRET');
  const c2 = await card(libre.id, 'Carte 2');
  const c3 = await card(libre.id, 'Carte 3');
  await place(c1.id, todo!.id, 'a1');
  await place(c2.id, todo!.id, 'a2');
  await place(c3.id, doing!.id, 'b1');
  return { app, libre, autre, todo: todo!, doing: doing!, fini: fini!, foreignCol: otherCols[0]!, card, place, c1, c2, c3, note: await card(libre.id, 'Une note', 'note'), a1: await card(autre.id, 'Carte d’un autre projet') };
}
type S = Awaited<ReturnType<typeof setup>>;

const move = (app: BackendApp, projectId: string, cards: { itemId: string; columnId: string; rank: string }[]) => app.call('board.moveCards', { projectId, viewKey: VIEW, cards });
const placements = (app: BackendApp) => app.requireSession().db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements ORDER BY item_id');
const rankOf = (app: BackendApp, id: string) => app.requireSession().db.get<{ rank: string }>('SELECT rank FROM items WHERE id = ?', id)!.rank;
const events = (app: BackendApp, action: string) => app.requireSession().db.all<{ entity_id: string; data: string }>('SELECT entity_id, data FROM events WHERE action = ? ORDER BY seq', action);

describe('board.moveCards (UC-16, UC-37)', () => {
  it('cartes de deux colonnes vers une troisième : placement, rang, ordre ; fiche identique (étape, rev) ; une ligne de Journal par carte sans titre ; « Annuler » par les anciens couples', async () => {
    const { app, libre, todo, doing, fini, c1, c3 } = await setup();
    const before = await app.call('items.get', { id: c1.id });
    const res = await move(app, libre.id, [{ itemId: c1.id, columnId: fini.id, rank: 'c1' }, { itemId: c3.id, columnId: fini.id, rank: 'c2' }]);
    expect(res).toEqual({ changedIds: [c1.id, c3.id] });
    expect(placements(app).filter((p) => p.column_id === fini.id).map((p) => p.item_id).sort()).toEqual([c1.id, c3.id].sort());
    expect([rankOf(app, c1.id), rankOf(app, c3.id)]).toEqual(['c1', 'c2']);
    const after = await app.call('items.get', { id: c1.id });
    expect({ ...after, rank: undefined }).toEqual({ ...before, rank: undefined });
    const ev = events(app, 'board.cardMoved');
    expect(ev.map((e) => e.entity_id)).toEqual([c1.id, c3.id]);
    for (const e of ev) {
      const data = JSON.parse(e.data) as { summary: string; ref: string; title?: string };
      expect(data.summary).toBe(`${data.ref} déplacée dans « Fini »`);
      expect(Object.keys(data).sort()).toEqual(['ref', 'summary']);
      expect(e.data).not.toContain('TITRE-SECRET');
    }
    // « Annuler » : les anciens couples, en une opération.
    const undo = await move(app, libre.id, [{ itemId: c1.id, columnId: todo.id, rank: 'a1' }, { itemId: c3.id, columnId: doing.id, rank: 'b1' }]);
    expect(undo.changedIds).toEqual([c1.id, c3.id]);
    expect(placements(app).find((p) => p.item_id === c1.id)!.column_id).toBe(todo.id);
    expect(placements(app).find((p) => p.item_id === c3.id)!.column_id).toBe(doing.id);
    expect([rankOf(app, c1.id), rankOf(app, c3.id)]).toEqual(['a1', 'b1']);
  });

  it('idempotente : rejouer le même état ne change rien (changedIds vide, aucune ligne de Journal de plus) ; changedIds ne contient que des identifiants envoyés', async () => {
    const { app, libre, fini, c1, c2 } = await setup();
    const list = [{ itemId: c1.id, columnId: fini.id, rank: 'c1' }, { itemId: c2.id, columnId: fini.id, rank: 'c2' }];
    await move(app, libre.id, list);
    const lines = events(app, 'board.cardMoved').length;
    expect(await move(app, libre.id, list)).toEqual({ changedIds: [] });
    expect(events(app, 'board.cardMoved')).toHaveLength(lines);
    const partial = await move(app, libre.id, [list[0]!, { itemId: c2.id, columnId: fini.id, rank: 'c3' }]);
    expect(partial.changedIds).toEqual([c2.id]);
  });

  it('refus dits et rien n’est écrit : colonne archivée, carte archivée, carte supprimée, carte d’un type hors de la vue, colonne d’un autre projet', async () => {
    const { app, libre, doing, fini, foreignCol, c1, c2, c3, note } = await setup();
    const before = JSON.stringify([placements(app), [c1, c2, c3].map((c) => rankOf(app, c.id))]);
    await app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: fini.id });
    expect((await rejected(move(app, libre.id, [{ itemId: c1.id, columnId: fini.id, rank: 'c1' }]), 'VALIDATION')).message).toMatch(/archivée/);
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [c2.id] });
    expect((await rejected(move(app, libre.id, [{ itemId: c1.id, columnId: doing.id, rank: 'z1' }, { itemId: c2.id, columnId: doing.id, rank: 'z2' }]), 'VALIDATION')).message).toMatch(/archivée/);
    const g = await app.call('items.get', { id: c3.id });
    await app.call('items.delete', { id: c3.id, rev: g.rev });
    expect((await rejected(move(app, libre.id, [{ itemId: c3.id, columnId: doing.id, rank: 'z3' }]), 'IMMUTABLE')).message).toMatch(/supprimée/);
    await rejected(move(app, libre.id, [{ itemId: note.id, columnId: doing.id, rank: 'z4' }]), 'VALIDATION');
    await rejected(move(app, libre.id, [{ itemId: c1.id, columnId: foreignCol.id, rank: 'z5' }]), 'NOT_FOUND');
    expect(JSON.stringify([placements(app), [c1, c2, c3].map((c) => rankOf(app, c.id))])).toBe(before);
    expect(events(app, 'board.cardMoved')).toEqual([]);
  });

  it('projet clos, archivé ou supprimé : refus, rien d’écrit', async () => {
    for (const how of ['close', 'archive', 'delete'] as const) {
      const { app, libre, doing, c1 } = await setup();
      const rev = async () => (await app.call('projects.get', { id: libre.id })).project.rev;
      await app.call('projects.close', { id: libre.id, rev: await rev(), kind: 'approved', comment: 'Projet terminé, bilan fait.' });
      if (how === 'archive') await app.call('projects.archive', { id: libre.id, rev: await rev() });
      else if (how === 'delete') await app.call('projects.delete', { id: libre.id, rev: await rev() });
      await expect(move(app, libre.id, [{ itemId: c1.id, columnId: doing.id, rank: 'z1' }]), how).rejects.toBeInstanceOf(PosError);
      expect(placements(app).find((x) => x.item_id === c1.id)!.column_id).not.toBe(doing.id);
      env.cleanup();
    }
  });

  it('forme du contrat : liste vide, 501 cartes, clé en trop, rang hostile : refusées avant le service', async () => {
    const { app, libre, doing, c1 } = await setup();
    await expect(move(app, libre.id, [])).rejects.toBeInstanceOf(PosError);
    const many = Array.from({ length: 501 }, () => ({ itemId: c1.id, columnId: doing.id, rank: 'z' }));
    await expect(move(app, libre.id, many)).rejects.toBeInstanceOf(PosError);
    await expect(app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: c1.id, columnId: doing.id, rank: '!!' }] })).rejects.toBeInstanceOf(PosError);
    await expect(app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: c1.id, columnId: doing.id, rank: 'z', extra: 1 } as never] })).rejects.toBeInstanceOf(PosError);
    await expect(move(app, libre.id, [{ itemId: c1.id, columnId: doing.id, rank: 'z' }, { itemId: c1.id, columnId: doing.id, rank: 'y' }])).rejects.toBeInstanceOf(PosError);
  });
});

describe('label.setOnCards (UC-37)', () => {
  const labelOf = async (s: S, name = 'Urgent') => (await s.app.call('label.create', { projectId: s.libre.id, name, color: 'rouge' })).labels.find((l) => l.name === name)!;
  const poses = (app: BackendApp) => app.requireSession().db.all<{ item_id: string; label_id: string }>('SELECT item_id, label_id FROM label_assignments ORDER BY item_id');

  it('poser puis enlever sur plusieurs cartes ; idempotente ; une ligne de Journal par carte qui change, `data` sans titre', async () => {
    const s = await setup();
    const { app, libre, c1, c2, c3 } = s;
    const l = await labelOf(s);
    expect(await app.call('label.setOnCards', { projectId: libre.id, labelId: l.id, itemIds: [c1.id, c2.id], attached: true })).toEqual({ changedIds: [c1.id, c2.id] });
    expect(poses(app).map((p) => p.item_id)).toEqual([c1.id, c2.id].sort());
    expect((await app.call('label.setOnCards', { projectId: libre.id, labelId: l.id, itemIds: [c2.id, c3.id], attached: true })).changedIds).toEqual([c3.id]);
    expect((await app.call('label.setOnCards', { projectId: libre.id, labelId: l.id, itemIds: [c1.id, c2.id, c3.id], attached: true })).changedIds).toEqual([]);
    const ev = events(app, 'label.attached');
    expect(ev).toHaveLength(3);
    for (const e of ev) {
      const data = JSON.parse(e.data) as Record<string, unknown>;
      expect(Object.keys(data).sort()).toEqual(['ref', 'summary']);
      expect(e.data).not.toContain('TITRE-SECRET');
    }
    expect((await app.call('label.setOnCards', { projectId: libre.id, labelId: l.id, itemIds: [c1.id, c3.id], attached: false })).changedIds).toEqual([c1.id, c3.id]);
    expect(poses(app).map((p) => p.item_id)).toEqual([c2.id]);
    expect(events(app, 'label.detached')).toHaveLength(2);
    expect((await app.call('label.setOnCards', { projectId: libre.id, labelId: l.id, itemIds: [c1.id], attached: false })).changedIds).toEqual([]);
    const item = await app.call('items.get', { id: c1.id });
    expect(item.rev).toBe(1);
  });

  it('plafond de 10 étiquettes par carte : refuse tout, rien n’est posé', async () => {
    const s = await setup();
    const { app, libre, c1, c2 } = s;
    for (let i = 0; i < 10; i++) {
      const l = await labelOf(s, `E${i}`);
      await app.call('label.attach', { itemId: c1.id, labelId: l.id });
    }
    const extra = await labelOf(s, 'Onzième');
    const e = await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: extra.id, itemIds: [c2.id, c1.id], attached: true }), 'VALIDATION');
    expect(e.message).toMatch(/10/);
    expect(poses(app).filter((p) => p.label_id === extra.id)).toEqual([]);
  });

  it('étiquette d’un autre projet, carte d’un autre projet, carte supprimée : refusées en entier', async () => {
    const s = await setup();
    const { app, libre, autre, c1, a1 } = s;
    const mine = await labelOf(s);
    const foreign = (await app.call('label.create', { projectId: autre.id, name: 'Étrangère', color: 'rouge' })).labels[0]!;
    await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: foreign.id, itemIds: [c1.id], attached: true }), 'NOT_FOUND');
    await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: mine.id, itemIds: [c1.id, a1.id], attached: true }), 'NOT_FOUND');
    const g = await app.call('items.get', { id: c1.id });
    await app.call('items.delete', { id: c1.id, rev: g.rev });
    await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: mine.id, itemIds: [c1.id], attached: true }), 'IMMUTABLE');
    expect(poses(app)).toEqual([]);
  });
});

describe('droits carte par carte (UC-37)', () => {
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
    const label = (await app.call('label.create', { projectId: libre.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
    return { ...x, as, scoped, owner: status.currentAccount!, label };
  }
  const poses = (app: BackendApp) => app.requireSession().db.all<{ item_id: string }>('SELECT item_id FROM label_assignments');

  it('administrateur, Responsable et Contributeur déplacent et étiquettent ; Valideur et Observateur sont refusés, rien d’écrit', async () => {
    const { app, libre, doing, c1, label, as } = await team();
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      expect((await move(app, libre.id, [{ itemId: c1.id, columnId: doing.id, rank: `z${role.length}` }])).changedIds).toEqual([c1.id]);
      await app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [c1.id], attached: true });
      await app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [c1.id], attached: false });
    }
    await as('administrateur');
    const frozen = JSON.stringify([placements(app), rankOf(app, c1.id)]);
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      await rejected(move(app, libre.id, [{ itemId: c1.id, columnId: doing.id, rank: 'zzzz' }]), 'FORBIDDEN');
      await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [c1.id], attached: true }), 'FORBIDDEN');
    }
    await as('administrateur');
    expect(JSON.stringify([placements(app), rankOf(app, c1.id)])).toBe(frozen);
    expect(poses(app)).toEqual([]);
  });

  it('écriture limitée à un type, puis à un objet, liste mêlée de cartes permises et interdites : rien n’est écrit', async () => {
    const { app, libre, doing, c1, c2, label, scoped, owner } = await team();
    const reads: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }];
    const byType = await scoped('Écrit un type', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'inexistant' } }]);
    const byObject = await scoped('Écrit un objet', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId: c1.id } }]);
    const frozen = JSON.stringify([placements(app), rankOf(app, c1.id), rankOf(app, c2.id)]);
    for (const id of [byType, byObject]) {
      await app.call('access.selectAccount', { accountId: id });
      await rejected(move(app, libre.id, [{ itemId: c1.id, columnId: doing.id, rank: 'zz1' }, { itemId: c2.id, columnId: doing.id, rank: 'zz2' }]), 'FORBIDDEN');
      await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [c1.id, c2.id], attached: true }), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(JSON.stringify([placements(app), rankOf(app, c1.id), rankOf(app, c2.id)])).toBe(frozen);
    expect(poses(app)).toEqual([]);
    expect(events(app, 'board.cardMoved')).toEqual([]);
    expect(events(app, 'label.attached')).toEqual([]);
  });

  it('compte autorisé à poser mais pas à enlever : poser passe, enlever est refusé en entier', async () => {
    const { app, libre, c1, label, scoped, owner } = await team();
    await app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [c1.id], attached: true });
    const poseOnly = await scoped('Pose sans retrait', [
      { grant: { kind: 'nature', nature: 'read' }, scope: WS },
      { grant: { kind: 'capability', method: 'label.attach' }, scope: WS },
    ]);
    await app.call('access.selectAccount', { accountId: poseOnly });
    await rejected(app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [c1.id], attached: false }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(poses(app).map((p) => p.item_id)).toEqual([c1.id]);
  });

  it('aperçu des droits : les deux méthodes sont offertes à qui écrit, pas au Valideur ni à l’Observateur', async () => {
    const { app, libre, as } = await team();
    const decision = async (method: string) => (await app.call('access.myPermissions', { projectId: libre.id })).capabilities.find((c) => c.method === method)?.decision;
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      for (const m of ['board.moveCards', 'label.setOnCards']) expect(['granted', 'always'], `${role} : ${m}`).toContain(await decision(m));
    }
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      for (const m of ['board.moveCards', 'label.setOnCards']) expect(['granted', 'always'], `${role} : ${m}`).not.toContain(await decision(m));
    }
  });
});

describe('projet prêté ou donné (F3B)', () => {
  it('sans accord : refus en entier et sans trace de contenu ; avec accord (jeton du refus), les deux méthodes passent', async () => {
    kit = await relayKit({ seedProject: false });
    const app = kit.paul.app;
    const seed = await seedTableauLibre(app);
    const b = await rawCall(app, 'board.createColumn', { projectId: seed.projectId, viewKey: VIEW, label: 'Fini', rank: 'W' });
    const target = b.columns.find((c: { label: string }) => c.label === 'Fini').id as string;
    const label = (await rawCall(app, 'label.create', { projectId: seed.projectId, name: 'Prêt', color: 'rouge' })).labels[0].id as string;
    await rawCall(app, 'projectfile.give', { projectId: seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const before = JSON.stringify([placements(app), app.requireSession().db.all('SELECT * FROM label_assignments')]);
    const moveParams = { projectId: seed.projectId, viewKey: VIEW, cards: [{ itemId: seed.cardId, columnId: target, rank: 'q1' }] };
    const refused = await rawCall(app, 'board.moveCards', moveParams).then(() => null, (e: PosError) => e);
    expect(refused?.details).toMatchObject({ reason: 'lent_confirmation_required' });
    expect(JSON.stringify(refused)).not.toContain('Acheter du scotch');
    const refusedLabel = await rawCall(app, 'label.setOnCards', { projectId: seed.projectId, labelId: label, itemIds: [seed.cardId], attached: true }).then(() => null, (e: PosError) => e);
    expect(refusedLabel?.details).toMatchObject({ reason: 'lent_confirmation_required' });
    expect(JSON.stringify([placements(app), app.requireSession().db.all('SELECT * FROM label_assignments')])).toBe(before);
    await rawCall(app, 'projectfile.confirmLentWrite', { projectId: seed.projectId, token: (refused as { details: { token: string } }).details.token });
    expect((await rawCall(app, 'board.moveCards', moveParams)).changedIds).toEqual([seed.cardId]);
    expect((await rawCall(app, 'label.setOnCards', { projectId: seed.projectId, labelId: label, itemIds: [seed.cardId], attached: true })).changedIds).toEqual([seed.cardId]);
  });
});
