/**
 * CONTRAT DE MODULE « people » — responsable : chantier RES-PERS (liste des personnes de l'espace ; UC-18, UC-16, UC-20, UC-36).
 * Les méthodes de ce module sont préfixées par `people.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une **personne** : un nom, un compte lié facultatif, ses autres écritures (**alias**) ; aucune autre donnée personnelle (minimisation) ;
 * - les éléments ne sont **jamais réécrits** : une fusion pose un alias, les lectures qui regroupent par personne (charge du projet,
 *   charge partagée) le lisent (`core/people`, `personResolver`) ; retirer l'alias rend l'écriture à elle-même (une personne
 *   inscrite absorbée par la fusion n'est pas réinscrite) ;
 * - **aucun alias sans confirmation** : seuls `people.merge` et `people.setAccount` (compte d'un autre nom que la personne) posent
 *   un alias, et tous deux exigent `confirmed: true`, posé par l'écran après la confirmation d'une personne ; l'alias garde qui a
 *   confirmé et quand. `people.add` et `people.rename` n'en posent jamais ;
 * - **une fusion ne déplace que l'écriture confirmée** : ni alias gardé ou absorbé, ni personne absorbée avec ses propres alias ou
 *   un compte lié ;
 * - **le nom d'un compte fait foi** (en équipe) : à l'inscription, au renommage, au lien et à la fusion ;
 * - tant que le partage en équipe est en pause, la liste est **propre au poste** : ni répliquée, ni captée, ni rejouée, aucun événement
 *   au Journal (les noms n'entrent pas dans l'historique répliqué). Chaque méthode d'écriture rend la liste à jour. L'historique du lien
 *   personne-compte (`accountLinks`, EQUIPE-DROITS 5, D-274 réponse 27) suit la même règle et n'est rendu qu'à qui tient la liste.
 *
 * RES-PERS2 (suites de RES-PERS, D-255) :
 * - **refus mémorisé** : `people.markDistinct` enregistre « ce sont deux personnes différentes » pour deux écritures voisines — la fusion
 *   n'est plus proposée pour ces deux noms écrits ainsi ; `people.unmarkDistinct` lève le refus. **Un refus n'est jamais une fusion, sa
 *   levée non plus** : ni alias, ni personne, ni élément touché. Il n'empêche pas une fusion volontaire faite plus tard (`people.merge`,
 *   toujours confirmée), qui ne l'efface pas. `PeopleState.distinct` rend les refus ;
 * - **droits** (`core/access/catalog.ts`) : les huit écritures, `people.remove` comprise (D-256), sont des écritures ordinaires de
 *   l'espace, tenues aussi par les responsables de projet ; plus aucune n'est d'administration.
 */
import { z } from 'zod';
import { PERSON_NAME_MAX } from '../../people';
import { idSchema, noParams, type ModuleApi } from './common';

/** Autre écriture du nom d'une personne, posée par une fusion confirmée (`people.merge`, ou lien confirmé à un compte d'un autre nom). */
export interface PersonAliasRecord {
  name: string;
  /** Quand la fusion a été confirmée, et par qui (nom du compte ou du profil). */
  confirmedAt: string;
  confirmedBy: string;
}

export interface PersonRecord {
  id: string;
  name: string;
  /** Compte de l'équipe lié ; `null` : personne sans compte. */
  accountId: string | null;
  aliases: PersonAliasRecord[];
}

/** Refus mémorisé (RES-PERS2) : deux écritures dites « deux personnes différentes », pour lesquelles la fusion n'est plus proposée. */
export interface PersonDistinctRecord {
  /** Les deux noms, dans l'ordre des propositions de fusion (alphabétique français). */
  names: [string, string];
  /** Quand le refus a été enregistré, et par qui (nom du compte ou du profil). */
  decidedAt: string;
  decidedBy: string;
}

/**
 * EQUIPE-DROITS 5 (D-274, réponse 27) — une ligne de l'historique du lien personne-compte : un lien posé (`linked`) ou retiré, pour quelle
 * personne, vers quel compte, par quel compte (identifiants seuls, aucun nom) et quand.
 */
export interface PersonAccountLinkRecord {
  personId: string;
  accountId: string;
  byAccountId: string;
  at: string;
  linked: boolean;
}

/** La liste des personnes de l'espace sur ce poste, triée par nom, et les refus mémorisés (triés par noms). */
export interface PeopleState {
  people: PersonRecord[];
  distinct: PersonDistinctRecord[];
  /**
   * EQUIPE-DROITS 5 : historique des liens, plus récent d'abord, 20 lignes par personne au plus. **Présent (même vide) seulement** pour
   * un compte qui tient `people.setAccount` (qui tient la liste ; espace individuel : oui) ; absent pour tout autre lecteur.
   */
  accountLinks?: PersonAccountLinkRecord[];
}

