/**
 * T4b, étape 7 (UC-16, UC-37, UC-42) : la colonne qui reçoit les cartes nouvelles (`board.setIntakeColumn`, table `board_intake`).
 * Sans réglage, c'est la première colonne non archivée (comportement d'avant). Le réglage range les cartes qui n'avaient pas de
 * rangement dans l'ancienne colonne d'accueil, par la même opération : aucune carte ne change de place à l'écran. Liste comparée à
 * l'état réel (plafond 500), opérations forgées refusées en entier, la colonne d'accueil ne s'archive pas. Essai écrit dans la même
 * passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BoardState } from '../../src/core/contracts/api/boards';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { freeBoardColumns } from '../../src/core/domain/board';
import { intakeColumnId } from '../../src/core/domain/board-archive';
import { replayAsOldPost } from './t4-poste-ancien';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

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

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'essai' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const three = async (projectId: string) => (await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  const [a, b, c] = await three(libre.id);
  const [oa] = await three(autre.id);
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  return { app, libre, autre, a: a!, b: b!, c: c!, oa: oa!, card, l1: await card(libre.id, 'Carte 1'), l2: await card(libre.id, 'Carte 2'), l3: await card(libre.id, 'Carte 3'), note: await card(libre.id, 'Une note', 'note') };
}

const get = (app: BackendApp, projectId: string): Promise<BoardState> => app.call('board.get', { projectId, viewKey: VIEW });
const archiveState = (app: BackendApp, projectId: string) => app.call('board.getArchive', { projectId, viewKey: VIEW });
const setIntake = (app: BackendApp, projectId: string, columnId: string, previousId: string | null, cardIds: string[]) => app.call('board.setIntakeColumn', { projectId, viewKey: VIEW, columnId, previousId, cardIds });
const placementOf = (app: BackendApp, itemId: string) => app.requireSession().db.get<{ column_id: string }>('SELECT column_id FROM board_placements WHERE item_id = ?', itemId)?.column_id ?? null;
const events = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.action === 'board.intakeSet');
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;
/** Où l'écran range chaque carte du projet (même règle que le Kanban : `freeBoardColumns` avec la colonne d'accueil lue). */
async function shown(app: BackendApp, projectId: string): Promise<Record<string, string[]>> {
  const board = await get(app, projectId);
  const archive = await archiveState(app, projectId);
  const items = (await app.call('items.list', { projectId })).filter((i) => i.typeKey === 'action');
  const hidden = new Set(archive.columns.flatMap((c) => c.cardIds));
  const visible = board.columns.filter((c) => !archive.columns.some((x) => x.columnId === c.id));
  const intake = intakeColumnId(visible, new Set(), archive.intakeColumnId);
  const out = freeBoardColumns(visible, items.filter((i) => !hidden.has(i.id)), board.placements, undefined, intake).columns;
  return Object.fromEntries(out.map((c) => [c.label, c.cardIds.map((id) => items.find((i) => i.id === id)!.ref).sort()]));
}

