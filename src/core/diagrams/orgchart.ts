/**
 * Organigramme (D-724) : des personnes, leur fonction et leur responsable, d'une liste à l'écran ou d'un tableau collé. Seuls des noms et
 * des fonctions sont rangés, comme dans tout document : aucun identifiant de fiche, aucune donnée de la liste des personnes. Fonctions pures.
 */
import { foldText } from '../domain/text';
import { PosError } from '../contracts/errors';
import { detectDelimiter, isBlankRecord, parseCsv } from '../imports/csv';
import { checkDiagram, DIAGRAM_RICH_SCHEMA_VERSION, type DiagramModel, type DiagramNode } from './model';
import { CONTROL, DIAGRAM_LIMITS } from './model-rules';

export interface OrgPerson {
  name: string;
  /** Fonction ; vide : non dite. */
  job: string;
  /** Nom du responsable ; vide : en haut de l'organigramme. */
  manager: string;
}

const clean = (text: string) =>
  Array.from(text.slice(0, 2_000).replace(new RegExp(CONTROL.source, 'g'), ' ').replace(/ {2,}/g, ' ').trim())
    .slice(0, DIAGRAM_LIMITS.labelChars)
    .join('')
    .trim();
export const samePerson = (a: string, b: string): boolean => foldText(a.trim()) === foldText(b.trim());

/** Modèle sans disposition : l'écran le range ensuite. Un responsable absent de la liste laisse la personne en haut. Refuse une boucle. */
export function orgChartFrom(people: readonly OrgPerson[]): DiagramModel {
  const ids = new Map<string, string>();
  const kept = people.map((p) => ({ name: clean(p.name), job: clean(p.job), manager: clean(p.manager) })).filter((p) => p.name !== '');
  for (const p of kept) if (!ids.has(foldText(p.name))) ids.set(foldText(p.name), `n${ids.size + 1}`);
  const done = new Set<string>();
  const nodes: DiagramNode[] = [];
  for (const p of kept) {
    const id = ids.get(foldText(p.name))!;
    if (done.has(id)) continue;
    done.add(id);
    const parent = p.manager === '' || samePerson(p.manager, p.name) ? undefined : ids.get(foldText(p.manager));
    nodes.push({ id, label: p.name, ...(p.job ? { detail: p.job } : {}), x: 0, y: 0, ...(parent !== undefined ? { parent } : {}) });
  }
  return checkDiagram({ schemaVersion: DIAGRAM_RICH_SCHEMA_VERSION, kind: 'orgchart', nodes, edges: [] }) as DiagramModel;
}

const NAME_WORDS = ['nom', 'nom complet', 'personne', 'name', 'prenom nom', 'nom prenom', 'nom et prenom', 'prenom et nom', 'collaborateur', 'salarie', 'agent'];
const FIRST_NAME_WORDS = ['prenom', 'first name'];
const JOB_WORDS = ['fonction', 'poste', 'role', 'titre', 'title', 'metier'];
const MANAGER_WORDS = ['responsable', 'manager', 'rattache a', 'superieur', 'n+1', 'chef', 'depend de', 'responsable hierarchique', 'reports to'];

export interface PeopleTable {
  people: OrgPerson[];
  /** Responsables cités sans ligne à eux : ils sont ajoutés en haut. */
  added: string[];
  /** Personnes notées comme leur propre responsable : placées en haut. */
  selfManaged: string[];
  /** Noms écrits sur plusieurs lignes : la première est gardée. */
  doubled: string[];
}

/** Tableau collé depuis un tableur : nom, fonction, responsable. Un tableau trop long ou mal formé est refusé, jamais coupé. Une première ligne de titres dit l'ordre des colonnes ; sans elle, c'est celui-là. */
export function peopleFromTable(text: string): PeopleTable {
  const parsed = parseCsv(text.trim(), text.includes('\t') ? '\t' : detectDelimiter(text).delimiter, { maxRecords: DIAGRAM_LIMITS.nodes + 1 });
  if (parsed.truncated && !parsed.blankTail) throw new PosError('VALIDATION', `Ce tableau a plus de ${DIAGRAM_LIMITS.nodes.toLocaleString('fr-FR')} lignes. Collez-en une partie.`);
  const issue = parsed.issues[0];
  if (issue) throw new PosError('VALIDATION', `À la ligne ${issue.line}, un guillemet est ouvert et jamais refermé. Retirez-le, puis recommencez.`);
  const rows = parsed.records.filter((r) => !isBlankRecord(r)).map((r) => r.cells);
  const heads = (rows[0] ?? []).map((c) => foldText(c).trim());
  const column = (words: readonly string[]) => heads.findIndex((h) => words.includes(h));
  const titled = column(NAME_WORDS) >= 0;
  const [name, job, manager] = titled ? [column(NAME_WORDS), column(JOB_WORDS), column(MANAGER_WORDS)] : [0, 1, 2];
  // « Prénom » et « Nom » séparés : deux personnes d'une même famille restent deux personnes.
  const first = titled ? column(FIRST_NAME_WORDS) : -1;
  const people: OrgPerson[] = [];
  const doubled: string[] = [];
  const selfManaged: string[] = [];
  const seen = new Set<string>();
  for (const row of titled ? rows.slice(1) : rows) {
    const p = { name: clean(`${row[first] ?? ''} ${row[name] ?? ''}`), job: clean(row[job] ?? ''), manager: clean(row[manager] ?? '') };
    if (p.name === '') continue;
    if (seen.has(foldText(p.name))) {
      doubled.push(p.name);
      continue;
    }
    seen.add(foldText(p.name));
    if (samePerson(p.manager, p.name)) {
      selfManaged.push(p.name);
      p.manager = '';
    }
    people.push(p);
  }
  const added: string[] = [];
  for (const p of [...people]) {
    if (p.manager === '' || seen.has(foldText(p.manager))) continue;
    seen.add(foldText(p.manager));
    added.push(p.manager);
    people.push({ name: p.manager, job: '', manager: '' });
  }
  return { people, added, doubled, selfManaged };
}
