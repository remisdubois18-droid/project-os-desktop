/**
 * Calcul pur d'un diagramme de Pareto (BAO-22, étape 2) : tri décroissant, part et part cumulée, repère des 80 %.
 * Calcul en entiers pour le repère (aucune erreur d'arrondi à la frontière) ; parts rendues en fraction exacte et en pour cent
 * arrondi au dixième pour l'écran. Égalité de nombres : ordre de saisie gardé, et la ligne le dit (`tied`).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { PARETO_CATEGORIES_MAX, PARETO_EMPTY_FIELD, PARETO_WITHOUT_VALUE, type ParetoSource } from './model';

export interface ParetoCategory {
  label: string;
  count: number;
}

export interface ParetoRow {
  /** Rang après tri (1..n). */
  rank: number;
  label: string;
  count: number;
  /** Part de la catégorie (0..1) ; `null` si le total est nul. */
  share: number | null;
  /** Part cumulée jusqu'à cette ligne comprise (0..1) ; `null` si le total est nul. */
  cumulative: number | null;
  /** Part et part cumulée en pour cent, arrondies au dixième ; `null` si le total est nul. */
  sharePercent: number | null;
  cumulativePercent: number | null;
  /** Ligne nécessaire pour atteindre 80 % du total (les premières lignes jusqu'à celle qui l'atteint, comprise). */
  vital: boolean;
  /** Même nombre qu'une ligne voisine : ordre de saisie gardé, l'écran dit « à égalité ». */
  tied: boolean;
}

export interface ParetoResult {
  rows: ParetoRow[];
  total: number;
  /** Nombre de lignes nécessaires pour atteindre 80 % ; 0 si le total est nul. */
  vitalCount: number;
}

/** Seuil du repère, en fraction entière (80 % = 4/5) : un repère d'usage, pas une règle imposée. */
const THRESHOLD_NUM = 4;
const THRESHOLD_DEN = 5;

const percent = (num: number, den: number): number => Math.round((num * 1000) / den) / 10;

export function computePareto(categories: readonly ParetoCategory[]): ParetoResult {
  const sorted = categories.map((c, i) => ({ ...c, i })).sort((a, b) => b.count - a.count || a.i - b.i);
  const total = sorted.reduce((s, c) => s + c.count, 0);
  let running = 0;
  let reached = total === 0;
  let vitalCount = 0;
  const rows = sorted.map((c, k): ParetoRow => {
    running += c.count;
    const vital = !reached;
    if (vital) {
      vitalCount += 1;
      if (running * THRESHOLD_DEN >= total * THRESHOLD_NUM) reached = true;
    }
    const tied = (k > 0 && sorted[k - 1]!.count === c.count) || (k < sorted.length - 1 && sorted[k + 1]!.count === c.count);
    return {
      rank: k + 1,
      label: c.label,
      count: c.count,
      share: total === 0 ? null : c.count / total,
      cumulative: total === 0 ? null : running / total,
      sharePercent: total === 0 ? null : percent(c.count, total),
      cumulativePercent: total === 0 ? null : percent(running, total),
      vital,
      tied,
    };
  });
  return { rows, total, vitalCount };
}

/* ------------------------------------------------------------------ Comptage depuis les éléments ---------- */


/** Type et champ à options (`enum`) qu'une Pareto peut compter. */
export interface CountableField {
  typeKey: string;
  typeLabel: string;
  fieldKey: string;
  fieldLabel: string;
}

/** Champs `enum` des types de la méthode, dans l'ordre de la méthode. */
export function countableFields(method: MethodDefinition): CountableField[] {
  return method.objectTypes.flatMap((t) =>
    t.fields.filter((f) => f.type === 'enum').map((f) => ({ typeKey: t.key, typeLabel: t.pluralLabel, fieldKey: f.key, fieldLabel: f.label })),
  );
}

export interface ParetoCount {
  categories: { label: string; count: number }[];
  source: ParetoSource;
  /** Éléments du type comptés (« Sans valeur » compris). */
  counted: number;
  /** Éléments du type écartés : à la corbeille ou archivés. */
  ignored: number;
  /** Éléments dont le champ est vide (catégorie « Sans valeur »). */
  withoutValue: number;
}

