/**
 * Suite de copie d'une carte (T5a, UC-16, UC-37, UC-42) : une suite d'opérations **existantes**, pilotée ici, sans React, avec `call`
 * injecté (un essai d'intégration la joue contre le vrai module ; aucune méthode de copie n'existe côté serveur).
 *
 * Ordre fixe : (a) lire avant d'écrire (étiquettes et liste à cocher de la carte) ;
 * (b) `items.create`, puis la contrainte de date et la date limite (`items.setScheduling`, D-555) ; (c) rangement juste sous l'original (`items.reorder` dans la colonne qui reçoit les cartes nouvelles,
 * `board.placeCard` avec rang sinon) ; (d) `label.attach` pour chaque étiquette ; (e) `checklist.addList` puis `checklist.add` pour chaque liste et chaque case, dans l'ordre (T7a ; cases décochées).
 * Ni commentaires, ni pièces jointes, ni « Terminé », ni archive : la recette (`card-copy.ts`) ne les contient pas. L'écran l'exécute dans
 * un lot (`copyCards`, DATA-01, D-314) : une carte incomplète n'écrit rien. Sans lot (essais), un échec laisse la carte créée et le résultat
 * dit ce qui manque. Elle s'arrête au premier refus d'un groupe d'appels (étiquettes,
 * cases) : un refus de confirmation de prêt se répéterait pour chaque appel.
 */
import { marksForCopy } from '../../../../core/domain/tool-fields';
import type { Atomic } from '../../../api/atomic';
import { refusalText } from '../../../api/refusal';
import type { Checklist } from '../../../../core/contracts/api/checklists';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { FieldValue, FieldValues, Item } from '../../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { compareFreeColumns } from '../../../../core/domain/board';
import { intakeColumnId } from '../../../../core/domain/board-archive';
import { copyRecipe, planCopyRanks, type CopyList } from '../../../../core/domain/card-copy';
import { pushTo } from '../../../../core/domain/grouping';
import { isLinkField, linkedIds, mapLinked } from '../../../../core/domain/link-fields';
import { compareItemsByRank } from '../../../../core/domain/rank';
import { hasScheduling, schedulingOf, type TaskScheduling } from '../../../../core/domain/task-constraint';

/** Appel d'une méthode de l'API (le `call` du renderer, ou celui d'un poste d'essai). */
export type CopyCall = (method: string, params: unknown) => Promise<unknown>;

/** Où ranger la copie. `null` : aucun tableau (fiche ouverte hors d'un tableau, ou tableau non lu) : la copie n'est pas rangée. */
export interface CopyPlacement {
  viewKey: string;
  /** Colonne d'arrivée ; `null` : la colonne des cartes nouvelles (la copie y est déjà, seul le rang change). */
  columnId: string | null;
  /** Rang absolu (sous l'original) ; `null` : aucune clé ne tient ou l'original n'a pas de rang. */
  rank: string | null;
}

export type CopyStage = 'create' | 'scheduling' | 'place' | 'labels' | 'entries';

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
  /**
   * `true` : l'option `keepParent` était donnée, `items.create` a refusé le parent (`VALIDATION` sur `parentId` : parent supprimé ou refusé), et la
   * copie a été créée à la racine par un second `items.create` sans parent (FINITIONS-D280 F3, BAO-18-D4). Toujours `false` sans l'option (champ facultatif : absent vaut `false`).
   */
  parentDropped?: boolean;
  failures: CopyFailure[];
}

/** Options de la copie. `keepParent` : reprendre l'élément parent de l'original (passé seulement par l'action suivante d'une action à statuts). */
export interface CopyOptions {
  keepParent?: boolean | undefined;
  /** Contrainte de date et date limite de la copie, quand elles ne sont pas celles de l'original (échéance qui se répète). */
  scheduling?: TaskScheduling | undefined;
}

/** Refus portant sur cette saisie (code `VALIDATION`, détail à ce chemin) : `parentId` à la création (`checkParent` du module), `constraint` ensuite. */
export function isRefusalOn(path: string, e: unknown): boolean {
  const err = e as { code?: unknown; details?: unknown };
  return err?.code === 'VALIDATION' && Array.isArray(err.details) && err.details.some((d) => (d as { path?: unknown } | null)?.path === path);
}

/**
 * Écrit la contrainte de date et la date limite (D-555) d'un élément qui vient d'être recopié ; rien à écrire : aucun appel. Un automatisme (D-603) a
 * pu lui donner un sous-élément dès sa création : sa contrainte ou son arrêt, qui n'aurait aucun effet, est refusé ; seule la date limite est alors écrite.
 */
