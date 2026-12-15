/**
 * Aperçus faits, gardés en mémoire du serveur le temps d'être confirmés (D-344, constat SEC-08 : « refus d'envoi si
 * aperçu non consulté »). Règle unique des quatre envois vers une IA (`providers.run`, `providers.ask`, `providers.fill`,
 * `providers.formulaPropose`) : un envoi n'est accepté que pour une empreinte qu'un aperçu de **ce** service a rendue,
 * il y a moins de quinze minutes, au même compte (`session.actor.id`) ; l'aperçu sert **une fois**. Une empreinte
 * recalculée ailleurs ou rejouée ne suffit pas. Ordre commun : `peek` (le jeton sert à recalculer l'envoi), contrôles
 * d'accord, de droits et de données changées (un refus ne consomme pas l'aperçu), puis `take` juste avant le réseau
 * (deux envois simultanés de la même empreinte : le second est refusé). Le serveur sait qu'un aperçu a été **calculé**
 * pour ces données exactes ; que la personne l'ait lu relève de l'écran, qui ne montre le bouton d'envoi qu'avec lui.
 * Rien n'est écrit : redémarrer l'application oublie tout aperçu non confirmé.
 */

/** Un aperçu non confirmé est oublié au bout de ce délai. */
export const PREVIEW_TTL_MS = 15 * 60 * 1000;
/** Aperçus gardés au plus ; le plus ancien est oublié d'abord. */
export const PREVIEW_MAX = 50;

export class PreviewMemory<T> {
  readonly #kept = new Map<string, { value: T; owner: string | null; at: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Garde l'aperçu d'empreinte `fingerprint` (un aperçu refait remplace le précédent). */
  remember(fingerprint: string, value: T, owner: string | null = null): void {
    const now = this.now();
    for (const [k, v] of this.#kept) if (now - v.at > PREVIEW_TTL_MS) this.#kept.delete(k);
    this.#kept.delete(fingerprint);
    while (this.#kept.size >= PREVIEW_MAX) this.#kept.delete(this.#kept.keys().next().value!);
    this.#kept.set(fingerprint, { value, owner, at: now });
  }

  /** Lit l'aperçu sans le consommer ; `null` s'il est inconnu, expiré ou fait par un autre compte. */
  peek(fingerprint: string, owner: string | null = null): T | null {
    const kept = this.#kept.get(fingerprint);
    if (!kept || this.now() - kept.at > PREVIEW_TTL_MS || kept.owner !== owner) return null;
    return kept.value;
  }

  /** Reprend l'aperçu (usage unique) ; `null` s'il est inconnu, expiré ou fait par un autre compte. */
  take(fingerprint: string, owner: string | null = null): T | null {
    const kept = this.#kept.get(fingerprint);
    this.#kept.delete(fingerprint);
    if (!kept || this.now() - kept.at > PREVIEW_TTL_MS || kept.owner !== owner) return null;
    return kept.value;
  }
}
