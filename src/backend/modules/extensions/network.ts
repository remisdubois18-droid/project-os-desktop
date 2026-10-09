/**
 * Transport réseau des extensions (`network.hosts`, mission 2 du chantier N). Les requêtes sont faites par
 * l'application (processus principal), jamais par le code isolé, avec le transport borné commun de M (`boundedFetch` :
 * délai, taille, redirections jamais suivies) et cette fonction `fetchFn`, qui contrôle **l'adresse résolue au moment de
 * la connexion** (`addresses.ts`) : un nom d'hôte déclaré qui se met à pointer vers le poste, le réseau local ou le
 * service de métadonnées 169.254.169.254 est refusé, même après un changement d'adresse DNS (la connexion se fait à
 * l'adresse contrôlée). Aucun cookie, aucun identifiant de l'application, aucun mandataire du système.
 */
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { once } from 'node:events';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { addressRefusal } from '../../../core/extensions/addresses';

type FetchLike = Parameters<typeof import('../../../core/providers/transport').boundedFetch>[0];

/** Motif du dernier refus d'adresse (le transport commun ne rend qu'une erreur réseau générique). */
export interface AddressRefusal {
  reason: string | null;
}

export type LookupFn = (hostname: string, cb: (err: Error | null, addresses: LookupAddress[]) => void) => void;

const defaultLookup: LookupFn = (hostname, cb) => dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses) => cb(err, addresses ?? []));

export interface PinnedFetchOptions {
  /** Résolution des noms (remplaçable dans les tests). */
  lookup?: LookupFn;
  /** Autorités de certification supplémentaires (tests, ou autorité d'entreprise). */
  ca?: string | Buffer;
}

/**
 * Fonction `fetch` pour `boundedFetch`, liée à une décision : `allowLocal` (hôte déclaré `local` par l'extension et
 * accordé). Toute adresse résolue refusée fait échouer la connexion avant tout envoi ; le motif est écrit dans `refusal`.
 */
export function pinnedFetch(allowLocal: boolean, refusal: AddressRefusal, opts: PinnedFetchOptions = {}): FetchLike {
  const resolve = opts.lookup ?? defaultLookup;
  return (url, init) =>
    new Promise((resolvePromise, reject) => {
      const u = new URL(url);
      if (u.protocol !== 'https:') {
        refusal.reason = 'HTTPS seulement';
        reject(new Error(refusal.reason));
        return;
      }
      const host = u.hostname.replace(/^\[|\]$/g, '');
      // Adresse littérale : aucune résolution n'a lieu, elle est contrôlée ici.
      if (isIP(host)) {
        const why = addressRefusal(host, allowLocal);
        if (why) {
          refusal.reason = why;
          reject(Object.assign(new Error(why), { cause: { code: 'POS_ADDRESS_REFUSED' } }));
          return;
        }
      }
      const req = httpsRequest(
        url,
        {
          method: init.method,
          // Corps connu : longueur annoncée (M2-N-9), jamais d'envoi « par morceaux » pour un corps de taille fixe.
          // Un corps en flux (ajout du transport commun, REP-20261009-2100 — aucun appelant d'extension n'en
          // envoie) part « par morceaux », sans longueur annoncée.
          headers:
            init.body === undefined
              ? init.headers
              : init.body instanceof ReadableStream
                ? init.headers
                : { ...init.headers, 'content-length': String(Buffer.byteLength(init.body, 'utf8')) },
          signal: init.signal,
          agent: false,
          ...(opts.ca ? { ca: opts.ca } : {}),
          // Résolution contrôlée : toutes les adresses rendues doivent être permises, la connexion se fait à l'une d'elles.
          lookup: (hostname: string, options: { all?: boolean }, cb: (err: Error | null, address: string | LookupAddress[], family?: number) => void) => {
            resolve(hostname, (err, addresses) => {
              if (err) return cb(err, '', 0);
              if (addresses.length === 0) return cb(new Error('Aucune adresse résolue.'), '', 0);
              for (const a of addresses) {
                const why = addressRefusal(a.address, allowLocal);
                if (why) {
                  refusal.reason = why;
                  return cb(Object.assign(new Error(why), { code: 'POS_ADDRESS_REFUSED' }), '', 0);
                }
              }
              if (options?.all) cb(null, addresses);
              else cb(null, addresses[0]!.address, addresses[0]!.family);
            });
          },
        },
        (res) => {
          const iterator = res[Symbol.asyncIterator]();
          resolvePromise({
            status: res.statusCode ?? 0,
            headers: { get: (name: string) => {
              const v = res.headers[name.toLowerCase()];
              return v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v);
            } },
            body: {
              getReader: () => ({
                read: async () => {
                  const step = await iterator.next();
                  return step.done ? { done: true } : { done: false, value: new Uint8Array(step.value as Buffer) };
                },
                cancel: async () => {
                  res.destroy();
                },
              }),
            },
          });
        },
      );
      req.on('error', (e) => reject(Object.assign(e, { cause: { code: (e as { code?: string }).code } })));
      if (init.body instanceof ReadableStream) {
        const source = Readable.fromWeb(init.body as Parameters<typeof Readable.fromWeb>[0]);
        void (async () => {
          try {
            for await (const chunk of source) {
              if (!req.write(chunk)) await once(req, 'drain');
            }
            req.end();
          } catch (e) {
            req.destroy(e instanceof Error ? e : new Error(String(e)));
          }
        })();
      } else {
        if (init.body !== undefined) req.write(init.body);
        req.end();
      }
    });
}

/** Remplacement du transport par application (double de test, ou transport d'entreprise) ; sinon `pinnedFetch`. */
const overrides = new WeakMap<object, (allowLocal: boolean, refusal: AddressRefusal) => FetchLike>();

export function registerExtensionFetch(app: object, factory: (allowLocal: boolean, refusal: AddressRefusal) => FetchLike): void {
  overrides.set(app, factory);
}

export function extensionFetchFor(app: object, allowLocal: boolean, refusal: AddressRefusal): FetchLike {
  return overrides.get(app)?.(allowLocal, refusal) ?? pinnedFetch(allowLocal, refusal);
}