describe('colonne des cartes nouvelles (UC-16, UC-37)', () => {
  it('sans réglage : la première colonne, comme avant ; aucun réglage rendu', async () => {
    const { app, libre, l1, l2, l3 } = await setup();
    expect((await archiveState(app, libre.id)).intakeColumnId).toBeNull();
    expect(await shown(app, libre.id)).toEqual({ 'À faire': [l1.ref, l2.ref, l3.ref].sort(), 'En cours': [], Fait: [] });
  });

  it('choisir « En cours » : les trois cartes sans rangement sont rangées dans « À faire » (rien ne bouge à l’écran), une carte nouvelle arrive dans « En cours »', async () => {
    const { app, libre, a, b, l1, l2, l3, card } = await setup();
    const itemsBefore = await app.call('items.list', { projectId: libre.id });
    const before = await shown(app, libre.id);
    const res = await setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]);
    expect(res.intakeColumnId).toBe(b.id);
    for (const x of [l1, l2, l3]) expect(placementOf(app, x.id)).toBe(a.id);
    expect(await shown(app, libre.id)).toEqual(before);
    // Les cartes ne changent pas : ni rev, ni date, ni étape.
    expect(await app.call('items.list', { projectId: libre.id })).toEqual(itemsBefore);
    // Cartes créées en dehors du tableau (fiche, import, réunion, connecteur : toutes sans rangement) : dans la colonne choisie.
    const created = await card(libre.id, 'Créée par la fiche');
    expect(placementOf(app, created.id)).toBeNull();
    expect((await shown(app, libre.id))['En cours']).toEqual([created.ref]);
    const ev = await events(app, libre.id);
    expect(ev.map((e) => [e.entityKind, e.entityId, summaryOf(e)])).toEqual([['board', libre.id, 'Les cartes nouvelles arrivent maintenant dans « En cours »']]);
  });

  it('idempotence : choisir la colonne qui reçoit déjà ne fait rien, sans erreur ni événement ; rechoisir la première après coup range les cartes sans rangement dans « En cours »', async () => {
    const { app, libre, a, b, l1, l2, l3, card } = await setup();
    await setIntake(app, libre.id, a.id, a.id, []);
    expect(await events(app, libre.id)).toHaveLength(0);
    await setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]);
    await setIntake(app, libre.id, b.id, b.id, []);
    expect(await events(app, libre.id)).toHaveLength(1);
    const created = await card(libre.id, 'Créée ensuite');
    await setIntake(app, libre.id, a.id, b.id, [created.id]);
    expect(placementOf(app, created.id)).toBe(b.id);
    expect((await shown(app, libre.id))['En cours']).toEqual([created.ref]);
  });

  it('règles : colonne archivée, inconnue, d’un autre projet, ancienne colonne fausse, liste périmée — refusées dites, rien d’écrit', async () => {
    const { app, libre, autre, a, b, c, oa, l1, l2, l3 } = await setup();
    const all = [l1.id, l2.id, l3.id];
    const snapshot = JSON.stringify([await get(app, libre.id), (await archiveState(app, libre.id)).intakeColumnId]);
    await app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: c.id });
    expect((await rejected(setIntake(app, libre.id, c.id, a.id, all), 'VALIDATION')).message).toBe('Cette colonne est archivée : choisissez une colonne visible pour recevoir les cartes nouvelles.');
    await app.call('board.restoreColumn', { projectId: libre.id, viewKey: VIEW, id: c.id });
    await rejected(setIntake(app, libre.id, '11111111-1111-4111-8111-111111111111', a.id, all), 'NOT_FOUND');
    await rejected(setIntake(app, libre.id, oa.id, a.id, all), 'NOT_FOUND');
    await rejected(setIntake(app, autre.id, b.id, a.id, all), 'NOT_FOUND');
    await rejected(setIntake(app, libre.id, b.id, oa.id, all), 'NOT_FOUND');
    expect((await rejected(setIntake(app, libre.id, b.id, c.id, all), 'VALIDATION')).message).toBe('La liste a changé, rouvrez le tableau.');
    expect((await rejected(setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id]), 'VALIDATION')).message).toBe('La liste a changé, rouvrez le tableau.');
    expect((await rejected(setIntake(app, libre.id, b.id, a.id, []), 'VALIDATION')).message).toBe('La liste a changé, rouvrez le tableau.');
    expect(JSON.stringify([await get(app, libre.id), (await archiveState(app, libre.id)).intakeColumnId])).toBe(snapshot);
    expect(await events(app, libre.id)).toHaveLength(0);
  });

  it('plus de 500 cartes sans colonne : le réglage est refusé avec la phrase qui dit de ranger d’abord ; la liste de 501 est refusée par le contrat', async () => {
    const { app, libre, a, b, card } = await setup();
    const many: string[] = [];
    for (let i = 0; i < 501; i++) many.push((await card(libre.id, `Sans colonne ${i}`)).id);
    const e = await rejected(setIntake(app, libre.id, b.id, a.id, many.slice(0, 500)), 'VALIDATION');
    expect(e.message).toBe('Plus de 500 cartes n’ont pas de colonne : rangez-en d’abord une partie dans une colonne, puis recommencez.');
    await rejected(setIntake(app, libre.id, b.id, a.id, many), 'VALIDATION');
    expect(await events(app, libre.id)).toHaveLength(0);
  }, 120_000);

  it('la colonne d’accueil ne s’archive pas : la choisie est refusée, l’ancienne devient archivable ; la dernière colonne visible reste protégée', async () => {
    const { app, libre, a, b, c, l1, l2, l3 } = await setup();
    const archive = (id: string) => app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id });
    expect((await rejected(archive(a.id), 'VALIDATION')).message).toBe('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
    await setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]);
    expect((await rejected(archive(b.id), 'VALIDATION')).message).toBe('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
    await archive(a.id);
    await archive(c.id);
    expect((await rejected(archive(b.id), 'VALIDATION')).message).toBe('Gardez au moins une colonne visible.');
    // Les cartes de « À faire » sont archivées avec elle : seule la colonne d'accueil garde les cartes nouvelles.
    expect((await shown(app, libre.id))['En cours']).toEqual([]);
  });

  it('un retrait rejoué d’un poste ancien de la colonne choisie supprime son réglage : repli sur la première colonne non archivée, aucune ligne qui pend', async () => {
    const { app, libre, a, b, c, l1, l2, l3 } = await setup();
    await setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]);
    await replayAsOldPost(app, 'board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: b.id, destinationId: c.id, cardIds: [] });
    expect(app.requireSession().db.all('SELECT * FROM board_intake')).toEqual([]);
    expect((await archiveState(app, libre.id)).intakeColumnId).toBeNull();
    expect((await shown(app, libre.id)).Fait).toEqual([]);
  });

  it('si la colonne choisie est archivée par un rejeu, les cartes nouvelles suivent la première colonne non archivée', async () => {
    const { app, libre, a, b, l1, l2, l3, card } = await setup();
    await setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]);
    await replayAsOldPost(app, 'board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: b.id });
    const created = await card(libre.id, 'Après l’archivage rejoué');
    const view = await shown(app, libre.id);
    expect(view['À faire']).toContain(created.ref);
  });

  it('opérations forgées : formes hostiles, clé en trop, carte d’un autre projet — refusées en entier, rien d’écrit', async () => {
    const { app, libre, a, b, l1, l2, l3, note } = await setup();
    const a1 = (await app.call('items.create', { projectId: (await app.call('projects.list', {})).find((p) => p.name === 'Autre libre')!.id, typeKey: 'action', title: 'Étrangère' }))!;
    const snapshot = JSON.stringify(await get(app, libre.id));
    const all = [l1.id, l2.id, l3.id];
    await expect(setIntake(app, libre.id, b.id, a.id, [...all, a1.id])).rejects.toBeInstanceOf(PosError);
    await expect(setIntake(app, libre.id, b.id, a.id, [...all, note.id])).rejects.toBeInstanceOf(PosError);
    for (const hostile of ['', '../x', '..\\x', '__proto__', 'x'.repeat(10_000), 'a\u0000b']) {
      await expect(setIntake(app, libre.id, hostile, a.id, all)).rejects.toBeInstanceOf(PosError);
      await expect(setIntake(app, libre.id, b.id, hostile, all)).rejects.toBeInstanceOf(PosError);
      await expect(setIntake(app, libre.id, b.id, a.id, [hostile])).rejects.toBeInstanceOf(PosError);
    }
    await expect(app.call('board.setIntakeColumn', { projectId: libre.id, viewKey: VIEW, columnId: b.id, previousId: a.id, cardIds: all, extra: true } as never)).rejects.toBeInstanceOf(PosError);
    await expect(app.call('board.setIntakeColumn', { projectId: libre.id, viewKey: VIEW, columnId: b.id, previousId: a.id, cardIds: l1.id } as never)).rejects.toBeInstanceOf(PosError);
    expect(JSON.stringify(await get(app, libre.id))).toBe(snapshot);
    expect((await archiveState(app, libre.id)).intakeColumnId).toBeNull();
  });

  it('droits : un réglage du projet (Responsable de projet et administrateur) ; Contributeur, Valideur, Observateur refusés', async () => {
    const { app, libre, a, b, l1, l2, l3 } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: p.key === 'administrateur' ? { kind: 'workspace' } : { kind: 'project', projectId: libre.id } });
      accounts[p.key] = acc.id;
    }
    for (const role of ['contributeur', 'valideur', 'observateur']) {
      await app.call('access.selectAccount', { accountId: accounts[role]! });
      await rejected(setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: accounts['responsable-projet']! });
    await setIntake(app, libre.id, b.id, a.id, [l1.id, l2.id, l3.id]);
    await app.call('access.selectAccount', { accountId: accounts.administrateur! });
    expect((await archiveState(app, libre.id)).intakeColumnId).toBe(b.id);
  });
});

