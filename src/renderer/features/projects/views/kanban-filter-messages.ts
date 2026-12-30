/**
 * Textes du filtre du tableau Kanban (D2a) : français clair, sans jargon interne ; fonctions pures, essayées sans écran. Les
 * pluriels passent par `plural` de l'interface (celui du noyau), jamais une copie locale. Le filtre ne change aucune donnée.
 */
import { plural } from '../../../components/text';
import type { DueRange } from './kanban-filter';

export const PEOPLE_ROW = 'Voir les cartes de';
export const FILTER_BUTTON = 'Filtrer';
export const FILTER_TITLE = 'Filtrer les cartes';
export const FILTER_NOTE = 'Le filtre ne change aucune donnée : il cache seulement des cartes sur cet écran.';
export const FILTER_CLOSE = 'Fermer';
export const FILTER_CLEAR_ALL = 'Effacer le filtre';

export const FILTER_TEXT = 'Texte (titre ou référence)';
export const FILTER_LABELS = 'Étiquettes';
export const FILTER_NO_LABEL = 'Sans étiquette';
export const FILTER_PEOPLE = 'Personne';
export const FILTER_NO_PERSON = 'Sans responsable';
export const FILTER_DUE = 'Échéance';
export const FILTER_OVERDUE = 'En retard';
export const FILTER_WEEK = 'Cette semaine';
/** « Cette semaine » du tableau n'est pas celui des réunions (aujourd'hui + 6 jours) : le dit à l'écran. */
/** Cartes terminées (D3) : un repère du tableau, masqué sur cet écran seulement. */
export const FILTER_DONE = 'Cartes terminées';
export const FILTER_HIDE_DONE = 'Masquer les cartes terminées';
export const FILTER_WEEK_HELP = 'Du lundi au dimanche de la semaine en cours.';

/* ------------------------------------------------------------------------------------------------ Bandeau */
/** Cartes des colonnes affichées que le filtre masque. */
export const hiddenByFilter = (n: number): string => (n === 0 ? 'Le filtre est actif : aucune carte n’est masquée' : `${plural(n, 'carte masquée', 'cartes masquées')} par le filtre`);
export const BANNER_CLEAR = 'Effacer';

export interface FilterSummaryParts {
  text: string;
  labels: readonly string[];
  noLabel: boolean;
  people: readonly string[];
  noPerson: boolean;
  overdue: boolean;
  thisWeek: boolean;
  hideDone?: boolean;
}

/** Les critères renseignés, dans une phrase : OU dans un critère, jamais la couleur pour porter le sens. */
export function filterSummary(p: FilterSummaryParts): string {
  const parts: string[] = [];
  if (p.text.trim() !== '') parts.push(`texte « ${p.text.trim()} »`);
  const labels = [...p.labels, ...(p.noLabel ? [FILTER_NO_LABEL.toLowerCase()] : [])];
  if (labels.length > 0) parts.push(`étiquette : ${labels.join(' ou ')}`);
  const people = [...p.people, ...(p.noPerson ? [FILTER_NO_PERSON.toLowerCase()] : [])];
  if (people.length > 0) parts.push(`personne : ${people.join(' ou ')}`);
  const due = [...(p.overdue ? [FILTER_OVERDUE.toLowerCase()] : []), ...(p.thisWeek ? [FILTER_WEEK.toLowerCase()] : [])];
  if (due.length > 0) parts.push(`échéance : ${due.join(' ou ')}`);
  if (p.hideDone === true) parts.push('cartes terminées masquées');
  return parts.join(' · ');
}

/** En-tête d'une colonne quand le filtre masque des cartes : cartes affichées sur cartes de la colonne. */
export const columnCount = (shown: number, total: number): string => `${shown} sur ${total}`;

