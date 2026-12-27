/**
 * Réponse de Windows à « par où passer pour joindre cette adresse ? » (D-652), rendue à la partie locale. Chromium lit le réglage du poste :
 * proxy fixe, script de configuration, détection automatique, adresses sans proxy. Seule l'origine de l'adresse lui est donnée.
 *
 * Un script se télécharge par son nom : la recherche de noms, coupée pour l'application (`name-lookups.ts`), est rouverte le temps de la réponse.
 * Le réglage est relu quand le réseau du poste change (ordinateur emporté, VPN) et toutes les demi-heures : sans cela, un script cherché pendant
 * que les noms étaient coupés resterait introuvable.
 */
export interface ProxyPorts {
  resolve(url: string): Promise<string>;
  reload(): Promise<void>;
  /** Adresses du poste : change avec le réseau. */
  network(): string;
  withNames<T>(work: () => Promise<T>): Promise<T>;
  now?: () => number;
  /** Attente la plus longue d'une réponse (essais). */
  waitMs?: number;
}

/** Session en mémoire, sans aucune page. */
export const PROXY_SESSION = 'pos-proxy-du-poste';

const KEEP_MS = 60_000;
const RELOAD_MS = 30 * 60_000;
const MAX_KEPT = 200;

/** Script de configuration muet (ordinateur hors du réseau de l'organisation) : Chromium attendrait trente secondes. */
const WAIT_MS = 5_000;
const RETRY_MS = 5 * 60_000;

export function proxyFinder(ports: ProxyPorts): (origin: unknown) => Promise<string> {
  const now = ports.now ?? Date.now;
  const waitMs = ports.waitMs ?? WAIT_MS;
  const kept = new Map<string, { answer: Promise<string>; at: number }>();
  let network: string | null = null;
  let reloadAt = 0;
  /** Windows n'a pas répondu à temps : liaison directe sans attendre, jusqu'à cette heure. */
  let silentUntil = 0;
  let loading: Promise<void> = Promise.resolve();

  /** Recherche de noms ouverte pendant `work`, au plus `waitMs` : elle ne reste jamais ouverte derrière une réponse qui ne vient pas. */
  const bounded = <T>(work: () => Promise<T>): Promise<T> =>
    ports.withNames(() => {
      let timer: NodeJS.Timeout | undefined;
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          silentUntil = now() + KEEP_MS;
          reloadAt = Math.min(reloadAt, now() + RETRY_MS);
          reject(new Error('Réglage du proxy : pas de réponse à temps.'));
        }, waitMs);
      });
      return Promise.race([work(), late]).finally(() => clearTimeout(timer));
    });

  return async (origin) => {
    const u = new URL(String(origin));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'DIRECT';
    const current = ports.network();
    let first = false;
    if (current !== network || now() >= reloadAt) {
      first = true;
      network = current;
      reloadAt = now() + RELOAD_MS;
      silentUntil = 0;
      kept.clear();
      loading = ports.reload().catch(() => undefined);
    }
    if (!first && now() < silentUntil) return 'DIRECT';
    const known = kept.get(u.origin);
    if (known && now() - known.at < KEEP_MS) return known.answer;
    const ready = loading;
    const answer = bounded(async () => {
      await ready;
      return ports.resolve(u.origin);
    });
    if (kept.size >= MAX_KEPT) kept.clear();
    kept.set(u.origin, { answer, at: now() });
    answer.catch(() => {
      if (kept.get(u.origin)?.answer === answer) kept.delete(u.origin);
    });
    return answer;
  };
}