describe('règle pure `freeBoardColumns` avec la colonne d’accueil (T4b)', () => {
  const cols = [{ id: 'a', label: 'À faire', rank: '1' }, { id: 'b', label: 'En cours', rank: '2' }];
  const cards = [{ id: 'x', typeKey: 't' }, { id: 'y', typeKey: 't' }, { id: 'z', typeKey: 't' }];
  it('sans paramètre ou paramètre absent : exactement le comportement d’avant (la première colonne)', () => {
    const before = freeBoardColumns(cols, cards, [{ itemId: 'y', columnId: 'b' }]);
    expect(freeBoardColumns(cols, cards, [{ itemId: 'y', columnId: 'b' }], undefined)).toEqual(before);
    expect(freeBoardColumns(cols, cards, [{ itemId: 'y', columnId: 'b' }], undefined, null)).toEqual(before);
    expect(before.columns.map((c) => c.cardIds)).toEqual([['x', 'z'], ['y']]);
  });
  it('avec la colonne d’accueil : les cartes sans rangement ou rangées dans une colonne disparue y vont ; une colonne inconnue : la première', () => {
    const out = freeBoardColumns(cols, cards, [{ itemId: 'y', columnId: 'disparue' }], undefined, 'b');
    expect(out.columns.map((c) => c.cardIds)).toEqual([[], ['x', 'y', 'z']]);
    expect(freeBoardColumns(cols, cards, [], undefined, 'inconnue').columns.map((c) => c.cardIds)).toEqual([['x', 'y', 'z'], []]);
  });
});
