/** Textes et petites règles d'écran de la liste des personnes (RES-PERS). Aucune couleur, aucun appel. */
import { closeReasonText, type MergeProposal } from '../../../core/people';

/** Libellé à l'écran : « Liste des personnes » (« personnes reconnues » est déjà pris par la signature des fichiers de projet). */
export const PEOPLE_SECTION_LABEL = 'Liste des personnes';

export const PEOPLE_INTRO =
  'Les personnes que l’on choisit dans les champs « personne » des projets (responsable, propriétaire…) : chaque personne a une fiche unique, que l’on renomme ici. Sa fiche garde son nom, ses autres écritures et, si vous les notez, ses compétences et sa capacité. Quand vous ne savez pas encore qui fera le travail, inscrivez un profil à pourvoir (« Développeur ») : il se choisit comme une personne, puis vous le confiez à quelqu’un. Ses jours de travail se notent dans Paramètres, « Mes jours de travail ».';
export const PEOPLE_STATION_NOTE =
  'Cette liste est gardée sur ce poste. Dans une équipe, chaque membre y a sa fiche, et les personnes citées dans un projet partagé arrivent chez ceux qui y ont accès. Les compétences et la mention « profil à pourvoir » restent sur ce poste.';
export const PEOPLE_MERGE_RULE =
  'Deux écritures d’un même nom (« J. Martin » et « Jean Martin ») ne sont jamais rapprochées d’office : une fusion se propose, et ne s’applique qu’après votre confirmation. Les champs « personne » qui citent l’écriture absorbée prennent le nom de la personne gardée, et le gardent si vous défaites la fusion. Un projet que vous avez rendu, ou que vous ne pouvez pas modifier, garde l’ancien nom. Les capacités et les jours de travail notés sous l’autre écriture sont comptés avec la personne. Une fusion ne déplace que les écritures citées par la fenêtre de confirmation. Elle se défait ici : l’écriture redevient un nom à part.';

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
/** Dit sous le champ de renommage : renommer ne pose aucun alias. */
export const RENAME_NOTE = 'Le nouveau nom remplace l’ancien dans tous les champs « personne » des projets (responsable, propriétaire…) ; l’ancien nom reste une autre écriture de la personne.';

export const proposalText = (p: MergeProposal): string => `« ${p.names[0]} » et « ${p.names[1]} » : écritures voisines (${closeReasonText(p.reason)}).`;

/** Ce que la fenêtre sait des deux écritures : sont-elles des personnes inscrites dans la liste ? */
export interface MergeContext {
  keepListed: boolean;
  absorbListed: boolean;
  /** Autres écritures de la personne absorbée (anciens noms, fusions) : elles la suivent. */
  follow?: readonly string[];
}

/**
 * BAO-4, demande D4 (D-274, passage CH-240) — temps passés d'une personne absorbée : phrase **fixe**, qui ne dépend d'aucune donnée (elle
 * ne dit pas si des temps existent), ajoutée en fin de fenêtre seulement quand la personne absorbée est inscrite dans la liste.
 */
const mergeTimesText = (keep: string, absorb: string): string =>
  `Les temps passés saisis pour « ${absorb} » suivront « ${keep} », sauf dans les projets clôturés ou archivés : ils y resteront comptés sans nom, comme ceux d’une personne retirée de la liste. Défaire la fusion ne les rend pas.`;

/**
 * Phrase de la fenêtre de confirmation : **tout** ce que la fusion fait (l'écriture déplacée, et celles qui la suivent ; la personne gardée inscrite si
 * elle ne l'était pas ; la personne absorbée qui quitte la liste), ce qu'elle ne fait pas, et ce que la défaire rend.
 */
export const mergeConfirmText = (keep: string, absorb: string, ctx: MergeContext = { keepListed: true, absorbListed: false }): string =>
  `${ctx.follow?.length ? `« ${absorb} » deviendra une autre écriture de « ${keep} ». Ses autres écritures la suivront : ${ctx.follow.map((n) => `« ${n} »`).join(', ')}.` : `Seule l’écriture « ${absorb} » est déplacée : elle deviendra une autre écriture de « ${keep} ».`}${ctx.keepListed ? '' : ` « ${keep} » sera inscrite dans la liste des personnes.`}${ctx.absorbListed ? ` « ${absorb} » quittera la liste des personnes.` : ''} Les champs « personne » des projets qui citent « ${absorb} » prendront le nom « ${keep} », et défaire la fusion n’y remettra pas l’ancien nom. Un projet que vous avez rendu, ou que vous ne pouvez pas modifier, garde « ${absorb} ». Ce qui est encore noté sous « ${absorb} » sera compté avec « ${keep} » dans la charge du projet et la charge partagée, et les jours de travail notés sous « ${absorb} » vaudront pour « ${keep} » si cette personne n’en a pas sous son nom. Vous pourrez défaire cette fusion dans la liste des personnes : « ${absorb} » redeviendra un nom à part${ctx.follow?.length ? ', et reviendra dans la liste avec les écritures qui l’ont suivie et leurs jours de travail' : ctx.absorbListed ? ', hors liste : défaire la fusion ne la réinscrit pas' : ''}.${ctx.absorbListed ? ` ${mergeTimesText(keep, absorb)}` : ''}`;

export const mergedToast = (keep: string, absorb: string): string => `« ${absorb} » est maintenant comptée avec « ${keep} »`;
export const unmergedToast = (name: string, alias: string): string => `« ${alias} » n’est plus comptée avec « ${name} »`;

/**
 * Nom gardé proposé d'abord : celui qui est déjà une personne de la liste, sinon le plus long (le nom
 * complet plutôt que l'initiale). Une proposition seulement : la personne choisit dans la fenêtre.
 */
export function preferredKeep(names: readonly [string, string], known: readonly string[]): string {
  const [a, b] = names;
  const ka = known.includes(a);
  const kb = known.includes(b);
  if (ka !== kb) return ka ? a : b;
  return b.length > a.length ? b : a;
}

/** D-319 : la fiche « moi » de ce poste. */
export const ME_BADGE = 'moi';
export const ME_NOTE = '« Mon travail » montre les éléments de la personne marquée « moi ».';