/* ------------------------------------------------------------------------------------------------ Annonces */
export const addedButHidden = (ref: string): string => `${ref} a été ajoutée, mais le filtre la masque.`;
export const leftTheFilter = (ref: string): string => `${ref} n’est plus affichée : elle ne correspond plus au filtre.`;
/** Étiquette(s) cochée(s) dans le filtre qui n'existent plus : le critère est retiré, la phrase le dit (`names` : leurs noms, quand ils sont connus). */
export const labelFilterRemoved = (names: readonly string[] = []): string =>
  names.length === 0
    ? 'Le filtre par une étiquette a été retiré : elle n’existe plus.'
    : names.length === 1
      ? `Le filtre par l’étiquette « ${names[0]} » a été retiré : elle n’existe plus.`
      : `Le filtre par les étiquettes ${names.map((n) => `« ${n} »`).join(', ')} a été retiré : elles n’existent plus.`;

/* ------------------------------------------------------------------------------------------ Filtre commun (TL3, D-84) */
/** Nom de ce qui est filtré : « cartes » dans le Kanban, « éléments » dans la Liste, le Calendrier et le Planning. */
export type FilterNoun = 'cartes' | 'éléments';

export const filterTitle = (what: FilterNoun = 'cartes'): string => `Filtrer les ${what}`;
/** Note de la fenêtre quand le filtre est commun et gardé pendant la session (le texte de D2A, `FILTER_NOTE`, reste pour l'ancienne barre). */
/** Une seule note du filtre pour les quatre vues (TL3C, P5) : à l'export, on choisit entre tout et seulement ce qui est affiché. */
export const SHARED_FILTER_NOTE = (what: FilterNoun = 'cartes'): string =>
  `Le filtre ne change aucune donnée : il cache seulement des ${what} sur cet écran. Il est gardé tant que l’application reste ouverte et que vous restez dans ce projet ; il vaut pour le Kanban, la Liste, le Calendrier et le Planning. À l’export, vous choisissez : tout, ou seulement ce qui est affiché.`;
export const hiddenByFilterOf = (n = 0, what: FilterNoun = 'cartes'): string =>
  what === 'cartes' ? hiddenByFilter(n) : n === 0 ? 'Le filtre est actif : aucun élément n’est masqué' : `${plural(n, 'élément masqué', 'éléments masqués')} par le filtre`;

export const FILTER_WORDS = 'Mots (titre, référence ou description)';
export const FILTER_WORDS_HELP = 'Tous les mots doivent y figurer, sans tenir compte des majuscules ni des accents.';
export const FILTER_DUE_NONE = 'Sans échéance';
export const FILTER_TODAY = 'Aujourd’hui';
export const FILTER_DAYS7 = 'Dans les 7 jours';
export const FILTER_DAYS7_HELP = 'Aujourd’hui et les six jours suivants.';
export const FILTER_MONTH = 'Ce mois-ci';
export const FILTER_MONTH_HELP = 'Du premier au dernier jour du mois en cours.';
export const FILTER_DONE_OTHER_VIEW = 'Les cartes terminées sont celles cochées sur le tableau ; cette vue ne montre pas la case.';
export const FILTER_DONE_ONLY = 'Seulement les terminées';
export const filterMine = (me = ''): string => `À mon nom (${me})`;

/** Libellé court d'une plage d'échéance, pour le bandeau. */
const RANGE_WORDS: Record<DueRange, string> = {
  none: 'sans échéance',
  late: 'en retard',
  today: 'aujourd’hui',
  days7: 'dans les 7 jours',
  week: 'cette semaine',
  month: 'ce mois-ci',
};

export interface SharedFilterSummaryParts {
  text: string;
  labels: readonly string[];
  noLabel: boolean;
  people: readonly string[];
  noPerson: boolean;
  ranges: readonly DueRange[];
  done: 'all' | 'only' | 'hide';
  mine: boolean;
  /** Conditions sur les autres informations (D-920). */
  rules?: string;
}

