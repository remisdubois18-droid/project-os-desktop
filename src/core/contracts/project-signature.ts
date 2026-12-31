/**
 * CONTRAT DE LA SIGNATURE DU FICHIER DU PROJET — responsable : chantier F1B (UC-42 partiel, UC-37, UC-03 partiel ; D-87 (4), D-88, D-94).
 * Le membre `signature` de l'en-tête d'un fichier `.posprojet` en version 2 : Ed25519 de l'en-tête entier (hors ce membre), sans
 * dépendance. Fonctions pures : `src/core/domain/project-signature.ts` ; la cryptographie (`node:crypto`) est dans le module backend.
 * Décision D-88 : aucune saisie de code ; une personne est reconnue par un bouton qui montre son nom et l'identifiant court de son ordinateur.
 */
import { z } from 'zod';

/** Étiquette de domaine placée devant le message signé : une signature de cette sorte ne vaut dans aucun autre usage. */
export const PROJECT_SIGNATURE_DOMAIN = 'project-os/project-file-signature/v1\n';
/** Domaine propre au fichier de méthode (SM-35, intégration g42) : une signature d'en-tête de projet ne vaut jamais pour un fichier de méthode. */
export const METHOD_PACK_SIGNATURE_DOMAIN = 'project-os/method-pack-signature/v1\n';
export const PROJECT_SIGNATURE_ALGORITHM = 'ed25519';
export const PROJECT_SIGNATURE_VERSION = 1;
/** Octets d'une clé publique Ed25519 en forme SPKI DER, et d'une signature Ed25519. */
export const SIGNATURE_PUBLIC_KEY_BYTES = 44;
export const SIGNATURE_BYTES = 64;

// Base64 canonique : 44 octets = 58 signes libres, un signe dont les 2 derniers bits sont nuls, « = » ; 64 octets = 85 signes, un signe dont les 4 derniers bits sont nuls, « == ».
const PUBLIC_KEY_BASE64 = /^[A-Za-z0-9+/]{58}[AEIMQUYcgkosw048]=$/;
const SIGNATURE_BASE64 = /^[A-Za-z0-9+/]{85}[AQgw]==$/;

/** Membre `signature` : strict, bornes exactes, base64 canonique. Toute faute fait traiter le membre comme **mal formé** (`invalid`). */
export const signatureMemberSchema = z.strictObject({
  v: z.literal(PROJECT_SIGNATURE_VERSION),
  alg: z.literal(PROJECT_SIGNATURE_ALGORITHM),
  publicKey: z.string().max(128).regex(PUBLIC_KEY_BASE64),
  signature: z.string().max(128).regex(SIGNATURE_BASE64),
});
export type SignatureMember = z.infer<typeof signatureMemberSchema>;

/** Taille encodée d'un membre `signature` fictif de même longueur que le vrai : réservée par l'aperçu du don (borne de l'en-tête). */
export const PLACEHOLDER_SIGNATURE_MEMBER: SignatureMember = {
  v: PROJECT_SIGNATURE_VERSION,
  alg: PROJECT_SIGNATURE_ALGORITHM,
  publicKey: `${'A'.repeat(58)}A=`,
  signature: `${'A'.repeat(85)}A==`,
};

/** État d'un fichier à l'égard de sa signature, liste fermée. Seuls `mine` et `recognized` laissent reprendre. */
export const SIGNER_STATES = ['mine', 'recognized', 'unknown', 'retired', 'unsigned', 'invalid'] as const;
export type SignerState = (typeof SIGNER_STATES)[number];

/** Raisons de refus propres à la signature (liste fermée ; reprises dans `PROJECT_FILE_REASONS`). */
export const SIGNATURE_REASONS = ['unsigned', 'signature_invalid', 'signer_unknown', 'signer_retired', 'signing_unavailable', 'own_signer', 'name_invalid'] as const;
export type SignatureReason = (typeof SIGNATURE_REASONS)[number];

/** Phrases fixes : aucune ne recopie une valeur du fichier (ni nom, ni identifiant), aucune ne dit « refusé pour toujours ». */
export const SIGNATURE_PHRASES: Record<SignatureReason, string> = {
  unsigned: 'Ce fichier a été fait avant l’arrivée de la signature et ne peut pas être vérifié. Demandez à la personne qui l’a fait de l’enregistrer de nouveau. Rien n’a été modifié.',
  signature_invalid: 'La signature de ce fichier est fausse : il a été modifié ou n’est pas ce qu’il prétend être. Il n’a pas été utilisé. Rien n’a été modifié.',
  signer_unknown:
    'Ce fichier est signé par une personne que cet ordinateur ne connaît pas. Vérifiez qui l’a fait, puis cliquez sur « C’est bien cette personne » pour la reconnaître. Rien n’a été modifié.',
  signer_retired: 'Ce fichier est signé par une personne que vous avez décidé de ne plus reconnaître : il n’a pas été utilisé. Rien n’a été modifié.',
  signing_unavailable: 'Le coffre de cet ordinateur n’est pas utilisable : choisissez un coffre dans Paramètres › Protection et mots de passe, puis réessayez. Rien n’a été écrit.',
  own_signer: 'Ce fichier a été fait par cet ordinateur : il est déjà reconnu et ne peut pas être retiré. Rien n’a été modifié.',
  name_invalid: 'Le nom de la personne doit faire de 1 à 80 caractères, sans caractère de contrôle ni code technique. Rien n’a été modifié.',
};

/** Limites du nom confirmé d'une personne reconnue. */
export const SIGNER_LABEL_MAX = 80;

/** Jugement d'un en-tête par ce poste : l'état, l'identité du signataire (64 hexadécimaux, `null` si la signature n'est pas juste) et le nom confirmé ici (`null` si aucune ligne). */
export interface SignerJudgement {
  state: SignerState;
  fingerprint: string | null;
  label: string | null;
}

/** Ce que l'écran montre de la signature d'un fichier. `nameConfirmed` : le nom est celui que cette personne a confirmé sur ce poste ; sinon c'est le nom écrit dans le fichier (non vérifié). */
export interface ProjectFileSignature {
  state: SignerState;
  /** Identifiant court de l'ordinateur signataire (à comparer à l'œil), `null` si la signature n'est pas juste. */
  short: string | null;
  /** Identité entière du signataire, redonnée à `take` et `apply` (`expected.signerFingerprint`) ; `null` si la signature n'est pas juste. */
  fingerprint: string | null;
  name: string;
  nameConfirmed: boolean;
}
