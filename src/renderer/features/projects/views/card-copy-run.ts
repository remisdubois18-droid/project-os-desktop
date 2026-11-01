/**
 * Suite de copie d'une carte (T5a, UC-16, UC-37, UC-42) : une suite d'opérations **existantes**, pilotée ici, sans React, avec `call`
 * injecté (un essai d'intégration la rejoue contre le vrai module avec deux postes ; aucune méthode de copie n'existe côté serveur).
 *
 * Ordre fixe : (a) lire avant d'écrire (étiquettes et liste à cocher de la carte, **seulement si le droit est acquis**) ;
 * (b) `items.create` ; (c) rangement juste sous l'original (`items.reorder` dans la colonne qui reçoit les cartes nouvelles,
 * `board.placeCard` avec rang sinon) ; (d) `label.attach` pour chaque étiquette ; (e) `checklist.add` pour chaque case, dans l'ordre.
 * Ni commentaires, ni pièces jointes, ni « Terminé », ni archive : la recette (`card-copy.ts`) ne les contient pas. La suite n'est pas
 * atomique : un échec laisse la carte créée et le résultat dit ce qui manque. Elle s'arrête au premier refus d'un lot (étiquettes,
 * cases) : un refus de confirmation de prêt se répéterait pour chaque appel.
 */
import type { Checklist } from '../../../../core/contracts/api/checklists';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { Item } from '../../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { copyRecipe } from '../../../../core/domain/card-copy';

/** Appel d'une méthode de l'API (le `call` du renderer, ou celui d'un poste d'essai). */
export type CopyCall = (method: string, params: unknown) => Promise<unknown>;

/** Droits **déjà lus** sans trace (`permissionFor`) : la suite n'appelle jamais une méthode qu'ils refusent. */
export interface CopyRights {
  readLabels: boolean;
  readChecklist: boolean;
  attachLabels: boolean;
  addEntries: boolean;
  placeCard: boolean;
}

/** Où ranger la copie. `null` : aucun tableau (fiche ouverte hors d'un tableau, ou tableau non lu) : la copie n'est pas rangée. */
export interface CopyPlacement {
  viewKey: string;
  /** Colonne d'arrivée ; `null` : la colonne des cartes nouvelles (la copie y est déjà, seul le rang change). */
  columnId: string | null;
  /** Rang absolu (sous l'original) ; `null` : aucune clé ne tient ou l'original n'a pas de rang. */
  rank: string | null;
}

export type CopyStage = 'create' | 'place' | 'labels' | 'entries';

export interface CopyFailure {
  stage: CopyStage;
  message: string;
  code: string | null;
  /** Motif technique d'un refus de garde (ex. confirmation de prêt retirée), ou `null` : l'écran en tire sa phrase. */
  reason: string | null;
}

export interface CopyResult {
  /** La carte créée ; `null` si la création a été refusée (rien n'est écrit). */
  item: Item | null;
  /** `true` : la copie est rangée sous son original ; `false` : elle est restée où une carte neuve arrive. */
  placed: boolean;
  labelsTotal: number;
  labelsDone: number;
  entriesTotal: number;
  entriesDone: number;
  failures: CopyFailure[];
}

function failureOf(stage: CopyStage, e: unknown): CopyFailure {
  const err = e as { message?: unknown; code?: unknown; details?: { reason?: unknown } | null };
  return {
    stage,
    message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.',
    code: typeof err?.code === 'string' ? err.code : null,
    reason: typeof err?.details?.reason === 'string' ? err.details.reason : null,
  };
}

/** Lit les noms (et identifiants) d'étiquettes et les textes de cases de la carte, **seulement** si les droits le permettent. */
export async function readCopySource(call: CopyCall, item: Item, type: ObjectTypeDef, rights: Pick<CopyRights, 'readLabels' | 'readChecklist'>): Promise<{ labels: { id: string; name: string }[]; entries: string[] }> {
  let labels: { id: string; name: string }[] = [];
  if (rights.readLabels) {
    const state = (await call('label.get', { projectId: item.projectId })) as LabelState;
    const mine = new Set(state.assignments.filter((a) => a.itemId === item.id).map((a) => a.labelId));
    labels = state.labels.filter((l) => mine.has(l.id)).map((l) => ({ id: l.id, name: l.name }));
  }
  let entries: string[] = [];
  if (rights.readChecklist && type.traits.includes('action')) {
    const list = (await call('checklist.list', { itemId: item.id })) as Checklist;
    entries = [...list.entries].sort((a, b) => a.position - b.position).map((e) => e.text);
  }
  return { labels, entries };
}

/** Copie une carte. Ne lève jamais : tout échec est dans `failures`. */
export async function runCardCopy(
  call: CopyCall,
  item: Item,
  type: ObjectTypeDef,
  placement: CopyPlacement | null,
  rights: CopyRights,
): Promise<CopyResult> {
  const result: CopyResult = { item: null, placed: false, labelsTotal: 0, labelsDone: 0, entriesTotal: 0, entriesDone: 0, failures: [] };
  let source: Awaited<ReturnType<typeof readCopySource>>;
  try {
    source = await readCopySource(call, item, type, rights);
  } catch (e) {
    result.failures.push(failureOf('create', e));
    return result;
  }
  const recipe = copyRecipe(item, type, source.labels.map((l) => l.name), source.entries);
  result.labelsTotal = recipe.labelNames.length;
  result.entriesTotal = recipe.entries.length;
  let copy: Item;
  try {
    copy = (await call('items.create', { projectId: item.projectId, typeKey: recipe.typeKey, title: recipe.title, fields: recipe.fields })) as Item;
  } catch (e) {
    result.failures.push(failureOf('create', e));
    return result;
  }
  result.item = copy;
  if (placement && placement.rank !== null && (placement.columnId === null || rights.placeCard)) {
    try {
      if (placement.columnId === null) await call('items.reorder', { id: copy.id, rank: placement.rank });
      else await call('board.placeCard', { itemId: copy.id, viewKey: placement.viewKey, columnId: placement.columnId, rank: placement.rank });
      result.placed = true;
    } catch (e) {
      result.failures.push(failureOf('place', e));
    }
  }
  if (recipe.labelNames.length > 0 && rights.attachLabels) {
    const byName = new Map(source.labels.map((l) => [l.name, l.id]));
    for (const name of recipe.labelNames) {
      try {
        await call('label.attach', { itemId: copy.id, labelId: byName.get(name)! });
        result.labelsDone += 1;
      } catch (e) {
        result.failures.push(failureOf('labels', e));
        break;
      }
    }
  } else if (recipe.labelNames.length > 0) {
    result.failures.push({ stage: 'labels', message: 'Vous ne pouvez pas poser d’étiquette.', code: 'FORBIDDEN', reason: null });
  }
  if (recipe.entries.length > 0 && rights.addEntries) {
    for (const text of recipe.entries) {
      try {
        await call('checklist.add', { itemId: copy.id, text });
        result.entriesDone += 1;
      } catch (e) {
        result.failures.push(failureOf('entries', e));
        break;
      }
    }
  } else if (recipe.entries.length > 0) {
    result.failures.push({ stage: 'entries', message: 'Vous ne pouvez pas ajouter de case à la liste.', code: 'FORBIDDEN', reason: null });
  }
  return result;
}
