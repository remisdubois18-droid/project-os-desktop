/**
 * Code d'invitation à usage unique (UC-36 / UC-42, D-52 O2) — textes exacts de la conception (§2.5), durée au choix, état
 * affiché par compte (jamais la valeur), saisie et validation du code personnel. Aucune interface ici et aucun import de
 * `src/backend` : la valeur d'invitation et son vérificateur vivent côté poste, ce fichier ne décide de rien.
 */
import type { InvitationInfo } from '../../../core/contracts/api/access';
import { formatDateTime } from '../../components/ui';

export const DEFAULT_VALIDITY_HOURS = 72;
/** Choix de durée offerts à l'administrateur : de 24 heures à 30 jours (le maximum du noyau). */
export const INVITATION_VALIDITY_CHOICES: readonly { hours: number; label: string }[] = [
  { hours: 24, label: '24 heures' },
  { hours: 72, label: '3 jours (72 heures), par défaut' },
  { hours: 168, label: '7 jours' },
  { hours: 720, label: '30 jours' },
];

/**
 * Case « Remettre une invitation pour ce poste » à la création d'un compte : la conception (§2.5) la veut cochée par défaut.
 * Livrée **décochée** (écart signalé, fiche UC36-C5) : cochée, elle ouvre le dialogue de l'invitation à chaque création de
 * compte, ce qui bloquerait les parcours e2e d'autres chantiers qui créent des comptes par l'écran. À basculer par ORCH.
 */
export const INVITE_ON_CREATE_DEFAULT = false;

export const INVITATION_ACK = 'J’ai remis le code';
export const INVITATION_CANCEL = 'Annuler l’invitation';
/** Longueur minimale du code personnel choisi à la prise du compte (première pose, D-D). */
export const CLAIM_MIN_CODE = 6;

export const invitationTitle = (name: string): string => `Invitation pour ${name}`;
export const invitationBody = (name: string, expires: string): string =>
  `Remettez ce code à ${name} en main propre ou par un canal que vous maîtrisez. Il sert une seule fois, sur cet ordinateur, jusqu’au ${expires}. Il ne s’affichera plus : si vous le perdez, émettez-en un autre. Vous ne connaîtrez jamais le code personnel de ${name} : la personne le choisira elle-même.`;

export const claimTitle = (name: string): string => `Prendre le compte ${name}`;
export const CLAIM_HELP =
  'Ce code d’invitation vous a été remis par un administrateur. Il ne sert qu’une fois. Une fois votre code choisi, vous seul pourrez ouvrir ce compte sur cet ordinateur.';

export type InvitationTone = 'info' | 'warning' | 'muted' | 'success';

/** Ligne d'état d'un compte dans « Comptes » (§2.5) ; `hasCode` : `null` quand le coffre est verrouillé (indéterminé). */
export function invitationStatusText(info: InvitationInfo | undefined, hasCode: boolean | null): { text: string; tone: InvitationTone } {
  if (hasCode === true) return { text: 'Code défini', tone: 'success' };
  if (hasCode === null) return { text: 'Code à vérifier : déverrouillez le coffre du poste', tone: 'muted' };
  switch (info?.state) {
    case 'pending':
      return { text: `Sans code — invitation en attente jusqu’au ${formatDateTime(info.expiresAt)}`, tone: 'info' };
    case 'expired':
      return { text: 'Sans code — invitation expirée', tone: 'warning' };
    case 'locked':
      return { text: 'Sans code — invitation annulée après trop d’essais', tone: 'warning' };
    case 'revoked':
      return { text: 'Sans code — invitation annulée', tone: 'muted' };
    case 'unusable':
      return { text: 'Sans code — invitation à réémettre (elle n’est plus utilisable sur cet ordinateur)', tone: 'warning' };
    default:
      return { text: 'Sans code — aucune invitation', tone: 'muted' };
  }
}

/** « Annuler l'invitation » n'a de sens que pour une invitation encore en cours (en attente ou caduque). */
export const canRevokeInvitation = (info: InvitationInfo | undefined): boolean => info?.state === 'pending' || info?.state === 'locked' || info?.state === 'expired';

/** Mise en forme à la saisie : majuscules, groupes de quatre séparés par un tiret ; aucun autre signe n'est corrigé. */
export function formatInvitationInput(raw: string): string {
  const compact = raw.replace(/[\s-]+/g, '').toUpperCase();
  return compact.replace(/(.{4})(?=.)/g, '$1-');
}

export interface ClaimInput {
  invitation: string;
  code: string;
  code2: string;
  /** Faux quand le jeton du point confirmé tient lieu d'invitation (D-G) : le champ n'est alors pas demandé. */
  needInvitation: boolean;
}

/** Problème de saisie du code personnel (6 caractères au moins, deux saisies identiques) ; `null` si rien à signaler. */
export function claimProblem(i: ClaimInput): string | null {
  if (i.code && i.code.length < CLAIM_MIN_CODE) return `${CLAIM_MIN_CODE} caractères au moins.`;
  if (i.code && i.code2 && i.code !== i.code2) return 'Les deux saisies ne correspondent pas.';
  return null;
}

export function claimReady(i: ClaimInput): boolean {
  if (i.needInvitation && i.invitation.replace(/[\s-]+/g, '').length === 0) return false;
  return i.code.length >= CLAIM_MIN_CODE && i.code === i.code2;
}
