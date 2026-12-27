/**
 * Identification auprès du proxy (D-749, D-750). Un proxy qui en demande une reçoit, dans cet ordre :
 *
 * 1. ce que la personne a choisi pour **ce** proxy (même nom, même port, même genre de liaison) : son compte Windows, ou un identifiant saisi,
 *    donné sous la seule forme acceptée à la saisie. Un proxy qui demande ensuite une forme moins sûre n'obtient rien ;
 * 2. sans choix, un ticket Kerberos de la session Windows, valable pour ce seul proxy et inutilisable ailleurs. Une réponse NTLM porte une empreinte
 *    du mot de passe : elle ne part jamais sans l'accord de la personne, car un réseau inconnu peut désigner lui-même un proxy.
 *
 * Un mot de passe refusé n'est jamais renvoyé de lui-même : quelques refus suffisent à bloquer un compte d'organisation. Tant qu'un identifiant
 * n'a pas servi récemment, une seule demande l'essaie, les autres attendent son issue.
 */
import type { Socket } from 'node:net';
import { errorFieldsOf, logTech } from '../app/tech-log';
import { basicProof, digestProof, parseChallenges, type Challenge, type ProxyScheme } from './proxy-challenge';
import { ProxyFailure } from './proxy-failure';
import { aborted, askProxy, dial, type ProxyHop, type ProxyReply } from './proxy-wire';
import { carriesNtlm, type OpenWindowsLogin, type WindowsLogin } from './windows-login';

export type ProxyAccount = { mode: 'windows' } | { mode: 'typed'; scheme: ProxyScheme; username: string; password: string };

/** Serveur demandé au proxy : `CONNECT` s'il est chiffré, sinon la demande est adressée au proxy. */
export interface ProxyTarget {
  secure: boolean;
  /** « hote:port », adresse IPv6 entre crochets. */
  authority: string;
}

/** Choix de la personne, gardés par le module `network`. */
export interface ProxyAccounts {
  /** `null` : rien de choisi ; `refused` : à ne plus envoyer. Lève si le coffre est fermé. */
  find(proxy: ProxyHop): { account: ProxyAccount; refused: boolean } | null;
  refused(proxy: ProxyHop): void;
  /** Un proxy attend une réponse de la personne. */
  asked(): void;
}

/** Proxy qui a demandé une identification depuis le lancement. */
export interface AskingProxy {
  hop: ProxyHop;
  schemes: ProxyScheme[];
  target: ProxyTarget;
  /** Rien n'a encore permis de passer. */
  waiting: boolean;
}

const PROVEN_MS = 5 * 60_000;
/** Kerberos sans réponse (ordinateur hors du réseau) : pas redemandé à chaque liaison. */
const QUIET_MS = 5 * 60_000;
const MAX_TURNS = 8;
const MAX_KNOWN = 50;

const now = (): number => performance.now();

let accounts: ProxyAccounts | null = null;
let windows: OpenWindowsLogin | null = null;
const asking = new Map<string, AskingProxy>();
const proven = new Map<string, number>();
const quiet = new Map<string, number>();
/** Identifiants refusés depuis le lancement : retenus même si le coffre n'a pas pu le noter. */
const dead = new Set<string>();
const trials = new Map<string, Promise<unknown>>();

export const proxyKey = (h: ProxyHop): string => `${h.secure ? 'https' : 'http'}://${h.host.toLowerCase()}:${h.port}`;

export function registerProxyAccounts(port: ProxyAccounts | null): void {
  accounts = port;
}
/** `null` : hors de Windows, ou module natif absent. */
export function registerWindowsLogin(open: OpenWindowsLogin | null): void {
  windows = open;
}
export const hasWindowsLogin = (): boolean => windows !== null;
export const askingProxies = (): AskingProxy[] => [...asking.values()];

