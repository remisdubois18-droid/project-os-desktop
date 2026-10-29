/**
 * Textes du filtre du tableau Kanban (D2a) : français clair, sans jargon interne ; fonctions pures, essayées sans écran. Les
 * pluriels passent par `plural` de l'interface (celui du noyau), jamais une copie locale. Le filtre ne change aucune donnée.
 */
import { plural } from '../../../components/text';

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
