/**
 * Module backend « network » (D-749, D-750) : ce que la personne a choisi pour chaque proxy qui demande une identification. Aucune table : tout est
 * dans le coffre du poste. Les règles d'envoi sont dans `src/backend/util/proxy-login.ts`.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { NetworkApi, ProxyEntry } from '../../../core/contracts/api/network';
import { PosError } from '../../../core/contracts/errors';
import { isVaultLockedError } from '../../app/secrets';
import { PROXY_SCHEMES, type ProxyScheme } from '../../util/proxy-challenge';
import { ProxyFailure, proxyCause } from '../../util/proxy-failure';
import { askingProxies, attempt, forgetProxyState, hasWindowsLogin, noteAccepted, proxyKey, registerProxyAccounts, type ProxyAccount, type ProxyTarget } from '../../util/proxy-login';
import type { ProxyHop } from '../../util/proxy-wire';
import type { BackendModule, Handlers, ModuleContext } from '../types';

const hopSchema = z.strictObject({ kind: z.literal('proxy'), secure: z.boolean(), host: z.string(), port: z.number() });
const keptSchema = z.strictObject({
  v: z.literal(1),
  hop: hopSchema,
  target: z.strictObject({ secure: z.boolean(), authority: z.string() }),
  account: z.discriminatedUnion('mode', [
    z.strictObject({ mode: z.literal('windows') }),
    z.strictObject({ mode: z.literal('typed'), mark: z.string().min(1), scheme: z.enum(PROXY_SCHEMES), username: z.string(), password: z.string() }),
  ]),
  refused: z.boolean(),
});
type Kept = z.infer<typeof keptSchema>;

const PREFIX = 'network/proxy-';
/** Nom de l'entrée du coffre : l'adresse du proxy, dans les caractères et la longueur admis. `of` compare l'adresse entière. */
const secretKey = (id: string): string => PREFIX + id.replace(/[^a-z0-9._-]/g, '_').slice(-180);
const VERIFY_MS = 40_000;

const byWindows = (s: ProxyScheme): boolean => s === 'negotiate' || s === 'ntlm';

/** Forme la plus sûre qu'un identifiant saisi peut prendre pour ce proxy. */
const strongest = (schemes: readonly ProxyScheme[]): ProxyScheme | null => PROXY_SCHEMES.find((s) => schemes.includes(s) && (!byWindows(s) || hasWindowsLogin())) ?? null;

