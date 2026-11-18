/** Textes et petites règles d'écran de la liste des personnes (RES-PERS). Aucune couleur, aucun appel. */
import { closeReasonText, type MergeProposal } from '../../../core/people';

/** Libellé à l'écran : « Liste des personnes » (« personnes reconnues » est déjà pris par la signature des fichiers de projet). */
export const PEOPLE_SECTION_LABEL = 'Liste des personnes';

export const PEOPLE_INTRO =
  'Les personnes proposées dans les champs « personne » des projets : en équipe, les comptes actifs, plus les personnes sans compte inscrites ici. Une personne n’a qu’un nom, un compte lié s’il y en a un, et ses autres écritures ; rien d’autre n’est gardé.';
export const PEOPLE_STATION_NOTE =
  'Cette liste est gardée sur ce poste : elle n’est pas encore copiée sur les autres postes de l’équipe.';
export const PEOPLE_MERGE_RULE =
  'Deux écritures d’un même nom (« J. Martin » et « Jean Martin ») ne sont jamais rapprochées d’office : une fusion se propose, et ne s’applique qu’après votre confirmation. Les éléments des projets gardent le nom saisi ; la charge du projet et la charge partagée les comptent avec la personne. Une fusion ne déplace qu’une écriture à la fois, celle que la fenêtre de confirmation cite, et se défait ici : l’écriture redevient un nom à part.';
export const PEOPLE_NO_RIGHT = 'Vous pouvez consulter la liste des personnes ; seul l’Administrateur l’écrit et confirme une fusion.';
/** Compte sans le droit de lire la liste : l'écran s'abstient d'appeler (aucun refus inscrit au Journal) et le dit. */
export const PEOPLE_LIST_NO_RIGHT = 'Vous n’avez pas le droit de consulter la liste des personnes.';
/** Dit sous le champ de renommage : renommer ne pose aucun alias. */
export const RENAME_NOTE = 'Renommer ne fusionne rien : les éléments qui portent l’ancien nom ne sont plus comptés avec la personne, sauf fusion confirmée ensuite.';

export const proposalText = (p: MergeProposal): string => `« ${p.names[0]} » et « ${p.names[1]} » : écritures voisines (${closeReasonText(p.reason)}).`;

/** Ce que la fenêtre sait des deux écritures : sont-elles des personnes inscrites dans la liste ? */
export interface MergeContext {
  keepListed: boolean;
  absorbListed: boolean;
}

/**
 * Phrase de la fenêtre de confirmation : **tout** ce que la fusion fait (une seule écriture déplacée ; la personne gardée inscrite si
 * elle ne l'était pas ; la personne absorbée qui quitte la liste), ce qu'elle ne fait pas, et ce que la défaire rend.
 */
export const mergeConfirmText = (keep: string, absorb: string, ctx: MergeContext = { keepListed: true, absorbListed: false }): string =>
  `Seule l’écriture « ${absorb} » est déplacée : elle deviendra une autre écriture de « ${keep} ».${ctx.keepListed ? '' : ` « ${keep} » sera inscrite dans la liste des personnes.`}${ctx.absorbListed ? ` « ${absorb} » quittera la liste des personnes.` : ''} Les éléments des projets ne sont pas modifiés : ceux qui portent « ${absorb} » seront comptés avec « ${keep} » dans la charge du projet et la charge partagée, et les jours de travail notés sous « ${absorb} » vaudront pour « ${keep} » si cette personne n’en a pas sous son nom. Vous pourrez défaire cette fusion dans la liste des personnes : « ${absorb} » redeviendra un nom à part${ctx.absorbListed ? ', hors liste : défaire la fusion ne la réinscrit pas' : ''}.`;

/** Fenêtre de confirmation du lien à un compte d'un autre nom : c'est une fusion (B2). */
export const linkConfirmText = (person: string, account: string): string =>
  `« ${person} » prendra le nom du compte, « ${account} », et « ${person} » deviendra une autre écriture de ce compte : c’est une fusion de deux écritures. Les éléments des projets ne sont pas modifiés : ceux qui portent « ${person} » seront comptés avec « ${account} ». Pour la défaire : « Aucun compte », en reprenant le nom « ${person} ».`;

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
