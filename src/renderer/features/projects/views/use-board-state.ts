/**
 * État du tableau Kanban (D1B, UC-16, UC-42) : lecture des colonnes de ce projet (`board.get`), droits de les régler, et
 * construction des colonnes affichées pour les deux modes. Fonctions pures séparées du hook pour l'essai.
 *
 * Lecture limitée (compte limité à un type, à des objets ou par une règle) : `board.get` est refusé par le noyau, voulu ; l'écran
 * n'appelle donc pas pour voir (`permissionFor` ne laisse aucun refus inscrit) et se replie : un tableau à étapes montre les
 * colonnes de la méthode sans réglage ni masquage, un tableau libre la colonne provisoire « Cartes ».
 */
import { useMemo } from 'react';
import type { BoardState } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { StateCategory, WorkflowDef } from '../../../../core/contracts/method';
import { fixedBoardColumns, freeBoardColumns, hiddenSummary, type BoardMode, type DisplaySetting } from '../../../../core/domain/board';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { permissionFor, type Permission } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { orderColumn } from './kanban-order';
import { mergedHostNote } from './kanban-columns-messages';

/** Colonne telle que le tableau l'affiche, quel que soit le mode. */
export interface ViewColumn {
  /** Clé d'étape (mode fixe) ou identifiant de la colonne (mode libre ; `''` : colonne provisoire). */
  key: string;
  label: string;
  cards: Item[];
  /** Mode fixe : catégorie, nom de la méthode, étapes montrées (la sienne d'abord) et regroupement. */
  category?: StateCategory;
  methodLabel?: string;
  renamed?: boolean;
  stateKeys?: string[];
  /** Mode libre : colonne provisoire d'un tableau sans colonne. */
  provisional?: boolean;
  /** Limite de cartes de la colonne (D2a) ; absente : aucune. Jamais pour la colonne provisoire. */
  limit?: number;
}

/** Nom affiché d'une étape de la méthode, quelle que soit la colonne qui la montre (regroupée comprise). */
export interface StateName {
  label: string;
  methodLabel: string;
  renamed: boolean;
}

export interface BuiltColumns {
  columns: ViewColumn[];
  hidden: { columns: number; cards: number };
  /** Mode fixe : nom affiché de chaque étape (clé d'étape → nom) ; vide en mode libre. */
  states: Record<string, StateName>;
  stateLabels: Record<string, string>;
}

/**
 * Mention de l'étape d'une carte dans une colonne qui en accueille d'autres (regroupement) : chaque carte garde son étape
 * visible. `null` pour une colonne qui ne montre qu'une étape.
 */
export function stepMention(column: Pick<ViewColumn, 'stateKeys'>, card: Pick<Item, 'state'>, stateLabels: Readonly<Record<string, string>>): string | null {
  if (!column.stateKeys || column.stateKeys.length < 2 || card.state === null) return null;
  return mergedHostNote(stateLabels[card.state] ?? card.state);
}

/** Limite de la colonne `key` d'après l'état du tableau (lecture limitée ou copie : aucune). */
const limitOf = (board: BoardState | null, key: string): { limit: number } | Record<string, never> => {
  const found = board?.limits?.find((l) => l.columnKey === key);
  return found ? { limit: found.limit } : {};
};

const toSetting = (d: BoardState['display'][number]): DisplaySetting => ({ stateKey: d.stateKey, label: d.label, hidden: d.hidden, rank: d.rank, mergedInto: d.mergedInto });

/**
 * Colonnes affichées. `items` : les éléments des types de la vue. Lecture limitée ou état non lu : mode fixe = colonnes de la
 * méthode sans réglage ; mode libre = colonne provisoire qui porte toutes les cartes lues.
 */