/**
 * Compte les éléments d'un type par la valeur d'un champ à options. Ne lit que les éléments donnés (ceux que l'écran a déjà) ;
 * écarte ceux de la corbeille (`deletedAt`) et ceux dont l'identifiant est dans `archivedIds` (cartes archivées). Le filtre des
 * vues n'est pas appliqué : tout le projet compte ; un parent et ses sous-tâches sont des éléments distincts, comptés chacun.
 * Catégories dans l'ordre des options de la méthode, puis les valeurs inconnues de la méthode (clé écrite telle quelle), puis
 * « Sans valeur » (« Sans valeur (champ vide) » si une valeur écrite porte déjà ce libellé) ; catégories à zéro non rendues ;
 * deux options de même libellé sont regroupées. Rend `null` si le type ou le champ n'existe pas ou n'est pas un champ à options.
 * Le nombre de catégories n'est pas borné ici : `paretoCountProblem` le contrôle avant de recopier le comptage.
 */
export function countParetoFromItems(
  method: MethodDefinition,
  items: readonly Item[],
  typeKey: string,
  fieldKey: string,
  archivedIds: ReadonlySet<string>,
  countedAt: string,
): ParetoCount | null {
  const type = method.objectTypes.find((t) => t.key === typeKey);
  const field = type?.fields.find((f) => f.key === fieldKey);
  if (!type || !field || field.type !== 'enum') return null;
  const labelOf = new Map((field.options ?? []).map((o) => [o.key, o.label]));
  // Clé de regroupement : libellé sans casse ni espaces autour (deux libellés qui ne diffèrent que par la casse sont une seule catégorie).
  const counts = new Map<string, { label: string; count: number }>();
  const keyOf = (label: string) => label.trim().toLocaleLowerCase('fr');
  const add = (label: string, n: number) => {
    const k = keyOf(label);
    const c = counts.get(k) ?? { label: label.trim(), count: 0 };
    c.count += n;
    counts.set(k, c);
  };
  for (const o of field.options ?? []) add(o.label, 0);
  let counted = 0;
  let ignored = 0;
  let withoutValue = 0;
  for (const item of items) {
    if (item.typeKey !== typeKey) continue;
    if (item.deletedAt !== null || archivedIds.has(item.id)) {
      ignored += 1;
      continue;
    }
    counted += 1;
    const v = item.fields[fieldKey];
    if (v === null || v === undefined || v === '') {
      withoutValue += 1;
      continue;
    }
    add(labelOf.get(String(v)) ?? String(v), 1);
  }
  // Champs vides : catégorie à part. Une valeur écrite « Sans valeur » (option ou valeur hors méthode) n'y est jamais fondue :
  // les champs vides prennent alors le libellé « Sans valeur (champ vide) ».
  if (withoutValue > 0) {
    const taken = (counts.get(keyOf(PARETO_WITHOUT_VALUE))?.count ?? 0) > 0;
    add(taken ? PARETO_EMPTY_FIELD : PARETO_WITHOUT_VALUE, withoutValue);
  }
  const categories = [...counts.values()].filter((c) => c.count > 0);
  return {
    categories,
    source: { typeKey, typeLabel: type.pluralLabel, fieldKey, fieldLabel: field.label, countedAt },
    counted,
    ignored,
    withoutValue,
  };
}

/**
 * Refus d'un comptage qui ne tiendrait pas dans une Pareto (plus de `PARETO_CATEGORIES_MAX` catégories), dit au moment du
 * comptage plutôt qu'à l'enregistrement. Rien n'est regroupé (aucune catégorie « Autres » : question au propriétaire). `null` :
 * le comptage tient.
 */
export function paretoCountProblem(count: Pick<ParetoCount, 'categories'>): string | null {
  const n = count.categories.length;
  if (n <= PARETO_CATEGORIES_MAX) return null;
  return `Ce champ donne ${n} catégories ; une Pareto en garde ${PARETO_CATEGORIES_MAX} au plus. Le comptage n’est pas recopié : choisissez un autre champ, ou saisissez les catégories à la main.`;
}
