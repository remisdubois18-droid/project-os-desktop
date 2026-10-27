/**
 * Code d'invitation à usage unique (UC-36 / UC-42, D-52 O2, D-53 D-C) — aides pures du module : forme, tirage sans biais,
 * normalisation, repère non secret. Aucune écriture ici : l'empreinte salée (coffre du poste, clé `access/invite.<id>`)
 * et le repère (`access_station_settings`, clé `invite.<id>`) sont posés par `service.ts`.
 *
 * Forme : 12 signes d'un alphabet lisible de 31 (sans `0 O 1 I L`), affichés en trois groupes de quatre
 * (`K7MQ-4XWD-9TNP`) ; ≈ 59,5 bits. Le tirage est cryptographique (`randomBytes`) avec **rejet** des octets qui
 * fausseraient la répartition (31 ne divise pas 256). Saisie tolérante : casse, espaces et tirets ignorés ; aucun autre
 * signe n'est « corrigé » en silence. La normalisation précède toute empreinte.
 *
 * Réutilisable par la clé de récupération (C6) : normalisation, tirage par alphabet, repère persistant avec compteur.
 */
import { randomBytes } from 'node:crypto';

/** 31 signes lisibles : 2-9 et A-Z sans `I L O`. */
export const INVITATION_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const INVITATION_LENGTH = 12;
/** Échecs consécutifs qui rendent l'invitation caduque (compteur persistant). */
export const INVITATION_MAX_FAILURES = 5;
/** Durée par défaut (72 h, D-C) et maximum (30 jours). */
export const INVITATION_DEFAULT_HOURS = 72;
export const INVITATION_MAX_HOURS = 720;
/** Longueur minimale du code personnel choisi à la prise du compte (première pose, D-D). */
export const CLAIM_CODE_MIN = 6;

/** Source d'octets aléatoires (injectable pour l'essai du rejet). */
export type RandomSource = (size: number) => Buffer;

/**
 * Tire `length` signes de l'alphabet, sans biais : le plus grand multiple de la taille de l'alphabet inférieur à 256
 * (248 pour 31 signes) borne les octets acceptés ; au-delà, l'octet est rejeté (aucun repli par modulo).
 */
export function generateCode(length: number, random: RandomSource = randomBytes, alphabet: string = INVITATION_ALPHABET): string {
  const limit = 256 - (256 % alphabet.length);
  let out = '';
  while (out.length < length) {
    const bytes = random(Math.max(16, (length - out.length) * 2));
    for (const b of bytes) {
      if (b >= limit) continue;
      out += alphabet[b % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}

export const generateInvitationCode = (random: RandomSource = randomBytes): string => generateCode(INVITATION_LENGTH, random);

/** Affichage en groupes de quatre : `K7MQ-4XWD-9TNP`. */
export const formatInvitationCode = (code: string): string => code.replace(/(.{4})(?=.)/g, '$1-');

/** Majuscules ; espaces et tirets ignorés. Rien d'autre n'est corrigé (un `0` reste un `0`, donc invalide). */
export const normalizeInvitationCode = (raw: string): string => raw.replace(/[\s-]+/g, '').toUpperCase();

/** Vrai si la valeur normalisée a la forme d'un code d'invitation (longueur et alphabet). */
export function isWellFormedInvitationCode(normalized: string): boolean {
  if (normalized.length !== INVITATION_LENGTH) return false;
  for (const c of normalized) if (!INVITATION_ALPHABET.includes(c)) return false;
  return true;
}

export type InvitationState = 'pending' | 'consumed' | 'locked' | 'revoked';

/** Repère non secret, propre au poste (JSON de `access_station_settings`, clé `invite.<id du compte>`). */
export interface InvitationMarker {
  issuedAt: string;
  expiresAt: string;
  issuedBy: string;
  state: InvitationState;
  failures: number;
}

const STATES: readonly string[] = ['pending', 'consumed', 'locked', 'revoked'];

/** Lecture stricte du repère ; `null` si la ligne est illisible (jamais traitée comme « pas d'invitation » par l'appelant). */
export function parseInvitationMarker(raw: string): InvitationMarker | null {
  try {
    const m = JSON.parse(raw) as Partial<InvitationMarker> | null;
    if (!m || typeof m !== 'object') return null;
    if (typeof m.issuedAt !== 'string' || typeof m.expiresAt !== 'string' || typeof m.issuedBy !== 'string') return null;
    if (typeof m.state !== 'string' || !STATES.includes(m.state)) return null;
    if (typeof m.failures !== 'number' || !Number.isInteger(m.failures) || m.failures < 0) return null;
    if (Number.isNaN(Date.parse(m.expiresAt))) return null;
    return { issuedAt: m.issuedAt, expiresAt: m.expiresAt, issuedBy: m.issuedBy, state: m.state as InvitationState, failures: m.failures };
  } catch {
    return null;
  }
}

export const serializeInvitationMarker = (m: InvitationMarker): string => JSON.stringify(m);
