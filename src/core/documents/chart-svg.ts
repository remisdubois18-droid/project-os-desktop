/**
 * Graphique imprimable du noyau (BAO-16, relance D-264/D-265, étape E5 ; UC-15) : **type** du modèle neutre d'un graphique,
 * sa **validation** stricte (BAO-16 en est le titulaire, m-a), l'**écrivain SVG** unique d'un graphique et son **tableau de
 * valeurs équivalent**. C'est le seul chemin par lequel un graphique entre dans un document imprimé (`printHtml`, figure
 * « graphique ») : l'appelant passe un modèle, jamais du SVG ; `printHtml` revalide le modèle puis appelle l'écrivain.
 *
 * Le modèle a la même forme que celui des écrans (`src/renderer/components/chart/model.ts`, BAO-6) réduite aux champs que
 * l'impression dessine : un modèle du noyau s'emploie tel quel à l'écran (le modèle du graphique du budget du tableau de
 * bord, `budgetCockpitChartModel`, vit ici, Demande BAO-16-R4 : une seule règle pour l'écran et le fichier, CH-12).
 *
 * Validation (`checkChartModel`) : objet aux seuls champs connus ; séries et catégories bornées en nombre
 * (`CHART_LIMITS`, listes copiées par index) ; valeurs finies (ou `null`, valeur absente, jamais dessinée comme 0) et
 * bornées ; libellés courts, non vides, sans caractère de contrôle ni caractère invisible ou de sens d'écriture, sans
 * balise (`<` suivi d'une lettre, de `/`, `!` ou `?`) ni `]]>` ; tons pris dans une liste fermée (`CHART_TONES`). Le
 * modèle rendu est une **copie** neuve (rien de l'objet reçu n'est relu ensuite).
 *
 * Sûreté de l'écrivain (`chartSvg`, sur le modèle de `core/diagrams/svg-writer.ts`) :
 * - tout texte passe par `escapeXml` (`& < > "`, caractères interdits retirés) ; `escapeXml` n'échappe pas `'` : **tout
 *   attribut s'écrit entre guillemets doubles** (aide `attrs`, seule à écrire un attribut ; noms d'attributs fixés par le
 *   code, jamais un libellé dans un attribut) ;
 * - aucun `<script>`, aucun `foreignObject`, aucun `href` ni `xlink:href`, aucune feuille de style, aucun `url(…)`, aucune
 *   ressource chargée : le SVG s'écrit en ligne dans le document, permis par `PRINT_CSP` sans la changer ;
 * - couleurs d'une **palette fixe** par ton (les valeurs claires des jetons `--chart-*` de l'écran) : aucune valeur du
 *   modèle n'entre dans un style.
 */
import type { BudgetSummary } from '../contracts/api/finance';
import { PosError } from '../contracts/errors';
import { wrapLabel } from '../diagrams/svg-writer';
import { CONTROL_CHARS } from '../domain/board-print';
import { hasInvisibleChar, plural } from '../domain/text';
import { formatAmount, formatMoney } from '../finance/format';
import { escapeXml } from './xml';

/** Rôles de couleur admis : liste fermée (mêmes rôles que l'écran, BAO-6). */
export const CHART_TONES = ['planned', 'committed', 'actual', 'envelope', 'progress', 'blocked', 'late'] as const;
export type ChartTone = (typeof CHART_TONES)[number];

/** Unité : montant et devise ; part en pour cent ; quantité avec son libellé (`one` : au singulier, facultatif). */
export type ChartUnit = { kind: 'amount'; currency: string } | { kind: 'percent' } | { kind: 'count'; label: string; one?: string };

export interface ChartSeries {
  key: string;
  label: string;
  tone: ChartTone;
  /** Une valeur par catégorie, dans l'ordre de `categories` ; `null` = absente. */
  values: (number | null)[];
}

