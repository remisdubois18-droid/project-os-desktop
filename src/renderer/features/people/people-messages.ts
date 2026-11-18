/** Textes et petites règles d'écran de la liste des personnes (RES-PERS). Aucune couleur, aucun appel. */
import { closeReasonText, type MergeProposal } from '../../../core/people';

/** Libellé à l'écran : « Liste des personnes » (« personnes reconnues » est déjà pris par la signature des fichiers de projet). */
export const PEOPLE_SECTION_LABEL = 'Liste des personnes';

export const PEOPLE_INTRO =
  'Les personnes proposées dans les champs « personne » des projets : en équipe, les comptes actifs, plus les personnes sans compte inscrites ici. Une personne n’a qu’un nom, un compte lié s’il y en a un, et ses autres écritures ; rien d’autre n’est gardé.';
export const PEOPLE_STATION_NOTE =
  'Cette liste est gardée sur ce poste : elle n’est pas encore copiée sur les autres postes de l’équipe.';
export const PEOPLE_MERGE_RULE =
  'Deux écritures d’un même nom (« J. Martin » et « Jean Martin ») ne sont jamais rapprochées d’office : une fusion se propose, et ne s’applique qu’après votre confirmation. Les éléments des projets gardent le nom saisi ; la charge du projet et la charge partagée les comptent avec la personne. Une fusion se défait à tout moment.';
export const PEOPLE_NO_RIGHT = 'Vous pouvez consulter la liste des personnes ; seul l’Administrateur l’écrit et confirme une fusion.';

export const proposalText = (p: MergeProposal): string => `« ${p.names[0]} » et « ${p.names[1]} » : écritures voisines (${closeReasonText(p.reason)}).`;

/** Phrase de la fenêtre de confirmation : ce que la fusion fait, et ce qu'elle ne fait pas. */
export const mergeConfirmText = (keep: string, absorb: string): string =>
  `« ${absorb} » deviendra une autre écriture de « ${keep} ». Les éléments des projets ne sont pas modifiés : ceux qui portent « ${absorb} » seront comptés avec « ${keep} » dans la charge du projet et la charge partagée, et les jours de travail notés sous « ${absorb} » vaudront pour « ${keep} » si cette personne n’en a pas sous son nom. Vous pourrez défaire cette fusion dans la liste des personnes.`;

export const mergedToast = (keep: string, absorb: string): string => `« ${absorb} » est maintenant comptée avec « ${keep} »`;
export const unmergedToast = (name: string, alias: string): string => `« ${alias} » n’est plus comptée avec « ${name} »`;

/**
 * Nom gardé proposé d'abord : celui qui est déjà une personne proposée (compte ou personne de la liste), sinon le plus long (le nom
 * complet plutôt que l'initiale). Une proposition seulement : la personne choisit dans la fenêtre.
 */
export function preferredKeep(names: readonly [string, string], known: readonly string[]): string {
  const [a, b] = names;
  const ka = known.includes(a);
  const kb = known.includes(b);
  if (ka !== kb) return ka ? a : b;
  return b.length > a.length ? b : a;
}