/** Choix changé pour ce proxy : tout ce qui avait été appris est oublié. */
export function forgetProxyState(key: string): void {
  proven.delete(key);
  quiet.delete(key);
  dead.delete(key);
}
/** Identification vérifiée à l'instant : ce proxy n'attend plus rien. */
export function noteAccepted(key: string): void {
  proven.set(key, now());
  const known = asking.get(key);
  if (known) known.waiting = false;
}
/** Essais seulement. */
export function resetProxyLogins(): void {
  for (const m of [asking, proven, quiet, dead, trials]) m.clear();
}

/** Réponse à une demande du proxy, pour une liaison. */
interface Proof {
  /** Première valeur de `Proxy-Authorization` ; `null` : impossible ici, rien n'est parti. */
  begin(offer: readonly Challenge[]): Promise<string | null>;
  /** Suite, sur la même liaison ; `null` : rien de plus à donner. */
  next(offer: readonly Challenge[], sameLink: boolean): Promise<string | null>;
  /** Le proxy a jugé la réponse complète, et l'a refusée. */
  rejected(): boolean;
  /** Pour une seconde demande sur la liaison acceptée ; `null` : la liaison elle-même est identifiée. */
  again(ask: { method: string; uri: string }): string | null;
  /** La liaison elle-même est identifiée : elle ne peut pas être remplacée. */
  linked: boolean;
  close(): void;
}

function passwordProof(who: { username: string; password: string }, scheme: 'basic' | 'digest', ask: { method: string; uri: string }): Proof {
  let seen: Challenge | undefined;
  let renewed = false;
  let refused = false;
  const answer = (c: Challenge | undefined, to = ask, count = 1) => (scheme === 'basic' ? basicProof(who.username, who.password) : c ? digestProof(c, who, to, count) : null);
  const of = (offer: readonly Challenge[]) => offer.find((c) => c.scheme === scheme && (scheme === 'basic' || answer(c) !== null));
  return {
    begin: async (offer) => {
      seen = of(offer);
      return seen ? answer(seen) : null;
    },
    next: async (offer) => {
      const c = of(offer);
      // Digest : le proxy a seulement changé de numéro, le mot de passe n'est pas en cause.
      refused = scheme === 'basic' || renewed || c?.params.stale?.toLowerCase() !== 'true';
      if (refused) return null;
      renewed = true;
      seen = c;
      return answer(c);
    },
    rejected: () => refused,
    again: (to) => answer(seen, to, 2),
    linked: false,
    close: () => undefined,
  };
}

/** `ntlm` : la personne a accepté qu'une réponse NTLM parte. */
function windowsProof(hop: ProxyHop, scheme: 'negotiate' | 'ntlm', who: { username: string; password: string } | null, ntlm: boolean): Proof {
  let login: WindowsLogin | null = null;
  let refused = false;
  const word = scheme === 'ntlm' ? 'NTLM' : 'Negotiate';
  const step = async (challenge: Buffer | null) => {
    try {
      login ??= windows!(word, hop.host, who);
      const token = await login.step(challenge);
      return !ntlm && carriesNtlm(token) ? null : `${word} ${token.toString('base64')}`;
    } catch (e) {
      logTech({ code: 'PROXY_LOGIN_FAILED', process: 'backend', reason: word.toLowerCase(), ...errorFieldsOf(e) });
      return null;
    }
  };
  return {
    begin: async (offer) => (windows && offer.some((c) => c.scheme === scheme) ? step(null) : null),
    next: async (offer, sameLink) => {
      const token = offer.find((c) => c.scheme === scheme)?.token;
      refused = !token;
      return token && sameLink ? step(Buffer.from(token, 'base64')) : null;
    },
    rejected: () => refused,
    again: () => null,
    linked: true,
    close: () => login?.close(),
  };
}

function proofsFor(hop: ProxyHop, account: ProxyAccount | null, ask: { method: string; uri: string }): (() => Proof)[] {
  if (account?.mode === 'typed') {
    const { scheme } = account;
    return [() => (scheme === 'basic' || scheme === 'digest' ? passwordProof(account, scheme, ask) : windowsProof(hop, scheme, account, true))];
  }
  if (account) return [() => windowsProof(hop, 'negotiate', null, true), () => windowsProof(hop, 'ntlm', null, true)];
  return [() => windowsProof(hop, 'negotiate', null, false)];
}

