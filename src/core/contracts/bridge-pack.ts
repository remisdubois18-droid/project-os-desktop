/**
 * Réponse volumineuse emballée en texte (US-017, D-331). La partie locale vit dans un processus séparé : sa réponse
 * traverse le processus principal avant d'atteindre l'écran. Un objet de plusieurs mégaoctets (aperçu d'un import de
 * 5 000 lignes, liste longue) y serait recopié deux fois, champ par champ, et figerait la fenêtre plus de 100 ms. Emballé
 * en un seul texte JSON (en octets), il n'y est plus qu'un bloc recopié d'un coup ; le préchargement de l'écran le déballe.
 *
 * Seule une réponse réussie, assez grande et **exactement** représentable en JSON est emballée : la moindre valeur que
 * JSON altérerait (octets, date, nombre non fini ou -0, `undefined` dans une liste ou un objet, objet d'une classe) la
 * laisse telle quelle.
 */
import type { ApiResponse } from './api';

/** Taille (en caractères JSON) à partir de laquelle une réponse est emballée. */
export const PACK_MIN_CHARS = 64 * 1024;

/** Texte JSON de la réponse, en octets UTF-8 : recopié d'un bloc à chaque traversée (un texte long l'est moins bien). */
export interface PackedResponse {
  __posPacked: Uint8Array;
}

export function isPackedResponse(value: unknown): value is PackedResponse {
  return !!value && typeof value === 'object' && (value as { __posPacked?: unknown }).__posPacked instanceof Uint8Array;
}

/** Réponse emballée si elle est réussie, grande et sûre en JSON ; sinon rendue telle quelle. */
export function packResponse(res: ApiResponse, minChars = PACK_MIN_CHARS): ApiResponse | PackedResponse {
  if (!res.ok) return res;
  let unsafe = false;
  let json: string | undefined;
  try {
    json = JSON.stringify(res, function (this: unknown, key: string, value: unknown) {
      if (unsafe) return undefined;
      // Valeur d'origine (avant `toJSON` : une date ou un Buffer arriveraient ici déjà convertis).
      const raw = (this as Record<string, unknown>)[key];
      const t = typeof raw;
      if (t === 'number' && (!Number.isFinite(raw as number) || Object.is(raw, -0))) unsafe = true;
      else if (t === 'bigint' || t === 'function' || t === 'symbol') unsafe = true;
      // `undefined` : case vide d'une liste, ou propriété qui disparaîtrait (`'cle' in objet` changerait).
      else if (raw === undefined && key !== '') unsafe = true;
      else if (t === 'object' && raw !== null && !Array.isArray(raw)) {
        const proto = Object.getPrototypeOf(raw) as unknown;
        if (proto !== Object.prototype && proto !== null) unsafe = true;
      }
      return value;
    });
  } catch {
    return res;
  }
  if (unsafe || json === undefined || json.length < minChars) return res;
  return { __posPacked: new TextEncoder().encode(json) };
}

/** Réponse déballée (préchargement de l'écran) ; toute autre valeur rendue telle quelle. */
export function unpackResponse(value: unknown): unknown {
  return isPackedResponse(value) ? (JSON.parse(new TextDecoder().decode(value.__posPacked)) as unknown) : value;
}
