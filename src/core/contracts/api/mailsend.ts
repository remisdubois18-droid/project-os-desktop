/**
 * CONTRAT DE MODULE « mailsend » — titulaire : chantier BAO-9 (relance D-264/D-265, étape R-2 ; UC-25, UC-32). Les méthodes
 * de ce module sont préfixées par `mailsend.`. Seul le titulaire du module modifie ce fichier.
 *
 * Réglages de la **phrase d'envoi d'un compte rendu** (texte prérempli des panneaux « Envoyer le compte rendu (messagerie
 * du projet) » et « Outlook », D-265 Q6 : mêmes réglages pour les deux voies) :
 * - une phrase de l'**espace** (défaut de tous les projets) et, pour affiner, une phrase par **projet**, qui l'emporte ;
 *   sans réglage, la phrase du produit (`MINUTES_MAIL_PHRASES`, `core/connectors/send-choice.ts`). Le choix se fait à
 *   l'écran par `chosenMinutesPhrase` ; la phrase reste préremplie et **modifiable à chaque envoi** ;
 * - rien n'est réglé : `body: null` (révision 0 tant que la ligne n'a jamais été écrite) ; `body: null` à l'écriture
 *   retire le réglage (« Revenir à la phrase de l'espace », « Revenir à la phrase du produit ») ;
 * - à l'enregistrement, la phrase n'emploie que les variables de la liste fermée (`projet`, `reunion`,
 *   `version_compte_rendu`, `date`), 1 000 caractères au plus (`minutesPhraseProblem`) : sinon refus `VALIDATION` avec la
 *   phrase ;
 * - règle de révision commune : `rev` = révision lue (0 : jamais écrite) ; une autre révision est refusée (`CONFLICT`) ;
 * - une écriture ne renvoie **que ce qu'elle a écrit** (`MailPhraseWrite` : texte écrit et révision du niveau écrit), jamais
 *   l'autre niveau ni un auteur : un rôle sur mesure qui peut régler sans pouvoir lire n'apprend rien par la réponse
 *   (relecture de niveau 3, m1) ; l'écran relit ensuite par `mailsend.phrase`, permise ou non ;
 * - données gardées et **répliquées** (table `mailsend_phrases`) : portée de l'espace pour la phrase de l'espace, portée
 *   du projet pour celle d'un projet.
 *
 * Droits (catalogue d'accès, bloc BAO-9) : lecture comme `communications.list` ; réglage du projet comme
 * `communications.update` ; réglage de l'espace : administration (comme `workspace.rename`).
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { idSchema, type ModuleApi } from './common';

/** Borne du schéma (défense) ; la règle de la phrase (1 000 caractères, dite avec une phrase) est celle du service. */
export const MAILSEND_PHRASE_SCHEMA_MAX = 4000;

/** Un niveau de réglage : texte réglé (`null` : rien de réglé) et révision (0 : jamais écrit). */
export interface MailPhraseLevel {
  body: string | null;
  rev: number;
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

/** Réponse d'une écriture : le texte écrit (`null` : réglage retiré) et la révision du niveau écrit, rien d'autre (m1). */
export interface MailPhraseWrite {
  body: string | null;
  rev: number;
}

/** Réglages lus : `project` est `null` quand la lecture ne nomme pas de projet (page « Connecteurs »). */
export interface MailPhrases {
  project: MailPhraseLevel | null;
  workspace: MailPhraseLevel;
}

const body = z.string().max(MAILSEND_PHRASE_SCHEMA_MAX).nullable();
const rev = z.number().int().min(0);

export const mailsendParams = {
  /** Phrases réglées pour un projet (et celle de l'espace) ; sans `projectId` : celle de l'espace seule. */
  'mailsend.phrase': z.strictObject({ projectId: idSchema.optional() }),
  /** Règle (ou retire, `body: null`) la phrase du projet. */
  'mailsend.setProjectPhrase': z.strictObject({ projectId: idSchema, body, rev }),
  /** Règle (ou retire, `body: null`) la phrase de l'espace. */
  'mailsend.setWorkspacePhrase': z.strictObject({ body, rev }),
} as const;

export interface MailsendResults {
  'mailsend.phrase': MailPhrases;
  'mailsend.setProjectPhrase': MailPhraseWrite;
  'mailsend.setWorkspacePhrase': MailPhraseWrite;
}

export type MailsendApi = ModuleApi<typeof mailsendParams, MailsendResults>;
