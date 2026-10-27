/**
 * Code exigé par défaut en équipe (UC-36, D-50, D-52) — règles et textes des écrans, sans interface : textes exacts de la
 * conception (§2.3 rattrapage, §2.4 retrait en connaissance de cause, §2.5 code oublié), état du bandeau et de l'invite,
 * parcours du passage en équipe selon le coffre, enchaînement atomique « passage + code ». L'exigence elle-même est
 * calculée par le noyau (`AccessStatus.codeRequirement`) : ce fichier ne la décide jamais.
 */
import type { AccessStatus } from '../../../core/contracts/api/access';
import type { VaultStatusInfo } from '../../../core/contracts/api/vault';
import { formatDateTime } from '../../components/ui';

export const REMOVAL_TITLE = 'Retirer l’exigence de code sur ce poste ?';
export const REMOVAL_BODY =
  'Aujourd’hui, choisir un compte de cet espace d’équipe demande un code. Si vous retirez cette exigence, toute personne qui utilise cet ordinateur pourra ouvrir n’importe quel compte qui n’a pas de code, y compris un compte administrateur, et agir sous son nom. Le Journal de l’espace gardera la trace de ce retrait (qui, quand, pour quelle raison). Les codes déjà définis restent demandés. Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace.';
export const REMOVAL_ACK = 'Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code.';
export const REMOVAL_REASON_LABEL = 'Raison du retrait';
export const REMOVAL_CODE_LABEL = 'Votre code';
export const REMOVAL_KEEP = 'Garder l’exigence';
export const REMOVAL_SUBMIT = 'Retirer l’exigence';
export const REASON_MAX = 500;

export const CATCH_UP_TEXT = 'Un code est désormais demandé en équipe sur ce poste. Définissez le vôtre.';
export const CATCH_UP_DEFINE = 'Définir mon code';
export const CATCH_UP_LATER = 'Plus tard';
export const FORGOTTEN_CODE_TEXT =
  'Code oublié ? Demandez une nouvelle invitation à un administrateur de l’espace : il retire d’abord votre code puis vous remet une invitation (Membres et rôles, onglet Comptes, « Inviter… »). Vous choisirez alors un nouveau code.';

export type CodeRequirement = AccessStatus['codeRequirement'];

/** Texte du bandeau durable tant que la dérogation existe (« retiré par X le … ») ; `null` sinon. */
export function waiverBannerText(r: CodeRequirement): string | null {
  if (r.source !== 'waived') return null;
  const by = r.waivedBy ? ` — retiré par ${r.waivedBy}` : '';
  const when = r.waivedAt && !Number.isNaN(Date.parse(r.waivedAt)) ? ` le ${formatDateTime(r.waivedAt)}` : '';
  return `Sans code sur ce poste${by}${when}`;
}

/* Rattrapage : « Plus tard » ne vaut que pour la session (l'application ouverte), jamais écrit. */
const later = new Set<string>();
export const postponeCatchUp = (accountId: string): void => void later.add(accountId);
export const resetCatchUpForTests = (): void => later.clear();

/** Bandeau persistant et invite modale du rattrapage (§2.3) : jamais de blocage, l'invite seule se reporte. */
export function catchUpState(s: Pick<AccessStatus, 'team' | 'currentAccount' | 'codeRequirement' | 'needsOwnCode'>): { banner: boolean; prompt: boolean } {
  const banner = s.team && !!s.currentAccount && s.codeRequirement.effective && s.needsOwnCode;
  return { banner, prompt: banner && !later.has(s.currentAccount!.id) };
}

/**
 * Coffre verrouillé au lancement : le noyau ne sait pas si le compte courant a un code (`hasCode: null`) et ne devine pas.
 * Tant que c'est le cas (équipe, exigence en vigueur), l'état est relu : le rattrapage apparaît dès que le coffre s'ouvre.
 */
export function codeStateUnknown(s: Pick<AccessStatus, 'team' | 'currentAccount' | 'codeRequirement' | 'selectableAccounts'>): boolean {
  if (!s.team || !s.currentAccount || !s.codeRequirement.effective) return false;
  return s.selectableAccounts.find((a) => a.id === s.currentAccount!.id)?.hasCode === null;
}

