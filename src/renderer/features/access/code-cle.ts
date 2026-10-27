/**
 * Clé de récupération d'un compte administrateur (UC-36, D-52 O5) — textes exacts de la conception (§3.6), saisie de
 * contrôle, bandeaux et lignes d'état. Aucune interface ici et aucun import de `src/backend` : la valeur de la clé, sa
 * somme de contrôle et son empreinte vivent côté poste ; ce fichier ne décide de rien (le noyau refuse toute saisie
 * fausse), il évite seulement de gaspiller l'unique confirmation sur une faute de frappe visible à l'écran.
 */
import type { AccessStatus, RecoveryKeyInfo } from '../../../core/contracts/api/access';
import { formatDateTime } from '../../components/ui';
import { compactRecoveryKey, formatRecoveryInput, confirmationLooksWrong, confirmationMatches } from './recovery-input';

export { confirmationLooksWrong, confirmationMatches, formatRecoveryInput };

export const RECOVERY_TITLE = 'Votre clé de récupération';
export const RECOVERY_WARNING =
  'Cette clé permet de reprendre un compte administrateur de cet ordinateur si plus personne ne connaît son code. Elle ne s’affiche qu’une seule fois. Quiconque la détient peut agir sous le nom d’un administrateur : rangez-la comme un double de clé, dans un coffre-fort ou un endroit fermé, et non dans le même ordinateur. L’application n’en garde pas de copie : si elle est perdue, vous devrez en créer une autre. Chaque utilisation est inscrite au Journal. Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace.';
export const RECOVERY_ACK = 'J’ai rangé cette clé hors de l’application';
export const RECOVERY_CONFIRM_LABEL = 'Saisissez le 2ᵉ et le 4ᵉ groupe de votre copie';
export const RECOVERY_CONFIRM_HINT = 'Les groupes sont séparés par des tirets ; recopiez-les depuis votre copie rangée, pas depuis cet écran.';
export const RECOVERY_CONFIRM_BUTTON = 'Confirmer et activer la clé';
export const RECOVERY_LATER = 'Plus tard';
export const RECOVERY_MISMATCH = 'Ces groupes ne correspondent pas à la clé affichée : vérifiez votre copie.';
export const NO_PRINT_NOTE = 'Pas d’impression depuis l’application : recopiez la clé à la main ou copiez-la vers un endroit qui n’est pas cet ordinateur.';

export const NO_KEY_BANNER = 'Aucune clé de récupération pour ce poste';
export const UNCONFIRMED_BANNER = 'Nouvelle clé de récupération à ranger';
export const CREATE_KEY_BUTTON = 'Créer une clé…';
export const REPLACE_KEY_BUTTON = 'Remplacer la clé…';
export const REVOKE_KEY_BUTTON = 'Révoquer la clé…';

export const FORGOT_ADMIN_LINK = 'Je ne connais plus aucun code d’administrateur';
export const USE_KEY_TITLE = 'Utiliser la clé de récupération';
export const USE_KEY_HELP =
  'La clé de récupération reprend un compte administrateur de cet ordinateur quand plus personne n’en connaît le code. Elle ne sert qu’une fois : une nouvelle clé vous est remise tout de suite, et l’utilisation est inscrite au Journal. Vous choisissez vous-même le nouveau code du compte.';
export const USE_KEY_NONE =
  'Ce poste n’a pas de clé de récupération. Voies restantes : un autre administrateur vous invite (Membres et rôles, « Inviter… »), ou vous rejoignez ou restaurez l’espace.';

export const REVOKE_TITLE = 'Révoquer la clé de récupération ?';
export const REVOKE_BODY =
  'Sans clé de récupération, un compte administrateur dont plus personne ne connaît le code ne pourra plus être repris que par un autre administrateur, ou en rejoignant ou en restaurant l’espace. La révocation est inscrite au Journal.';

export interface RecoverInput {
  recoveryKey: string;
  code: string;
  code2: string;
}

export const RECOVER_MIN_CODE = 6;

/** Problème de saisie du nouveau code (6 caractères au moins, deux saisies identiques) ; `null` si rien à signaler. */
export function recoverProblem(i: RecoverInput): string | null {
  if (i.code && i.code.length < RECOVER_MIN_CODE) return `${RECOVER_MIN_CODE} caractères au moins.`;
  if (i.code && i.code2 && i.code !== i.code2) return 'Les deux saisies ne correspondent pas.';
  return null;
}

export const recoverReady = (i: RecoverInput): boolean => compactRecoveryKey(i.recoveryKey).length === 25 && i.code.length >= RECOVER_MIN_CODE && i.code === i.code2;

export type RecoveryNoticeKind = 'none' | 'unconfirmed' | 'used';

export interface RecoveryNotice {
  kind: RecoveryNoticeKind;
  text: string;
}

export function usedBannerText(after: { at: string; accountName: string }): string {
  return `La clé de récupération de ce poste a été utilisée le ${formatDateTime(after.at)} pour reprendre le compte « ${after.accountName} ». Une nouvelle clé a été émise. Si cette reprise n’était pas prévue, consultez le Journal et révoquez la clé (Membres et rôles).`;
}

/**
 * Bandeaux de la clé de récupération pour qui peut gérer les comptes (D-E : « plus tard » est toléré, le bandeau reste tant
 * qu'aucune clé n'existe). Aucun bandeau hors équipe, sans compte courant, pour qui ne gère pas les comptes, ni sur un poste en
 * dérogation (aucun code à rattraper).
 */
export function recoveryNotices(s: Pick<AccessStatus, 'team' | 'canManage' | 'currentAccount' | 'codeRequirement' | 'recoveryKey'>): RecoveryNotice[] {
  if (!s.team || !s.canManage || !s.currentAccount || !s.codeRequirement.effective) return [];
  const k = s.recoveryKey;
  const out: RecoveryNotice[] = [];
  if (!k.present) out.push({ kind: 'none', text: NO_KEY_BANNER });
  else if (!k.confirmed) out.push({ kind: 'unconfirmed', text: UNCONFIRMED_BANNER });
  if (k.present && k.afterUse) out.push({ kind: 'used', text: usedBannerText(k.afterUse) });
  return out;
}

/** Ligne d'état de la clé dans l'écran des membres (jamais la valeur). */
export function recoveryStatusText(k: RecoveryKeyInfo): string {
  if (!k.present) return NO_KEY_BANNER;
  const by = k.createdBy ? ` par ${k.createdBy}` : '';
  const when = k.createdAt ? ` le ${formatDateTime(k.createdAt)}` : '';
  return k.confirmed ? `Clé de récupération créée${when}${by}` : `Clé de récupération créée${when}${by} — pas encore confirmée : elle ne sert pas encore`;
}