/** Modèle neutre d'un graphique en barres (catégories en abscisse, une barre par série). */
export interface ChartModel {
  /** Titre court (nom accessible, légende du tableau équivalent). */
  title: string;
  /** En-tête de la colonne des catégories du tableau équivalent. */
  categoryHeader: string;
  /** Nom d'une catégorie au singulier et au pluriel (description). */
  categoryNoun: [string, string];
  categories: string[];
  series: ChartSeries[];
  unit: ChartUnit;
  /** Une couleur par catégorie (graphique à une seule série, ex. mesures du budget). */
  categoryTones?: ChartTone[];
}

/**
 * Bornes du modèle (choix réversibles) : 8 séries, 60 catégories, libellés de 120 signes (la borne des libellés des
 * méthodes, `labelSchema`), devise ou unité de 16 signes, valeurs de valeur absolue au plus 10^15.
 */
export const CHART_LIMITS = { maxSeries: 8, maxCategories: 60, maxLabelSigns: 120, maxUnitSigns: 16, maxAbsValue: 1e15 } as const;

const MODEL_KEYS = new Set(['title', 'categoryHeader', 'categoryNoun', 'categories', 'series', 'unit', 'categoryTones']);
const SERIES_KEYS = new Set(['key', 'label', 'tone', 'values']);

const refuse = (message: string): never => {
  throw new PosError('VALIDATION', `Graphique refusé : ${message} Rien n’a été imprimé.`);
};

function record(value: unknown, what: string, allowed: ReadonlySet<string>): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(`${what} attendu.`);
  const o = value as Record<string, unknown>;
  const unknown = Object.keys(o).filter((k) => !allowed.has(k));
  if (unknown.length > 0) refuse(`${what} : champ inconnu (${unknown.length}).`);
  return o;
}

/**
 * Liste bornée, copiée **par index** sur la longueur lue une seule fois (relance 3, m1) : jamais par l'itérateur, qu'un
 * tableau reçu peut redéfinir (`Symbol.iterator`) pour rendre plus d'éléments que sa longueur contrôlée. Une longueur qui
 * n'est pas un entier (liste mandataire) est refusée.
 */
function list(value: unknown, what: string, min: number, max: number): unknown[] {
  if (!Array.isArray(value)) refuse(`${what} : liste attendue.`);
  const a = value as unknown[];
  const n: unknown = a.length;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) return refuse(`${what} : liste attendue.`);
  if (n < min) refuse(`${what} : liste vide.`);
  if (n > max) refuse(`${what} : plus de ${max} éléments.`);
  return Array.from({ length: n }, (_, i) => a[i]);
}

/** Balise ou fin de section CDATA dans un libellé : refusées (le texte serait sinon lu comme du balisage s'il fuyait). */
const MARKUP = /<[A-Za-z!/?]|]]>/;
/**
 * Caractères invisibles ou trompeurs d'un libellé : contrôles C0 et C1 et séparateurs U+2028 et U+2029 d'abord
 * (`CONTROL_CHARS`, message propre), puis l'aide commune du noyau `hasInvisibleChar` (`domain/text.ts`, Demande BAO-16-D12,
 * D-267) : direction, ignorables, non-caractères, moitiés isolées ; emoji composés admis (ZWJ entre deux pictogrammes,
 * sélecteur de variante juste après un pictogramme, D-267 réponse 1).
 */

/** Libellé court : texte non vide, sans contrôle ni caractère invisible, sans balise ni `]]>`, au plus `max` signes. Le message ne recopie jamais le texte. */
function label(value: unknown, what: string, max: number = CHART_LIMITS.maxLabelSigns): string {
  if (typeof value !== 'string') return refuse(`${what} : texte attendu.`);
  if (value.trim() === '') refuse(`${what} : texte vide.`);
  if (Array.from(value).length > max) refuse(`${what} : plus de ${max} signes.`);
  if (CONTROL_CHARS.test(value)) refuse(`${what} : caractère de contrôle.`);
  if (hasInvisibleChar(value)) refuse(`${what} : caractère invisible ou de sens d’écriture.`);
  if (MARKUP.test(value)) refuse(`${what} : balise refusée.`);
  return value;
}

