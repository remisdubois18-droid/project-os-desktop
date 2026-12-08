/**
 * État du tableau Kanban (D1B, K-LIBRE, UC-16, UC-42) : lecture des colonnes de ce projet (`board.get`), droits de les régler, et
 * construction des colonnes affichées. Les colonnes sont libres sur tous les projets, quelle que soit la méthode : elles se lisent
 * du tableau, jamais des étapes de la méthode ; l'étape d'une carte n'est qu'un texte sur la carte. Fonctions pures séparées du
 * hook pour l'essai.
 *
 * Repli en lecture seule (compte à lecture limitée, copie partielle) : `board.get` est refusé ou n'existe pas pour ce projet ; l'écran
 * n'appelle donc pas pour voir et se replie : les cartes à étapes sont rangées par étape (colonnes d'après les étapes de la méthode,
 * sans réglage), les autres dans la colonne provisoire « Cartes ». Aucune commande de colonne, aucun déplacement.
 */
import { useMemo } from 'react';
import type { BoardState } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { StateCategory, WorkflowDef } from '../../../../core/contracts/method';
import { visibleColumns } from '../../../../core/domain/board-archive';
import { cutColumnName, fixedBoardColumns, freeBoardColumns, validateColumnLabel, type BoardMode } from '../../../../core/domain/board';
import { effectivePlacements, type StatusLayout } from '../../../../core/domain/board-status';
import { callFor } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { decisionFor, permissionFor, type Permission } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { orderColumn } from './kanban-order';
import { stepNote } from './kanban-columns-messages';

/** Colonne telle que le tableau l'affiche. */
export interface ViewColumn {
  /** Identifiant de la colonne du tableau (`''` : colonne provisoire) ; dans le repli, clé de l'étape qu'elle montre. */
  key: string;
  label: string;
  cards: Item[];
  /** Repli seulement : catégorie de l'étape montrée. */
  category?: StateCategory;
  /** Colonne provisoire d'un tableau sans colonne. */
  provisional?: boolean;
  /** Limite de cartes de la colonne (D2a) ; absente : aucune. Jamais pour la colonne provisoire. */
  limit?: number;
}

export interface BuiltColumns {
  columns: ViewColumn[];
  /** Nom de chaque étape de la méthode (clé d'étape → nom), pour le texte de l'étape sur la carte ; vide sans étapes. */
  stateLabels: Record<string, string>;
}

/** Mention de l'étape d'une carte, en texte : `null` pour une carte sans étape. */
export function stepMention(card: Pick<Item, 'state'>, stateLabels: Readonly<Record<string, string>>): string | null {
  if (card.state === null) return null;
  return stepNote(stateLabels[card.state] ?? card.state);
}

/** Plafond de colonnes créées d'un coup (D1B, `BOARD_CREATE_MAX`) : « Commencer avec les étapes » au-delà est refusé en un coup. */
const START_MAX = 10;

/**
 * Noms des colonnes de l'invitation « Commencer avec les étapes de la méthode » : un par étape, coupés à 60 signes de façon
 * idempotente. `null` : pas d'invitation (pas d'étape, plus de 10 étapes, ou un nom que la règle des noms refuserait).
 */
export function stepColumnNames(workflow: WorkflowDef | null): string[] | null {
  if (!workflow || workflow.states.length === 0 || workflow.states.length > START_MAX) return null;
  const names = workflow.states.map((st) => cutColumnName(st.label));
  return names.every((n) => validateColumnLabel(n).ok) ? names : null;
}

/**
 * T4b : le tableau sans ses colonnes archivées. `board.get` rend toujours les colonnes archivées (`board_columns` n'est pas modifiée) ;
 * c'est ici qu'elles sont écartées, pour tous les consommateurs (colonnes affichées, fenêtre « Colonnes », ajout rapide, menus). Les
 * rangements restent : une carte rangée dans une colonne archivée est masquée avec elle (`hiddenIds`), jamais déplacée.
 */
export function withoutArchivedColumns(board: BoardState | null, archived: ReadonlySet<string>): BoardState | null {
  if (!board || archived.size === 0) return board;
  const columns = visibleColumns(board.columns, archived);
  return {
    ...board,
    columns,
    ...(board.limits ? { limits: board.limits.filter((l) => !archived.has(l.columnKey)) } : {}),
    // l3-6 : une colonne-statut archivée ne reçoit plus de cartes par statut.
    ...(board.statusColumns ? { statusColumns: board.statusColumns.filter((c) => !archived.has(c.columnId)) } : {}),
  };
}

