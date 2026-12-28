/**
 * Identification auprès du proxy (D-749, D-750). Rien ne part sans un choix de la personne pour **ce** proxy (même nom, même port, même genre de
 * liaison), car un réseau inconnu peut désigner lui-même un proxy : son compte Windows, ou un identifiant saisi, donné sous la seule forme
 * acceptée à la saisie. Un proxy qui demande ensuite une forme moins sûre n'obtient rien.
 *
 * Un mot de passe refusé n'est jamais renvoyé de lui-même : quelques refus suffisent à bloquer un compte d'organisation. Tant que le choix n'a pas
 * servi récemment, une seule demande l'essaie, les autres attendent son issue. Ce qu'un essai apprend ne vaut que pour le compte essayé.
 */
import type { Socket } from 'node:net';
import { errorFieldsOf, logTech } from '../app/tech-log';
import { basicProof, digestProof, parseChallenges, type Challenge, type ProxyScheme } from './proxy-challenge';
import { ProxyFailure, type ProxyCode } from './proxy-failure';
import { aborted, askProxy, dial, type ProxyHop, type ProxyReply } from './proxy-wire';
import { carriesNtlm, WindowsLoginError, type OpenWindowsLogin, type WindowsLogin } from './windows-login';

/** `mark` : repère tiré au hasard quand l'identifiant est saisi ; il ne dit rien du mot de passe. */
export type ProxyAccount = { mode: 'windows' } | { mode: 'typed'; mark: string; scheme: ProxyScheme; username: string; password: string };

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
  /** Refus de ce compte par ce proxy. */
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
/** Windows sans réponse (ordinateur hors du réseau de l'organisation) : pas redemandé à chaque liaison. */
const QUIET_MS = 5 * 60_000;
/** Envoi resté sans réponse, deux fois pour la même adresse : pause, doublée à chaque nouvelle fois. */
const CUT_QUIET_MS = 10 * 60_000;
/** Autant d'adresses sans réponse, sans aucune réussite : le compte lui-même est mis en pause. */
const CUT_TARGETS = 3;
const MAX_TURNS = 8;
const MAX_KNOWN = 50;

const now = (): number => performance.now();

let accounts: ProxyAccounts | null = null;
let windows: OpenWindowsLogin | null = null;
const asking = new Map<string, AskingProxy>();
const proven = new Map<string, number>();
/** Compte à ne pas renvoyer pour l'instant, au proxy entier ou pour une adresse, et ce qui est dit pendant ce temps. */
const quiet = new Map<string, { print: string; until: number; code: ProxyCode }>();
/** Compte refusé depuis le lancement : retenu même si le coffre n'a pas pu le noter. */
const dead = new Map<string, string>();
/** Envois sans réponse depuis la dernière réussite, par adresse demandée. */
const cuts = new Map<string, { print: string; targets: Map<string, number> }>();
const trials = new Map<string, Promise<unknown>>();

export const proxyKey = (h: ProxyHop): string => `${h.secure ? 'https' : 'http'}://${h.host.toLowerCase()}:${h.port}`;

/** Repère d'un compte, pour ne pas confondre l'ancien et le nouveau. */
const printOf = (a: ProxyAccount): string => (a.mode === 'windows' ? 'windows' : a.mark);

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
  for (const k of quiet.keys()) if (k === key || k.startsWith(`${key} `)) quiet.delete(k);
  dead.delete(key);
  cuts.delete(key);
}
/** Identification vérifiée à l'instant : ce proxy n'attend plus rien. */
export function noteAccepted(key: string): void {
  proven.set(key, now());
  const known = asking.get(key);
  if (known) known.waiting = false;
}
/** Essais seulement. */
export function resetProxyLogins(): void {
  for (const m of [asking, proven, quiet, dead, cuts, trials]) m.clear();
}

/** Réponse à une demande du proxy, pour une liaison. */
interface Proof {
  /** Première valeur de `Proxy-Authorization` ; `null` : impossible ici, rien n'est parti. */
  begin(offer: readonly Challenge[]): Promise<string | null>;
  /** Suite, sur la même liaison ; `null` : rien de plus à donner. */
  next(offer: readonly Challenge[], sameLink: boolean): Promise<string | null>;
  /** Le proxy ou Windows a jugé le compte, et l'a refusé. */
  rejected(): boolean;
  /** Mot de passe jugé faux : aucune autre forme n'est essayée. */
  final(): boolean;
  /** Windows n'a pas pu répondre, sans juger le compte. */
  broken(): boolean;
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
    final: () => refused,
    broken: () => false,
    again: (to) => answer(seen, to, 2),
    linked: false,
    close: () => undefined,
  };
}