function tone(value: unknown, what: string): ChartTone {
  if (typeof value !== 'string' || !(CHART_TONES as readonly string[]).includes(value)) refuse(`${what} : couleur inconnue.`);
  return value as ChartTone;
}

function chartValue(value: unknown, what: string): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return refuse(`${what} : nombre fini attendu.`);
  if (Math.abs(value) > CHART_LIMITS.maxAbsValue) refuse(`${what} : valeur hors bornes.`);
  // -0 et 0 s'écrivent de même.
  return value === 0 ? 0 : value;
}

function unit(value: unknown): ChartUnit {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return refuse('unité attendue.');
  const kind = (value as { kind?: unknown }).kind;
  if (kind === 'amount') {
    const o = record(value, 'Unité', new Set(['kind', 'currency']));
    return { kind: 'amount', currency: label(o.currency, 'Devise', CHART_LIMITS.maxUnitSigns) };
  }
  if (kind === 'percent') {
    record(value, 'Unité', new Set(['kind']));
    return { kind: 'percent' };
  }
  if (kind === 'count') {
    const o = record(value, 'Unité', new Set(['kind', 'label', 'one']));
    const one = o.one === undefined ? {} : { one: label(o.one, 'Unité', CHART_LIMITS.maxUnitSigns) };
    return { kind: 'count', label: label(o.label, 'Unité', CHART_LIMITS.maxUnitSigns), ...one };
  }
  return refuse('unité inconnue.');
}

/**
 * Valide un modèle de graphique reçu (de n'importe quel appelant ; une marque de type disparaît à l'exécution) et en rend
 * une copie neuve. Refus `VALIDATION` expliqué, sans recopier le texte reçu.
 */
export function checkChartModel(input: unknown): ChartModel {
  const o = record(input, 'Modèle de graphique', MODEL_KEYS);
  const title = label(o.title, 'Titre');
  const categoryHeader = label(o.categoryHeader, 'En-tête des catégories');
  const noun = list(o.categoryNoun, 'Nom des catégories', 2, 2);
  const categoryNoun: [string, string] = [label(noun[0], 'Nom des catégories'), label(noun[1], 'Nom des catégories')];
  const categories = list(o.categories, 'Catégories', 1, CHART_LIMITS.maxCategories).map((c) => label(c, 'Catégorie'));
  const series = list(o.series, 'Séries', 1, CHART_LIMITS.maxSeries).map((raw): ChartSeries => {
    const s = record(raw, 'Série', SERIES_KEYS);
    const values = list(s.values, 'Valeurs', categories.length, categories.length).map((v) => chartValue(v, 'Valeur'));
    return { key: label(s.key, 'Clé de série'), label: label(s.label, 'Série'), tone: tone(s.tone, 'Série'), values };
  });
  const model: ChartModel = { title, categoryHeader, categoryNoun, categories, series, unit: unit(o.unit) };
  if (o.categoryTones !== undefined) model.categoryTones = list(o.categoryTones, 'Couleurs des catégories', categories.length, categories.length).map((t) => tone(t, 'Catégorie'));
  return model;
}

/* ----------------------------------------------------------------------------------- Texte des valeurs, tableau */

/** Valeur mise en forme avec son unité (même règle que l'écran) : montant suivi de la devise ; part en pour cent entier. */
export function chartValueText(u: ChartUnit, value: number): string {
  switch (u.kind) {
    case 'amount':
      return `${formatMoney(value)} ${u.currency}`;
    case 'percent':
      return `${Math.round(value)} %`;
    case 'count':
      if (!u.label) return formatAmount(value);
      return `${formatAmount(value)} ${u.one !== undefined && Math.abs(value) < 2 ? u.one : u.label}`;
  }
}

/** Texte d'une valeur absente (comme l'écran). */
export const CHART_MISSING = '—';

