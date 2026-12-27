/**
 * Règle pure de la copie d'une carte (T5a, UC-16, UC-37). Une recette dit **ce qui est copié** (P2) : le titre tel quel, les champs
 * saisis, les noms des étiquettes et les listes à cocher (titre de chaque liste et texte de ses cases, **décochées**, sans responsable ni échéance : T7). Elle ne contient ni commentaires, ni pièces jointes,
 * ni marque « Terminé », ni archive, ni historique, ni champ calculé. La copie ne change jamais la carte d'origine ni une étape
 * (D-66). Aucun accès à la base ni à l'écran, aucun texte d'écran. La même recette sert, T5b, à l'enregistrement d'un modèle.
 */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import { compareRank, rankBetween } from './rank';
import { DEFAULT_LIST_TITLE } from './checklist-lists';

/** Une liste à cocher copiée : son titre et les textes de ses cases, dans l'ordre. */
export interface CopyList {
  title: string;
  entries: string[];
}

/** Liste d'un projet dupliqué (BAO-18) : responsable et échéance de chaque case, dans l'ordre de `entries`. La copie d'une carte (T5) ne les prend pas. */
export interface DetailedCopyList extends CopyList {
  details?: readonly { assignee: string | null; dueOn: string | null; /** Déplacement vers un autre projet (D-637) seulement : la case reste cochée. */ done?: boolean | undefined }[];
}

export interface CopyRecipe {
  typeKey: string;
  /** Le titre de la carte d'origine, **tel quel** (aucun préfixe, aucune coupe, aucun nettoyage). */
  title: string;
  /** Champs saisis : ni calculés, ni vides, ni inconnus du type. */
  fields: FieldValues;
  /** Noms des étiquettes (gardés par leur nom : une étiquette retirée entre-temps n'est simplement pas posée). */
  labelNames: string[];
  /** Textes de toutes les cases, dans l'ordre des listes ; vide pour un type sans le trait `action` (la liste n'existe que pour lui). */
  entries: string[];
  /** Les listes à cocher, avec leur titre (T7a) ; vide pour un type sans le trait `action`. L'enregistrement en modèle ne garde que `entries` (P8). */
  lists: CopyList[];
}

/** La recette d'une copie, d'après la carte, son type, les noms de ses étiquettes et les textes de ses cases. */
export function copyRecipe(
  item: { typeKey: string; title: string; fields: FieldValues },
  type: ObjectTypeDef,
  labelNames: readonly string[],
  entries: readonly string[],
  lists?: readonly CopyList[],
): CopyRecipe {
  const fields: FieldValues = {};
  for (const def of type.fields) {
    // Une copie n'a pas les pièces jointes de l'original : le champ qui les désigne part vide (D-731).
    if (def.formula || def.type === 'file') continue;
    const value = Object.prototype.hasOwnProperty.call(item.fields, def.key) ? item.fields[def.key] : undefined;
    if (value === undefined || value === null) continue;
    fields[def.key] = Array.isArray(value) ? [...value] : value;
  }
  return {
    typeKey: item.typeKey,
    title: item.title,
    fields,
    labelNames: [...new Set(labelNames)],
    entries: type.traits.includes('action') ? [...entries] : [],
    lists: type.traits.includes('action') ? (lists ?? (entries.length > 0 ? [{ title: DEFAULT_LIST_TITLE, entries: [...entries] }] : [])).map((l) => ({ title: l.title, entries: [...l.entries] })) : [],
  };
}

/**
 * Rang de chaque copie, **juste sous son original**. `column` : la colonne **entière** (cartes masquées par un filtre comprises),
 * dans l'ordre d'affichage. Chaque entrée de `originals` reçoit le rang qui tient entre son original et la carte qui le suit ; les
 * copies d'une même opération s'empilent sous leur original dans l'ordre de la liste. `null` pour une carte : son original n'a pas de
 * rang ou aucune clé ne tient (dépassement) — la copie reste alors à la fin et l'écran le dit.
 */
export function planCopyRanks(
  column: readonly { id: string; rank?: string | undefined }[],
  originals: readonly string[],
): Map<string, string | null> {
  const work: { id: string; rank: string | null }[] = column.map((c) => ({ id: c.id, rank: c.rank === undefined || c.rank === '' ? null : c.rank }));
  const out = new Map<string, string | null>();
  for (const id of originals) {
    const at = work.findIndex((c) => c.id === id);
    const original = at === -1 ? undefined : work[at];
    if (!original || original.rank === null) {
      out.set(id, null);
      continue;
    }
    const next = work.slice(at + 1).find((c) => c.rank !== null)?.rank ?? null;
    try {
      const rank = next !== null && compareRank(original.rank, next) >= 0 ? null : rankBetween(original.rank, next);
      out.set(id, rank);
      if (rank !== null) work.splice(at + 1, 0, { id: `copie:${id}`, rank });
    } catch {
      out.set(id, null);
    }
  }
  return out;
}
