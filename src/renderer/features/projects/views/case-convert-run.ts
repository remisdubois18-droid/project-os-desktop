/**
 * Suite « Créer une carte depuis une case » (T7b, UC-16 partiel, UC-37, UC-42), sans React (importable par un essai du projet node : aucun
 * import de `react` ici). Modèle exact : `card-copy-run.ts` — `call` injecté, ne lève jamais, tout échec est dans `failures`. Trois opérations
 * existantes, faites dans un lot par l'écran (DATA-01, D-314 : la carte n'existe que si la case est notée) : (a) `items.create` (même type que la carte d'origine, titre = texte de la case tel quel,
 * champs par `planCaseToCard`) ; (b) rangement juste sous la carte d'origine (`board.placeCard` avec rang, ou `items.reorder` dans la colonne
 * des cartes nouvelles) ; (c) `checklist.markConverted`. **Rien d'autre n'est copié** (pas d'étiquette, pas de commentaire, pas de case).
 * Aucune méthode du serveur ne crée de carte pour une case : un seul chemin de création (`items.create`).
 */
import type { Item } from '../../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { planCaseToCard, type CaseToCardPlan } from '../../../../core/domain/checklist-cases';
import type { CopyCall, CopyFailure, CopyPlacement } from './card-copy-run';
import { UNEXPECTED_FAILURE } from '../../../components/error-messages';

export interface ConvertRights {
  /** `items.create`. */
  create: boolean;
  /** `board.placeCard` (colonne d'arrivée ordinaire). */
  placeCard: boolean;
  /** `items.reorder` (colonne des cartes nouvelles : seul le rang change). */
  reorder: boolean;
  /** `checklist.markConverted`. */
  markConverted: boolean;
}

export type ConvertStage = 'create' | 'place' | 'mark';

export interface ConvertFailure extends Omit<CopyFailure, 'stage'> {
  stage: ConvertStage;
}

export interface ConvertResult {
  /** La carte créée ; `null` si la création a été refusée (rien n'est écrit). */
  item: Item | null;
  /** `true` : la carte est rangée sous son original ; `false` : elle est restée où une carte neuve arrive. */
  placed: boolean;
  /** `true` : la case porte la référence de la carte créée. */
  marked: boolean;
  plan: CaseToCardPlan;
  failures: ConvertFailure[];
}

function failureOf(stage: ConvertStage, e: unknown): ConvertFailure {
  const err = e as { message?: unknown; code?: unknown; details?: { reason?: unknown } | null };
  return {
    stage,
    message: typeof err?.message === 'string' ? err.message : UNEXPECTED_FAILURE,
    code: typeof err?.code === 'string' ? err.code : null,
    reason: typeof err?.details?.reason === 'string' ? err.details.reason : null,
  };
}

/** Droits manquants pour convertir : phrases du manque, vide quand tout est permis. */
export function missingConvertRights(r: ConvertRights, placementWanted: boolean): string[] {
  const out: string[] = [];
  if (!r.create) out.push('créer une carte');
  if (!r.markConverted) out.push('noter la carte sur la case');
  if (placementWanted && !r.placeCard && !r.reorder) out.push('ranger la carte');
  return out;
}

export async function runCaseConvert(
  call: CopyCall,
  card: Pick<Item, 'projectId' | 'typeKey'>,
  type: ObjectTypeDef,
  entry: { id: string; text: string; assignee: string | null; dueOn: string | null },
  placement: CopyPlacement | null,
  rights: ConvertRights,
): Promise<ConvertResult> {
  const plan = planCaseToCard(type, entry);
  const result: ConvertResult = { item: null, placed: false, marked: false, plan, failures: [] };
  let made: Item;
  try {
    made = (await call('items.create', { projectId: card.projectId, typeKey: plan.typeKey, title: plan.title, fields: plan.fields })) as Item;
  } catch (e) {
    result.failures.push(failureOf('create', e));
    return result;
  }
  result.item = made;
  if (placement && placement.rank !== null && (placement.columnId === null ? rights.reorder : rights.placeCard)) {
    try {
      if (placement.columnId === null) await call('items.reorder', { id: made.id, rank: placement.rank });
      else await call('board.placeCard', { itemId: made.id, viewKey: placement.viewKey, columnId: placement.columnId, rank: placement.rank });
      result.placed = true;
    } catch (e) {
      result.failures.push(failureOf('place', e));
    }
  }
  if (rights.markConverted) {
    try {
      await call('checklist.markConverted', { id: entry.id, itemId: made.id });
      result.marked = true;
    } catch (e) {
      result.failures.push(failureOf('mark', e));
    }
  } else result.failures.push({ stage: 'mark', message: 'Vous ne pouvez pas noter la carte sur la case.', code: 'FORBIDDEN', reason: null });
  return result;
}
