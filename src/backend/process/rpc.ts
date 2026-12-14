/**
 * Échange de messages entre le processus principal et le processus séparé de la partie locale (US-017, D-331).
 *
 * Un seul canal ordonné (`parentPort` d'un `utilityProcess` côté enfant, l'objet `UtilityProcess` côté principal) porte
 * trois sortes de messages : demande (réponse attendue), réponse, avis (sans réponse). L'ordre du canal est conservé :
 * un avis émis avant une réponse arrive avant elle, ce sur quoi reposent le miroir de l'état (`mirror.ts`) et
 * l'ordre « données changées puis réponse » vu par l'interface. Les erreurs traversent sous leur forme de contrat
 * (`PosErrorData`) et redeviennent des `PosError` de l'autre côté.
 *
 * Aucun module d'Electron ici : le canal est réduit à `post` et `listen`, remplaçables dans les essais par un
 * `MessageChannel` de Node.
 */
import { ERROR_CODES, PosError, type ErrorCode, type PosErrorData } from '../../core/contracts/errors';

/** Canal réduit à ce qui sert : envoyer un message, recevoir les messages. */
export interface RpcPort {
  post(message: unknown): void;
  listen(handler: (message: unknown) => void): void;
}

type Wire =
  | { k: 'req'; id: number; m: string; p: unknown }
  | { k: 'res'; id: number; ok: true; v: unknown }
  | { k: 'res'; id: number; ok: false; e: PosErrorData & { plain?: boolean } }
  | { k: 'evt'; m: string; p: unknown };

function isWire(x: unknown): x is Wire {
  return !!x && typeof x === 'object' && typeof (x as { k?: unknown }).k === 'string';
}

/** Forme transportable d'une erreur : `PosError` gardée telle quelle, toute autre ramenée à son message. */
export function errorToWire(e: unknown): PosErrorData & { plain?: boolean } {
  if (PosError.is(e)) return e.toData();
  return { code: 'INTERNAL', message: e instanceof Error ? e.message : String(e), plain: true };
}

/** Erreur reconstruite : `PosError` pour une erreur de contrat, `Error` simple pour une erreur ordinaire. */
export function errorFromWire(e: PosErrorData & { plain?: boolean }): Error {
  if (e.plain) return new Error(e.message);
  const code: ErrorCode = (ERROR_CODES as readonly string[]).includes(e.code) ? e.code : 'INTERNAL';
  return new PosError(code, e.message, e.details);
}

/** Canal arrêté (processus terminé) : toute demande en attente ou nouvelle est refusée avec ce motif. */
export class RpcClosedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'RpcClosedError';
  }
}

export class RpcPeer {
  private seq = 0;
  private readonly pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private readonly handlers = new Map<string, (p: unknown) => unknown>();
  private readonly listeners = new Map<string, (p: unknown) => void>();
  private closed: string | null = null;

  constructor(private readonly port: RpcPort) {
    port.listen((msg) => this.receive(msg));
  }

  /** Répond aux demandes `method` ; une seule fonction par nom. */
  handle<P = unknown, R = unknown>(method: string, fn: (params: P) => R | Promise<R>): void {
    this.handlers.set(method, fn as (p: unknown) => unknown);
  }

  /** Reçoit les avis `name` ; une seule fonction par nom. */
  on<P = unknown>(name: string, fn: (payload: P) => void): void {
    this.listeners.set(name, fn as (p: unknown) => void);
  }

  request<R = unknown>(method: string, params?: unknown): Promise<R> {
    if (this.closed !== null) return Promise.reject(new RpcClosedError(this.closed));
    const id = ++this.seq;
    return new Promise<R>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      try {
        this.port.post({ k: 'req', id, m: method, p: params } satisfies Wire);
      } catch (e) {
        this.pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  emit(name: string, payload?: unknown): void {
    if (this.closed !== null) return;
    this.port.post({ k: 'evt', m: name, p: payload } satisfies Wire);
  }

  /** Canal fermé : les demandes en attente sont refusées, les suivantes aussi. */
  close(reason: string): void {
    if (this.closed !== null) return;
    this.closed = reason;
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const w of waiting) w.reject(new RpcClosedError(reason));
  }

  get isClosed(): boolean {
    return this.closed !== null;
  }

  private receive(msg: unknown): void {
    if (!isWire(msg)) return;
    if (msg.k === 'res') {
      const w = this.pending.get(msg.id);
      if (!w) return;
      this.pending.delete(msg.id);
      if (msg.ok) w.resolve(msg.v);
      else w.reject(errorFromWire(msg.e));
      return;
    }
    if (msg.k === 'evt') {
      this.listeners.get(msg.m)?.(msg.p);
      return;
    }
    if (msg.k === 'req') void this.answer(msg.id, msg.m, msg.p);
  }

  private async answer(id: number, method: string, params: unknown): Promise<void> {
    const fn = this.handlers.get(method);
    let reply: Wire;
    try {
      if (!fn) throw new PosError('UNSUPPORTED', `Demande inconnue du processus voisin : ${method}.`);
      reply = { k: 'res', id, ok: true, v: await fn(params) };
    } catch (e) {
      reply = { k: 'res', id, ok: false, e: errorToWire(e) };
    }
    if (this.closed !== null) return;
    try {
      this.port.post(reply);
    } catch (e) {
      // Valeur impossible à transmettre (fonction, objet natif…) : rendue comme une erreur, jamais perdue en silence.
      this.port.post({ k: 'res', id, ok: false, e: errorToWire(e) } satisfies Wire);
    }
  }
}
