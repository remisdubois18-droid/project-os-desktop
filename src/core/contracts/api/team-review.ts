/**
 * CONTRAT DE MODULE « team », partie « À vérifier » (D-537) : saisies faites en même temps, saisies refusées, et ce que la réunion des changements a
 * dû déplacer. La partie locale rend des textes prêts à lire ; l'écran ne connaît ni table ni colonne. Rien ne se règle sans un geste de la personne.
 */
import { z } from 'zod';
import { idSchema, type ModuleApi } from './common';

/** Ce que la personne a sous les yeux : un geste sur une saisie qui a changé depuis est refusé, avec un message lisible. */
const seen = { id: z.string().min(1).max(4000), mark: z.string().min(1).max(100) };

export const teamReviewParams = {
  /** Tout ce qui est à vérifier sur cet ordinateur. `itemId` : pour cette fiche seulement. */
  'team.review': z.strictObject({ itemId: idSchema.optional() }),
  /** Règle un désaccord pour toute l'équipe, et l'inscrit au Journal. `shown` : garder la valeur montrée ; `other` : reprendre une autre ; `delete` : supprimer quand même. */
  'team.settleReview': z.strictObject({
    ...seen,
    choice: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('shown') }), z.strictObject({ kind: z.literal('other'), key: z.string().min(1).max(200) }), z.strictObject({ kind: z.literal('delete') })]),
  }),
  /** « C'est vu » : ne se montre plus sur cet ordinateur. */
  'team.readReview': z.strictObject({ entries: z.array(z.strictObject(seen)).min(1).max(500) }),
  /** Refait une saisie refusée, telle quelle, ou ajoute au projet les temps d'un avis `late`. Lève si elle l'est encore. */
  'team.proposeAgain': z.strictObject(seen),
};

/**
 * - `value` : deux personnes ont changé la même chose ;
 * - `removed` : retirée par l'une, modifiée par l'autre : elle est restée ;
 * - `decisions` : deux décisions sur le même jalon, la dernière compte ;
 * - `refused` : saisie d'ici que l'équipe n'a pas retenue ;
 * - `late` : temps d'un membre arrivés après le retrait ou la baisse de son accès (D-539), chez qui gère les temps : `again` les ajoute au projet, `seen` les écarte ;
 * - `moved` : numéro ou nom changé, lien ou ligne mis de côté.
 */
export type TeamReviewKind = 'value' | 'removed' | 'decisions' | 'refused' | 'late' | 'moved';
/** `shown`, `other`, `delete` : `team.settleReview` ; `recompute` : comme `shown`, pour une valeur calculée ; `seen` : `team.readReview` ; `again` : `team.proposeAgain`. */
export type TeamReviewAction = 'shown' | 'recompute' | 'other' | 'delete' | 'seen' | 'again';

export interface TeamReviewValue {
  /** À rendre dans `team.settleReview` pour reprendre cette valeur. */
  key: string;
  /** Vide : aucune valeur. */
  text: string;
  /** `null` : personne inconnue ici. */
  memberName: string | null;
  mine: boolean;
  at: string;
}

export interface TeamReviewEntry {
  id: string;
  mark: string;
  kind: TeamReviewKind;
  projectId: string | null;
  projectName: string | null;
  /** Fiche à ouvrir, si elle est là. */
  itemId: string | null;
  /** « A-12 « Titre » ». */
  subject: string;
  /** Ce qui est en désaccord : « Échéance ». */
  field: string | null;
  /** Phrases entières. */
  message: string;
  shown: TeamReviewValue | null;
  others: TeamReviewValue[];
  /** Saisie refusée, ligne par ligne : ce qui avait été saisi, et ce qui est là maintenant (`null` : sans objet). */
  lines: { label: string; text: string; now: string | null }[];
  /** La saisie refusée a d'autres modifications, qui ne sont pas dans `lines` ; « Proposer à nouveau » les reprend aussi. */
  more: boolean;
  at: string;
  /** La personne de cet ordinateur a fait l'une des saisies. */
  mine: boolean;
  actions: TeamReviewAction[];
}

export interface TeamReviewView {
  /** Les plus récentes d'abord, au plus `TEAM_REVIEW_MAX`. */
  entries: TeamReviewEntry[];
  total: number;
  /** Combien attendent un geste de la personne de cet ordinateur. */
  mine: number;
}
export const TEAM_REVIEW_MAX = 200;

export interface TeamReviewResults {
  'team.review': TeamReviewView;
  'team.settleReview': TeamReviewView;
  'team.readReview': TeamReviewView;
  'team.proposeAgain': TeamReviewView;
}

export type TeamReviewApi = ModuleApi<typeof teamReviewParams, TeamReviewResults>;