/** Windows n'a trouvé ni serveur de l'organisation ni ce proxy : le mot de passe n'est pas en cause. Tout autre échec d'un compte saisi vaut refus. */
const NOT_JUDGED = new Set([0x80090303, 0x80090304, 0x80090311, 0x80090322, 0x80090342]);

function windowsProof(hop: ProxyHop, scheme: 'negotiate' | 'ntlm', who: { username: string; password: string } | null): Proof {
  let login: WindowsLogin | null = null;
  let refused = false;
  let broken = false;
  let ntlm = false;
  const word = scheme === 'ntlm' ? 'NTLM' : 'Negotiate';
  const step = async (challenge: Buffer | null) => {
    try {
      login ??= windows!(word, hop.host, who);
      const token = await login.step(challenge);
      ntlm ||= carriesNtlm(token);
      return `${word} ${token.toString('base64')}`;
    } catch (e) {
      logTech({ code: 'PROXY_LOGIN_FAILED', process: 'backend', reason: word.toLowerCase(), ...errorFieldsOf(e) });
      if (who && e instanceof WindowsLoginError && !NOT_JUDGED.has(e.status >>> 0)) refused = true;
      else broken = true;
      return null;
    }
  };
  return {
    begin: async (offer) => (windows && offer.some((c) => c.scheme === scheme) ? step(null) : null),
    next: async (offer, sameLink) => {
      const token = offer.find((c) => c.scheme === scheme)?.token;
      if (!token) refused = true;
      return token && sameLink ? step(Buffer.from(token, 'base64')) : null;
    },
    rejected: () => refused,
    // Ticket Kerberos refusé : NTLM peut encore servir. Mot de passe jugé : non.
    final: () => refused && (ntlm || who !== null),
    broken: () => broken,
    again: () => null,
    linked: true,
    close: () => login?.close(),
  };
}

function proofsFor(hop: ProxyHop, account: ProxyAccount, ask: { method: string; uri: string }): (() => Proof)[] {
  if (account.mode === 'windows') return [() => windowsProof(hop, 'negotiate', null), () => windowsProof(hop, 'ntlm', null)];
  const { scheme } = account;
  return [() => (scheme === 'basic' || scheme === 'digest' ? passwordProof(account, scheme, ask) : windowsProof(hop, scheme, account))];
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
    return kept && dead.get(proxyKey(hop)) === printOf(kept.account) ? { ...kept, refused: true } : kept;
  } catch {
    throw new ProxyFailure('POS_PROXY_VAULT');
  }
};

/** Attend `work` d'une autre demande, sans dépasser l'arrêt de celle-ci. */
function waitFor(work: Promise<unknown>, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(aborted());
    const over = () => {
      signal?.removeEventListener('abort', stop);
      resolve();
    };
    work.then(over, over);
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
  });
}

const isProven = (key: string): boolean => now() - (proven.get(key) ?? -Infinity) < PROVEN_MS;

/** Pause en cours pour ce compte. */
const paused = (key: string, account: ProxyAccount, target: ProxyTarget) =>
  [key, `${key} ${target.authority}`].map((k) => quiet.get(k)).find((q) => q && now() < q.until && q.print === printOf(account)) ?? null;

/** Le compte choisi pour ce proxy partirait à la demande suivante. Coffre fermé : dit seulement si le proxy le demande. */
const wouldSend = (hop: ProxyHop, target: ProxyTarget): boolean => {
  try {
    const kept = chosen(hop);
    return kept !== null && !kept.refused && !paused(proxyKey(hop), kept.account, target);
  } catch {
    return false;
  }
};

