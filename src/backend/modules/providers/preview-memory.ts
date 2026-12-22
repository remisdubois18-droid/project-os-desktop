/**
 * Aperçus faits, gardés en mémoire jusqu'à leur confirmation (D-344) : un envoi vers une IA n'est accepté que pour
 * l'empreinte d'un aperçu rendu il y a moins de quinze minutes, une seule fois. `peek` lit sans consommer (un refus
 * laisse l'aperçu valable), `take` consomme juste avant le réseau. Rien n'est écrit sur le disque.
 */

/** Un aperçu non confirmé est oublié au bout de ce délai. */
export const PREVIEW_TTL_MS = 15 * 60 * 1000;
/** Aperçus gardés au plus ; le plus ancien est oublié d'abord. */
export const PREVIEW_MAX = 50;

export class PreviewMemory<T> {
  readonly #kept = new Map<string, { value: T; at: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Garde l'aperçu d'empreinte `fingerprint` (un aperçu refait remplace le précédent). */
  remember(fingerprint: string, value: T): void {
    const now = this.now();
    for (const [k, v] of this.#kept) if (now - v.at > PREVIEW_TTL_MS) this.#kept.delete(k);
    this.#kept.delete(fingerprint);
    while (this.#kept.size >= PREVIEW_MAX) this.#kept.delete(this.#kept.keys().next().value!);
    this.#kept.set(fingerprint, { value, at: now });
  }

  /** Lit l'aperçu sans le consommer ; `null` s'il est inconnu ou expiré. */
  peek(fingerprint: string): T | null {
    const kept = this.#kept.get(fingerprint);
    if (!kept || this.now() - kept.at > PREVIEW_TTL_MS) return null;
    return kept.value;
  }

  /** Reprend l'aperçu (usage unique) ; `null` s'il est inconnu ou expiré. */
  take(fingerprint: string): T | null {
    const kept = this.#kept.get(fingerprint);
    this.#kept.delete(fingerprint);
    if (!kept || this.now() - kept.at > PREVIEW_TTL_MS) return null;
    return kept.value;
  }
}
