/**
 * Lecture du classeur que Planner produit (menu « … » du plan, « Exporter le plan vers Excel »), une ligne par tâche. Les colonnes se
 * reconnaissent à leur nom, en anglais ou en français, où que commence le tableau : certains exports portent d'abord le nom du plan.
 * Planner n'y met ni les commentaires ni les pièces jointes, et des cases cochées il ne dit que le nombre. Fonctions pures.
 */
import { isIsoDate } from '../domain/dates';
import type { LabelColorKey } from '../domain/labels';
import { foldText, plural } from '../domain/text';
import { BOARD_IMPORT_MAX_CARDS, boardLine, boardPerson, boardText, type DateOrder, type SourceBoard, type SourceCard, type SourceChecklist } from './board-source';
import { normalizeLabel } from './convert';

type Field = 'key' | 'title' | 'bucket' | 'progress' | 'priority' | 'people' | 'createdBy' | 'start' | 'due' | 'recurring' | 'completedOn' | 'completedBy' | 'checked' | 'checklist' | 'labels' | 'description';

/** Noms des colonnes, sans accent ni casse (`normalizeLabel`). Les derniers de chaque ligne viennent des plans « premium ». */
const HEADERS: Record<Field, readonly string[]> = {
  key: ['task id', 'id de tache', 'id de la tache', 'identifiant de tache', 'identifiant de la tache'],
  title: ['task name', 'nom de tache', 'nom de la tache', 'name', 'nom'],
  bucket: ['bucket name', 'nom du compartiment', 'nom de compartiment', 'bucket', 'compartiment'],
  progress: ['progress', 'progression', 'avancement', 'complete', 'acheve'],
  priority: ['priority', 'priorite'],
  people: ['assigned to', 'attribue a', 'affecte a', 'attribuee a'],
  createdBy: ['created by', 'cree par', 'creee par'],
  start: ['start date', 'date de debut', 'date debut', 'start', 'debut'],
  due: ['due date', 'date d echeance', 'echeance', 'finish', 'fin'],
  recurring: ['is recurring', 'est periodique', 'est recurrente', 'est recurrent'],
  completedOn: ['completed date', 'la date de fin', 'date de fin', 'date d achevement', 'date de realisation'],
  completedBy: ['completed by', 'execute par', 'termine par', 'terminee par', 'effectue par'],
  checked: ['completed checklist items', 'elements de la liste de controle effectues', 'elements de liste de controle effectues', 'elements de la liste de controle termines'],
  checklist: ['checklist items', 'elements de la liste de controle', 'elements de liste de controle', 'liste de controle'],
  labels: ['labels', 'etiquettes'],
  description: ['description', 'notes'],
};
const FIELD_OF = new Map(Object.entries(HEADERS).flatMap(([f, names]) => names.map((n) => [n, f as Field] as const)));
const ENGLISH = new Set(['task name', 'bucket name', 'name', 'bucket', 'due date', 'start date', 'finish', 'start']);
const PLAN_NAME = new Set(['plan name', 'nom du plan', 'plan title', 'titre du plan']);
const PLAN_ID = new Set(['plan id', 'id du plan', 'id de plan', 'identifiant du plan']);
/** L'en-tête est cherché dans les premières lignes de chaque feuille. */
const HEADER_ROWS = 30;

export interface SheetRecords {
  name: string;
  records: readonly { line: number; cells: readonly string[] }[];
}

/** Colonnes reconnues d'une ligne d'en-tête ; `null` si ce n'en est pas une de Planner : il lui faut un titre et un compartiment. */
function headerOf(cells: readonly string[]): Map<Field, number> | null {
  const found = new Map<Field, number>();
  cells.forEach((c, i) => {
    const f = FIELD_OF.get(normalizeLabel(c));
    if (f && !found.has(f)) found.set(f, i);
  });
  return found.has('title') && found.has('bucket') && found.size >= 4 ? found : null;
}

/** Vrai si ces noms de colonnes sont ceux d'un export de Planner (D-1533) : l'import ordinaire propose alors la reprise entière. */
export const isPlannerHeader = (cells: readonly string[]): boolean => headerOf(cells) !== null;

interface Found {
  header: Map<Field, number>;
  english: boolean;
  rows: SheetRecords['records'];
}
function findTable(sheets: readonly SheetRecords[]): Found | null {
  for (const s of sheets) {
    for (const [i, r] of s.records.slice(0, HEADER_ROWS).entries()) {
      const header = headerOf(r.cells);
      if (header) return { header, english: r.cells.some((c) => ENGLISH.has(normalizeLabel(c))), rows: s.records.slice(i + 1) };
    }
  }
  return null;
}

/** Valeur écrite à côté d'un nom (« Plan name | Déménagement »), ou dessous, avant le tableau ou sur une autre feuille. */
function besideName(sheets: readonly SheetRecords[], names: ReadonlySet<string>): string {
  for (const s of sheets) {
    const top = s.records.slice(0, HEADER_ROWS);
    for (const [i, r] of top.entries()) {
      if (headerOf(r.cells)) break;
      const at = r.cells.findIndex((c) => names.has(normalizeLabel(c)));
      if (at < 0) continue;
      const beside = boardLine(r.cells[at + 1]);
      const known = PLAN_NAME.has(normalizeLabel(beside)) || PLAN_ID.has(normalizeLabel(beside));
      const value = beside && !known ? beside : boardLine(top[i + 1]?.cells[at]);
      if (value) return value;
    }
  }
  return '';
}

