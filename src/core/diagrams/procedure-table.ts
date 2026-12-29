/**
 * Procédure dessinée depuis un tableau collé (D-963) : une ligne par étape, avec son acteur et sa suite. Le modèle rendu est sans place :
 * l'écran le range. Rien n'est corrigé en silence : ce qui n'a pas pu être relié est rendu à part, pour être dit. Fonctions pures.
 */
import { foldText } from '../domain/text';
import { PosError } from '../contracts/errors';
import { checkDiagram, diagramVersionOf, PROCEDURE_SHAPES, type DiagramModel, type DiagramNode, type DiagramShape } from './model';
import { DIAGRAM_LIMITS } from './model-rules';
import { cleanCell, columnOf, tableRows } from './pasted-table';
import { SHAPE_NAMES } from './shapes';

const NUMBER_WORDS = ['n°', 'no', 'n', 'numero', 'num', '#', 'id', 'identifiant', 'ordre', 'rang', 'numero d’etape', "numero d'etape", 'n° etape', 'n° d’etape', "n° d'etape"];
const STEP_WORDS = ['etape', 'etapes', 'action', 'activite', 'tache', 'libelle', 'description', 'intitule', 'nom', 'operation', 'step', 'quoi'];
const SHAPE_WORDS = ['forme', 'type', 'nature', 'type d’etape', "type d'etape"];
const ACTOR_WORDS = ['acteur', 'acteurs', 'qui', 'responsable', 'couloir', 'service', 'role', 'fonction'];
const NEXT_WORDS = ['suite', 'suivant', 'suivante', 'suivants', 'suivantes', 'etape suivante', 'etapes suivantes', 'ensuite', 'vers', 'next'];
const END_WORDS = ['fin', 'aucune', 'aucun', 'stop', '-', '–', '—'];

/** Mots d'une colonne « Forme » : les noms des formes à l'écran, et leurs synonymes courants. */
const SHAPES: ReadonlyMap<string, DiagramShape> = new Map<string, DiagramShape>([
  ...PROCEDURE_SHAPES.map((s): [string, DiagramShape] => [foldText(SHAPE_NAMES[s]), s]),
  ['depart', 'start'], ['action', 'step'], ['tache', 'step'], ['activite', 'step'], ['choix', 'decision'], ['question', 'decision'], ['test', 'decision'],
  ['arrivee', 'end'], ['donnee', 'data'], ['base', 'database'], ['sous processus', 'subprocess'], ['manuel', 'manual'], ['delai', 'delay'], ['note', 'note'],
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

const isNumber = (text: string) => /^\d{1,6}[.)]?$/.test(text.trim());
/** « 03. » et « 3 » désignent la même étape. */
const numberKey = (text: string) => {
  const t = foldText(cleanCell(text));
  return isNumber(t) ? String(Number.parseInt(t, 10)) : t;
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
  take(cell.slice(0, 4_000), ['\n', ';', '|', ',']);
  return { links, unknown, ends };
}

/**
 * Une première ligne de titres dit l'ordre des colonnes. Sans elle : numéro (si la première colonne n'a que des numéros), étape, acteur, suite.
 * Une suite vide mène à la ligne d'en dessous, sauf pour une fin ; « Fin » dans la suite arrête le parcours.
 */
export function procedureFromTable(text: string): ProcedureTable {
  const rows = tableRows(text);
  const column = (words: readonly string[]) => columnOf(rows[0], words);
  const titled = column(STEP_WORDS) >= 0;
  const body = titled ? rows.slice(1) : rows;
  const first = !titled && body.length > 0 && body.every((r) => isNumber(r[0] ?? '')) ? 1 : 0;
  const at = titled
    ? { number: column(NUMBER_WORDS), label: column(STEP_WORDS), shape: column(SHAPE_WORDS), actor: column(ACTOR_WORDS), next: column(NEXT_WORDS) }
    : { number: first - 1, label: first, shape: -1, actor: first + 1, next: first + 2 };

  const steps: Row[] = [];
  const shapes = new Set<string>();
  const doubled = new Set<string>();
  const byNumber = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const [k, row] of body.entries()) {
    const label = cleanCell(row[at.label] ?? '');
    if (label === '') continue;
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
  return { model: checkDiagram({ schemaVersion: diagramVersionOf(bare), ...bare }) as DiagramModel, unknown, doubled: [...doubled], shapes: [...shapes] };
}
