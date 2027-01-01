/**
 * Impression de la frise du projet (PLAN-PDF, UC-16) : règle pure qui construit le `PrintDocument` de la vue Planning **telle qu'affichée**
 * (échelle, regroupement, filtre) sans toucher à `print-html.ts`. Une frise imprimée est un tableau : une ligne par élément (numéro, titre,
 * début, fin) puis une colonne par unité de temps de l'échelle (jour, semaine, mois) où une barre « █ » marque les unités couvertes, « – » celles où la
 * tâche est interrompue en entier (ses dates d'arrêt suivent le titre) ; un jalon est un « ◆ ».
 * Une frise plus large qu'une page est coupée en fenêtres de temps successives (un tableau par fenêtre, mêmes éléments, titrée « Du … au … »).
 * Un regroupement devient des lignes de titre (« Responsable : … ») dans chaque fenêtre. Les éléments sans date suivent dans « Non planifiés ».
 *
 * Le document ne dépend pas du jour (la période va du premier début au dernier fin imprimés, pas de repère « aujourd'hui »). Les pages sont
 * numérotées, le titre du projet et la mention de production figurent sur chaque page : `withRunningHeads` ajoute des boîtes de marge CSS
 * au HTML de `printHtml` (le moteur d'impression les place, le HTML reste autonome et sans script).
 *
 * Aucune base, aucun écran : les éléments sont déjà croisés avec ce que le compte lit (`documents.exportTimelinePdf`).
 */
import { PosError } from '../contracts/errors';
import { dayNumber, fromDayNumber } from '../domain/dates';
import { longDate, printColumnLabel } from '../domain/board-print';
import { isPeopleGroup, labelInSentence, withoutField, type PeopleGroupKey } from '../domain/people-groups';
import { pausesText, type TaskPause } from '../domain/task-pauses';
import type { PrintDocument, PrintTable } from './print-html';

export type TimelinePrintLevel = 'day' | 'week' | 'month';
type FixedGroup = 'assignee' | 'label' | 'column';
export type TimelinePrintGroupBy = 'none' | FixedGroup | PeopleGroupKey;

/** Bornes de l'appel (le contrat les applique en entier). */
export const TIMELINE_PRINT_MAX_GROUPS = 100;
export const TIMELINE_PRINT_MAX_IDS_PER_GROUP = 500;
export const TIMELINE_PRINT_MAX_IDS = 2000;
/** Unités de temps par page (largeur d'un en-tête `12/11`, `nov. 26`) et au plus pour tout le document. */
export const TIMELINE_UNITS_PER_PAGE: Readonly<Record<TimelinePrintLevel, number>> = { day: 21, week: 21, month: 18 };
export const TIMELINE_PRINT_MAX_UNITS = 400;

export interface TimelinePrintRow {
  ref: string;
  title: string;
  /** AAAA-MM-JJ, début au plus égal à la fin. */
  start: string;
  end: string;
  /** Jalon ponctuel, dessiné comme à l'écran : un losange à sa date. */
  milestone?: boolean;
  /** Interruptions qui coupent cette période (`shownPauses`). */
  pauses?: readonly TaskPause[];
}
export interface TimelinePrintGroup {
  /** Nom du groupe (écran) ; `null` : le groupe « sans … » (ou l'absence de regroupement). */
  label: string | null;
  rows: readonly TimelinePrintRow[];
}
export interface TimelinePrintInput {
  projectName: string;
  viewLabel: string;
  level: TimelinePrintLevel;
  groupBy: TimelinePrintGroupBy;
  /** Libellé du champ, pour un regroupement par un champ « Plusieurs personnes » (D-613). */
  groupField?: string | undefined;
  groups: readonly TimelinePrintGroup[];
  unplanned: readonly { ref: string; title: string }[];
  footer: string;
}