export function createNetworkHandlers(ctx: ModuleContext): Handlers<keyof NetworkApi & string> {
  const { secrets } = ctx;
  const read = (key: string): Kept | null => {
    const raw = secrets.get(key);
    if (raw === null) return null;
    try {
      return keptSchema.parse(JSON.parse(raw));
    } catch {
      // Forme inconnue : comme si rien n'était choisi, la personne sera sollicitée.
      return null;
    }
  };
  const of = (id: string): Kept | null => {
    const kept = read(secretKey(id));
    return kept && proxyKey(kept.hop) === id ? kept : null;
  };
  const write = (kept: Kept): void => secrets.set(secretKey(proxyKey(kept.hop)), JSON.stringify(kept));
  const changed = () => ctx.app.announce([{ entityKind: 'network', entityId: 'proxy', projectId: null, action: 'updated' }]);

  registerProxyAccounts({
    find: (hop) => of(proxyKey(hop)),
    refused: (hop) => {
      const kept = of(proxyKey(hop));
      if (kept && !kept.refused) write({ ...kept, refused: true });
    },
    asked: changed,
  });

  /** Proxy connu de Project OS : la personne n'en désigne jamais un autre. */
  const known = (id: string): { hop: ProxyHop; target: ProxyTarget; schemes: ProxyScheme[] } => {
    const asking = askingProxies().find((p) => proxyKey(p.hop) === id);
    if (asking) return asking;
    const kept = of(id);
    if (!kept) throw new PosError('NOT_FOUND', 'Ce proxy n’a rien demandé depuis le lancement de Project OS. Refaites le geste qui a échoué, puis revenez ici.');
    return { hop: kept.hop, target: kept.target, schemes: kept.account.mode === 'typed' ? [kept.account.scheme] : [] };
  };

  /** Un seul essai, auprès du proxy et pour l'adresse déjà demandée. */
  const verify = async (hop: ProxyHop, target: ProxyTarget, account: ProxyAccount): Promise<void> => {
    try {
      (await attempt(hop, target, AbortSignal.timeout(VERIFY_MS), account)).socket.destroy();
    } catch (e) {
      if (!(e instanceof ProxyFailure)) throw e;
      // Adresse refusée ou serveur introuvable : le proxy, lui, a accepté l'identification.
      if (e.code.startsWith('POS_PROXY_REFUSED_')) return;
      const why = e.code === 'POS_PROXY_LOGIN' ? 'le proxy a refusé cette identification' : proxyCause(e.code);
      throw new PosError('CONFLICT', `Rien n’a été enregistré : ${why}.`);
    }
  };
  let checking = false;
  const keep = async (id: string, choose: (schemes: ProxyScheme[], hop: ProxyHop) => ProxyAccount): Promise<null> => {
    // Deux essais à la fois d'un mauvais mot de passe compteraient double pour le compte.
    if (checking) throw new PosError('CONFLICT', 'Une vérification est déjà en cours : attendez sa réponse.');
    checking = true;
    try {
      const { hop, target, schemes } = known(id);
      if (!secrets.available()) throw new PosError('UNSUPPORTED', 'Aucun coffre à mots de passe n’est prêt sur ce poste : créez-en un, puis recommencez.', { vaultMissing: true });
      // Coffre fermé : dit avant l'essai, pas après.
      of(id);
      const account = choose(schemes, hop);
      await verify(hop, target, account);
      write({ v: 1, hop, target, account, refused: false });
      forgetProxyState(id);
      noteAccepted(id);
      changed();
      return null;
    } finally {
      checking = false;
    }
  };

  return {
    'network.proxies': () => {
      const entries = new Map<string, ProxyEntry>();
      const entry = (hop: ProxyHop, schemes: readonly ProxyScheme[], waiting: boolean, kept: Kept | null): ProxyEntry => {
        const best = strongest(schemes);
        return {
          id: proxyKey(hop),
          name: `${hop.host.includes(':') ? `[${hop.host}]` : hop.host}:${hop.port}`,
          state: kept?.refused || (kept && waiting) ? 'refused' : waiting ? 'waiting' : 'ready',
          choice: kept?.account.mode ?? null,
          username: kept?.account.mode === 'typed' ? kept.account.username : null,
          windows: hasWindowsLogin() && schemes.some(byWindows),
          typed: best !== null,
          inClear: best === 'basic' && !hop.secure,
        };
      };
      let locked = false;
      const safely = <T>(fn: () => T, otherwise: T): T => {
        try {
          return fn();
        } catch (e) {
          if (!isVaultLockedError(e)) throw e;
          locked = true;
          return otherwise;
        }
      };
      for (const p of askingProxies()) entries.set(proxyKey(p.hop), entry(p.hop, p.schemes, p.waiting, safely(() => of(proxyKey(p.hop)), null)));
      for (const key of safely(() => (secrets.available() ? secrets.keys('proxy-') : []), [])) {
        const kept = safely(() => read(key), null);
        if (kept && !entries.has(proxyKey(kept.hop))) entries.set(proxyKey(kept.hop), entry(kept.hop, kept.account.mode === 'typed' ? [kept.account.scheme] : [], false, kept));
      }
      return { proxies: [...entries.values()].filter((e) => e.state !== 'ready' || e.choice !== null), locked };
    },
    'network.proxyWindows': ({ id }) =>
      keep(id, (schemes) => {
        if (!hasWindowsLogin() || !schemes.some(byWindows)) throw new PosError('UNSUPPORTED', 'Ce proxy n’accepte pas le compte Windows : donnez un identifiant et un mot de passe.');
        return { mode: 'windows' };
      }),
    'network.proxyPassword': ({ id, username, password, inClear }) =>
      keep(id, (schemes, hop) => {
        const scheme = strongest(schemes);
        if (scheme === null) throw new PosError('UNSUPPORTED', 'Ce proxy demande une identification d’un genre que Project OS ne sait pas donner.');
        if (scheme === 'basic' && !hop.secure && !inClear) throw new PosError('VALIDATION', 'Ce proxy reçoit le mot de passe lisible sur le réseau : cochez votre accord, ou renoncez.');
        const kept = of(id)?.account;
        // Même saisie que celle déjà gardée : même repère, ce qui a été appris d'elle reste vrai.
        const same = kept?.mode === 'typed' && kept.scheme === scheme && kept.username === username && kept.password === password;
        return { mode: 'typed', mark: same ? kept.mark : randomUUID(), scheme, username, password };
      }),
    'network.proxyRetry': ({ id }) => {
      const kept = of(id);
      if (!kept) throw new PosError('NOT_FOUND', 'Aucun choix n’est gardé pour ce proxy.');
      return keep(id, () => kept.account);
    },
    'network.proxyForget': ({ id }) => {
      secrets.delete(secretKey(id));
      forgetProxyState(id);
      changed();
      return null;
    },
  };
}

export const networkModule: BackendModule = { id: 'network', migrations: [], createHandlers: createNetworkHandlers };
