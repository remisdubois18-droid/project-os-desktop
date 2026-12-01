/**
 * Suite de copie d'un tableau (T9b, UC-04, UC-05, UC-37, UC-42) : **une suite d'opérations existantes**, pilotée ici, sans React, avec `call`
 * injecté (un essai d'intégration la rejoue contre le vrai module avec deux postes ; **aucune méthode de copie n'existe côté serveur**).
 * Un seul moteur pour les deux sources : un tableau vivant et un modèle de tableau donnent le même plan (`core/domain/board-copy.ts`).
 *
 * Ordre fixe : (1) `projects.create` (nom, description, champs de la fiche, **sans code**) ; (2) colonnes (`board.createColumns`, 10 par appel) ;
 * (3) limites (`board.setLimit`) ; (4) étiquettes (`label.create`) ; (5) modèles de carte (`board.saveTemplate`) ; (6) cartes, colonne par colonne
 * dans l'ordre d'affichage : `items.create`, rangement à rang absolu (`board.placeCard`, ou `items.reorder` sans colonne), étiquettes posées
 * **par leur nom** (`label.attach`), listes à cocher décochées (`checklist.addList` puis `checklist.add`) ; (7) la colonne des cartes nouvelles
 * (`board.setIntakeColumn`, identifiant de la colonne **neuve**). Ce que l'on copie d'une carte est la recette de T5 (`copyRecipe`), déjà
 * appliquée en amont par `boardContentFromSource` : aucune règle de copie de carte n'est écrite ici.
 *
 * **Non atomique, et dit** : un échec ou un arrêt laisse un projet partiel que la personne ouvre, complète ou supprime ; le tableau d'origine
 * n'est jamais touché (cette suite ne l'appelle pas). Ne lève jamais : tout est dans le résultat.
 */
import type { BoardArchiveState, BoardState, BoardTemplatesState } from '../../../../core/contracts/api/boards';
import type { Checklist, ChecklistCounts } from '../../../../core/contracts/api/checklists';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { FieldValues, Item, Project } from '../../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import type { BoardCopyPlan, SourceInput } from '../../../../core/domain/board-copy';
import type { CopyList } from '../../../../core/domain/card-copy';
import { SOURCE_UNREAD } from '../../../../core/domain/project-copy';
import { wholeProjectReadable } from '../../../../core/finance/earned-value';

export type BoardCopyCall = (method: string, params: unknown) => Promise<unknown>;

export type BoardCopyStage = 'project' | 'columns' | 'limits' | 'labels' | 'templates' | 'cards' | 'intake';

export interface BoardCopyTarget {
  name: string;
  description: string;
  methodKey: string;
  /** Vide : la dernière version publiée de la méthode (comme « Nouveau tableau »). */
  methodVersion: string;
  /** Champs de la fiche du projet qui se copient (déjà filtrés par l'écran). */
  fields?: FieldValues | undefined;
  viewKey: string;
}

export interface BoardCopyFailure {
  stage: BoardCopyStage;
  message: string;
  code: string | null;
  reason: string | null;
}

export interface BoardCopyProgress {
  stage: BoardCopyStage;
  cardsDone: number;
  cardsTotal: number;
}

export interface BoardCopyResult {
  /** Le projet neuf ; `null` si sa création a été refusée (rien n'est écrit). */
  project: Project | null;
  stopped: boolean;
  failure: BoardCopyFailure | null;
  columnsDone: number;
  columnsTotal: number;
  limitsDone: number;
  limitsTotal: number;
  labelsDone: number;
  labelsTotal: number;
  templatesDone: number;
  templatesTotal: number;
  cardsDone: number;
  cardsTotal: number;
  /** `true` : la colonne des cartes nouvelles est reportée (ou n'avait pas à l'être). */
  intakeDone: boolean;
  /** Un tableau complet : rien ne manque. */
  complete: boolean;
}

export interface BoardCopyOptions {
  /** Relu avant chaque carte et chaque étape : vrai = arrêter proprement. */
  shouldStop?: () => boolean;
  onProgress?: (p: BoardCopyProgress) => void;
  /** Méthodes que les droits (lus sans trace, sur le projet neuf) refusent : la suite ne les appelle jamais et le dit. */
  denied?: ReadonlySet<string> | undefined;
  /** Droit de `checklist.addList` : sinon les cases vont dans la liste « Liste à cocher » que la première case crée. */
  addLists?: boolean;
  /** Lu après la création du projet : droits sur le projet neuf. Rend les méthodes refusées (par exemple en équipe, selon le rôle). */
  afterCreate?: (project: Project) => Promise<ReadonlySet<string>>;
}

class Stop extends Error {}