const SHORT_MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const LEVEL_WORDS: Readonly<Record<TimelinePrintLevel, string>> = { day: 'par jour', week: 'par semaine', month: 'par mois' };
export const GROUP_WORDS: Readonly<Record<FixedGroup, { title: string; none: string }>> = {
  assignee: { title: 'Responsable', none: 'Sans responsable' },
  label: { title: 'Étiquette', none: 'Sans étiquette' },
  column: { title: 'Colonne', none: 'Dans aucune colonne' },
};
export const BAR = '█';
export const MILESTONE = '◆';
export const PAUSE = '–';

const ymd = (n: number): [number, number, number] => {
  const [y = 0, m = 1, d = 1] = fromDayNumber(n).split('-').map(Number);
  return [y, m, d];
};
/** Rang d'unité d'un numéro de jour : le jour, la semaine (lundi en tête) ou le mois civil. */
export function unitOf(level: TimelinePrintLevel, n: number): number {
  if (level === 'day') return n;
  if (level === 'week') return Math.floor((n + 3) / 7);
  const [y, m] = ymd(n);
  return y * 12 + (m - 1);
}
/** Premier jour (numéro) d'une unité. */
export function unitStart(level: TimelinePrintLevel, u: number): number {
  if (level === 'day') return u;
  if (level === 'week') return u * 7 - 3;
  const y = Math.floor(u / 12);
  const m = (u % 12) + 1;
  return dayNumber(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`);
}
/** En-tête d'une unité : `12/11` (jour, ou lundi de la semaine) ; `nov. 26` (mois). */
export function unitHeader(level: TimelinePrintLevel, u: number): string {
  const first = unitStart(level, u);
  const [y, m, d] = ymd(first);
  return level === 'month' ? `${SHORT_MONTHS[m - 1]} ${String(y).slice(-2)}` : `${d}/${m}`;
}
/** « 12/11/2026 » : date courte des colonnes Du / Au (jamais « aujourd'hui »). */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}/${y}`;
}

const wordsOf = (by: Exclude<TimelinePrintGroupBy, 'none'>, field = 'Personnes'): { title: string; none: string } => (isPeopleGroup(by) ? { title: field, none: withoutField(field) } : GROUP_WORDS[by]);

export function groupHeading(by: TimelinePrintGroupBy, label: string | null, count: number, field?: string): string {
  if (by === 'none') return '';
  const w = wordsOf(by, field);
  const name = label === null ? w.none : `${w.title} : ${printColumnLabel(label)}`;
  return `${name} (${count})`;
}

/** Le document imprimable de la frise. `PosError` si la période dépasse `TIMELINE_PRINT_MAX_UNITS` unités ou s'il n'y a aucun élément daté. */
export function timelinePrintDocument(input: TimelinePrintInput): PrintDocument {
  const dated = input.groups.flatMap((g) => g.rows);
  const tables: PrintTable[] = [];
  const subtitle = `${input.viewLabel} — frise ${LEVEL_WORDS[input.level]}${input.groupBy === 'none' ? '' : `, regroupée par ${labelInSentence(wordsOf(input.groupBy, input.groupField).title)}`}`;
  if (dated.length > 0) {
    const first = Math.min(...dated.map((r) => unitOf(input.level, dayNumber(r.start))));
    const last = Math.max(...dated.map((r) => unitOf(input.level, dayNumber(r.end))));
    const units = last - first + 1;
    if (units > TIMELINE_PRINT_MAX_UNITS) {
      throw new PosError('VALIDATION', `La frise couvre ${units} unités ${LEVEL_WORDS[input.level]} : on en imprime ${TIMELINE_PRINT_MAX_UNITS} au plus. Choisissez une échelle plus large ou filtrez le planning.`, { units, max: TIMELINE_PRINT_MAX_UNITS });
    }
    const per = TIMELINE_UNITS_PER_PAGE[input.level];
    for (let from = first; from <= last; from += per) {
      const to = Math.min(from + per - 1, last);
      const cols = Array.from({ length: to - from + 1 }, (_, i) => from + i);
      const body: string[][] = [];
      for (const g of input.groups) {
        const rows = g.rows.filter((r) => unitOf(input.level, dayNumber(r.end)) >= from && unitOf(input.level, dayNumber(r.start)) <= to);
        if (rows.length === 0) continue;
        if (input.groupBy !== 'none') body.push([groupHeading(input.groupBy, g.label, g.rows.length, input.groupField), '', '', ...cols.map(() => '')]);
        for (const r of rows) {
          const a = unitOf(input.level, dayNumber(r.start));
          const b = unitOf(input.level, dayNumber(r.end));
          body.push([`${r.ref} · ${r.title}${r.pauses?.length ? ` (${pausesText(r.pauses)})` : ''}`, shortDate(r.start), shortDate(r.end), ...cols.map((u) => (u < a || u > b ? '' : markAt(input.level, u, r)))]);
        }
      }
      if (body.length === 0) continue;
      const lo = unitStart(input.level, from);
      const hi = unitStart(input.level, to + 1) - 1;
      tables.push({ heading: `Du ${longDate(fromDayNumber(lo))} au ${longDate(fromDayNumber(hi))}`, columns: ['Élément', 'Du', 'Au', ...cols.map((u) => unitHeader(input.level, u))], rows: body });
    }
  }
  if (input.unplanned.length > 0) tables.push({ heading: `Non planifiés (${input.unplanned.length})`, columns: ['Élément'], rows: input.unplanned.map((u) => [`${u.ref} · ${u.title}`]) });
  return { title: input.projectName, subtitle, tables, footer: input.footer, orientation: 'landscape' };
}

/** Signe d'une unité que la barre couvre. */
function markAt(level: TimelinePrintLevel, u: number, r: TimelinePrintRow): string {
  if (r.milestone) return MILESTONE;
  const from = Math.max(unitStart(level, u), dayNumber(r.start));
  const to = Math.min(unitStart(level, u + 1) - 1, dayNumber(r.end));
  return r.pauses?.some((p) => dayNumber(p.from) <= from && to <= dayNumber(p.to)) ? PAUSE : BAR;
}

/** Nombre d'éléments distincts (un élément à plusieurs étiquettes est compté une fois) : dates, puis sans date. */
export function timelinePrintCounts(groups: readonly TimelinePrintGroup[], unplanned: readonly unknown[]): { items: number; unplanned: number } {
  return { items: new Set(groups.flatMap((g) => g.rows.map((r) => r.ref))).size, unplanned: unplanned.length };
}

/**
 * Texte sûr dans une chaîne CSS entre guillemets : sans contrôle, `\`, `"`, `<` ni `>` (aucune sortie de la feuille de style). Coupé à
 * 200 caractères AVANT l'échappement : une coupe après pourrait séparer `\` de son code et laisser la chaîne ouverte.
 */
export function cssString(text: string): string {
  return Array.from(text)
    .slice(0, 200)
    .join('')
    .replace(new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]', 'g'), ' ')
    .replace(/[\\"<>&]/g, (c) => `\\${c.codePointAt(0)!.toString(16)} `);
}

/**
 * Ajoute aux pages le titre du projet (en haut à gauche), la mention de production (en bas à gauche) et « Page n / N » (en bas à droite), par
 * des boîtes de marge `@page`. À appeler sur le HTML de `printHtml` : la feuille ajoutée reste en ligne (la politique de contenu l'autorise).
 */
export function withRunningHeads(html: string, projectName: string, footer: string): string {
  const css =
    `<style>@page { @top-left { content: "${cssString(projectName)}"; font: 8pt sans-serif; color: #555; }` +
    ` @bottom-left { content: "${cssString(footer)}"; font: 8pt sans-serif; color: #555; }` +
    ` @bottom-right { content: "Page " counter(page) " / " counter(pages); font: 8pt sans-serif; color: #555; } }</style>`;
  // Remplacement par fonction : un nom contenant `$'`, `$`` ou `$$` n'est pas lu comme un motif de remplacement.
  return html.replace('</head>', () => `${css}</head>`);
}
