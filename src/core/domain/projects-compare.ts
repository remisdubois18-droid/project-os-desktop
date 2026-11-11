/**
 * Comparer deux projets (SM-26, E18, ARB-R-14) — fonction pure : deux projets déjà lus, jamais d'appel au serveur, jamais d'écriture. Ce que chacun
 * attend (étapes, points de validation, documents et réunions obligatoires) et « ce qui change entre leurs versions » quand ils suivent la même méthode
 * (le calcul de SM-16, `diffMethods`). Les attendus sont ceux que le noyau déclare effectifs (règles de la méthode comprises) quand on les donne.
 */
import type { ExpectedObligationView } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { diffMethods, type MethodChanges } from './method-diff';
import { interpretMethod } from './method-reader';
import { compareSemver } from './semver';

export interface CompareSide {
  /** Nom du projet. */
  name: string;
  methodName: string;
  methodKey: string;
  version: string;
  definition: MethodDefinition;
  /** Obligation effective du noyau (`phases.overview.expected`) ; absente : ce que la méthode seule demande. */
  expected?: { documents: readonly ExpectedObligationView[]; meetings: readonly ExpectedObligationView[] } | undefined;
}

export type CompareRowKey = 'version' | 'steps' | 'points' | 'documents' | 'meetings';

export interface CompareRow {
  key: CompareRowKey;
  label: string;
  a: string;
  b: string;
  /** Les deux projets disent la même chose sur cette ligne (l'écran écrit « les mêmes » du côté B). */
  same: boolean;
}

export interface ProjectsComparison {
  rows: CompareRow[];
  /** De la version la plus ancienne à la plus récente, quand les deux projets suivent la même méthode à deux versions ; sinon `null`. */
  changes: MethodChanges | null;
  /** Phrase sous le tableau : ce que la comparaison de versions dit, ou pourquoi elle n'est pas faite. */
  note: string;
}

const q = (s: string): string => `« ${s} »`;
const names = (list: readonly string[]): string => list.join(', ');

/** Documents ou réunions obligatoires d'un projet : par id, avec leur nom. */
function required(side: CompareSide, kind: 'documents' | 'meetings'): Map<string, string> {
  const out = new Map<string, string>();
  if (side.expected) {
    for (const v of side.expected[kind]) if (v.required) out.set(v.id, v.label);
    return out;
  }
  const def = side.definition;
  const list = kind === 'documents' ? (def.deliverables ?? []) : (def.expectedMeetings ?? []);
  for (const d of list) if (d.obligation === 'required' && d.appliesByDefault !== false) out.set(d.id, d.label);
  return out;
}

/** « 5, dont Analyse des données personnelles » : le nombre, puis ce que l'autre projet n'a pas. */
function countWords(mine: Map<string, string>, other: Map<string, string>): string {
  const only = [...mine].filter(([id]) => !other.has(id)).map(([, label]) => label);
  return only.length > 0 ? `${mine.size}, dont ${names(only)}` : String(mine.size);
}

function pointsOf(def: MethodDefinition): { count: number; derogable: string[] } {
  const model = interpretMethod(def);
  let count = 0;
  const derogable: string[] = [];
  for (const step of model.phases) {
    const points = [...(step.exit ? [step.exit] : []), ...step.points.filter((p) => p.appliesByDefault)];
    count += points.length;
    if (points.some((p) => p.derogable)) derogable.push(step.phase.label);
  }
  return { count, derogable };
}

const pointsWords = (def: MethodDefinition): string => {
  const { count, derogable } = pointsOf(def);
  return derogable.length > 0 ? `${count} (exception justifiée permise : ${names(derogable.map(q))})` : String(count);
};

export function compareProjects(a: CompareSide, b: CompareSide): ProjectsComparison {
  const steps = (s: CompareSide): string => {
    const labels = interpretMethod(s.definition).phases.map((p) => p.phase.label);
    return labels.length > 0 ? labels.join(' → ') : 'aucune étape';
  };
  const docsA = required(a, 'documents');
  const docsB = required(b, 'documents');
  const meetA = required(a, 'meetings');
  const meetB = required(b, 'meetings');
  const row = (key: CompareRowKey, label: string, x: string, y: string): CompareRow => ({ key, label, a: x, b: y, same: x === y });
  const rows: CompareRow[] = [
    row('version', 'Version de la méthode', `${a.methodName} ${a.version}`, `${b.methodName} ${b.version}`),
    row('steps', 'Étapes', steps(a), steps(b)),
    row('points', 'Points de validation', pointsWords(a.definition), pointsWords(b.definition)),
    row('documents', 'Documents obligatoires', countWords(docsA, docsB), countWords(docsB, docsA)),
    row('meetings', 'Réunions obligatoires', countWords(meetA, meetB), countWords(meetB, meetA)),
  ];
  if (a.methodKey !== b.methodKey) {
    return { rows, changes: null, note: 'Ces deux projets suivent deux méthodes différentes : le tableau compare ce que chacun attend.' };
  }
  const order = compareSemver(a.version, b.version);
  if (order === 0) return { rows, changes: null, note: 'Les deux projets suivent la même version de la méthode.' };
  const [older, newer] = order < 0 ? [a, b] : [b, a];
  return {
    rows,
    changes: diffMethods(older.definition, newer.definition),
    note: `Ce qui change de la version ${older.version} à la version ${newer.version}.`,
  };
}
