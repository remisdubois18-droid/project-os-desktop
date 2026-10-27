/**
 * Clé de récupération d'un compte administrateur (UC-36, D-52 O5, D-53 D-B/D-D/D-E) — aides pures du module : forme (25
 * signes en 5 groupes de 5), tirage, somme de contrôle, saisie tolérante, enregistrement non secret, temporisation. Aucune
 * écriture ici : l'empreinte (`makePinVerifier`) et le reste de l'enregistrement sont posés par `service.ts` dans
 * `access_station_settings` (clé `recovery_key`), **jamais dans le coffre** (la panne que la clé rattrape est justement un
 * coffre perdu ou remplacé).
 *
 * Forme : 24 signes tirés de l'alphabet lisible de 31 signes de l'invitation (sans `0 O 1 I L`, tirage sans biais :
 * `generateCode`), plus 1 signe de contrôle (somme pondérée modulo 31, poids 1 à 24 : 31 est premier et les poids ne sont
 * jamais nuls modulo 31, donc toute faute d'un seul signe et toute inversion de deux signes voisins différents sont vues).
 * ≈ 119 bits. Une faute de frappe est reconnue **avant** tout essai et ne compte pas comme un échec.
 */
import { randomBytes } from 'node:crypto';
import { INVITATION_ALPHABET, generateCode, normalizeInvitationCode, type RandomSource } from './invitation';

export const RECOVERY_KEY_LENGTH = 25;
const DRAWN = RECOVERY_KEY_LENGTH - 1;
export const RECOVERY_GROUP = 5;
/** Groupes à ressaisir pour confirmer le rangement (le 2ᵉ et le 4ᵉ, numérotés à partir de 1). */
export const RECOVERY_CONFIRM_GROUPS: readonly [number, number] = [2, 4];
/** Durée pendant laquelle une clé générée attend sa confirmation (mémoire seulement). */
export const RECOVERY_PENDING_MS = 10 * 60_000;
/** Temporisation persistante : 250 ms doublée à chaque échec, plafonnée à 15 minutes (jamais de blocage définitif). */
export const RECOVERY_DELAY_BASE_MS = 250;
export const RECOVERY_DELAY_MAX_MS = 15 * 60_000;

const BASE = INVITATION_ALPHABET.length;

const checkChar = (drawn: string): string => {
  let sum = 0;
  for (let i = 0; i < drawn.length; i++) sum += (i + 1) * INVITATION_ALPHABET.indexOf(drawn[i]!);
  return INVITATION_ALPHABET[sum % BASE]!;
};

/** Clé neuve : 24 signes tirés sans biais et le signe de contrôle. */
export function generateRecoveryKey(random: RandomSource = randomBytes): string {
  const drawn = generateCode(DRAWN, random);
  return drawn + checkChar(drawn);
}

/** Affichage en groupes de cinq : `K7MQ4-XWD9T-NPA3R-H2CVB-6S8ZF`. */
export const formatRecoveryKey = (key: string): string => key.replace(/(.{5})(?=.)/g, '$1-');

/** Même normalisation que l'invitation : casse, espaces et tirets ignorés ; rien d'autre n'est corrigé. */
export const normalizeRecoveryKey = normalizeInvitationCode;

/** Longueur et alphabet (avant la somme de contrôle). */
export function isWellFormedRecoveryKey(normalized: string): boolean {
  if (normalized.length !== RECOVERY_KEY_LENGTH) return false;
  for (const c of normalized) if (!INVITATION_ALPHABET.includes(c)) return false;
  return true;
}

/** Somme de contrôle juste (la valeur doit déjà être bien formée). */
export const hasValidChecksum = (normalized: string): boolean => isWellFormedRecoveryKey(normalized) && checkChar(normalized.slice(0, DRAWN)) === normalized[DRAWN];

/** Valeur attendue à la confirmation : le 2ᵉ et le 4ᵉ groupe de la clé normalisée, mis bout à bout. */
export const confirmationOf = (normalized: string): string => RECOVERY_CONFIRM_GROUPS.map((g) => normalized.slice((g - 1) * RECOVERY_GROUP, g * RECOVERY_GROUP)).join('');

/** Délai à attendre après le `count`-ième échec consécutif. */
export const recoveryDelayMs = (count: number): number => Math.min(RECOVERY_DELAY_BASE_MS * 2 ** Math.min(Math.max(count, 1) - 1, 30), RECOVERY_DELAY_MAX_MS);

/** Enregistrement non secret de la clé : l'empreinte salée et de quoi l'afficher (jamais la valeur). */
export interface RecoveryKeyRecord {
  /** Empreinte (`makePinVerifier`) de la clé normalisée. */
  record: string;
  createdAt: string;
  createdBy: string;
  /** `null` : émise mais pas encore ressaisie (après un usage) — elle ne sert pas encore. */
  confirmedAt: string | null;
  /** Renseigné quand cette clé est née d'un usage de la précédente : sert au bandeau d'information (§3.6). */
  afterUse: { at: string; accountName: string } | null;
}

/** Lecture stricte ; `null` si la ligne est illisible (jamais traitée comme « une clé valable »). */
export function parseRecoveryRecord(raw: string): RecoveryKeyRecord | null {
  try {
    const r = JSON.parse(raw) as Partial<RecoveryKeyRecord> | null;
    if (!r || typeof r !== 'object') return null;
    if (typeof r.record !== 'string' || typeof r.createdAt !== 'string' || typeof r.createdBy !== 'string') return null;
    if (r.confirmedAt !== null && typeof r.confirmedAt !== 'string') return null;
    const after = r.afterUse;
    if (after !== null && after !== undefined && (typeof after !== 'object' || typeof after.at !== 'string' || typeof after.accountName !== 'string')) return null;
    return { record: r.record, createdAt: r.createdAt, createdBy: r.createdBy, confirmedAt: r.confirmedAt ?? null, afterUse: after ?? null };
  } catch {
    return null;
  }
}

export const serializeRecoveryRecord = (r: RecoveryKeyRecord): string => JSON.stringify(r);

/** Compteur persistant d'essais refusés (`recovery_failures`) : nombre consécutif et instant (ms) avant lequel on n'essaie pas. */
export interface RecoveryFailures {
  count: number;
  notBefore: number;
}

export function parseRecoveryFailures(raw: string | null): RecoveryFailures {
  if (raw === null) return { count: 0, notBefore: 0 };
  try {
    const f = JSON.parse(raw) as Partial<RecoveryFailures> | null;
    if (f && Number.isInteger(f.count) && (f.count as number) >= 0 && typeof f.notBefore === 'number' && Number.isFinite(f.notBefore)) {
      return { count: f.count as number, notBefore: f.notBefore };
    }
  } catch {
    /* illisible : compteur au plafond (le prochain échec attend 15 minutes), jamais « aucun échec » */
  }
  return { count: 64, notBefore: 0 };
}
