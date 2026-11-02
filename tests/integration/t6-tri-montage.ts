/**
 * Montage commun des essais du tri d'une colonne (T6b) : un espace, deux projets libres, des cartes avec échéance, et le calcul que l'écran
 * fait (lecture du tableau, de l'archive et des cartes, puis `planSort`). Aucun jour courant : toutes les dates sont fixes.
 */
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareFreeColumns } from '../../src/core/domain/board';
import { intakeColumnId } from '../../src/core/domain/board-archive';
import { planSort, type SortCard, type SortKind } from '../../src/core/domain/board-sort';
import { testEnv, type TestEnv } from '../helpers/backend';

export const VIEW = 'kanban';
export const WS = { kind: 'workspace' } as const;

export async function publishFree(app: BackendApp, key: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

/** Les cartes affichées d'une colonne, telles que l'écran les lit (types du tableau, ni supprimées ni archivées, sans rangement = colonne des cartes nouvelles). */
export async function columnCards(app: BackendApp, projectId: string, columnId: string): Promise<SortCard[]> {
  const board = await app.call('board.get', { projectId, viewKey: VIEW });
  const archive = await app.call('board.getArchive', { projectId, viewKey: VIEW });
  const archivedCols = new Set(archive.columns.map((c) => c.columnId));
  const archivedCards = new Set(archive.cards.map((c) => c.itemId));
  const sorted = [...board.columns].sort(compareFreeColumns);
  const intake = intakeColumnId(sorted, archivedCols, archive.intakeColumnId);
  const placed = new Map(board.placements.map((p) => [p.itemId, p.columnId]));
  const known = new Set(sorted.map((c) => c.id));
  const items = await app.call('items.list', { projectId });
  return items
    .filter((i) => i.typeKey === 'action' && !i.deletedAt && !archivedCards.has(i.id))
    .filter((i) => {
      const at = placed.get(i.id);
      return (at !== undefined && known.has(at) ? at : intake) === columnId;
    })
    .map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: typeof i.fields.echeance === 'string' ? i.fields.echeance : null }));
}

/** Ce que fait l'écran : lit la colonne, calcule le plan, l'envoie. Rend la réponse du service, ou `null` quand la colonne est déjà dans cet ordre. */
export async function sortLikeTheScreen(app: BackendApp, projectId: string, columnId: string, kind: SortKind) {
  const plan = planSort(await columnCards(app, projectId, columnId), kind);
  if (!plan.ok) throw new Error(plan.message);
  if (plan.same) return { plan, result: null };
  return { plan, result: await app.call('board.sortColumn', { projectId, viewKey: VIEW, columnId, criterion: kind, cards: plan.cards }) };
}

export async function orderOf(app: BackendApp, projectId: string, columnId: string): Promise<string[]> {
  const cards = await columnCards(app, projectId, columnId);
  return [...cards].sort((a, b) => ((a.rank ?? '') < (b.rank ?? '') ? -1 : (a.rank ?? '') > (b.rank ?? '') ? 1 : 0) || a.ref.localeCompare(b.ref, 'fr', { numeric: true })).map((c) => c.title);
}

export async function setupSort(): Promise<{ env: TestEnv; app: BackendApp } & Awaited<ReturnType<typeof seed>>> {
  const env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app, 'essai.libre');
  return { env, app, ...(await seed(app)) };
}

async function seed(app: BackendApp) {
  const mk = async (name: string) => {
    const project = await app.call('projects.create', { name, methodKey: 'essai.libre' });
    const [a, b, c] = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
    return { project, a: a!, b: b!, c: c! };
  };
  const one = await mk('Un');
  const two = await mk('Deux');
  const card = async (projectId: string, title: string, fields: Record<string, string> = {}, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title, fields }))!;
  // Colonne « À faire » (cartes sans rangement) : trois cartes, titres à l'envers de l'ordre de création, échéances inégales.
  const charlie = await card(one.project.id, 'Charlie', { echeance: '2026-03-01' });
  const alice = await card(one.project.id, 'Alice', { echeance: '2026-01-01' });
  const bob = await card(one.project.id, 'Bob');
  const note = await card(one.project.id, 'Une note', {}, 'note');
  const foreign = await card(two.project.id, 'Carte d’un autre projet');
  const elsewhere = await card(one.project.id, 'Dans En cours');
  await app.call('board.placeCard', { itemId: elsewhere.id, viewKey: VIEW, columnId: one.b.id });
  return { one, two, charlie, alice, bob, note, foreign, elsewhere, card };
}

/* ------------------------------------------------------------------------------------------------ Copier une colonne (T6c) */

import type { Item } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { copyCardRanks, copyColumnName, rankAfterSource } from '../../src/core/domain/board-arrange';
import { displayOrder } from '../../src/core/domain/board-sort';
import { runCardCopy, type CopyCall, type CopyResult, type CopyRights } from '../../src/renderer/features/projects/views/card-copy-run';

export const ALL_RIGHTS: CopyRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, placeCard: true, reorder: true };
export const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

/**
 * Ce que fait l'écran pour « Copier la colonne » : le nom (« Copie de X »), le rang à droite de la source, `board.copyColumn` ; puis, pour
 * « avec ses cartes », le moteur de copie d'une carte de T5 (`runCardCopy`), carte par carte, vers la colonne neuve. Aucune règle de copie de carte ici.
 */
export async function copyLikeTheScreen(app: BackendApp, projectId: string, sourceId: string, withCards: boolean, rights: CopyRights = ALL_RIGHTS, name?: string) {
  const board = await app.call('board.get', { projectId, viewKey: VIEW });
  const source = board.columns.find((c) => c.id === sourceId)!;
  const rank = rankAfterSource(board.columns, sourceId);
  if (!rank.ok) throw new Error(rank.message);
  const { id } = await app.call('board.copyColumn', { projectId, viewKey: VIEW, sourceId, label: name ?? copyColumnName(source.label), rank: rank.rank });
  const results: CopyResult[] = [];
  if (withCards) {
    const detail = await app.call('projects.get', { id: projectId });
    const types = detail.method.definition.objectTypes as ObjectTypeDef[];
    const cards = displayOrder(await columnCards(app, projectId, sourceId));
    const ranks = copyCardRanks(cards);
    const items = (await app.call('items.list', { projectId })) as Item[];
    for (const c of cards) {
      const item = items.find((i) => i.id === c.id)!;
      const result = await runCardCopy(callOf(app), item, types.find((t) => t.key === item.typeKey)!, { viewKey: VIEW, columnId: id, rank: ranks.get(c.id)! }, rights);
      results.push(result);
      if (!result.item) break;
    }
  }
  return { id, results };
}
