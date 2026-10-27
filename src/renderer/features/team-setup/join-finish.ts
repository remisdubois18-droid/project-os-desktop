/**
 * Étape finale de « Rejoindre une équipe » (UC-42, UC-36, D-50) : choisir son compte et définir son code, au lieu du renvoi
 * vers « Membres et rôles ». L'espace rejoint s'ouvre dans un nouveau cadre : le marqueur de jonction (propre à cette
 * session de l'application, jamais écrit dans l'espace) dit au cadre d'afficher l'étape.
 */
import type { AccessStatus } from '../../../core/contracts/api/access';
import type { VaultStatusInfo } from '../../../core/contracts/api/vault';

export const JOIN_FINISH_TITLE = 'Choisir mon compte et définir mon code';
export const FORGOTTEN_CODE_JOIN =
  'Code oublié ? Demandez une nouvelle invitation à un administrateur de l’espace : il retire d’abord votre code puis vous remet une invitation (Membres et rôles, onglet Comptes, « Inviter… »). Vous choisirez alors un nouveau code.';

/** Code personnel choisi à la prise du compte (première pose, D-D) : 6 caractères au moins. */
export const JOIN_MIN_CODE = 6;

/** Mise en forme du code d'invitation à la saisie (majuscules, groupes de quatre) ; aucun autre signe n'est corrigé. */
export function formatInvitationTyped(raw: string): string {
  return raw
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .replace(/(.{4})(?=.)/g, '$1-');
}

/** Durée de validité du marqueur : une jonction qui date n'ouvre plus l'étape sur un autre espace. */
const PENDING_MS = 10 * 60 * 1000;
let pendingAt: number | null = null;

export const markJoinPending = (): void => {
  pendingAt = Date.now();
};
export const clearJoinPending = (): void => {
  pendingAt = null;
};
export const isJoinPending = (): boolean => pendingAt !== null && Date.now() - pendingAt < PENDING_MS;

/** L'étape se montre après une jonction, dans un espace d'équipe où aucun compte n'est encore choisi sur ce poste. */
export function finishVisible(s: Pick<AccessStatus, 'team' | 'currentAccount' | 'selectableAccounts'>): boolean {
  return isJoinPending() && s.team && !s.currentAccount && s.selectableAccounts.length > 0;
}

export type FinishMode = 'none' | 'enter' | 'setup' | 'unknown';

/** Compte avec code : le code est attendu ; sans code : première pose ; indéterminé (coffre verrouillé) : à ouvrir d'abord. */
export function finishMode(accounts: AccessStatus['selectableAccounts'], chosen: string): FinishMode {
  const a = accounts.find((x) => x.id === chosen);
  if (!a) return 'none';
  return a.hasCode === true ? 'enter' : a.hasCode === false ? 'setup' : 'unknown';
}

export const vaultReadyForCode = (v: Pick<VaultStatusInfo, 'status'> | null): boolean => !!v && (v.status === 'os-keyring' || v.status === 'app-vault-unlocked' || v.status === 'risk-accepted');

/** Au rejet de `sync.join`, le marqueur ne s'efface que si l'espace rejoint n'a pas été ouvert ; décision prise sur l'état de l'espace, jamais sur l'ordre entre la réponse et `workspace.changed`. */
export function shouldClearJoinPending(before: { id: string } | null, after: { id: string } | null): boolean {
  return !after || after.id === before?.id;
}