/** Les critères renseignés du filtre commun, dans une phrase (OU dans un critère). */
const NO_CRITERIA: SharedFilterSummaryParts = { text: '', labels: [], noLabel: false, people: [], noPerson: false, ranges: [], done: 'all', mine: false };
export function sharedFilterSummary(p: SharedFilterSummaryParts = NO_CRITERIA): string {
  const parts: string[] = [];
  if (p.text.trim() !== '') parts.push(`mots « ${p.text.trim().replace(/\s+/g, ' ')} »`);
  const labels = [...p.labels, ...(p.noLabel ? [FILTER_NO_LABEL.toLowerCase()] : [])];
  if (labels.length > 0) parts.push(`étiquette : ${labels.join(' ou ')}`);
  const people = [...p.people, ...(p.noPerson ? [FILTER_NO_PERSON.toLowerCase()] : [])];
  if (people.length > 0) parts.push(`personne : ${people.join(' ou ')}`);
  if (p.mine) parts.push('mes cartes');
  if (p.ranges.length > 0) parts.push(`échéance : ${p.ranges.map((r) => RANGE_WORDS[r]).join(' ou ')}`);
  if (p.done === 'only') parts.push('seulement les cartes terminées');
  else if (p.done === 'hide') parts.push('cartes terminées masquées');
  if (p.rules) parts.push(p.rules);
  return parts.join(' · ');
}

/** Ce que dit une vue quand le filtre ne garde rien à y montrer (le filtre n'efface rien : « Effacer » les rend). */
export const FILTER_EMPTY_LIST = 'Aucun élément ne correspond au filtre.';
export const FILTER_EMPTY_CALENDAR = 'Aucun élément daté ne correspond au filtre.';
export const FILTER_EMPTY_PLANNING = 'Aucun élément planifié ne correspond au filtre.';

/** Touches `f` et `x` (TL3) : la case de la fenêtre « Filtrer » et les deux annonces. */
export const KEYS_LABEL = 'Touches f, x, e, d et l';
export const KEYS_HELP =
  'Quand cette case est cochée, la touche f ouvre le filtre et la touche x l’efface, quand vous êtes dans cette vue et pas en train d’écrire dans un champ. Décochez-la si vous utilisez un lecteur d’écran ou une dictée vocale.';
export const keysCleared = (what: FilterNoun = 'cartes'): string => (what === 'cartes' ? 'Filtre effacé : toutes les cartes sont affichées.' : 'Filtre effacé : tous les éléments sont affichés.');
export const KEYS_NOTHING = 'Aucun filtre à effacer.';

/** Le filtre est commun aux vues du projet : une information d'un autre type n'existe pas forcément ici. */
export const rulesElsewhere = (n: number): string => (n === 1 ? 'Une condition porte sur une information que cette vue n’a pas : elle n’y cache rien.' : `${n} conditions portent sur des informations que cette vue n’a pas : elles n’y cachent rien.`);

// D-597 : condition de la vue, réglée par la méthode.
export const VIEW_CONDITION_LIFT = 'Tout montrer';
export const VIEW_CONDITION_APPLY = 'Appliquer la condition de la vue';
export const viewConditionOn = (condition: string, hidden: number, what: FilterNoun): string =>
  `Cette vue montre seulement : ${condition}. ${hidden === 1 ? `1 ${what === 'cartes' ? 'carte cachée' : 'élément caché'}` : `${hidden} ${what === 'cartes' ? 'cartes cachées' : 'éléments cachés'}`}.`;
export const viewConditionOff = (what: FilterNoun): string => (what === 'cartes' ? 'Vous voyez toutes les cartes.' : 'Vous voyez tous les éléments.');
export const leftTheView = (ref: string): string => `${ref} n’est plus affichée : la condition de la vue la cache.`;
export const addedOutsideList = (n: number): string => (n === 1 ? 'L’élément a été ajouté, mais la condition de la vue le cache.' : `${n} éléments ajoutés sont cachés par la condition de la vue.`);
export const VIEW_EMPTY_LIST = 'Aucun élément ne remplit la condition de la vue.';
/** Une recherche ou « Masquer les terminés » a déjà réduit la liste : d'autres éléments peuvent remplir la condition. */
export const VIEW_EMPTY_FOUND = 'La condition de la vue cache les éléments trouvés.';
export const VIEW_EMPTY_DATED = 'Aucun élément daté ne remplit la condition de la vue.';
export const addedOutsideView = (ref: string): string => `${ref} a été ajoutée, mais la condition de la vue la cache.`;
