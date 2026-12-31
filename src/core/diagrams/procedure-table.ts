/**
 * Procédure dessinée depuis un tableau collé (D-963) : une ligne par étape, avec son acteur et sa suite. Le modèle rendu est sans place :
 * l'écran le range. Rien n'est corrigé en silence : ce qui n'a pas pu être relié est rendu à part, pour être dit. Fonctions pures.
 */
import { foldText } from '../domain/text';
import { PosError } from '../contracts/errors';
import { checkDiagram, diagramVersionOf, PROCEDURE_SHAPES, type DiagramModel, type DiagramNode, type DiagramShape } from './model';
import { DIAGRAM_LIMITS } from './model-rules';
import { cleanCell, isCut, tableRows } from './pasted-table';
import { SHAPE_NAMES } from './shapes';

type Role = 'number' | 'label' | 'shape' | 'actor' | 'next';
/** Titres de colonnes : mots entiers, puis débuts (« Acteur principal », « Libellé de l'étape »). Le premier rôle qui convient l'emporte. */
const HEADS: readonly (readonly [role: Role, words: readonly string[], starts: readonly string[]])[] = [
  ['next', ['next', 'vers'], ['suite', 'suivant', 'ensuite', 'etape suivante', 'etapes suivantes', 'prochaine etape']],
  ['number', ['n°', 'no', 'n', 'num', '#', 'id', 'identifiant', 'ordre', 'rang'], ['n° ', 'numero']],
  ['shape', ['nature'], ['forme', 'type']],
  ['actor', ['qui', 'couloir', 'fonction'], ['acteur', 'responsable', 'service', 'role']],
  ['label', ['step', 'quoi', 'nom'], ['etape', 'action', 'activite', 'tache', 'libelle', 'description', 'intitule', 'nom de', 'operation']],
];
/** Au-delà, la lecture figerait l'écran ; une procédure de 2 000 étapes tient largement. */
const MAX_CHARS = 500_000;
const END_WORDS = ['fin', 'aucune', 'aucun', 'stop', '-', '–', '—'];

/** Mots d'une colonne « Forme » : les noms des formes à l'écran, et leurs synonymes courants. */
const SHAPES: ReadonlyMap<string, DiagramShape> = new Map<string, DiagramShape>([
  ...PROCEDURE_SHAPES.map((s): [string, DiagramShape] => [foldText(SHAPE_NAMES[s]), s]),
  ['depart', 'start'], ['action', 'step'], ['tache', 'step'], ['activite', 'step'], ['choix', 'decision'], ['question', 'decision'], ['test', 'decision'],
  ['arrivee', 'end'], ['donnee', 'data'], ['base', 'database'], ['sous processus', 'subprocess'], ['sous-procedure', 'subprocess'], ['sous procedure', 'subprocess'], ['manuel', 'manual'], ['manuelle', 'manual'], ['etape manuelle', 'manual'], ['tache manuelle', 'manual'], ['action manuelle', 'manual'], ['delai', 'delay'], ['note', 'note'],
]);

export interface ProcedureTable {
  /** Sans place : toutes les étapes sont à l'origine. */
  model: DiagramModel;
  /** Suites citées qui ne désignent aucune étape : « étape : suite écrite ». */
  unknown: string[];
  /** Numéros portés par plusieurs lignes : une suite mène à la première. */
  doubled: string[];
  /** Mots de la colonne « Forme » qui ne disent aucune forme connue. */
  shapes: string[];
  /** Colonnes remplies dont rien n'est repris. */
  ignored: string[];
  /** Lignes remplies mais sans texte d'étape, laissées de côté. */
  nameless: number;
  /** Textes d'étape ou d'acteur trop longs, coupés. */
  cut: string[];
}

interface Row {
  id: string;
  number: string;
  label: string;
  shape: DiagramShape | undefined;
  actor: string;
  next: string;
}
interface Link {
  to: string;
  label: string;
}

/** « 3 », « 3. », « 3) », « 1.2 ». */
const isNumber = (text: string) => /^\d{1,6}(\.\d{1,4}){0,4}[.)]?$/.test(text.trim());
/** « 03. » et « 3 » désignent la même étape. */
const numberKey = (text: string) => {
  const t = foldText(cleanCell(text));
  return isNumber(t) ? t.replace(/[.)]$/, '').split('.').map(Number).join('.') : t;
};

