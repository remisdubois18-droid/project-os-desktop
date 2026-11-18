/**
 * CONTRAT DE MODULE « people » — responsable : chantier RES-PERS (liste des personnes de l'espace ; UC-18, UC-16, UC-20, UC-36).
 * Les méthodes de ce module sont préfixées par `people.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une **personne** : un nom, un compte lié facultatif, ses autres écritures (**alias**) ; aucune autre donnée personnelle (minimisation) ;
 * - les éléments ne sont **jamais réécrits** : une fusion pose un alias, les lectures qui regroupent par personne (charge du projet,
 *   charge partagée) le lisent (`core/people`, `personResolver`) ; retirer l'alias défait la fusion sans rien perdre ;
 * - **une fusion n'est jamais automatique** : `people.merge` exige `confirmed: true`, posé par l'écran après la confirmation d'une
 *   personne ; l'alias garde qui a confirmé et quand ;
 * - tant que le partage en équipe est en pause, la liste est **propre au poste** : ni répliquée, ni captée, ni rejouée, aucun événement
 *   au Journal (les noms n'entrent pas dans l'historique répliqué). Chaque méthode d'écriture rend la liste à jour.
 */
import { z } from 'zod';
import { PERSON_NAME_MAX } from '../../people';
import { idSchema, noParams, type ModuleApi } from './common';

/** Autre écriture du nom d'une personne, posée par une fusion confirmée. */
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

/** La liste des personnes de l'espace sur ce poste, triée par nom. */
export interface PeopleState {
  people: PersonRecord[];
}

const name = z.string().trim().min(1, 'Le nom de la personne est obligatoire.').max(PERSON_NAME_MAX, `Le nom d’une personne tient en ${PERSON_NAME_MAX} signes au plus.`);

export const peopleParams = {
  'people.list': noParams,
  /** Inscrit une personne sans compte. */
  'people.add': z.strictObject({ name }),
  /** Renomme une personne : l'ancien nom devient un alias (les éléments qui le portent restent comptés avec elle). */
  'people.rename': z.strictObject({ id: idSchema, name }),
  /**
   * Lie la personne à un compte actif de l'équipe, ou la délie (`null`). Le nom suit celui du compte : si le compte porte un autre
   * nom, la personne le prend et son ancien nom devient un alias. Refusée hors équipe.
   */
  'people.setAccount': z.strictObject({ id: idSchema, accountId: idSchema.nullable() }),
  /** Retire la personne et ses alias de la liste ; aucun élément, aucune capacité, aucun jour de travail n'est touché. */
  'people.remove': z.strictObject({ id: idSchema }),
  /**
   * Fusion **confirmée** : l'écriture `absorb` (nom d'une personne, alias, ou nom saisi hors liste) devient un alias de la personne
   * désignée par `keep` (créée si `keep` n'est pas dans la liste). `confirmed` doit valoir `true` : il dit qu'une personne a confirmé
   * à l'écran ; sans lui, rien n'est écrit.
   */
  'people.merge': z.strictObject({
    keep: name,
    absorb: name,
    confirmed: z.literal(true, 'Une fusion de personnes se confirme : rien n’a été fusionné.'),
  }),
  /** Défait une fusion : l'alias est retiré, l'écriture redevient un nom à part. */
  'people.unmerge': z.strictObject({ id: idSchema, alias: name }),
};

export interface PeopleResults {
  'people.list': PeopleState;
  'people.add': PeopleState;
  'people.rename': PeopleState;
  'people.setAccount': PeopleState;
  'people.remove': PeopleState;
  'people.merge': PeopleState;
  'people.unmerge': PeopleState;
}

export type PeopleApi = ModuleApi<typeof peopleParams, PeopleResults>;