export interface Passage {
  socket: Socket;
  /** `Proxy-Authorization` d'une demande adressée au proxy sur cette liaison. */
  header(ask: { method: string; uri: string }): string | null;
}

function noteAsking(hop: ProxyHop, offer: readonly Challenge[], target: ProxyTarget): void {
  const key = proxyKey(hop);
  const before = asking.get(key);
  if (!before && asking.size >= MAX_KNOWN) asking.delete(asking.keys().next().value!);
  asking.set(key, { hop, schemes: [...new Set(offer.map((c) => c.scheme))], target, waiting: before?.waiting ?? false });
}

/** Demande refusée par un `407` reçu hors d'ici (serveur non chiffré) : retenue, pour s'identifier d'abord la fois suivante. */
export const noteChallenge = (hop: ProxyHop, values: readonly string[], target: ProxyTarget): void => noteAsking(hop, parseChallenges(values), target);

/** Ce proxy demande une identification : une demande vers un serveur non chiffré commence par elle. */
export const mustLogIn = (hop: ProxyHop): boolean => asking.has(proxyKey(hop));

function setWaiting(hop: ProxyHop, waiting: boolean): void {
  const known = asking.get(proxyKey(hop));
  if (!known || known.waiting === waiting) return;
  known.waiting = waiting;
  accounts?.asked();
}

const chosen = (hop: ProxyHop): { account: ProxyAccount; refused: boolean } | null => {
  try {
    const kept = accounts?.find(hop) ?? null;
    return kept && dead.has(proxyKey(hop)) ? { ...kept, refused: true } : kept;
  } catch {
    throw new ProxyFailure('POS_PROXY_VAULT');
  }
};

/** Attend `work` d'une autre demande, sans dépasser l'arrêt de celle-ci. */
function waitFor(work: Promise<unknown>, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(aborted());
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
    void work.finally(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }).catch(() => undefined);
  });
}

/** Identifiant saisi pour ce proxy, encore bon à envoyer. Coffre fermé : dit seulement si le proxy le demande. */
const hasTyped = (hop: ProxyHop): boolean => {
  try {
    const kept = chosen(hop);
    return kept?.account.mode === 'typed' && !kept.refused;
  } catch {
    return false;
  }
};

/** Passage par `hop` vers `target`, identification comprise. */
export async function passThrough(hop: ProxyHop, target: ProxyTarget, signal?: AbortSignal | null): Promise<Passage> {
  const key = proxyKey(hop);
  while (now() - (proven.get(key) ?? -Infinity) >= PROVEN_MS && hasTyped(hop)) {
    const other = trials.get(key);
    if (!other) {
      const mine = attempt(hop, target, signal);
      trials.set(key, mine);
      try {
        return await mine;
      } finally {
        trials.delete(key);
      }
    }
    await waitFor(other, signal);
    // Même proxy éteint : la même attente n'est pas refaite l'une après l'autre.
    const failure = await other.then(() => null, (e: unknown) => e);
    if (failure instanceof ProxyFailure && failure.code === 'POS_PROXY_UNREACHABLE') throw failure;
  }
  return attempt(hop, target, signal);
}

/** Demande d'un passage telle que le proxy la lit ; `HEAD` : demande sans effet, pour s'identifier avant la vraie. */
const linesOf = (target: ProxyTarget, proof: string | null): string => {
  const { method, uri } = askOf(target);
  return `${method} ${uri} HTTP/1.1\r\nHost: ${target.authority}\r\n${proof === null ? '' : `Proxy-Connection: Keep-Alive\r\nProxy-Authorization: ${proof}\r\n`}\r\n`;
};
const askOf = (target: ProxyTarget) => (target.secure ? ({ method: 'CONNECT', uri: target.authority } as const) : ({ method: 'HEAD', uri: `http://${target.authority}/` } as const));

/**
 * `forced` : identifiant à vérifier avant de le garder ; lui seul est essayé. Sans `forced`, le choix gardé est lu quand le proxy le demande.
 */