function failureOf(stage: BoardCopyStage, e: unknown): BoardCopyFailure {
  const err = e as { message?: unknown; code?: unknown; details?: { reason?: unknown } | null };
  return {
    stage,
    message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.',
    code: typeof err?.code === 'string' ? err.code : null,
    reason: typeof err?.details?.reason === 'string' ? err.details.reason : null,
  };
}

const FORBIDDEN_TEXT = 'Vous n’avez pas le droit de faire cette étape sur le tableau neuf.';

/** Copie un plan vers un projet neuf. Ne lève jamais. */
export async function runBoardCopy(call: BoardCopyCall, target: BoardCopyTarget, plan: BoardCopyPlan, options: BoardCopyOptions = {}): Promise<BoardCopyResult> {
  const result: BoardCopyResult = {
    project: null,
    stopped: false,
    failure: null,
    columnsDone: 0,
    columnsTotal: plan.columns.length,
    limitsDone: 0,
    limitsTotal: plan.columns.filter((c) => c.limit !== null).length,
    labelsDone: 0,
    labelsTotal: plan.labels.length,
    templatesDone: 0,
    templatesTotal: plan.templates.length,
    cardsDone: 0,
    cardsTotal: plan.cards.length,
    intakeDone: false,
    complete: false,
  };
  const stop = options.shouldStop ?? (() => false);
  let denied: ReadonlySet<string> = options.denied ?? new Set();
  let stage: BoardCopyStage = 'project';
  const progress = (): void => options.onProgress?.({ stage, cardsDone: result.cardsDone, cardsTotal: result.cardsTotal });
  const check = (method: string): void => {
    if (stop()) throw new Stop();
    if (denied.has(method)) throw Object.assign(new Error(FORBIDDEN_TEXT), { code: 'FORBIDDEN' });
  };
  try {
    check('projects.create');
    progress();
    const project = (await call('projects.create', {
      name: target.name,
      description: target.description,
      methodKey: target.methodKey,
      ...(target.methodVersion !== '' ? { methodVersion: target.methodVersion } : {}),
      ...(target.fields && Object.keys(target.fields).length > 0 ? { fields: target.fields } : {}),
    })) as Project;
    result.project = project;
    if (options.afterCreate) denied = new Set([...denied, ...(await options.afterCreate(project))]);
    const projectId = project.id;

    stage = 'columns';
    progress();
    const columnIds = new Map<string, string>();
    for (const batch of plan.columnBatches) {
      check('board.createColumns');
      const state = (await call('board.createColumns', { projectId, viewKey: target.viewKey, columns: batch.map((c) => ({ label: c.name, rank: c.rank })) })) as BoardState;
      for (const c of state.columns) columnIds.set(c.rank, c.id);
      result.columnsDone += batch.length;
    }
    const idOfColumn = (index: number): string => {
      const id = columnIds.get(plan.columns[index]!.rank);
      if (id === undefined) throw new Error('Une colonne du tableau neuf est introuvable.');
      return id;
    };

    stage = 'limits';
    progress();
    for (let i = 0; i < plan.columns.length; i++) {
      const limit = plan.columns[i]!.limit;
      if (limit === null) continue;
      check('board.setLimit');
      await call('board.setLimit', { projectId, viewKey: target.viewKey, columnKey: idOfColumn(i), limit });
      result.limitsDone += 1;
    }

    stage = 'labels';
    progress();
    const labelIds = new Map<string, string>();
    for (const l of plan.labels) {
      check('label.create');
      const state = (await call('label.create', { projectId, name: l.name, color: l.color })) as LabelState;
      for (const made of state.labels) labelIds.set(made.name, made.id);
      result.labelsDone += 1;
    }

    stage = 'templates';
    progress();
    for (const t of plan.templates) {
      check('board.saveTemplate');
      await call('board.saveTemplate', { projectId, typeKey: t.typeKey, title: t.title, fields: t.fields, labelNames: t.labelNames, entries: t.entries });
      result.templatesDone += 1;
    }

    stage = 'cards';
    progress();
    for (const card of plan.cards) {
      check('items.create');
      const item = (await call('items.create', { projectId, typeKey: card.typeKey, title: card.title, fields: card.fields })) as Item;
      if (card.column === null) {
        check('items.reorder');
        await call('items.reorder', { id: item.id, rank: card.rank });
      } else {
        check('board.placeCard');
        await call('board.placeCard', { itemId: item.id, viewKey: target.viewKey, columnId: idOfColumn(card.column), rank: card.rank });
      }
      for (const name of card.labelNames) {
        check('label.attach');
        const labelId = labelIds.get(name);
        if (labelId === undefined) throw new Error('Une étiquette du tableau neuf est introuvable.');
        await call('label.attach', { itemId: item.id, labelId });
      }
      for (const list of card.lists) {
        if (denied.has('checklist.addList') || options.addLists === false) {
          for (const text of list.entries) {
            check('checklist.add');
            await call('checklist.add', { itemId: item.id, text });
          }
          continue;
        }
        check('checklist.addList');
        const made = (await call('checklist.addList', { itemId: item.id, title: list.title })) as Checklist;
        const listId = made.lists[made.lists.length - 1]!.id;
        for (const text of list.entries) {
          check('checklist.add');
          await call('checklist.add', { itemId: item.id, text, listId });
        }
      }
      result.cardsDone += 1;
      progress();
    }

    stage = 'intake';
    progress();
    if (plan.intake !== null) {
      check('board.setIntakeColumn');
      // La première colonne (par défaut) reçoit les cartes nouvelles tant que rien n'est choisi : c'est « l'ancienne » colonne d'accueil.
      await call('board.setIntakeColumn', { projectId, viewKey: target.viewKey, columnId: idOfColumn(plan.intake), previousId: idOfColumn(0), cardIds: [] });
    }
    result.intakeDone = true;
    result.complete = true;
  } catch (e) {
    if (e instanceof Stop) result.stopped = true;
    else result.failure = failureOf(stage, e);
  }
  return result;
}

