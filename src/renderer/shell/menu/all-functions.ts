/**
 * « Toutes les fonctions » (D-1415) : ce que fait Project OS, rangé par besoin. Une seule source, les gestes de la recherche (`gestures.ts`) :
 * une fonction ajoutée là se trouve ici. Son besoin vient de la rubrique qui la porte, sans rien écrire de plus.
 */
import { menuEntryOf, spaceOfEntry, type SpaceKey } from '../../../core/ui/spaces';
import { queryWords } from '../../../core/ui/request-words';
import type { CurrentProjectNav } from '../../features/projects/current-project-nav';
import { everySpace, spaceOfTab, type ProjectSpace } from '../../features/projects/projectNavAdapter';
import { APP_GESTURES, matchScore, PROJECT_GESTURES, SPACE_NAMES } from '../../features/search/gestures';
import { isRecent } from '../new-marks';

export const NEEDS = [
  { key: 'journee', title: 'Organiser ma journée' },
  { key: 'travail', title: 'Suivre le travail d’un projet' },
  { key: 'planning', title: 'Planifier' },
  { key: 'risques', title: 'Maîtriser les risques et décider' },
  { key: 'reunions', title: 'Se réunir et communiquer' },
  { key: 'budget', title: 'Suivre l’argent et les achats' },
  { key: 'documents', title: 'Produire et ranger des documents' },
  { key: 'fiche', title: 'Régler, automatiser et clore un projet' },
  { key: 'portefeuille', title: 'Voir tous les projets ensemble' },
  { key: 'plusieurs', title: 'Travailler à plusieurs' },
  { key: 'studio', title: 'Préparer modèles et méthodes' },
  { key: 'proteger', title: 'Protéger et sauvegarder' },
  { key: 'application', title: 'Régler l’application et ses connexions' },
] as const;
export type NeedKey = (typeof NEEDS)[number]['key'];

const OF_PROJECT: Record<ProjectSpace, NeedKey> = { tableau: 'travail', taches: 'travail', planning: 'planning', risques: 'risques', reunions: 'reunions', budget: 'budget', documents: 'documents', fiche: 'fiche' };
const OF_PART: Record<SpaceKey, NeedKey> = { journee: 'journee', portefeuille: 'portefeuille', projet: 'travail', studio: 'studio', parametres: 'application' };
/** Rubriques de l'application dont le besoin n'est pas celui de leur partie. */
const OF_ENTRY: Readonly<Record<string, NeedKey>> = {
  ...{ 'all-risks': 'risques', decisions: 'risques', suppliers: 'budget', 'shell:meetings': 'reunions', recordings: 'reunions' },
  ...{ people: 'plusieurs', bookings: 'plusieurs', team: 'plusieurs', sharing: 'plusieurs', backup: 'proteger', vault: 'proteger', conservation: 'proteger', journal: 'proteger' },
};

export interface FunctionLine {
  id: string;
  label: string;
  /** Mots voisins, pour la recherche. */
  words: string;
  need: NeedKey;
  since?: string;
  /** Rubrique de l'application où elle mène ; absente pour une fonction d'un projet. */
  entry?: string;
  /** Rubrique du projet où elle mène, si ce projet l'a. */
  tab?(nav: CurrentProjectNav): string | undefined;
  /** Rubrique de l'application où elle se prépare, tant que le projet ne la montre pas. */
  before?: string;
  /** Rubrique à ajouter au projet quand elle manque. */
  space?: keyof typeof SPACE_NAMES;
}

const every = everySpace();
const PROJECT_LINES: readonly FunctionLine[] = PROJECT_GESTURES.map((g) => ({
  id: `projet:${g.label}`,
  label: g.label,
  words: g.words,
  need: OF_PROJECT[spaceOfTab(every, g.tab(every) ?? '') ?? 'fiche'],
  ...(isRecent(g) ? { since: g.since! } : {}),
  tab: (nav) => (nav.raidMissing?.some((part) => part === g.space) ? undefined : g.tab(nav.groups)),
  ...(g.space ? { space: g.space } : {}),
  ...(g.before ? { before: g.before } : {}),
}));

const needOfEntry = (key: string): NeedKey => OF_ENTRY[key] ?? OF_PART[spaceOfEntry(menuEntryOf(key))];

/** Toutes les fonctions présentes ; une rubrique qu'aucun geste ne nomme est ajoutée par son nom, pour que rien ne manque. */
export function allFunctions(entries: readonly { key: string; label: string }[]): FunctionLine[] {
  const here = new Set(entries.map((e) => e.key));
  const named = new Set(APP_GESTURES.map((g) => g.entry));
  return [
    ...PROJECT_LINES,
    ...APP_GESTURES.filter((g) => here.has(g.entry)).map((g) => ({ id: `appli:${g.label}`, label: g.label, words: g.words, need: needOfEntry(g.entry), ...(isRecent(g) ? { since: g.since! } : {}), entry: g.entry })),
    ...entries.filter((e) => !named.has(e.key) && e.key !== 'shell:help').map((e) => ({ id: `rubrique:${e.key}`, label: `Ouvrir « ${e.label} »`, words: '', need: needOfEntry(e.key), entry: e.key })),
  ];
}

export const answers = (line: FunctionLine, query: string): boolean => {
  const words = queryWords(query);
  return words.length === 0 || matchScore(words, line.label, `${line.words} ${NEEDS.find((n) => n.key === line.need)!.title}`) > 0;
};
