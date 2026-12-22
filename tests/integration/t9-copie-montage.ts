/**
 * Montage commun des essais de la copie d'un tableau (T9b) : un espace individuel, un tableau libre (méthode fournie `builtin.board`) bien rempli
 * (colonnes, limites, étiquettes, modèles de carte, cartes avec listes à cocher, commentaire, marque « Terminé », archive, carte supprimée), et
 * **ce que fait l'écran** pour copier (lecture, contenu, plan, suite d'appels) en passant par les mêmes fonctions que lui. Aucun jour courant :
 * toutes les dates sont fixes. Aucun `.tsx`.
 */
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { boardContentFromSource, copyBoardName, planBoardCopy } from '../../src/core/domain/board-copy';
import type { BoardContent } from '../../src/core/domain/board-model';
import { readBoardSource, runBoardCopy, type BoardCopyOptions, type BoardCopyResult } from '../../src/renderer/features/projects/views/board-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

export const VIEW = 'kanban';
export const callOf = (app: BackendApp) => (m: string, p: unknown): Promise<unknown> => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

export async function setupCopy(): Promise<{ env: TestEnv; app: BackendApp } & Awaited<ReturnType<typeof seed>>> {
  const env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return { env, app, ...(await seed(app)) };
}

export async function seed(app: BackendApp, name = 'Source') {
  const project = await app.call('projects.create', { name, code: 'SRC-1', description: 'Le tableau d’origine', methodKey: 'builtin.board' });
  const made = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }, { label: 'Vieilles idées', rank: '00000004V' }] })).columns;
  const col = (label: string) => made.find((c) => c.label === label)!;
  await app.call('board.setLimit', { projectId: project.id, viewKey: VIEW, columnKey: col('En cours').id, limit: 3 });
  await app.call('label.create', { projectId: project.id, name: 'Urgent', color: 'rouge' });
  const labels = (await app.call('label.create', { projectId: project.id, name: 'Idée', color: 'bleu' })).labels;
  const urgent = labels.find((l) => l.name === 'Urgent')!;
  await app.call('board.saveTemplate', { projectId: project.id, typeKey: 'carte', title: 'Compte rendu', fields: { description: 'Modèle' }, labelNames: ['Urgent'], entries: ['Préparer', 'Envoyer'] });
  const card = async (title: string, fields: Record<string, string> = {}) => (await app.call('items.create', { projectId: project.id, typeKey: 'carte', title, fields }))!;
  const a1 = await card('Alice', { echeance: '2026-03-01', description: 'Texte A' });
  const a2 = await card('Bob', { responsable: 'Gil' });
  const b1 = await card('Carole', { debut: '2026-02-01' });
  const old = await card('Archivée');
  const gone = await card('Supprimée');
  const inOldColumn = await card('Dans la colonne archivée');
  await app.call('board.placeCard', { itemId: a1.id, viewKey: VIEW, columnId: col('À faire').id, rank: 'm' });
  await app.call('board.placeCard', { itemId: a2.id, viewKey: VIEW, columnId: col('À faire').id, rank: 'a' });
  await app.call('board.placeCard', { itemId: b1.id, viewKey: VIEW, columnId: col('En cours').id, rank: 'b' });
  await app.call('board.placeCard', { itemId: inOldColumn.id, viewKey: VIEW, columnId: col('Vieilles idées').id, rank: 'c' });
  await app.call('label.attach', { itemId: a1.id, labelId: urgent.id });
  await app.call('checklist.add', { itemId: a1.id, text: 'Première case' });
  await app.call('checklist.add', { itemId: a1.id, text: 'Seconde case' });
  await app.call('checklist.toggle', { id: (await app.call('checklist.list', { itemId: a1.id })).entries[0]!.id, done: true });
  await app.call('comment.add', { itemId: a1.id, text: 'Un commentaire qui ne se copie pas' });
  await app.call('board.setDone', { itemId: b1.id, done: true });
  await app.call('board.archiveCards', { projectId: project.id, viewKey: VIEW, itemIds: [old.id] });
  await app.call('board.archiveColumn', { projectId: project.id, viewKey: VIEW, id: col('Vieilles idées').id });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  await app.call('board.setIntakeColumn', { projectId: project.id, viewKey: VIEW, columnId: col('En cours').id, previousId: col('À faire').id, cardIds: [] });
  return { project, columns: { todo: col('À faire'), doing: col('En cours'), done: col('Fait'), old: col('Vieilles idées') }, cards: { a1, a2, b1, old, gone, inOldColumn }, urgent };
}

export interface CopyOutcome {
  result: BoardCopyResult;
  content: BoardContent;
  name: string;
}

/** Ce que fait l'écran : lit le tableau (lectures seulement), bâtit le contenu et le plan, puis exécute la suite d'appels. */
export async function copyLikeTheScreen(app: BackendApp, sourceId: string, options: { withCards: boolean; name?: string; run?: BoardCopyOptions; maxCards?: number; refuse?: string }): Promise<CopyOutcome> {
  const call: typeof callOf extends (a: never) => infer C ? C : never = async (m, p) => {
    if (m === options.refuse) throw Object.assign(new Error('Refus simulé.'), { code: 'FORBIDDEN' });
    return callOf(app)(m, p);
  };
  const detail = await app.call('projects.get', { id: sourceId });
  const project = detail.project as Project;
  const types = detail.method.definition.objectTypes as ObjectTypeDef[];
  const view = detail.method.definition.views.find((v) => v.kind === 'kanban')!;
  const read = await readBoardSource(callOf(app), { projectId: sourceId, viewKey: view.key, typeKeys: view.typeKeys, types, withCards: options.withCards });
  const made = boardContentFromSource(read);
  if (!made.ok) throw new Error(made.message);
  const planned = planBoardCopy(made.content, options.maxCards === undefined ? {} : { maxCards: options.maxCards });
  if (!planned.ok) throw new Error(planned.message);
  const name = options.name ?? copyBoardName(project.name);
  const result = await runBoardCopy(call, { name, description: project.description, methodKey: project.methodKey, methodVersion: project.methodVersion, viewKey: view.key }, planned.plan, options.run);
  return { result, content: made.content, name };
}

/** Une photographie du tableau d'origine : tout ce que l'on peut lire, pour prouver qu'il est identique octet pour octet. */
export async function snapshot(app: BackendApp, projectId: string): Promise<string> {
  const reads = {
    project: (await app.call('projects.get', { id: projectId })).project,
    board: await app.call('board.get', { projectId, viewKey: VIEW }),
    archive: await app.call('board.getArchive', { projectId, viewKey: VIEW }),
    done: await app.call('board.getDone', { projectId }),
    labels: await app.call('label.get', { projectId }),
    templates: await app.call('board.getTemplates', { projectId }),
    items: await app.call('items.list', { projectId, includeDeleted: true }),
    history: await app.call('history.list', { projectId, limit: 1000 }),
  };
  return JSON.stringify(reads);
}

export type { Item };