/** Passage par `hop` vers `target`, identification comprise. */
export async function passThrough(hop: ProxyHop, target: ProxyTarget, signal?: AbortSignal | null): Promise<Passage> {
  const key = proxyKey(hop);
  while (!isProven(key) && wouldSend(hop, target)) {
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

/**
 * Serveur non chiffré : un `407` peut venir du serveur lui-même, transmis par un proxy qui ne demande rien. Un `CONNECT`, auquel seul le proxy
 * peut répondre, le confirme avant que quoi que ce soit soit demandé à la personne ou envoyé.
 */
async function confirmed(hop: ProxyHop, target: ProxyTarget, signal?: AbortSignal | null): Promise<Challenge[]> {
  const authority = `${target.authority.replace(/:\d+$/, '')}:443`;
  const socket = await dial(hop, signal);
  try {
    const reply = await askProxy(socket, 'CONNECT', linesOf({ secure: true, authority }, null), signal);
    if (reply.status !== 407) throw new ProxyFailure('POS_PROXY_UNCONFIRMED');
    return parseChallenges(reply.challenges);
  } finally {
    socket.destroy();
  }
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
  let broken = false;
  let passed = false;
  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      socket ??= await dial(hop, signal);
      const reply: ProxyReply = await askProxy(socket, ask.method, linesOf(target, value), signal).catch((e: unknown) => {
        if (value !== null && account && e instanceof ProxyFailure && (e.code === 'POS_PROXY_UNREACHABLE' || e.code === 'POS_PROXY_SLOW')) noteCut(key, account, target);
        throw e;
      });
      if (reply.status !== 407) {
        // Refus de l'adresse ou serveur introuvable : l'identification, elle, est passée.
        if (proof) {
          proven.set(key, now());
          cuts.delete(key);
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
        if (target.secure) noteAsking(hop, offer, target);
        else if (!asking.has(key)) noteAsking(hop, await confirmed(hop, target, signal), target);
        if (!offer.length) throw new ProxyFailure('POS_PROXY_AUTH_KIND');
        const choice = forced ? { account: forced, refused: false } : chosen(hop);
        if (!choice) throw waitingFor(hop, 'POS_PROXY_AUTH');
        if (choice.refused) throw waitingFor(hop, 'POS_PROXY_LOGIN');
        account = choice.account;
        const pause = forced ? null : paused(key, account, target);
        if (pause) throw new ProxyFailure(pause.code);
        queue = proofsFor(hop, account, ask);
      }
      if (!reply.keep) {
        socket.destroy();
        socket = null;
      }
      value = proof ? await within(proof.next(offer, socket !== null), signal) : null;
      while (value === null) {
        rejected ||= proof?.rejected() ?? false;
        broken ||= proof?.broken() ?? false;
        if (proof?.final()) queue = [];
        proof?.close();
        proof = null;
        const make = queue.shift();
        if (!make) throw givenUp(hop, account!, rejected ? 'rejected' : broken ? 'broken' : 'unfit', forced !== undefined);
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

function waitingFor(hop: ProxyHop, code: ProxyCode): ProxyFailure {
  setWaiting(hop, true);
  return new ProxyFailure(code);
}

/**
 * Compte parti, sans réponse : un proxy peut couper parce que le mot de passe est faux, ou parce que le serveur demandé ne répond pas. Un compte
 * accepté récemment n'est pas en cause ; sinon la pause porte sur l'adresse, puis sur le proxy entier si plusieurs adresses échouent.
 */
function noteCut(key: string, account: ProxyAccount, target: ProxyTarget): void {
  if (isProven(key)) return;
  const print = printOf(account);
  const before = cuts.get(key);
  const targets = before?.print === print ? before.targets : new Map<string, number>();
  const count = (targets.get(target.authority) ?? 0) + 1;
  targets.set(target.authority, count);
  cuts.set(key, { print, targets });
  const pause = { print, until: now() + CUT_QUIET_MS * 2 ** Math.min(Math.max(count - 2, 0), 5), code: 'POS_PROXY_UNREACHABLE' as const };
  if (count > 1) quiet.set(`${key} ${target.authority}`, pause);
  if (targets.size >= CUT_TARGETS) quiet.set(key, pause);
}

/** `unfit` : le proxy ne demande rien que ce compte sache donner ; rien n'est parti. */
function givenUp(hop: ProxyHop, account: ProxyAccount, why: 'rejected' | 'broken' | 'unfit', trial: boolean): ProxyFailure {
  const key = proxyKey(hop);
  const code = why === 'rejected' ? 'POS_PROXY_LOGIN' : why === 'broken' ? 'POS_PROXY_WINDOWS' : trial ? 'POS_PROXY_AUTH_KIND' : 'POS_PROXY_AUTH';
  if (trial) return new ProxyFailure(code);
  const print = printOf(account);
  let kept: ReturnType<typeof chosen> = null;
  try {
    kept = chosen(hop);
  } catch {
    // Coffre fermé pendant l'essai : le refus est retenu quand même, pour ce compte seulement.
    if (why === 'rejected') dead.set(key, print);
  }
  // Choix changé pendant l'essai : l'ancien compte ne condamne pas le nouveau.
  if (!kept || printOf(kept.account) !== print) return new ProxyFailure(code);
  proven.delete(key);
  if (why === 'broken') {
    quiet.set(key, { print, until: now() + QUIET_MS, code });
    return new ProxyFailure(code);
  }
  if (why === 'rejected') {
    dead.set(key, print);
    try {
      accounts?.refused(hop);
    } catch (e) {
      logTech({ code: 'PROXY_LOGIN_FAILED', process: 'backend', reason: 'refusal-not-kept', ...errorFieldsOf(e) });
    }
  }
  return waitingFor(hop, code);
}