/** Suites d'une case : « 5 », « 5 ; 7 », « Oui : 5 ; Non : 3 », « Oui → 5 », « 5 (Oui) ». `null` : la suite ne désigne aucune étape. */
function linksOf(cell: string, find: (ref: string) => string | undefined): { links: Link[]; unknown: string[]; ends: boolean } {
  const links: Link[] = [];
  const unknown: string[] = [];
  let ends = false;
  const read = (part: string): Link | 'end' | null => {
    const text = cleanCell(part);
    const whole = find(text);
    if (whole !== undefined) return { to: whole, label: '' };
    if (END_WORDS.includes(foldText(text))) return 'end';
    for (const mark of ['→', '->', '=>', ':']) {
      const k = text.lastIndexOf(mark);
      if (k <= 0) continue;
      const to = find(text.slice(k + mark.length));
      const label = cleanCell(text.slice(0, k));
      // « Oui : 4 ; Non : 3 » : deux suites, pas une seule réponse « Oui : 4 ; Non ».
      const several = /[;|\n]/.test(part.trim()) || (label.includes(',') && read(label.slice(0, label.indexOf(','))) !== null);
      if (to !== undefined && !several) return { to, label };
    }
    const open = text.lastIndexOf('(');
    if (open > 0 && text.endsWith(')')) {
      const to = find(text.slice(0, open));
      if (to !== undefined) return { to, label: cleanCell(text.slice(open + 1, -1)) };
    }
    return null;
  };
  const take = (part: string, more: readonly string[]) => {
    if (cleanCell(part) === '') return;
    const got = read(part);
    if (got === 'end') ends = true;
    else if (got) links.push(got);
    else {
      // Une virgule sépare aussi, sauf quand elle fait partie du nom d'une étape (lu d'abord en entier).
      const mark = more.find((m) => part.includes(m));
      if (mark === undefined) unknown.push(cleanCell(part));
      else for (const p of part.split(mark)) take(p, more.filter((m) => m !== mark));
    }
  };
  take(cell, ['\n', ';', '|', ',']);
  return { links, unknown, ends };
}

interface Columns extends Readonly<Record<Role, number>> {
  titled: boolean;
}

/** Colonnes dites par la première ligne ; `null` : ce n'est pas une ligne de titres. */
function titledColumns(rows: readonly string[][]): Columns | null {
  const body = rows.slice(1);
  let exact = false;
  const roles = (rows[0] ?? []).map((cell): Role | null => {
    const head = foldText(cleanCell(cell)).replaceAll('’', "'").replaceAll('(s)', 's').replace(/ ?[:.]$/, '');
    const found = HEADS.find(([, words, starts]) => words.includes(head) || starts.some((w) => head.startsWith(w)));
    if (found && (found[1].includes(head) || found[2].some((w) => head === w || head === `${w}s`))) exact = true;
    return found?.[0] ?? null;
  });
  const known = new Set(roles.filter((r) => r !== null));
  // Un seul mot reconnu, dans un tableau de plusieurs colonnes ou au début d'une phrase, peut être une vraie étape.
  if (!exact || (known.size < 2 && !(roles.length === 1 && known.has('label')))) return null;
  const at = (role: Role) => roles.indexOf(role);
  const numbered = (c: number) => body.length > 0 && body.every((r) => isNumber(r[c] ?? ''));
  // « Étape | Action » avec des numéros sous « Étape » : le numéro, puis le texte. Sans titre connu, la première colonne inconnue porte le texte.
  const named = [...roles.keys()].filter((c) => roles[c] === 'label');
  const texts = [...named, ...[...roles.keys()].filter((c) => roles[c] === null && cleanCell(rows[0]![c]!) !== '')];
  const label = texts.find((c) => !numbered(c)) ?? texts[0];
  if (label === undefined) return null;
  const number = at('number') >= 0 ? at('number') : (named.find((c) => c !== label && numbered(c)) ?? -1);
  return { titled: true, number, label, shape: at('shape'), actor: at('actor'), next: at('next') };
}

/**
 * Une première ligne de titres dit l'ordre des colonnes. Sans elle : numéro (si la première colonne n'a que des numéros), étape, acteur, suite.
 * Une suite vide mène à la ligne d'en dessous, sauf pour une fin ; « Fin » dans la suite arrête le parcours.
 */