export function buildColumns(args: { mode: BoardMode; workflow: WorkflowDef | null; items: readonly Item[]; board: BoardState | null; limited: boolean }): BuiltColumns {
  const { items, board } = args;
  if (args.mode === 'fixed' && args.workflow) {
    const settings = args.limited || !board ? [] : board.display.map(toSetting);
    const fixed = fixedBoardColumns(args.workflow, settings);
    const columns = fixed.shown.map((c): ViewColumn => ({
      key: c.key,
      label: c.label,
      category: c.category,
      methodLabel: c.methodLabel,
      renamed: c.renamed,
      stateKeys: c.stateKeys,
      ...(args.limited ? {} : limitOf(board, c.key)),
      cards: orderColumn(items.filter((i) => i.state !== null && c.stateKeys.includes(i.state))),
    }));
    const states = Object.fromEntries(fixed.all.map((c) => [c.key, { label: c.label, methodLabel: c.methodLabel, renamed: c.renamed }]));
    return { columns, hidden: hiddenSummary(fixed.hidden, items), states, stateLabels: Object.fromEntries(fixed.all.map((c) => [c.key, c.label])) };
  }
  const free = freeBoardColumns(args.limited || !board ? [] : board.columns, items, args.limited || !board ? [] : board.placements);
  const byId = new Map(items.map((i) => [i.id, i]));
  const columns = free.columns.map(
    (c): ViewColumn => ({
      key: c.id,
      label: c.label,
      ...(c.provisional ? { provisional: true } : args.limited ? {} : limitOf(board, c.id)),
      cards: orderColumn(c.cardIds.map((id) => byId.get(id)).filter((i): i is Item => !!i)),
    }),
  );
  return { columns, hidden: { columns: 0, cards: 0 }, states: {}, stateLabels: {} };
}

/**
 * Lecture et réglage possibles. Lecture seule (copie partielle, projet clôturé ou archivé) : jamais de réglage. Droit de lecture
 * partiel ou refusé : repli (`limited`), jamais de réglage. Droit de régler partiel ou refusé : lecture sans réglage.
 */
export function boardAccess(a: { readOnly: boolean; read: Permission; arrange: Permission }): { limited: boolean; canArrange: boolean } {
  const limited = a.read !== 'yes';
  return { limited, canArrange: !a.readOnly && !limited && a.arrange === 'yes' };
}

/** Droit de régler la limite de cartes : lecture complète, droit acquis, projet actif (jamais en copie partielle ni lecture limitée). */
export function limitAccess(a: { readOnly: boolean; read: Permission; limit: Permission }): boolean {
  return !a.readOnly && a.read === 'yes' && a.limit === 'yes';
}

export interface BoardUiState {
  /** Réglages et colonnes lus ; `null` : lecture limitée, copie partielle ou mode mélangé. */
  board: BoardState | null;
  limited: boolean;
  canArrange: boolean;
  /** Le compte peut régler la limite de cartes d'une colonne (D2a). */
  canLimit: boolean;
  /** Faux jusqu'à la première lecture : l'écran n'affiche pas un tableau sans réglages qui se corrigerait aussitôt. */
  ready: boolean;
  reload: () => void;
}

export function useBoardState(ctx: ProjectContext, viewKey: string, mode: BoardMode, readOnly: boolean): BoardUiState {
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const skip = copy || mode === 'mixed';
  // Une seule lecture : droits d'abord (sans trace de refus), puis l'état du tableau si le compte peut le lire. Relue quand le
  // tableau change (notice du genre `board`) ou quand les comptes ou les droits changent.
  const q = useQuery(
    async () => {
      if (skip) return { read: 'yes' as Permission, arrange: 'no' as Permission, limit: 'no' as Permission, board: null as BoardState | null };
      const read = await permissionFor('board.get', projectId);
      if (read !== 'yes') return { read, arrange: 'no' as Permission, limit: 'no' as Permission, board: null as BoardState | null };
      const arrange = await permissionFor(mode === 'fixed' ? 'board.setDisplay' : 'board.createColumn', projectId);
      const limit = await permissionFor('board.setLimit', projectId);
      return { read, arrange, limit, board: await call('board.get', { projectId, viewKey }) };
    },
    [projectId, viewKey, mode, skip],
    (notices) => notices.some((n) => (n.entityKind === 'board' && n.projectId === projectId) || n.entityKind.startsWith('access')),
  );
  const access = useMemo(
    () => boardAccess({ readOnly: readOnly || skip, read: q.data?.read ?? 'yes', arrange: q.data?.arrange ?? 'no' }),
    [readOnly, skip, q.data],
  );
  // Prêt dès la première lecture (réussie ou non : une erreur de lecture se replie sur les colonnes de la méthode).
  const ready = skip || q.data !== undefined || q.error !== null;
  const canLimit = limitAccess({ readOnly: readOnly || skip, read: q.data?.read ?? 'yes', limit: q.data?.limit ?? 'no' });
  return { board: q.data?.board ?? null, limited: access.limited, canArrange: access.canArrange, canLimit, ready, reload: q.reload };
}