/** Limite de la colonne `key` d'après l'état du tableau (lecture limitée ou copie : aucune). */
const limitOf = (board: BoardState | null, key: string): { limit: number } | Record<string, never> => {
  const found = board?.limits?.find((l) => l.columnKey === key);
  return found ? { limit: found.limit } : {};
};

/**
 * Colonnes affichées. `items` : les éléments des types de la vue. Tableau lu : ses colonnes, ses rangements, ses limites ; une carte
 * sans rangement est dans la première colonne ; sans colonne, une colonne provisoire « Cartes » porte toutes les cartes. Repli
 * (`limited` ou tableau non lu) : voir l'en-tête.
 */
export function buildColumns(args: { mode: BoardMode; workflow: WorkflowDef | null; items: readonly Item[]; board: BoardState | null; limited: boolean; intakeId?: string | null; status?: StatusLayout | null }): BuiltColumns {
  const { items, board } = args;
  const stateLabels = args.workflow ? Object.fromEntries(args.workflow.states.map((st) => [st.key, st.label])) : {};
  if ((args.limited || !board) && args.mode === 'fixed' && args.workflow) {
    const fixed = fixedBoardColumns(args.workflow, []);
    const columns = fixed.shown.map((c): ViewColumn => ({
      key: c.key,
      label: c.label,
      category: c.category,
      cards: orderColumn(items.filter((i) => i.state !== null && c.stateKeys.includes(i.state))),
    }));
    return { columns, stateLabels };
  }
  const read = args.limited || !board ? null : board;
  // l3-6 (D-293) : en mode « Oui », les rangements effectifs de la règle unique du noyau (la même que le service) ; sinon les rangements lus.
  const placements = !read ? [] : args.status?.follows ? effectivePlacements(items, read.placements, args.status) : read.placements;
  const free = freeBoardColumns(read ? read.columns : [], items, placements, undefined, read ? (args.intakeId ?? null) : null);
  const byId = new Map(items.map((i) => [i.id, i]));
  const columns = free.columns.map(
    (c): ViewColumn => ({
      key: c.id,
      label: c.label,
      ...(c.provisional ? { provisional: true } : limitOf(read, c.id)),
      cards: orderColumn(c.cardIds.map((id) => byId.get(id)).filter((i): i is Item => !!i)),
    }),
  );
  return { columns, stateLabels };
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
  /** Colonnes, rangements et limites lus ; `null` : lecture limitée, copie partielle ou vue mélangée. */
  board: BoardState | null;
  limited: boolean;
  /** Repli en lecture seule : compte à lecture limitée ou copie partielle (aucune colonne lue, aucun déplacement). */
  fallback: boolean;
  canArrange: boolean;
  /** Le compte peut régler la limite de cartes d'une colonne (D2a). */
  canLimit: boolean;
  /** l3-6 : le compte peut régler le choix « déplacer une carte change son statut » (droit lu sans trace, projet modifiable). */
  canChooseStatus: boolean;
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
      if (skip) return { read: 'yes' as Permission, arrange: 'no' as Permission, limit: 'no' as Permission, status: 'no' as Permission, board: null as BoardState | null };
      const decided = await decisionFor('board.get', projectId);
      const read = decided.permission;
      if (read !== 'yes') return { read, arrange: 'no' as Permission, limit: 'no' as Permission, status: 'no' as Permission, board: null as BoardState | null };
      const arrange = await permissionFor('board.createColumn', projectId);
      const limit = await permissionFor('board.setLimit', projectId);
      const status = await permissionFor('board.setStatusChoice', projectId);
      return { read, arrange, limit, status, board: await callFor(decided.account, 'board.get', { projectId, viewKey }) };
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
  const canChooseStatus = !readOnly && !skip && q.data?.read === 'yes' && q.data?.status === 'yes';
  return { board: q.data?.board ?? null, limited: access.limited, fallback: access.limited || copy, canArrange: access.canArrange, canLimit, canChooseStatus, ready, reload: q.reload };
}
