/**
 * Copier une ou plusieurs cartes (T5a, UC-16, UC-37) : droits lus **sans trace** (`permissionFor`, jamais un appel pour voir), lecture
 * du tableau pour ranger la copie sous son original, et enchaînement des copies une par une (`runCardCopy`, sans React). Aucune
 * étape ne change et aucun nombre du projet ne bouge autrement que +1 carte par copie (D-66). « Archivée » se lit par
 * `useArchiveState` et la marque « Terminé » par `useDoneState` : ce fichier ne lit ni l'une ni l'autre directement.
 */
import { useMemo } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { call, callFor, runAtomically, withBatch, type Atomic } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { decisionFor, permissionFor } from '../../../components/permissions';
import { runCardCopy, type CopyCall, type CopyResult, type CopyRights, type PlacementInput, type PlacementPlan } from './card-copy-run';
import { useArchiveState } from './use-archive-state';
import { useDoneState } from './use-done-state';

export interface CopyRightsState {
  /** Créer une carte (`items.create`) : sans ce droit, aucune commande de copie. */
  create: boolean;
  rights: CopyRights;
  ready: boolean;
}

const NONE: CopyRightsState = { create: false, ready: false, rights: { readLabels: false, readChecklist: false, attachLabels: false, addEntries: false, placeCard: false, reorder: false } };

/** Droits de la suite de copie, lus sans trace ; un droit « selon l'élément » (partiel) n'est jamais pris pour acquis. */
export function useCopyRights(projectId: string, skip: boolean): CopyRightsState {
  const q = useQuery(
    async (): Promise<CopyRightsState> => {
      if (skip) return { ...NONE, ready: true };
      const methods = ['items.create', 'label.get', 'label.attach', 'checklist.list', 'checklist.add', 'board.placeCard', 'items.reorder', 'checklist.addList'] as const;
      const [create, readLabels, attachLabels, readChecklist, addEntries, placeCard, reorder, addLists] = await Promise.all(methods.map((m) => permissionFor(m, projectId)));
      const yes = (p: string | undefined): boolean => p === 'yes';
      return {
        ready: true,
        create: yes(create),
        rights: { readLabels: yes(readLabels), attachLabels: yes(attachLabels), readChecklist: yes(readChecklist), addEntries: yes(addEntries), addLists: yes(addLists), placeCard: yes(placeCard), reorder: yes(reorder) },
      };
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? NONE;
}

export interface CopyBoardInput {
  /** Données pour ranger la copie ; `null` : aucun tableau lisible (la copie n'est pas rangée). */
  input: PlacementInput | null;
  viewKey: string | null;
  ready: boolean;
}

/**
 * Le tableau où ranger la copie d'une carte ouverte depuis sa fiche : la première vue Kanban du projet dont les types contiennent
 * celui de la carte. Aucun tableau, ou un tableau que le compte ne lit pas : `input` est `null` et la copie n'est pas rangée.
 */
export function useCopyBoard(projectId: string, def: MethodDefinition, typeKey: string, items: readonly Item[], enabled: boolean): CopyBoardInput {
  const view = def.views.find((v) => v.kind === 'kanban' && v.typeKeys.includes(typeKey)) ?? null;
  const viewKey = view?.key ?? null;
  const archive = useArchiveState({ projectId, viewKey: viewKey ?? undefined, readOnly: true, copy: false, skip: !enabled || viewKey === null });
  const done = useDoneState({ projectId, readOnly: true, copy: !enabled || viewKey === null });
  const board = useQuery(
    async () => {
      if (!enabled || viewKey === null) return null;
      // Compte épinglé (D-116, CORR-COURSE-COMPTE) : une lecture préparée sous un compte n'aboutit jamais sous un autre.
      const decided = await decisionFor('board.get', projectId);
      if (decided.permission !== 'yes') return null;
      return callFor(decided.account, 'board.get', { projectId, viewKey });
    },
    [projectId, viewKey, enabled],
    (notices) => notices.some((n) => n.projectId === projectId),
  );
  return useMemo(() => {
    const state = board.data ?? null;
    if (!view || !state || state.mode !== 'free' || archive.limited) return { input: null, viewKey, ready: board.data !== undefined && archive.ready };
    return {
      viewKey,
      ready: archive.ready,
      input: {
        viewKey: view.key,
        columns: state.columns,
        placements: state.placements,
        limits: (state.limits ?? []).map((l) => ({ columnKey: l.columnKey, limit: l.limit })),
        archivedColumnIds: archive.archivedColumns,
        archivedCardIds: archive.archivedCards,
        intakeId: archive.intakeId,
        items: items.filter((i) => view.typeKeys.includes(i.typeKey)),
        doneIds: new Set(done.rows.map((d) => d.itemId)),
      },
    };
  }, [board.data, view, viewKey, archive.limited, archive.ready, archive.archivedColumns, archive.archivedCards, archive.intakeId, items, done.rows]);
}

/** Une copie de carte entière : la carte et toutes ses étiquettes et cases (un rangement manqué la laisse où arrivent les cartes nouvelles). */
export const cardCopyComplete = (r: CopyResult): boolean => !!r.item && r.failures.every((f) => f.stage === 'place');

/**
 * Copie les cartes une par une, dans l'ordre, **en entier ou pas du tout** quand `atomic` est donné (DATA-01, D-314 ; l'écran, par défaut, passe
 * le lot de l'écran) : une carte incomplète (création, étiquette ou case refusée) annule toutes les copies de la sélection, et le résultat s'arrête
 * à elle, sans carte créée. Sans `atomic` (essais avec un faux `callFn`) : une création refusée arrête la suite (les copies déjà faites existent),
 * un échec d'étiquette ou de case est dit pour la carte concernée.
 */
export async function copyCards(
  items: readonly { item: Item; type: ObjectTypeDef }[],
  plan: PlacementPlan | null,
  rights: CopyRights,
  onEach?: (done: number, result: CopyResult) => void,
  callFn?: CopyCall,
  atomic: Atomic<CopyCall> | undefined = callFn ? undefined : (withBatch as unknown as Atomic<CopyCall>),
): Promise<CopyResult[]> {
  const run = async (c: CopyCall): Promise<CopyResult[]> => {
    const results: CopyResult[] = [];
    for (const { item, type } of items) {
      const result = await runCardCopy(c, item, type, plan?.byOriginal.get(item.id) ?? null, rights);
      results.push(result);
      if (!atomic) onEach?.(results.length, result);
      if (!result.item || (atomic && !cardCopyComplete(result))) break;
    }
    return results;
  };
  const base: CopyCall = callFn ?? ((m, p) => (call as (m: string, p: unknown) => Promise<unknown>)(m, p));
  const { result, rolledBack } = await runAtomically(atomic, base, run, (rs) => rs.length === items.length && rs.every(cardCopyComplete));
  const out = rolledBack ? result.map((r) => ({ ...r, item: null, placed: false, labelsDone: 0, entriesDone: 0 })) : result;
  if (atomic) out.forEach((r, i) => onEach?.(i + 1, r));
  return out;
}