export async function attempt(hop: ProxyHop, target: ProxyTarget, signal?: AbortSignal | null, forced?: ProxyAccount): Promise<Passage> {
  const key = proxyKey(hop);
  const ask = askOf(target);
  let socket: Socket | null = null;
  let proof: Proof | null = null;
  let queue: (() => Proof)[] | null = null;
  let account: ProxyAccount | null = null;
  let value: string | null = null;
  let sent = false;
  let rejected = false;
  let passed = false;
  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      socket ??= await dial(hop, signal);
      const reply: ProxyReply = await askProxy(socket, ask.method, linesOf(target, value), signal);
      if (reply.status !== 407) {
        // Refus de l'adresse ou serveur introuvable : l'identification, elle, est passée.
        if (proof) {
          proven.set(key, now());
          setWaiting(hop, false);
        }
        if (target.secure && (reply.status < 200 || reply.status > 299)) throw new ProxyFailure(`POS_PROXY_REFUSED_${reply.status}`);
        if (!reply.keep && !target.secure) {
          if (proof?.linked) throw new ProxyFailure('POS_PROXY_AUTH_KIND');
          socket.destroy();
          socket = await dial(hop, signal);
        }
        passed = true;
        const used = proof;
        return { socket, header: (a) => used?.again(a) ?? null };
      }
      const offer = parseChallenges(reply.challenges);
      if (!queue) {
        noteAsking(hop, offer, target);
        if (!offer.length) throw new ProxyFailure('POS_PROXY_AUTH_KIND');
        const choice = forced ? { account: forced, refused: false } : chosen(hop);
        if (choice?.refused) throw waitingFor(hop, 'POS_PROXY_LOGIN');
        account = choice?.account ?? null;
        // Compte de la session refusé, ou Kerberos sans réponse, il y a peu : pas redemandé à chaque liaison.
        const silent = !forced && account?.mode !== 'typed' && now() < (quiet.get(key) ?? -Infinity);
        if (silent) throw waitingFor(hop, account ? 'POS_PROXY_LOGIN' : 'POS_PROXY_AUTH');
        queue = proofsFor(hop, account, ask);
      }
      if (!reply.keep) {
        socket.destroy();
        socket = null;
      }
      value = proof ? await within(proof.next(offer, socket !== null), signal) : null;
      while (value === null) {
        rejected ||= proof?.rejected() ?? false;
        proof?.close();
        proof = null;
        const make = queue.shift();
        if (!make) throw givenUp(hop, account, rejected, forced !== undefined);
        // Une identification commencée ne se mélange pas à une autre sur la même liaison.
        if (sent) {
          socket?.destroy();
          socket = null;
        }
        proof = make();
        value = await within(proof.begin(offer), signal);
      }
      sent = true;
    }
    throw new ProxyFailure('POS_PROXY_AUTH_KIND');
  } finally {
    proof?.close();
    if (!passed) socket?.destroy();
  }
}

/** Réponse de Windows, sans dépasser l'arrêt de l'appelant. */
async function within<T>(work: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  await waitFor(work, signal);
  return work;
}

function waitingFor(hop: ProxyHop, code: 'POS_PROXY_AUTH' | 'POS_PROXY_LOGIN'): ProxyFailure {
  setWaiting(hop, true);
  return new ProxyFailure(code);
}

function givenUp(hop: ProxyHop, account: ProxyAccount | null, rejected: boolean, trial: boolean): ProxyFailure {
  const key = proxyKey(hop);
  proven.delete(key);
  if (trial) return new ProxyFailure(rejected ? 'POS_PROXY_LOGIN' : 'POS_PROXY_AUTH_KIND');
  if (account?.mode !== 'typed') quiet.set(key, now() + QUIET_MS);
  else if (rejected) {
    dead.add(key);
    try {
      accounts?.refused(hop);
    } catch (e) {
      logTech({ code: 'PROXY_LOGIN_FAILED', process: 'backend', reason: 'refusal-not-kept', ...errorFieldsOf(e) });
    }
  }
  return waitingFor(hop, account && rejected ? 'POS_PROXY_LOGIN' : 'POS_PROXY_AUTH');
}