export type TeamStartPlan = 'code' | 'create-vault' | 'unlock-vault' | 'unknown';

/** Parcours du passage en équipe : un code ne se pose que si le coffre peut le garder ; sinon l'écran l'explique (§2.2). */
export function teamStartPlan(vault: Pick<VaultStatusInfo, 'status'> | null): TeamStartPlan {
  if (!vault) return 'unknown';
  switch (vault.status) {
    case 'os-keyring':
    case 'app-vault-unlocked':
    case 'risk-accepted':
      return 'code';
    case 'app-vault-locked':
      return 'unlock-vault';
    case 'none':
      return 'create-vault';
    default:
      return 'unknown';
  }
}

/** Longueur minimale de la première pose du code de son propre compte (D-D, D-53) ; les codes déjà posés ne changent pas. */
export const FIRST_CODE_MIN = 6;
export const FIRST_CODE_TOO_SHORT = `${FIRST_CODE_MIN} caractères au moins.`;

/** Problème de saisie d'un nouveau code (6 caractères au moins à la première pose, deux saisies identiques) ; `null` si rien à signaler. */
export function newCodeProblem(code: string, code2: string): string | null {
  if (code && code.length < FIRST_CODE_MIN) return FIRST_CODE_TOO_SHORT;
  if (code && code2 && code !== code2) return 'Les deux saisies ne correspondent pas.';
  return null;
}

/** Temporisation après un code refusé, lisible (« Réessayez dans N secondes »). */
export function retryMessage(retryAfterMs: number): string | null {
  if (!(retryAfterMs > 0)) return null;
  const s = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return `Réessayez dans ${s} ${s > 1 ? 'secondes' : 'seconde'}.`;
}

/** « Retirer l’exigence » n'est possible qu'avec la case cochée, une raison (1 à 500 caractères) et, s'il y en a un, votre code. */
export function removalReady(i: { acknowledged: boolean; reason: string; needsCode: boolean; code: string }): boolean {
  const reason = i.reason.trim();
  return i.acknowledged && reason.length > 0 && reason.length <= REASON_MAX && (!i.needsCode || i.code.length > 0);
}

export interface TeamStartApi {
  enableTeam(p: { confirm: true; accountName?: string }): Promise<Pick<AccessStatus, 'currentAccount' | 'codeRequirement'>>;
  setAccountCode(p: { accountId: string; secret: string }): Promise<unknown>;
  disableTeam(p: { reason: string }): Promise<unknown>;
}

/**
 * Passage en équipe avec le code du compte, d'un seul geste (§2.2). Si le code ne peut pas être posé (coffre absent ou
 * verrouillé), le passage est défait et l'erreur remonte : jamais de passage silencieux sans code. `derogation` : la
 * personne a reconnu l'avertissement et choisit de passer sans code (dérogation tracée par le noyau, O4).
 */
export async function enableTeamWithCode(api: TeamStartApi, p: { accountName?: string | undefined; code?: string; derogation?: boolean }): Promise<void> {
  const status = await api.enableTeam({ confirm: true, ...(p.accountName?.trim() ? { accountName: p.accountName.trim() } : {}) });
  if (p.derogation) return;
  const undo = async (): Promise<void> => {
    try {
      await api.disableTeam({ reason: 'Passage en équipe annulé : le code du compte n’a pas pu être défini.' });
    } catch {
      /* le message d'origine reste celui que la personne lit */
    }
  };
  if (status.codeRequirement.source === 'waived' || !status.currentAccount || !p.code) {
    await undo();
    throw new Error('Aucun coffre de secrets n’est utilisable sur ce poste : le code ne peut pas y être conservé. Créez ou déverrouillez le coffre, ou passez sans code en connaissance de cause.');
  }
  try {
    await api.setAccountCode({ accountId: status.currentAccount.id, secret: p.code });
  } catch (e) {
    await undo();
    throw e;
  }
}