/** Tableau de valeurs équivalent : une ligne par catégorie, une colonne par série (mêmes cellules que l'écran). */
export function chartTable(model: ChartModel): { columns: string[]; rows: string[][] } {
  return {
    columns: [model.categoryHeader, ...model.series.map((s) => s.label)],
    rows: model.categories.map((c, i) => [c, ...model.series.map((s) => {
      const v = s.values[i];
      return v === null || v === undefined ? CHART_MISSING : chartValueText(model.unit, v);
    })]),
  };
}

/* ---------------------------------------------------------------------------------------------- Écrivain SVG */

/** Palette fixe (valeurs claires des jetons `--chart-*` de l'écran, `jetons.css`) : le document imprimé est sur fond blanc. */
export const CHART_PALETTE: Readonly<Record<ChartTone, string>> = {
  planned: '#3a4bd8',
  committed: '#c2620a',
  actual: '#7a4fc4',
  envelope: '#4a5465',
  progress: '#3a4bd8',
  blocked: '#bf3217',
  late: '#b87a0a',
};
const INK = '#111111';
const TEXT = '#4a5465';
const AXIS = '#7a8492';
const FONT = 'Segoe UI, Liberation Sans, Arial, sans-serif';
const WIDTH = 640;
const HEIGHT = 260;
const MARGIN = 16;
const LEGEND_H = 22;
const VALUE_H = 18;
const LABEL_LINE = 14;
const CHAR_W = 6.5;

const num = (v: number) => String(Math.round(v * 100) / 100);