/* ------------------------------------------------------------------------------------------------------ Lire le tableau d'origine */

/**
 * Lit ce qu'il faut du tableau d'origine (lectures seulement : le tableau d'origine n'est jamais modifié). L'appelant a établi que le compte
 * **lit tout le projet** (sinon l'entrée n'est pas offerte) ; les listes à cocher ne sont lues que pour les cartes qui en ont (`checklist.counts`).
 * EQUIPE-DROITS, relance 1 de 1b, décision (f) : la suite le vérifie elle-même avant toute lecture — aperçu des droits (`access.myPermissions`,
 * toujours permise, sans trace), prédicat unique `wholeProjectReadable` (`items.list` **et** `items.get` entiers). Un compte qui liste tout sans
 * tout lire ne copierait que les cartes qu'il lit : refus, avec la phrase de la copie d'un projet (`SOURCE_UNREAD`) ; rien n'est lu ni écrit.
 */
export async function readBoardSource(call: BoardCopyCall, input: { projectId: string; viewKey: string; typeKeys: readonly string[]; types: readonly ObjectTypeDef[]; withCards: boolean }): Promise<SourceInput> {
  const { projectId, viewKey } = input;
  const mine = (await call('access.myPermissions', { projectId })) as { account?: unknown; capabilities: readonly { method: string; decision: string }[] };
  if (!wholeProjectReadable({ account: mine.account ?? null, capabilities: mine.capabilities })) throw new Error(SOURCE_UNREAD);
  const board = (await call('board.get', { projectId, viewKey })) as BoardState;
  const archive = (await call('board.getArchive', { projectId, viewKey })) as BoardArchiveState;
  const labels = (await call('label.get', { projectId })) as LabelState;
  const templates = (await call('board.getTemplates', { projectId })) as BoardTemplatesState;
  const items = input.withCards ? ((await call('items.list', { projectId })) as Item[]) : [];
  const listsOf = new Map<string, CopyList[]>();
  if (input.withCards && items.length > 0) {
    const counts = (await call('checklist.counts', { projectId })) as ChecklistCounts;
    for (const item of items) {
      if (item.deletedAt !== null || (counts.counts[item.id]?.total ?? 0) === 0) continue;
      const type = input.types.find((t) => t.key === item.typeKey);
      if (!type?.traits.includes('action')) continue;
      const list = (await call('checklist.list', { itemId: item.id })) as Checklist;
      listsOf.set(item.id, [...list.lists].sort((a, b) => a.position - b.position).map((l) => ({ title: l.title, entries: [...l.entries].sort((a, b) => a.position - b.position).map((e) => e.text) })));
    }
  }
  return {
    items: items.map((i) => ({ id: i.id, typeKey: i.typeKey, title: i.title, fields: i.fields, rank: i.rank, ref: i.ref, deletedAt: i.deletedAt })),
    types: input.types,
    columns: board.columns,
    placements: board.placements,
    limits: (board.limits ?? []).map((l) => ({ columnKey: l.columnKey, limit: l.limit })),
    archivedColumnIds: new Set(archive.columns.map((c) => c.columnId)),
    archivedCardIds: new Set(archive.cards.map((c) => c.itemId)),
    intakeId: archive.intakeColumnId,
    labels: labels.labels,
    assignments: labels.assignments,
    templates: templates.templates.map((t) => ({ typeKey: t.typeKey, title: t.title, usable: t.usable, fields: t.fields, labelNames: t.labelNames, entries: t.entries, archivedAt: t.archivedAt })),
    listsOf,
    typeKeys: input.typeKeys,
    withCards: input.withCards,
  };
}