const PROGRESS: { key: string; name: string; names: readonly string[] }[] = [
  { key: 'todo', name: 'Non démarrée', names: ['not started', 'non demarre', 'non demarree', 'non commence', 'non commencee', 'pas commence', 'pas demarre', ''] },
  { key: 'doing', name: 'En cours', names: ['in progress', 'en cours'] },
  { key: 'done', name: 'Terminée', names: ['completed', 'complete', 'termine', 'terminee', 'effectue', 'effectuee', 'acheve', 'achevee'] },
];

/** Avancement écrit en mots, en pourcentage (« 50 % », « 50 ») ou en part (« 0,5 ») ; `null` : inconnu. */
function progressOf(raw: string): string | null {
  const known = PROGRESS.find((p) => p.names.includes(raw.trim() === '' ? '' : normalizeLabel(raw)));
  if (known) return known.key;
  const m = /^(\d{1,3}(?:[.,]\d+)?)\s*(%?)$/.exec(raw.trim());
  if (!m) return null;
  const n = Number(m[1]!.replace(',', '.'));
  return n <= 0 ? 'todo' : n >= 100 || (n === 1 && m[2] === '') ? 'done' : 'doing';
}

const PRIORITY = new Map(Object.entries({ urgent: 'Urgente', urgente: 'Urgente', important: 'Importante', importante: 'Importante', medium: 'Moyenne', moyen: 'Moyenne', moyenne: 'Moyenne', low: 'Faible', faible: 'Faible', basse: 'Faible', bas: 'Faible' }));

const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ ,T].*)?$/;
const ISO = /^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/;

/** Ordre du jour et du mois, tel que toutes les dates du fichier le montrent. */
function orderOf(dates: readonly string[], english: boolean): SourceBoard['dateOrder'] {
  const parts = dates.flatMap((d) => {
    const m = SLASHED.exec(d);
    return m ? [{ raw: d, a: Number(m[1]), b: Number(m[2]) }] : [];
  });
  if (parts.length === 0) return null;
  const days = parts.filter((p) => p.a > 12 && p.b <= 12);
  const months = parts.filter((p) => p.b > 12 && p.a <= 12);
  const [day, month] = [days[0], months[0]];
  const doubt = parts.find((p) => p.a !== p.b) ?? parts[0]!;
  if (day && !month) return { order: 'dmy', certain: true, example: day.raw };
  if (month && !day) return { order: 'mdy', certain: true, example: month.raw };
  // Des dates dans les deux ordres : le plus fréquent l'emporte, avec un exemple qui s'y lit.
  if (day && month) return days.length > months.length || (days.length === months.length && !english) ? { order: 'dmy', certain: false, example: day.raw } : { order: 'mdy', certain: false, example: month.raw };
  // Aucune date après le 12 du mois : un export aux colonnes en anglais met le mois d'abord. La personne peut changer.
  return { order: english ? 'mdy' : 'dmy', certain: false, example: doubt.raw };
}