const name = z.string().trim().min(1, 'Le nom de la personne est obligatoire.').max(PERSON_NAME_MAX, `Le nom d’une personne tient en ${PERSON_NAME_MAX} signes au plus.`);

export const peopleParams = {
  'people.list': noParams,
  /**
   * Inscrit une personne. En équipe, le nom d'un compte actif désigne ce compte : la personne lui est liée (refus si ce compte est
   * déjà lié à une autre personne). Aucun alias.
   */
  'people.add': z.strictObject({ name }),
  /**
   * Renomme une personne. **Aucun alias n'est posé** : l'ancien nom redevient un nom libre (pour qu'il reste compté avec la personne,
   * une fusion confirmée, `people.merge`). Seule exception, qui ne fusionne rien de nouveau : reprendre comme nom une écriture déjà
   * fusionnée avec la personne échange les deux écritures, en gardant la confirmation d'origine. En équipe : une personne liée à un
   * compte actif ne prend que le nom de ce compte ; une personne ne prend pas le nom d'un compte auquel elle n'est pas liée.
   */
  'people.rename': z.strictObject({ id: idSchema, name }),
  /**
   * Lie la personne à un compte actif de l'équipe, ou la délie (`null`). Refusée hors équipe.
   * - Lier un compte **du même nom** : aucun alias, aucune confirmation.
   * - Lier un compte **d'un autre nom** est une fusion (la personne prend le nom du compte, son ancien nom devient un alias signé) :
   *   `confirmed: true` exigé ; sans lui, rien n'est écrit.
   * - Délier (`null`) : le lien seul est retiré ; avec `restoreName` (une autre écriture de la personne), la personne reprend ce nom,
   *   cette écriture cesse d'être un alias et le nom quitté n'en devient pas un — ce que le lien avait fait est défait.
   * - En équipe, relier une personne au compte de l'appelant est refusé (`FORBIDDEN`, D-274 réponse 10) ; délier reste permis.
   */
  'people.setAccount': z.strictObject({
    id: idSchema,
    accountId: idSchema.nullable(),
    confirmed: z.literal(true, 'Lier une personne à un compte d’un autre nom se confirme : rien n’a été lié.').optional(),
    restoreName: name.optional(),
  }),
  /** Retire la personne et ses alias de la liste ; aucun élément, aucune capacité, aucun jour de travail n'est touché. */
  'people.remove': z.strictObject({ id: idSchema }),
  /**
   * Fusion **confirmée** : l'écriture `absorb` (nom saisi hors liste, ou nom d'une personne inscrite sans autre écriture ni compte
   * lié, qui quitte alors la liste) devient un alias de la personne nommée `keep` (créée si `keep` n'est pas dans la liste). Seule
   * cette écriture est déplacée : un alias en `keep` ou en `absorb`, une personne absorbée qui a ses propres alias ou un compte lié
   * sont refusés. `confirmed` doit valoir `true` : il dit qu'une personne a confirmé à l'écran ; sans lui, rien n'est écrit.
   * En équipe, une fusion dont la personne gardée est (ou devient) celle du compte de l'appelant est refusée (`FORBIDDEN`, D-274, Q-5a-1).
   */
  'people.merge': z.strictObject({
    keep: name,
    absorb: name,
    confirmed: z.literal(true, 'Une fusion de personnes se confirme : rien n’a été fusionné.'),
  }),
  /** Défait une fusion : l'alias est retiré, l'écriture redevient un nom à part, hors liste (une personne absorbée n'est pas réinscrite). */
  'people.unmerge': z.strictObject({ id: idSchema, alias: name }),
  /**
   * RES-PERS2 — refus mémorisé : « ce sont deux personnes différentes ». La fusion n'est plus proposée pour ces deux noms écrits ainsi
   * (charge du projet, charge partagée, liste). Refusée si les deux écritures sont la même, ne sont pas voisines, sont déjà fusionnées,
   * ou si l'une est l'autre écriture d'une personne. Redite : rien ne change (date et auteur d'origine gardés). N'écrit ni alias ni personne.
   */
  'people.markDistinct': z.strictObject({ names: z.tuple([name, name]) }),
  /** RES-PERS2 — lève un refus mémorisé (« Proposer à nouveau ») : la proposition peut revenir ; rien n'est fusionné. */
  'people.unmarkDistinct': z.strictObject({ names: z.tuple([name, name]) }),
};

export interface PeopleResults {
  'people.list': PeopleState;
  'people.add': PeopleState;
  'people.rename': PeopleState;
  'people.setAccount': PeopleState;
  'people.remove': PeopleState;
  'people.merge': PeopleState;
  'people.unmerge': PeopleState;
  'people.markDistinct': PeopleState;
  'people.unmarkDistinct': PeopleState;
}

export type PeopleApi = ModuleApi<typeof peopleParams, PeopleResults>;
