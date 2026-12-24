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
const KEY_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isWrap = (value: unknown): value is string => typeof value === 'string' && WRAP.test(value);
export const isSealed = (value: unknown): value is string => typeof value === 'string' && value[36] === '.' && KEY_ID.test(value.slice(0, 36)) && SEALED.test(value.slice(37));
