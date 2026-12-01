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
/** RES-PERS2 (D-255) : la liste est tenue par l'Administrateur et par les responsables de projet ; l'écran lit le droit, il ne code aucun rôle. */
export const PEOPLE_NO_RIGHT = 'Vous pouvez consulter la liste des personnes ; l’Administrateur et les responsables de projet l’écrivent et confirment une fusion.';

/* ---------------------------------------------------------------- RES-PERS2 : refus mémorisé (« ce sont deux personnes différentes ») */
export const DISTINCT_BUTTON = 'Ce sont deux personnes différentes';
export const DISTINCT_SECTION_TITLE = 'Personnes distinctes';
export const DISTINCT_AGAIN = 'Proposer à nouveau';
/** Dit dans la fenêtre de fusion, sous le texte de la fusion : ce que le refus fait, et sa limite. */
export const distinctHint = (names: readonly [string, string]): string =>
  `« ${DISTINCT_BUTTON} » : rien n’est fusionné, et la fusion ne sera plus proposée pour « ${names[0]} » et « ${names[1]} ». Vous pourrez la proposer à nouveau dans la liste des personnes.`;
/** Dit dans la liste, en tête de la section : la règle et sa limite (deux noms écrits ainsi). */
export const DISTINCT_RULE =
  'Pour ces noms, il a été indiqué qu’il s’agit de deux personnes différentes : la fusion n’est plus proposée, ni au-dessus de la charge du projet, ni au-dessus de la charge partagée, ni ici. Rien n’est fusionné ni séparé par ce choix, et une fusion volontaire reste possible ci-dessus. Le choix vaut pour ces deux noms écrits ainsi : si l’un est renommé, ou fusionné sous un autre nom, une proposition nouvelle peut apparaître.';
export const distinctToast = (names: readonly [string, string]): string => `La fusion de « ${names[0]} » et « ${names[1]} » ne sera plus proposée`;
export const againToast = (names: readonly [string, string]): string => `La fusion de « ${names[0]} » et « ${names[1]} » peut de nouveau être proposée`;
/** Compte sans le droit de lire la liste : l'écran s'abstient d'appeler (aucun refus inscrit au Journal) et le dit. */
export const PEOPLE_LIST_NO_RIGHT = 'Vous n’avez pas le droit de consulter la liste des personnes.';
/** EQUIPE-DROITS 5a (D-274, réponse 10) : le texte du refus du serveur (`people.setAccount`), mot pour mot. */
export const SELF_LINK_NOTE = 'Vous ne pouvez pas vous relier vous-même à une personne de la liste : demandez-le à un autre chef de projet ou à l’administrateur.';
/** EQUIPE-DROITS 5b (D-274, Q-5a-1) : le texte du refus du serveur (`people.merge`), mot pour mot ; dit dans la fenêtre de fusion. */
export const SELF_MERGE_NOTE = 'Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur.';
/**
 * EQUIPE-DROITS 5 (D-274, réponse 27) — seul texte de l'historique du lien personne-compte. `null` : lien sans ligne (posé avant cette
 * version). `current` : sous « compte de l'équipe », qui a posé le lien en cours. Sinon une ligne de l'historique. Un nom `null` est celui
 * d'un compte qui n'est plus parmi les comptes actifs lus par l'écran ; `when` est la date déjà mise en forme.
 */
export function accountLinkText(link: { linked: boolean; account: string | null; by: string | null; when: string } | null, form: 'current' | 'history' = 'history'): string {
  if (link === null) return 'lien posé avant cette version';
  const gone = 'un compte qui n’est plus actif';
  const by = `par ${link.by ?? gone}, le ${link.when}`;
  if (form === 'current') return `liée ${by}`;
  if (link.linked) return `reliée ${link.account === null ? `à ${gone}` : `au compte de ${link.account}`} ${by}`;
  return `déliée ${link.account === null ? `d’${gone}` : `du compte de ${link.account}`} ${by}`;
}
/** Dit sous le champ de renommage : renommer ne pose aucun alias. */
export const RENAME_NOTE = 'Renommer ne fusionne rien : les éléments qui portent l’ancien nom ne sont plus comptés avec la personne, sauf fusion confirmée ensuite.';

export const proposalText = (p: MergeProposal): string => `« ${p.names[0]} » et « ${p.names[1]} » : écritures voisines (${closeReasonText(p.reason)}).`;

/** Ce que la fenêtre sait des deux écritures : sont-elles des personnes inscrites dans la liste ? */
export interface MergeContext {
  keepListed: boolean;
  absorbListed: boolean;
}

/**
 * BAO-4, demande D4 (D-274, passage CH-240) — temps passés d'une personne absorbée : phrase **fixe**, qui ne dépend d'aucune donnée (elle
 * ne dit pas si des temps existent), ajoutée en fin de fenêtre seulement quand la personne absorbée est inscrite dans la liste.
 */
const mergeTimesText = (keep: string, absorb: string): string =>
  `Les temps passés saisis pour « ${absorb} » suivront « ${keep} », sauf dans les projets clôturés ou archivés et, en équipe, si « ${keep} » est la personne de votre propre compte : ils y resteront comptés sans nom, comme ceux d’une personne retirée de la liste. Défaire la fusion ne les rend pas.`;

/**
 * Phrase de la fenêtre de confirmation : **tout** ce que la fusion fait (une seule écriture déplacée ; la personne gardée inscrite si
 * elle ne l'était pas ; la personne absorbée qui quitte la liste), ce qu'elle ne fait pas, et ce que la défaire rend.
 */
export const mergeConfirmText = (keep: string, absorb: string, ctx: MergeContext = { keepListed: true, absorbListed: false }): string =>
  `Seule l’écriture « ${absorb} » est déplacée : elle deviendra une autre écriture de « ${keep} ».${ctx.keepListed ? '' : ` « ${keep} » sera inscrite dans la liste des personnes.`}${ctx.absorbListed ? ` « ${absorb} » quittera la liste des personnes.` : ''} Les éléments des projets ne sont pas modifiés : ceux qui portent « ${absorb} » seront comptés avec « ${keep} » dans la charge du projet et la charge partagée, et les jours de travail notés sous « ${absorb} » vaudront pour « ${keep} » si cette personne n’en a pas sous son nom. Vous pourrez défaire cette fusion dans la liste des personnes : « ${absorb} » redeviendra un nom à part${ctx.absorbListed ? ', hors liste : défaire la fusion ne la réinscrit pas' : ''}.${ctx.absorbListed ? ` ${mergeTimesText(keep, absorb)}` : ''}`;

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
