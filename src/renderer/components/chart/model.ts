/**
 * Modèle neutre d'un graphique (BAO-6, règle CH-12 : une seule enveloppe). Les écrans décrivent leurs données ici, sans
 * connaître ECharts ; l'enveloppe en tire, par un seul calcul, trois rendus : l'option du dessin (`option.ts`), la phrase
 * lue par un lecteur d'écran et le tableau équivalent (ce fichier). Aucune donnée ni calcul nouveau : les écrans passent
 * les valeurs que le serveur a déjà rendues.
 *
 * Valeur absente (`null`) : jamais dessinée comme 0 ; « — » (ou le texte donné par l'écran, ex. « Sans objet ») dans le
 * tableau, et dite dans la description.
 */
import { CHART_MISSING, chartValueText, type ChartTone, type ChartUnit } from '../../../core/documents/chart-svg';
import { plural } from '../text';

/**
 * Rôle d'une couleur (chaque rôle a son jeton `--chart-<rôle>` dans `jetons.css`, clair et sombre) et unité (montant et
 * devise ; part en pour cent ; quantité avec son libellé, BAO-19) : types du noyau (`core/documents/chart-svg.ts`),
 * réexportés pour `colors.ts` et `option.ts` (Demande BAO-16-D10, CH-151 : une seule règle pour l'écran et le fichier).
 */
export type { ChartTone, ChartUnit };

export interface ChartSeries {
  key: string;
  label: string;
  tone: ChartTone;
  /** Une valeur par catégorie, dans l'ordre de `categories` ; `null` = absente. */
  values: (number | null)[];
  /** Forme du dessin (BAO-19, facultatif) : barre par défaut ; `line` = courbe, une valeur absente y est un trou. */
  shape?: 'bar' | 'line';
  /** Trait pointillé d'une courbe (BAO-19, facultatif) : distingue une série autrement que par la couleur (ex. ligne idéale). */
  dashed?: boolean;
}

export interface ChartModel {
  /** Titre court (légende du tableau, nom accessible). */
  title: string;
  /** En-tête de la colonne des catégories du tableau (ex. « Catégorie », « Projet »). */
  categoryHeader: string;
  /** Nom d'une catégorie au singulier et au pluriel, pour la description (ex. « catégorie », « catégories »). */
  categoryNoun: [string, string];
  categories: string[];
  series: ChartSeries[];
  unit: ChartUnit;
  /** Valeurs entières (D-553, facultatif) : l'axe ne porte que des nombres entiers, sans l'unité, dite par le titre. */
  whole?: boolean;
  /** Beaucoup de catégories (D-553, facultatif) : un nom sur plusieurs est écrit sous l'axe ; tous restent dans le tableau. */
  manyCategories?: boolean;
  /** Barres horizontales (catégories sur l'axe vertical). */
  horizontal?: boolean;
  /** Séries mises bout à bout dans une seule barre, le total écrit au bout (D-577) : pour des parts qui s'additionnent. */
  stacked?: boolean;
  /** Lignes à réserver à la légende (1 par défaut) : plus de séries que n'en tient la largeur. */
  legendLines?: number;
  /** Une couleur par catégorie (graphique à une seule série, ex. mesures du budget). */
  categoryTones?: ChartTone[];
  /** Repère horizontal (ex. enveloppe), dessiné comme une ligne ; absent si `null`. */
  marker?: { label: string; value: number } | null;
  /** Remarque par catégorie (ex. « dépassement ») : dite dans la description, colonne « Remarque » du tableau. */
  notes?: (string | null)[];
  /** Texte d'une valeur absente, par catégorie (défaut « — ») ; dit aussi dans la description. */
  missing?: (string | null)[];
}

/** Valeur mise en forme avec son unité (règle du noyau, `chartValueText`) : montant suivi de la devise ; part en pour cent entier. */
export const valueText = chartValueText;

const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('fr') + s.slice(1);

/** Texte d'une valeur absente pour la catégorie `i`. */
export function missingText(model: ChartModel, i: number): string {
  return model.missing?.[i] ?? CHART_MISSING;
}

/** Lignes du tableau équivalent : une par catégorie, une cellule par série, la remarque éventuelle. */
export interface ChartTableRow {
  label: string;
  cells: string[];
  note: string | null;
}

export function tableRows(model: ChartModel): ChartTableRow[] {
  return model.categories.map((label, i) => ({
    label,
    cells: model.series.map((s) => {
      const v = s.values[i];
      return v === null || v === undefined ? missingText(model, i) : valueText(model.unit, v);
    }),
    note: model.notes?.[i] ?? null,
  }));
}

export const hasNotes = (model: ChartModel): boolean => (model.notes ?? []).some((n) => n !== null && n !== '');

/**
 * Phrase de synthèse lue par un lecteur d'écran, écrite par le produit (pas la description générée par ECharts) :
 * « Budget par catégorie : 3 catégories. Matériel : prévu 12 000 EUR, engagé 13 500 EUR ; dépassement. … »
 */
export function describe(model: ChartModel): string {
  const n = model.categories.length;
  if (n === 0) return `${model.title} : aucune donnée.`;
  const parts = [`${model.title} : ${plural(n, model.categoryNoun[0], model.categoryNoun[1])}.`];
  const single = model.series.length === 1;
  model.categories.forEach((label, i) => {
    const values = model.series.map((s) => {
      const v = s.values[i];
      const text = v === null || v === undefined ? lowerFirst(missingText(model, i) === '—' ? 'non renseigné' : missingText(model, i)) : valueText(model.unit, v);
      return single ? text : `${lowerFirst(s.label)} ${text}`;
    });
    const note = model.notes?.[i];
    parts.push(`${label} : ${values.join(', ')}${note ? ` ; ${note}` : ''}.`);
  });
  if (model.marker) parts.push(`${model.marker.label} : ${valueText(model.unit, model.marker.value)}.`);
  return parts.join(' ');
}

/** Nom accessible court du graphique. */
export const ariaLabel = (model: ChartModel): string => `Graphique : ${model.title}`;
