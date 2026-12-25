/**
 * Contrat du relais d'un projet (F3, UC-42 partiel) : l'offre écrite dans l'emplacement `relay` de l'en-tête du fichier du
 * projet, les états d'une ligne de relais d'un poste et les bornes. Le format du fichier ne change pas (`formatVersion` 1) :
 * `relay` est le champ que F1A a réservé ; un logiciel d'avant F3 lit ces fichiers comme des fichiers ordinaires.
 * Noyau pur : aucune base, aucune importation hors du noyau. L'offre est **recoupée, jamais exécutée**, et ne donne aucun droit.
 */
import { z } from 'zod';
import { UUID_PATTERN } from '../domain/ids';

/** Version de la forme de l'offre. */
export const RELAY_OFFER_VERSION = 1;
/** `give` : un don ; `return` : un retour ; `copy` : un enregistrement ordinaire fait par un poste qui a un relais ouvert. */
export const RELAY_OFFER_KINDS = ['give', 'return', 'copy'] as const;
export type RelayOfferKind = (typeof RELAY_OFFER_KINDS)[number];

/** `gave` : ce poste a donné ; `holds` : ce poste tient le projet. */
export const RELAY_ROLES = ['gave', 'holds'] as const;
export type RelayRole = (typeof RELAY_ROLES)[number];
/** `lend` : prêt avec date de fin ; `transfer` : don définitif ; `takeover` : reprise sans l'accord de l'ancien. */
export const RELAY_KINDS = ['lend', 'transfer', 'takeover'] as const;
export type RelayKind = (typeof RELAY_KINDS)[number];
export const RELAY_STATES = ['open', 'closed'] as const;
export type RelayState = (typeof RELAY_STATES)[number];
/** Pourquoi une ligne est fermée. */
export const RELAY_CLOSED_REASONS = ['returned', 'handed_back', 'reclaimed', 'superseded', 'handed_on'] as const;
export type RelayClosedReason = (typeof RELAY_CLOSED_REASONS)[number];

export const RELAY_LIMITS = {
  /** Nom d'une personne écrit dans l'offre. */
  nameChars: 200,
  /** Identifiant de profil écrit dans l'offre. */
  idChars: 64,
  /** Motif d'une reprise : 3 à 500 caractères. */
  motiveMin: 3,
  motiveMax: 500,
  /** Une date de fin ne va pas au-delà de 3 ans (garde de faute de frappe) ; CAL-j : borne aussi le compte des jours restants en jours de travail (au-delà, jours du calendrier). */
  maxYears: 3,
  /** Nombre de jours à partir duquel une échéance est « proche » (constante propre au relais, jamais celle des Rappels) ; CAL-j : des jours de travail quand le calendrier est lu. */
  soonDays: 3,
} as const;

/** Longueur du motif telle que les écrans et les refus l'annoncent. */
export const MOTIVE_LENGTH = `${RELAY_LIMITS.motiveMin} à ${RELAY_LIMITS.motiveMax} caractères`;

export const RELAY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const uuid = z.string().regex(UUID_PATTERN);
const person = z.strictObject({ id: z.string().min(1).max(RELAY_LIMITS.idChars), name: z.string().max(RELAY_LIMITS.nameChars) });

/** Forme stricte de l'offre. Jugée par `parseRelayOffer`, **pas** par le schéma souple de l'en-tête. */
export const relayOfferSchema = z.strictObject({
  v: z.literal(RELAY_OFFER_VERSION),
  kind: z.enum(RELAY_OFFER_KINDS),
  relayId: uuid,
  from: person,
  to: z.strictObject({ id: z.string().min(1).max(RELAY_LIMITS.idChars).optional(), name: z.string().max(RELAY_LIMITS.nameChars) }).nullable(),
  until: z.string().regex(RELAY_DATE_PATTERN).nullable(),
  inReplyTo: uuid.nullable(),
  /** Doit être égal à la tête d'historique de l'en-tête : le seul lien de l'offre avec le contenu. */
  headEventId: z.string().min(1).max(64),
  /** L'auteur tient ce projet par une reprise sans accord. */
  takeover: z.boolean(),
});
export type RelayOffer = z.infer<typeof relayOfferSchema>;

/** Une ligne de relais, vue par les fonctions pures (la table complète est `project_relays`, côté backend). */
export interface RelayLine {
  role: RelayRole;
  kind: RelayKind;
  state: RelayState;
}