/** Seule écriture d'un attribut : nom fixe (du code), valeur échappée, guillemets doubles. */
function attrs(values: Record<string, string | number>): string {
  let out = '';
  for (const [name, value] of Object.entries(values)) out += ` ${name}="${escapeXml(typeof value === 'number' ? num(value) : value)}"`;
  return out;
}
const el = (tag: string, a: Record<string, string | number>, inner?: string) => (inner === undefined ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${inner}</${tag}>`);
const text = (content: string, a: Record<string, string | number>) => el('text', { 'font-family': FONT, fill: INK, ...a }, escapeXml(content));

export interface ChartSvg {
  svg: string;
  width: number;
  height: number;
}

/** Couleur d'une barre : par catégorie pour une seule série qui en porte, sinon celle de la série. */
const barTone = (model: ChartModel, s: ChartSeries, i: number): ChartTone => (model.series.length === 1 && model.categoryTones ? model.categoryTones[i]! : s.tone);

/**
 * Dessine un graphique validé (`checkChartModel`) : barres groupées par catégorie, ligne du zéro, valeur écrite au-dessus de
 * chaque barre (« — » pour une valeur absente, jamais une barre de hauteur 0), libellés des catégories, légende des séries
 * s'il y en a plusieurs. Document SVG autonome, fond blanc. L'écrivain ne revalide pas (l'impression le fait).
 */
export function chartSvg(model: ChartModel, options: { title?: string } = {}): ChartSvg {
  const n = model.categories.length;
  const legend = model.series.length > 1;
  const top = MARGIN + (legend ? LEGEND_H : 0) + VALUE_H;
  const bottom = HEIGHT - MARGIN - 2 * LABEL_LINE - 6;
  const values = model.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const lo = Math.min(0, ...values);
  let hi = Math.max(0, ...values);
  if (hi === lo) hi = lo + 1;
  // Valeur négative : sa valeur s'écrit sous la barre ; place gardée pour qu'elle ne touche pas les libellés des catégories.
  const plotBottom = lo < 0 ? bottom - VALUE_H : bottom;
  const y = (v: number) => plotBottom - ((v - lo) / (hi - lo)) * (plotBottom - top);
  const zero = y(0);
  const groupW = (WIDTH - 2 * MARGIN) / n;
  const barW = Math.min(56, (groupW * 0.72) / model.series.length);
  const showValues = barW >= 30 || model.series.length === 1;
  const valueSize = barW >= 44 ? 11 : 9;

  const parts: string[] = [];
  const title = options.title?.trim() || model.title;
  parts.push(el('title', {}, escapeXml(title)));
  parts.push(el('desc', {}, escapeXml(`${model.title} : ${plural(n, model.categoryNoun[0], model.categoryNoun[1])}.`)));
  parts.push(el('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, fill: '#ffffff' }));

  if (legend) {
    let x = MARGIN;
    for (const s of model.series) {
      parts.push(el('rect', { x, y: MARGIN, width: 10, height: 10, fill: CHART_PALETTE[s.tone] }));
      const shown = wrapLabel(s.label, 28, 1)[0]!;
      parts.push(text(shown, { x: x + 14, y: MARGIN + 9, 'font-size': 10 }));
      x += 14 + Array.from(shown).length * 6 + 16;
    }
  }

  model.categories.forEach((category, i) => {
    const gx = MARGIN + i * groupW;
    const first = gx + (groupW - barW * model.series.length) / 2;
    model.series.forEach((s, k) => {
      const v = s.values[i] ?? null;
      const bx = first + k * barW;
      const cx = bx + barW / 2;
      if (v === null) {
        if (showValues) parts.push(text(CHART_MISSING, { x: cx, y: zero - 4, 'text-anchor': 'middle', 'font-size': valueSize, fill: TEXT }));
        return;
      }
      const vy = y(v);
      const h = Math.abs(zero - vy);
      parts.push(el('rect', { x: bx + 1, y: Math.min(vy, zero), width: Math.max(1, barW - 2), height: Math.max(h, 0.5), fill: CHART_PALETTE[barTone(model, s, i)] }));
      if (showValues) parts.push(text(chartValueText(model.unit, v), { x: cx, y: v >= 0 ? vy - 4 : vy + valueSize + 2, 'text-anchor': 'middle', 'font-size': valueSize }));
    });
    const lines = wrapLabel(category, Math.max(4, groupW / CHAR_W), 2);
    lines.forEach((line, k) => parts.push(text(line, { x: gx + groupW / 2, y: bottom + 6 + (k + 1) * LABEL_LINE - 3, 'text-anchor': 'middle', 'font-size': 11, fill: TEXT })));
  });
  parts.push(el('line', { x1: MARGIN, y1: zero, x2: WIDTH - MARGIN, y2: zero, stroke: AXIS, 'stroke-width': 1 }));

  const svg = `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, width: WIDTH, height: HEIGHT, role: 'img' })}>${parts.join('')}</svg>`;
  return { svg, width: WIDTH, height: HEIGHT };
}

/* ---------------------------------------------------------------------------- Graphique du budget (Demande R4) */

/**
 * Petit graphique de l'encart « Budget » du tableau de bord (UC-15, BAO-6) : une barre par mesure disponible
 * (`summary.totals`) et l'enveloppe, mêmes chiffres que la liste `cockpit-figures` de l'encart. **Déplacé tel quel** de
 * `src/renderer/features/finance/BudgetCockpitChart.tsx` (Demande BAO-16-R4, accordée par la coordination, CH-146) : l'écran
 * et l'export du tableau de bord l'appellent tous deux (une seule règle, CH-12).
 */
export function budgetCockpitChartModel(summary: BudgetSummary): ChartModel {
  const measures = summary.measures.filter((m) => m.available);
  const envelope = summary.envelope && summary.envelope.value !== null ? summary.envelope : null;
  const categories = [...measures.map((m) => m.label), ...(envelope ? [envelope.label] : [])];
  const tones: ChartTone[] = [...measures.map((m) => m.key), ...(envelope ? (['envelope'] as const) : [])];
  return {
    title: 'Totaux du budget',
    categoryHeader: 'Mesure',
    categoryNoun: ['montant', 'montants'],
    categories,
    series: [{ key: 'amount', label: 'Montant', tone: 'planned', values: [...measures.map((m) => summary.totals[m.key]), ...(envelope ? [envelope.value] : [])] }],
    categoryTones: tones,
    unit: { kind: 'amount', currency: summary.currency },
  };
}