function dayOf(raw: string, order: DateOrder): string | null {
  const iso = ISO.exec(raw);
  if (iso) return isIsoDate(iso[1]!) ? iso[1]! : null;
  const m = SLASHED.exec(raw);
  if (!m) return null;
  const [d, mo] = order === 'dmy' ? [m[1]!, m[2]!] : [m[2]!, m[1]!];
  const value = `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isIsoDate(value) ? value : null;
}

/** Cases d'une liste : deux cases de même texte restent deux cases. */
const splitEntries = (raw: string): string[] => raw.split(';').map((x) => boardLine(x)).filter(Boolean);
const splitList = (raw: string): string[] => [...new Set(splitEntries(raw))];
const YES = new Set(['true', 'vrai', 'yes', 'oui', '1']);
const PALETTE: readonly LabelColorKey[] = ['bleu', 'vert', 'jaune', 'orange', 'rouge', 'violet', 'rose', 'gris'];
export const NO_BUCKET = 'Sans compartiment';

/** Plan lu ; `null` : aucune feuille n'a les colonnes de Planner. `order` : ordre des dates choisi par la personne. */
export function readPlannerBoard(sheets: readonly SheetRecords[], fallbackName: string, order?: DateOrder): SourceBoard | null {
  const table = findTable(sheets);
  if (!table) return null;
  const { header } = table;
  const cell = (r: { cells: readonly string[] }, f: Field): string => {
    const at = header.get(f);
    return at === undefined ? '' : (r.cells[at] ?? '').trim();
  };
  const warnings: string[] = [];
  const rows = table.rows.filter((r) => cell(r, 'title') !== '' || cell(r, 'key') !== '');
  if (rows.length > BOARD_IMPORT_MAX_CARDS) warnings.push(`Ce plan compte plus de ${BOARD_IMPORT_MAX_CARDS.toLocaleString('fr-FR')} tâches : seules les premières sont lues.`);
  const read = rows.slice(0, BOARD_IMPORT_MAX_CARDS);
  const detected = orderOf(read.flatMap((r) => (['start', 'due', 'completedOn'] as const).map((f) => cell(r, f))), table.english);
  const dateOrder = detected && { ...detected, order: order ?? detected.order };
  const by = dateOrder?.order ?? 'dmy';

  const columns: SourceBoard['columns'] = [];
  const columnOf = (raw: string): string => {
    const name = boardLine(raw) || NO_BUCKET;
    const key = foldText(name);
    if (!columns.some((c) => c.key === key)) columns.push({ key, name, archived: false });
    return key;
  };
  const labels: SourceBoard['labels'] = [];
  const labelKeys = new Set<string>();
  const labelOf = (name: string): string => {
    const key = foldText(name);
    // Planner n'écrit pas les couleurs dans son fichier : une couleur différente par étiquette, dans l'ordre.
    if (!labelKeys.has(key)) labels.push({ key, name, color: PALETTE[labels.length % PALETTE.length]! });
    labelKeys.add(key);
    return key;
  };

  let unreadable = 0;
  const cards = read.map((r): SourceCard => {
    const extras: string[] = [];
    const day = (f: 'start' | 'due', what: string): string | null => {
      const raw = cell(r, f);
      const value = raw === '' ? null : dayOf(raw, by);
      if (raw !== '' && value === null) {
        unreadable++;
        extras.push(`${what} illisible dans le fichier : « ${raw} »`);
      }
      return value;
    };
    const rawProgress = cell(r, 'progress');
    const progress = progressOf(rawProgress);
    if (progress === null) extras.push(`Avancement dans Planner : « ${rawProgress} »`);
    const names = splitEntries(cell(r, 'checklist'));
    const count = /^(\d+)\s*\/\s*(\d+)$/.exec(cell(r, 'checked'));
    const [ticked, total] = count ? [Number(count[1]), Number(count[2])] : [0, names.length];
    const all = names.length > 0 && ticked === total && ticked > 0;
    if (names.length > 0 && ticked > 0 && !all) extras.push(`${ticked} ${ticked > 1 ? 'cases' : 'case'} sur ${total} ${ticked > 1 ? 'étaient cochées' : 'était cochée'} dans Planner ; son fichier ne dit pas ${ticked > 1 ? 'lesquelles' : 'laquelle'}`);
    if (count && total !== names.length && names.length > 0) extras.push(`La liste à cocher compte ${total} ${total > 1 ? 'cases' : 'case'} dans Planner ; un point-virgule dans le texte d’une case a pu la couper en deux`);
    const priority = cell(r, 'priority');
    const doneBy = boardLine(cell(r, 'completedBy'));
    const on = cell(r, 'completedOn');
    const onDay = on === '' ? null : dayOf(on, by);
    if (on !== '' || doneBy !== '') extras.push(`Terminée dans Planner${on ? ` le ${onDay ? onDay.split('-').reverse().join('/') : on}` : ''}${doneBy ? ` par ${doneBy}` : ''}`);
    if (YES.has(normalizeLabel(cell(r, 'recurring')))) extras.push('Cette tâche se répétait dans Planner ; la répétition n’est pas dans son fichier');
    const checklists: SourceChecklist[] = names.length ? [{ title: 'Liste à cocher', entries: names.map((text) => ({ text, done: all, assignee: null, due: null })) }] : [];
    return {
      key: boardLine(cell(r, 'key')).slice(0, 200) || null,
      line: r.line,
      title: boardLine(cell(r, 'title')),
      description: boardText(cell(r, 'description')),
      column: columnOf(cell(r, 'bucket')),
      progress: progress ?? 'todo',
      done: progress === 'done',
      archived: false,
      labels: splitList(cell(r, 'labels')).map(labelOf),
      people: splitList(cell(r, 'people')).map(boardPerson),
      start: day('start', 'Date de début'),
      due: day('due', 'Échéance'),
      priority: priority === '' ? null : (PRIORITY.get(normalizeLabel(priority)) ?? boardLine(priority)),
      checklists,
      comments: [],
      missingComments: 0,
      extras,
    };
  });
  if (unreadable > 0) warnings.push(`${plural(unreadable, 'date ne se lit pas', 'dates ne se lisent pas')} dans l’ordre retenu : un commentaire de l’élément garde ce que dit le fichier.`);
  const rankOf = new Map(columns.map((c, i) => [c.key, i] as const));
  cards.sort((a, b) => rankOf.get(a.column)! - rankOf.get(b.column)! || a.line - b.line);
  return {
    tool: 'planner',
    id: besideName(sheets, PLAN_ID) || null,
    name: besideName(sheets, PLAN_NAME) || fallbackName,
    columns,
    progress: PROGRESS.map((p) => ({ key: p.key, name: p.name })),
    labels,
    cards,
    warnings,
    dateOrder,
  };
}