export function procedureFromTable(text: string): ProcedureTable {
  if (text.length > MAX_CHARS) throw new PosError('VALIDATION', `Ce tableau dépasse ${MAX_CHARS.toLocaleString('fr-FR')} signes. Collez-en une partie.`);
  // Sans tabulation, une virgule fait partie du texte, sauf si la première ligne donne des titres de colonnes.
  const split = text.includes('\t') ? null : tableRows(text);
  const rows = split && split[0] && split[0].length > 1 && titledColumns(split) ? split : tableRows(text, '\t');
  const heads = titledColumns(rows);
  const body = heads ? rows.slice(1) : rows;
  const first = !heads && body.length > 0 && body.every((r) => isNumber(r[0] ?? '') && r.length > 1) ? 1 : 0;
  const at: Columns = heads ?? { titled: false, number: first - 1, label: first, shape: -1, actor: first + 1, next: first + 2 };
  const read = new Set([at.number, at.label, at.shape, at.actor, at.next]);
  const wide = Math.max(0, ...rows.map((r) => r.length));
  const ignored = Array.from({ length: wide }, (_, c) => c)
    .filter((c) => !read.has(c) && body.some((r) => cleanCell(r[c] ?? '') !== ''))
    .map((c) => (heads && cleanCell(rows[0]![c] ?? '')) || `colonne ${c + 1}`);

  const steps: Row[] = [];
  const shapes = new Set<string>();
  const doubled = new Set<string>();
  const cut: string[] = [];
  let nameless = 0;
  const byNumber = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const [k, row] of body.entries()) {
    const label = cleanCell(row[at.label] ?? '');
    if (label === '') {
      nameless += 1;
      continue;
    }
    for (const cell of [row[at.label], row[at.actor]]) if (cell && isCut(cell)) cut.push(`${cleanCell(cell).slice(0, 40)}…`);
    const told = cleanCell(row[at.shape] ?? '');
    const shape = SHAPES.get(foldText(told));
    if (told !== '' && shape === undefined) shapes.add(told);
    const id = `n${steps.length + 1}`;
    // Sans colonne de numéros, une suite cite le rang de la ligne.
    const number = at.number >= 0 ? numberKey(row[at.number] ?? '') : String(k + 1);
    if (number !== '' && byNumber.has(number)) doubled.add(number);
    else if (number !== '') byNumber.set(number, id);
    if (!byName.has(foldText(label))) byName.set(foldText(label), id);
    steps.push({ id, number, label, shape, actor: cleanCell(row[at.actor] ?? ''), next: row[at.next] ?? '' });
  }
  if (steps.length === 0) throw new PosError('VALIDATION', 'Aucune étape trouvée dans ce tableau. Il faut une colonne « Étape ».');

  const lanes: { id: string; label: string }[] = [];
  const laneOf = new Map<string, string>();
  for (const s of steps) {
    if (s.actor === '' || laneOf.has(foldText(s.actor))) continue;
    laneOf.set(foldText(s.actor), `l${lanes.length + 1}`);
    lanes.push({ id: `l${lanes.length + 1}`, label: s.actor });
  }
  if (lanes.length > DIAGRAM_LIMITS.lanes) throw new PosError('VALIDATION', `Ce tableau cite ${lanes.length} acteurs ; une procédure en a ${DIAGRAM_LIMITS.lanes} au plus. Vérifiez la colonne des acteurs.`);

  const find = (ref: string) => {
    const t = cleanCell(ref);
    const word = foldText(t);
    // « étape 5 » se lit « 5 ».
    return byNumber.get(numberKey(t)) ?? byName.get(word) ?? (word.startsWith('etape ') ? byNumber.get(numberKey(word.slice(6))) : undefined);
  };
  const edges: DiagramModel['edges'] = [];
  const unknown: string[] = [];
  const nodes: DiagramNode[] = steps.map((s, k) => {
    const told = linksOf(s.next, find);
    for (const u of told.unknown) unknown.push(`${s.label} : ${u}`);
    // Un commentaire se lit à côté : le parcours passe à l'étape d'après.
    let after = k + 1;
    while (steps[after]?.shape === 'note') after += 1;
    const following = steps[after];
    const silent = told.links.length === 0 && !told.ends && told.unknown.length === 0;
    const isAside = s.shape === 'end' || s.shape === 'note';
    const links: Link[] = silent && following && !isAside ? [{ to: following.id, label: '' }] : told.links;
    const wanted = new Map<string, string>();
    for (const l of links) {
      if (l.to === s.id) unknown.push(`${s.label} : elle-même`);
      // Deux réponses vers la même étape : une seule flèche, qui porte les deux.
      else wanted.set(l.to, [wanted.get(l.to), l.label].filter(Boolean).join(', '));
    }
    const kept = wanted.size;
    for (const [to, label] of wanted) edges.push({ from: s.id, to, ...(label ? { label: cleanCell(label) } : {}) });
    const shape: DiagramShape = s.shape ?? (s.label.endsWith('?') || kept > 1 ? 'decision' : k === 0 ? 'start' : kept === 0 && told.unknown.length === 0 ? 'end' : 'step');
    const lane = laneOf.get(foldText(s.actor));
    return { id: s.id, label: s.label, shape, x: 0, y: 0, ...(lane ? { lane } : {}) };
  });
  if (edges.length > DIAGRAM_LIMITS.edges) throw new PosError('VALIDATION', `Ce tableau donne plus de ${DIAGRAM_LIMITS.edges.toLocaleString('fr-FR')} liens. Collez-en une partie.`);
  const bare = { kind: 'procedure' as const, nodes, edges, ...(lanes.length > 0 ? { lanes } : {}) };
  return { model: checkDiagram({ schemaVersion: diagramVersionOf(bare), ...bare }) as DiagramModel, unknown, doubled: [...doubled], shapes: [...shapes], ignored, nameless, cut };
}