export async function writeScheduling(call: CopyCall, id: string, s: TaskScheduling): Promise<void> {
  if (!hasScheduling(s)) return;
  try {
    await call('items.setScheduling', { id, ...s });
  } catch (e) {
    if ((s.constraint === null && !s.pauses) || !(isRefusalOn('constraint', e) || isRefusalOn('pauses', e))) throw e;
    await writeScheduling(call, id, { constraint: null, deadline: s.deadline });
  }
}

/** Ce que dit un refus reçu du service ou d'un essai : son message et ses raisons, écrits comme partout (`api/refusal.ts`). */
export function refusalOf(e: unknown): string {
  const err = e as { message?: unknown; issues?: unknown; details?: unknown } | null;
  const list = Array.isArray(err?.issues) ? err.issues : Array.isArray(err?.details) ? err.details : [];
  const issues = list.filter((d): d is { message: string } => typeof (d as { message?: unknown } | null)?.message === 'string');
  return refusalText({ message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.', issues });
}

function failureOf(stage: CopyStage, e: unknown): CopyFailure {
  const err = e as { code?: unknown; details?: { reason?: unknown } | null };
  return {
    stage,
    message: refusalOf(e),
    code: typeof err?.code === 'string' ? err.code : null,
    reason: typeof err?.details?.reason === 'string' ? err.details.reason : null,
  };
}

/** Lit les noms (et identifiants) d'étiquettes et les textes de cases de la carte. */
export async function readCopySource(call: CopyCall, item: Item, type: ObjectTypeDef): Promise<{ labels: { id: string; name: string }[]; entries: string[]; lists: CopyList[] }> {
  const state = (await call('label.get', { projectId: item.projectId })) as LabelState;
  const mine = new Set(state.assignments.filter((a) => a.itemId === item.id).map((a) => a.labelId));
  const labels = state.labels.filter((l) => mine.has(l.id)).map((l) => ({ id: l.id, name: l.name }));
  let entries: string[] = [];
  let lists: CopyList[] = [];
  if (type.traits.includes('action')) {
    const list = (await call('checklist.list', { itemId: item.id })) as Checklist;
    // Listes dans leur ordre, cases dans leur ordre : titres et textes seulement (décochées, sans responsable ni échéance).
    lists = [...list.lists].sort((a, b) => a.position - b.position).map((l) => ({ title: l.title, entries: [...l.entries].sort((a, b) => a.position - b.position).map((e) => e.text) }));
    entries = lists.flatMap((l) => l.entries);
  }
  return { labels, entries, lists };
}

/** Sans les éléments désignés partis à la corbeille ou hors du projet : une création les refuserait, et la copie avec (D-732). */
async function withoutLostLinks(call: CopyCall, item: Item, type: ObjectTypeDef, fields: FieldValues): Promise<FieldValues> {
  const out = { ...fields };
  for (const f of type.fields.filter(isLinkField)) {
    const lost = new Set<string>();
    for (const id of linkedIds(out[f.key])) {
      const target = await (call('items.get', { id }) as Promise<Item>).catch((e: unknown) => {
        if ((e as { code?: unknown }).code !== 'NOT_FOUND') throw e;
        return null;
      });
      if (!target || target.deletedAt || target.projectId !== item.projectId || (f.refType && target.typeKey !== f.refType)) lost.add(id);
    }
    if (lost.size === 0) continue;
    const kept = mapLinked(out[f.key] ?? null, (id) => (lost.has(id) ? null : id));
    if (kept === null) delete out[f.key];
    else out[f.key] = kept;
  }
  return out;
}

/** Copie une carte. Ne lève jamais : tout échec est dans `failures`. */
export async function runCardCopy(
  call: CopyCall,
  item: Item,
  type: ObjectTypeDef,
  placement: CopyPlacement | null,
  options: CopyOptions = {},
): Promise<CopyResult> {
  const result: CopyResult = { item: null, placed: false, labelsTotal: 0, labelsDone: 0, entriesTotal: 0, entriesDone: 0, parentDropped: false, failures: [] };
  let source: Awaited<ReturnType<typeof readCopySource>>;
  let fields: FieldValues;
  try {
    source = await readCopySource(call, item, type);
    fields = { ...(await withoutLostLinks(call, item, type, copyRecipe(item, type, [], []).fields)), ...marksForCopy(item.fields) };
  } catch (e) {
    result.failures.push(failureOf('create', e));
    return result;
  }
  const recipe = copyRecipe(item, type, source.labels.map((l) => l.name), source.entries, source.lists);
  result.labelsTotal = recipe.labelNames.length;
  result.entriesTotal = recipe.entries.length;
  let copy: Item;
  const base = { projectId: item.projectId, typeKey: recipe.typeKey, title: recipe.title, fields };
  const parentId = options.keepParent ? item.parentId : undefined;
  try {
    copy = (await call('items.create', parentId ? { ...base, parentId } : base)) as Item;
  } catch (e) {
    // Parent refusé (supprimé, ou refusé par `checkParent`) : un seul second essai, sans parent ; tout autre refus reste un échec.
    if (!parentId || !isRefusalOn('parentId', e)) {
      result.failures.push(failureOf('create', e));
      return result;
    }
    try {
      copy = (await call('items.create', base)) as Item;
      result.parentDropped = true;
    } catch (e2) {
      result.failures.push(failureOf('create', e2));
      return result;
    }
  }
  result.item = copy;
  try {
    await writeScheduling(call, copy.id, options.scheduling ?? schedulingOf(item));
  } catch (e) {
    result.failures.push(failureOf('scheduling', e));
  }
  if (placement && placement.rank !== null) {
    try {
      if (placement.columnId === null) await call('items.reorder', { id: copy.id, rank: placement.rank });
      else await call('board.placeCard', { itemId: copy.id, viewKey: placement.viewKey, columnId: placement.columnId, rank: placement.rank });
      result.placed = true;
    } catch (e) {
      result.failures.push(failureOf('place', e));
    }
  }
  if (recipe.labelNames.length > 0) {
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
  }
  // Une liste après l'autre : titre, puis ses cases dans l'ordre. Un échec au milieu arrête la suite et se dit (à l'écran, le lot l'annule en entier).
  lists: for (const list of recipe.lists) {
    let listId: string;
    try {
      const made = (await call('checklist.addList', { itemId: copy.id, title: list.title })) as Checklist;
      listId = made.lists[made.lists.length - 1]!.id;
    } catch (e) {
      result.failures.push(failureOf('entries', e));
      break;
    }
    for (const text of list.entries) {
      try {
        await call('checklist.add', { itemId: copy.id, text, listId });
        result.entriesDone += 1;
      } catch (e) {
        result.failures.push(failureOf('entries', e));
        break lists;
      }
    }
  }
  return result;
}

/* ------------------------------------------------------------------------------------------------ Où ranger les copies */

export interface PlacementInput {
  viewKey: string;
  /** Colonnes du tableau (`board.get`). */
  columns: readonly { id: string; label: string; rank: string }[];
  placements: readonly { itemId: string; columnId: string }[];
  limits: readonly { columnKey: string; limit: number }[];
  archivedColumnIds: ReadonlySet<string>;
  archivedCardIds: ReadonlySet<string>;
  /** Colonne choisie pour recevoir les cartes nouvelles (`null` : la première colonne visible). */
  intakeId: string | null;
  /** Cartes des types du tableau. */
  items: readonly Item[];
  /** Cartes cochées « Terminé » : elles ne comptent pas dans la limite. */
  doneIds: ReadonlySet<string>;
}

export interface PlacementPlan {
  /** Pour chaque carte d'origine : où ranger sa copie (`null` : pas de tableau lisible, la copie n'est pas rangée). */
  byOriginal: Map<string, CopyPlacement | null>;
  /** Colonnes qui dépasseraient leur limite avec les copies : une seule confirmation les dit toutes. */
  overLimit: { columnId: string; label: string; count: number; limit: number }[];
}

/**
 * Où ranger les copies de `originals` : chacune juste sous son original, dans la colonne **entière** (cartes masquées par un filtre
 * comprises, cartes archivées exclues). Une carte sans rangement valable est dans la colonne des cartes nouvelles, où seul son rang
 * change. Aucune écriture.
 */
export function planCopyPlacements(input: PlacementInput, originals: readonly string[]): PlacementPlan {
  const visible = input.columns.filter((c) => !input.archivedColumnIds.has(c.id)).sort(compareFreeColumns);
  const byOriginal = new Map<string, CopyPlacement | null>();
  const overLimit: PlacementPlan['overLimit'] = [];
  if (visible.length === 0) {
    for (const id of originals) byOriginal.set(id, null);
    return { byOriginal, overLimit };
  }
  const intake = intakeColumnId(visible, new Set(), input.intakeId);
  const placedIn = new Map(input.placements.map((p) => [p.itemId, p.columnId]));
  const columnOf = (itemId: string): string => {
    const c = placedIn.get(itemId);
    return c !== undefined && visible.some((v) => v.id === c) ? c : (intake ?? visible[0]!.id);
  };
  const cards = input.items.filter((i) => !input.archivedCardIds.has(i.id));
  const groups = new Map<string, string[]>();
  for (const id of originals) {
    const item = input.items.find((i) => i.id === id);
    if (!item) {
      byOriginal.set(id, null);
      continue;
    }
    const col = columnOf(id);
    pushTo(groups, col, id);
  }
  for (const [col, ids] of groups) {
    const column = cards.filter((i) => columnOf(i.id) === col).sort(compareItemsByRank);
    const ranks = planCopyRanks(column.map((c) => ({ id: c.id, rank: c.rank })), ids);
    for (const id of ids) byOriginal.set(id, { viewKey: input.viewKey, columnId: col === intake ? null : col, rank: ranks.get(id) ?? null });
    const limit = input.limits.find((l) => l.columnKey === col)?.limit;
    const counted = column.filter((c) => !input.doneIds.has(c.id)).length;
    if (limit !== undefined && counted + ids.length > limit) overLimit.push({ columnId: col, label: visible.find((v) => v.id === col)!.label, count: counted + ids.length, limit });
  }
  return { byOriginal, overLimit };
}

/* ------------------------------------------------------------------------------------ Carte créée depuis un modèle (T5b) */

export interface TemplateRecipe {
  typeKey: string;
  fields: Record<string, unknown>;
  labelNames: readonly string[];
  entries: readonly string[];
  /** Champs du modèle que la carte ne reprend pas (`BoardTemplateRecord.leftFields`). */
  leftFields?: readonly { label: string; partly?: true }[] | undefined;
}

export interface TemplateResult {
  /** La carte créée ; `null` si la création a été refusée (rien n'est écrit). */
  item: Item | null;
  placed: boolean;
  /** Étiquettes du modèle qu'on n'a pas retrouvées par leur nom exact (renommées ou retirées). */
  missingLabels: string[];
  /** Champs du modèle que la méthode n'accepte plus : ils ne sont pas repris (studio-4). */
  missingFields: readonly { label: string; partly?: true }[];
  labelsDone: number;
  entriesTotal: number;
  entriesDone: number;
  failures: CopyFailure[];
}

/**
 * Crée une carte depuis un modèle de carte, par la même suite d'opérations existantes que la copie : `items.create` (type du modèle,
 * titre choisi, champs), rangement **en bas** de la colonne visée (`board.placeCard` sans rang ; la colonne qui reçoit les cartes
 * nouvelles n'a rien à ranger), `label.attach` pour chaque étiquette retrouvée **par son nom exact**, `checklist.add` pour chaque case,
 * dans l'ordre. Ne lève jamais : tout échec est dans `failures`. Aucun nombre du projet ne change autrement que +1 carte (D-66).
 */
export async function runTemplateCard(
  call: CopyCall,
  projectId: string,
  recipe: TemplateRecipe,
  title: string,
  place: { viewKey: string; columnId: string | null; labelId?: string | null } | null,
): Promise<TemplateResult> {
  const out: TemplateResult = { item: null, placed: false, missingLabels: [], missingFields: recipe.leftFields ?? [], labelsDone: 0, entriesTotal: recipe.entries.length, entriesDone: 0, failures: [] };
  let item: Item;
  try {
    item = (await call('items.create', { projectId, typeKey: recipe.typeKey, title, fields: recipe.fields })) as Item;
  } catch (e) {
    out.failures.push(failureOf('create', e));
    return out;
  }
  out.item = item;
  if (place && place.columnId !== null) {
    try {
      await call('board.placeCard', { itemId: item.id, viewKey: place.viewKey, columnId: place.columnId });
      out.placed = true;
    } catch (e) {
      out.failures.push(failureOf('place', e));
    }
  } else if (place && place.columnId === null) out.placed = true;
  // D-606 : l'étiquette qui fait entrer la carte dans un tableau ajouté.
  if (place?.labelId) {
    try {
      await call('label.attach', { itemId: item.id, labelId: place.labelId });
    } catch (e) {
      out.placed = false;
      out.failures.push(failureOf('place', e));
    }
  }
  if (recipe.labelNames.length > 0) {
    try {
      const state = (await call('label.get', { projectId })) as LabelState;
      const byName = new Map(state.labels.map((l) => [l.name, l.id]));
      for (const name of recipe.labelNames) {
        const id = byName.get(name);
        if (id === undefined) out.missingLabels.push(name);
        else {
          await call('label.attach', { itemId: item.id, labelId: id });
          out.labelsDone += 1;
        }
      }
    } catch (e) {
      out.failures.push(failureOf('labels', e));
    }
  }
  for (const text of recipe.entries) {
    try {
      await call('checklist.add', { itemId: item.id, text });
      out.entriesDone += 1;
    } catch (e) {
      out.failures.push(failureOf('entries', e));
      break;
    }
  }
  return out;
}

/* ------------------------------------------------------------------------------------ Collage de plusieurs lignes (T5b) */
/* Suite de création sans React (importable par un essai du projet node : aucun import de `react` ici, sinon les types du DOM changent). */

export type PasteCall = (method: string, params: unknown) => Promise<unknown>;

export interface PasteTarget {
  projectId: string;
  typeKey: string;
  viewKey: string;
  /** Colonne où ranger chaque carte ; `first` : c'est la colonne qui reçoit les cartes nouvelles (rien à ranger). Absent : colonne provisoire ou repli. */
  place?: { columnId: string; first: boolean } | undefined;
  /** Valeurs que la condition de la vue exige (D-597) : les cartes collées y restent visibles. */
  fields?: Record<string, FieldValue> | undefined;
  /** Étiquette qui fait entrer la carte dans un tableau ajouté (D-606). */
  labelId?: string | null;
}

export interface PasteOutcome {
  created: Item[];
  /** Cartes créées **et** rangées dans la colonne visée. */
  placed: number;
  stopped: boolean;
  /** Premier refus : la ligne (à partir de 1) et le motif, ou `null`. `stage` dit si c'est la création ou le rangement. */
  failure: { line: number; stage: 'create' | 'place'; reason: string } | null;
}

const reasonOf = (e: unknown): string => {
  const err = e as { reasons?: unknown; message?: unknown; issues?: { message: string }[] };
  if (Array.isArray(err?.reasons) && typeof err.reasons[0] === 'string') return err.reasons[0];
  return typeof err?.message === 'string' ? refusalText({ message: err.message, issues: err.issues ?? [] }) : 'échec inattendu';
};

/**
 * Crée les cartes une à une. Ne lève jamais. `shouldStop` est relu avant chaque ligne ; `onProgress` après chaque carte créée. Avec `atomic`
 * (lot de l'écran, DATA-01, D-314), chaque carte est créée **et** rangée en une fois : un rangement refusé ne laisse pas la carte de cette ligne
 * (les cartes des lignes précédentes restent, comme pour « Arrêter »).
 */
export async function runPaste(
  call: PasteCall,
  target: PasteTarget,
  lines: readonly string[],
  shouldStop: () => boolean,
  onProgress?: (done: number) => void,
  atomic?: Atomic<PasteCall>,
): Promise<PasteOutcome> {
  const out: PasteOutcome = {
    created: [],
    placed: 0,
    stopped: false,
    failure: null,
  };
  const placeHere = !!target.place && !target.place.first;
  const own = target.fields && Object.keys(target.fields).length > 0 ? { fields: target.fields } : {};
  for (let i = 0; i < lines.length; i++) {
    if (shouldStop()) {
      out.stopped = true;
      return out;
    }
    let stage: 'create' | 'place' = 'create';
    const one = async (c: PasteCall): Promise<Item> => {
      stage = 'create';
      const item = (await c('items.create', { projectId: target.projectId, typeKey: target.typeKey, title: lines[i], ...own })) as Item;
      if (placeHere) {
        stage = 'place';
        await c('board.placeCard', { itemId: item.id, viewKey: target.viewKey, columnId: target.place!.columnId });
      }
      if (target.labelId) {
        stage = 'place';
        await c('label.attach', { itemId: item.id, labelId: target.labelId });
      }
      return item;
    };
    if (atomic) {
      try {
        const item = await atomic(one);
        out.created.push(item);
        out.placed += 1;
        onProgress?.(out.created.length);
      } catch (e) {
        out.failure = { line: i + 1, stage, reason: reasonOf(e) };
        return out;
      }
      continue;
    }
    let item: Item;
    try {
      item = (await call('items.create', {
        projectId: target.projectId,
        typeKey: target.typeKey,
        title: lines[i],
        ...own,
      })) as Item;
    } catch (e) {
      out.failure = { line: i + 1, stage: 'create', reason: reasonOf(e) };
      return out;
    }
    out.created.push(item);
    onProgress?.(out.created.length);
    if (placeHere) {
      try {
        await call('board.placeCard', {
          itemId: item.id,
          viewKey: target.viewKey,
          columnId: target.place!.columnId,
        });
        out.placed += 1;
      } catch (e) {
        out.failure = { line: i + 1, stage: 'place', reason: reasonOf(e) };
        return out;
      }
    } else out.placed += 1;
  }
  return out;
}

