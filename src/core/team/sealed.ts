/**
 * Valeurs fermées d'un projet partagé (D-544) : la note d'un temps et le taux d'une personne partent avec les temps du projet, mais fermés pour leurs seuls
 * lecteurs. Ici, la forme de ces textes : un lot qui en porte une autre est refusé partout pareil.
 */
/** Tables de la portée des temps qui portent ces valeurs, et les clés remises pour les lire. */
export const SEALED_TABLES = ['sealed_keys', 'sealed_notes', 'sealed_rates'] as const;
export const isSealedTable = (table: string): boolean => (SEALED_TABLES as readonly string[]).includes(table);

/** Taille d'un contenu avant fermeture, toujours la même : sa longueur ne dit rien de la note ni du taux. Une note de 500 caractères y tient. */
export const SEALED_BYTES = 1_504;
const base64Length = (bytes: number): number => Math.ceil(bytes / 3) * 4;
const text = (bytes: number): RegExp => new RegExp(`^[A-Za-z0-9+/]{${base64Length(bytes) - 1}}=$`);

/** Clé publique passagère, nonce, sceau et clé : ce que reçoit un ordinateur. */
const WRAP = text(32 + 12 + 16 + 32);
/** Identifiant de la clé, puis nonce, sceau et contenu. */
const SEALED = text(12 + 16 + SEALED_BYTES);
/**
 * Date de la saisie, quand elle n'est pas celle du lot : écrite coffre verrouillé, refermée sous une identité neuve, ou venue seule de la liste d'un
 * responsable (vide : avant toute saisie). Une valeur partie d'elle-même ne remplace ainsi jamais une saisie plus récente.
 */
const AS_OF = /^~?(?:\d{15}:[0-9a-f]{4}:[A-Za-z0-9_-]{1,64})?$/;
/** Devant la date : valeur partie d'elle-même, que personne n'a saisie à ce moment-là. */
export const BY_ITSELF = '~';
const KEY_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isWrap = (value: unknown): value is string => typeof value === 'string' && WRAP.test(value);
export const isSealed = (value: unknown): value is string => {
  if (typeof value !== 'string' || value[36] !== '.' || !KEY_ID.test(value.slice(0, 36))) return false;
  const at = value.indexOf('~');
  return SEALED.test(value.slice(37, at < 0 ? undefined : at)) && (at < 0 || AS_OF.test(value.slice(at + 1)));
};
export const withAsOf = (sealed: string, asOf: string | null): string => (asOf === null ? sealed : `${sealed}~${asOf}`);
export const isByItself = (value: unknown): boolean => typeof value === 'string' && value.includes(`~${BY_ITSELF}`);
/** Date dite, sans la marque. */
export const dateOf = (asOf: string): string => (asOf.startsWith(BY_ITSELF) ? asOf.slice(1) : asOf);
/** Rang d'une valeur fermée parmi celles écrites sans s'être vues : la date de sa saisie, jamais après celle de son lot. */
export function sealedRank(value: unknown, stamp: string): string {
  const at = typeof value === 'string' ? value.indexOf('~') : -1;
  const asOf = at < 0 ? stamp : dateOf((value as string).slice(at + 1));
  return asOf < stamp ? asOf : stamp;
}
