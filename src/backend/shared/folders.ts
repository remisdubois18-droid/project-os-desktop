/**
 * Seul chemin vers les dossiers que la personne range hors de l'Espace de travail (D-490) : un programme à part par emplacement, arrêté
 * dès que l'emplacement se tait. La partie locale n'attend jamais un appel au disque de ce serveur : elle attend un message, et cesse quand
 * elle veut.
 *
 * - Le délai se compte en silence : tant qu'un geste avance, il n'est pas coupé.
 * - Emplacement muet : son programme est arrêté, tout ce qui l'attendait a sa réponse, et les demandes suivantes aussi, tout de suite. Un
 *   nouvel essai part au plus toutes les `unreachableForMs`, un seul à la fois ; les autres demandes attendent sa réponse.
 * - Un programme arrêté peut ne finir qu'au retour du serveur : `maxStuckPerLocation` par emplacement, `maxStuck` en tout.
 */
import { PosError } from '../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES } from '../../core/contracts/project-folder';
import { isSilent } from '../util/temp-files';
import { awayFromQueue, currentPlace } from './call-place';
import type { GestureArgs, GestureName, GestureResult } from './gestures';
import { SHARED_FOLDER_RULES } from './rules';
import { launchHere, type Launch, type Runner } from './runner';
import { fromWire, type FromProgram } from './wire';

/**
 * Réponse d'un emplacement : le résultat, ou la raison pour laquelle on a cessé d'attendre. `noAnswer` : l'emplacement est muet ;
 * `notChecked` : rien ne dit qu'il l'est, mais ce geste n'a pas eu sa réponse à temps.
 */
export type Silent = 'noAnswer' | 'notChecked';
export type Answer<T> = { value: T } | { silent: Silent };

/** `location` : le serveur a répondu qu'il n'est plus joignable (coupure franche). */
export const silence = (cause: Silent | 'location'): PosError => new PosError('NOT_FOUND', PROJECT_FOLDER_CAUSES[cause].message, { reason: 'notReachable', cause });
/** Aucune réponse : le dossier se tait, ou le programme s'est arrêté. Un nouvel essai tout de suite attendrait encore. */
export const unanswered = (e: unknown): boolean => PosError.is(e) && ['notReachable', 'programStopped'].includes(String((e.details as { reason?: unknown } | undefined)?.reason));
/** Aucune réponse, ou le code d'un partage coupé : rien ne dit si ce qui était demandé a été fait. */
export const wentSilent = (e: unknown): boolean => isSilent(e) || unanswered(e);

/** Retard d'une minuterie au-delà duquel la partie locale était occupée ailleurs. */
const DEAF_MS = 100;
/** Temps laissé ensuite pour entendre la réponse. */
const HEAR_MS = 1_000;

interface Pending {
  limit: number;
  /** Dernier signe de ce geste (ms). */
  sign: number;
  /** Temps où la partie locale était elle-même occupée : elle n'a pas pu entendre de réponse (ms). */
  deaf: number;
  timer: NodeJS.Timeout | undefined;
  onMoved?: ((bytes: number) => void) | undefined;
  done(answer: Answer<unknown>): void;
  fail(e: Error): void;
}

interface Location {
  runner: Runner | null;
  pending: Map<number, Pending>;
  /** Dernier signe du programme, tous gestes confondus (ms). */
  sign: number;
  /** Programmes arrêtés pas encore finis. */
  stuck: number;
  /** Muet depuis ce moment (ms) ; `null` : il répond, ou n'a pas encore été essayé. */
  muteSince: number | null;
  /** Essai en cours d'un emplacement muet : répond-il de nouveau ? */
  trial: Promise<boolean> | null;
  /** Dernière demande (ms) : un emplacement dont plus rien ne se sert n'est plus essayé avant une opération. */
  asked: number;
  /** Dernier chemin demandé, pour l'essayer de nouveau. */
  path: string;
  idle: NodeJS.Timeout | undefined;
}

export interface GestureOptions {
  /** Silence toléré ; plus court à l'intérieur d'une opération en plusieurs étapes. */
  silenceMs?: number;
  /** Plus personne n'attend ce geste : il cesse au morceau suivant et retire son provisoire. Rendu comme un geste sans réponse. */
  signal?: AbortSignal | undefined;
  /** Octets lus ou copiés, à mesure. */
  onMoved?: ((bytes: number) => void) | undefined;
}

export class SharedFolders {
  private readonly locations = new Map<string, Location>();
  private ids = 0;

  constructor(private launch: Launch = launchHere) {}

  /** Une fois, au démarrage de l'application : les gestes passent par un vrai programme. */
  useProgram(launch: Launch): void {
    this.stopAll();
    this.launch = launch;
  }

  /**
   * Demande un geste à un emplacement (`locationOf` du chemin réel), ou à une clé propre au geste quand il n'est pas encore connu : un
   * lien vers un serveur muet ne compte ainsi jamais pour le disque qui porte le lien. `path` : dossier visé.
   */
  run<N extends GestureName>(location: string, path: string, name: N, args: GestureArgs<N>, options: GestureOptions = {}): Promise<Answer<GestureResult<N>>> {
    const place = currentPlace();
    const wanted = options.silenceMs ?? SHARED_FOLDER_RULES.chunkMs;
    const limit = place?.inBatch ? Math.min(wanted, SHARED_FOLDER_RULES.batchMs) : wanted;
    return awayFromQueue(async () => {
      const at = this.at(location, path);
      // Dans une opération en plusieurs étapes, un emplacement muet n'est pas essayé de nouveau : il l'a été juste avant.
      if (at.muteSince !== null && (place?.inBatch || !(await this.answersAgain(at)))) return { silent: 'noAnswer' as const };
      const answer = await this.send(at, name, args, limit, options.signal, options.onMoved);
      if ('silent' in answer) place?.cancelBatch();
      return answer as Answer<GestureResult<N>>;
    });
  }

  /** Le même, dont un silence est levé comme un refus. */
  async ask<N extends GestureName>(location: string, path: string, name: N, args: GestureArgs<N>, options: GestureOptions = {}): Promise<GestureResult<N>> {
    const answer = await this.run(location, path, name, args, options);
    if ('silent' in answer) throw silence(answer.silent);
    return answer.value;
  }

  /**
   * Lance le programme d'un emplacement s'il ne l'est pas, et attend qu'il réponde, sans toucher à l'emplacement : un premier lancement
   * ralenti (antivirus) n'est alors pas compté comme un silence du disque.
   */
  async warmUp(location: string, path: string): Promise<void> {
    const at = this.at(location, path);
    if (at.runner === null && at.muteSince === null) await this.send(at, 'ready', {}, SHARED_FOLDER_RULES.probeMs);
  }

  /**
   * Avant d'ouvrir une opération en plusieurs étapes : les emplacements déjà utilisés sont essayés, hors de la file. Un emplacement qui
   * vient de se taire est alors connu, et les gestes de l'opération y sont refusés sans attendre. Un emplacement muet ne retient pas ceux
   * qui ne s'en servent pas : au-delà de `beforeBatchMs`, l'opération s'ouvre.
   */
  async checkBeforeBatch(): Promise<void> {
    const checks: Promise<unknown>[] = [];
    for (const at of this.locations.values()) {
      if (Date.now() - at.asked > SHARED_FOLDER_RULES.idleMs) continue;
      if (at.muteSince !== null) checks.push(this.answersAgain(at));
      else if (at.runner !== null && Date.now() - at.sign > SHARED_FOLDER_RULES.reachableForMs) checks.push(this.send(at, 'touch', { path: at.path }, SHARED_FOLDER_RULES.probeMs));
    }
    if (checks.length === 0) return;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.allSettled(checks), new Promise((done) => (timer = setTimeout(done, SHARED_FOLDER_RULES.beforeBatchMs)))]);
    clearTimeout(timer);
  }

  /** Aucun programme arrêté n'y retient encore un dernier ordre : ce que l'on y voit ne changera plus de notre fait. */
  settled(location: string): boolean {
    return (this.locations.get(location)?.stuck ?? 0) === 0;
  }

  /** Application fermée, ou essai suivant : tous les programmes sont arrêtés, sans attendre leur fin. */
  stopAll(): void {
    for (const at of this.locations.values()) this.stop(at, 'notChecked');
    this.locations.clear();
  }

  private at(location: string, path: string): Location {
    let at = this.locations.get(location);
    if (at === undefined) this.locations.set(location, (at = { runner: null, pending: new Map(), sign: 0, stuck: 0, muteSince: null, trial: null, asked: 0, path, idle: undefined }));
    at.path = path;
    at.asked = Date.now();
    return at;
  }

  /** Un emplacement muet est essayé de nouveau, au plus toutes les `unreachableForMs`, une seule fois pour tous ceux qui attendent. */
  private answersAgain(at: Location): Promise<boolean> {
    if (at.trial !== null) return at.trial;
    if (at.muteSince === null) return Promise.resolve(true);
    if (Date.now() - at.muteSince < SHARED_FOLDER_RULES.unreachableForMs) return Promise.resolve(false);
    at.trial = this.send(at, 'touch', { path: at.path }, SHARED_FOLDER_RULES.probeMs)
      .then((answer) => {
        if ('silent' in answer) at.muteSince ??= Date.now();
        else at.muteSince = null;
        return at.muteSince === null;
      })
      .finally(() => (at.trial = null));
    return at.trial;
  }

  private send(at: Location, name: GestureName, args: unknown, limit: number, signal?: AbortSignal, onMoved?: (bytes: number) => void): Promise<Answer<unknown>> {
    return new Promise((done, fail) => {
      if (signal?.aborted) {
        done({ silent: 'notChecked' });
        return;
      }
      try {
        at.runner ??= this.start(at);
      } catch (e) {
        fail(this.broken(e));
        return;
      }
      if (at.runner === null) {
        done({ silent: at.stuck >= SHARED_FOLDER_RULES.maxStuckPerLocation ? 'noAnswer' : 'notChecked' });
        return;
      }
      clearTimeout(at.idle);
      const id = ++this.ids;
      const leave = () => {
        if (!at.pending.has(id)) return;
        at.runner?.send({ id, drop: true });
        this.forget(at, id, p);
        p.done({ silent: 'notChecked' });
      };
      // Un même signal sert parfois toute une séance : le geste réglé ne doit plus y tenir.
      const settled = <T>(fn: (v: T) => void) => (v: T) => {
        signal?.removeEventListener('abort', leave);
        fn(v);
      };
      const p: Pending = { limit, sign: Date.now(), deaf: 0, timer: undefined, onMoved, done: settled(done), fail: settled(fail) };
      at.pending.set(id, p);
      this.watch(at, id, p);
      at.runner.send({ id, do: name, args });
      if (at.pending.has(id)) signal?.addEventListener('abort', leave, { once: true });
    });
  }

  /** `null` : trop de programmes arrêtés n'ont pas fini. */
  private start(at: Location): Runner | null {
    const stuck = [...this.locations.values()].reduce((n, l) => n + l.stuck, 0);
    if (at.stuck >= SHARED_FOLDER_RULES.maxStuckPerLocation || stuck >= SHARED_FOLDER_RULES.maxStuck) return null;
    let stopping = false;
    const runner = this.launch({
      message: (m) => {
        if (at.runner === mine) this.receive(at, m);
      },
      ended: (error) => {
        if (stopping) {
          at.stuck -= 1;
          return;
        }
        // Arrêté de lui-même, ou jamais parti : ce n'est pas un silence de l'emplacement.
        if (at.runner !== mine) return;
        at.runner = null;
        for (const p of this.release(at)) p.fail(this.broken(error));
      },
    });
    const mine: Runner = {
      send: (m) => runner.send(m),
      stop: () => {
        stopping = true;
        at.stuck += 1;
        runner.stop();
      },
    };
    return mine;
  }

  private broken(cause: unknown): PosError {
    return new PosError('INTERNAL', 'La partie de Project OS qui lit les dossiers partagés s’est arrêtée. Réessayez ; si cela se reproduit, relancez Project OS.', { reason: 'programStopped', cause: cause instanceof Error ? cause.message : 'arrêt' });
  }

  private receive(at: Location, m: FromProgram): void {
    at.sign = Date.now();
    const p = at.pending.get(m.id);
    if (p === undefined) return;
    p.sign = at.sign;
    p.deaf = 0;
    if ('alive' in m) {
      if (m.moved !== undefined) p.onMoved?.(m.moved);
      return;
    }
    this.forget(at, m.id, p);
    if ('value' in m) p.done({ value: m.value });
    else p.fail(fromWire(m.error));
  }

  private forget(at: Location, id: number, p: Pending): void {
    clearTimeout(p.timer);
    at.pending.delete(id);
    if (at.pending.size > 0 || at.runner === null) return;
    clearTimeout(at.idle);
    at.idle = setTimeout(() => {
      at.runner?.stop();
      at.runner = null;
    }, SHARED_FOLDER_RULES.idleMs);
    at.idle.unref();
  }

  /** Surveille le silence d'un geste : à son terme, l'emplacement est muet, sauf si un autre geste montre qu'il répond ou a droit à plus. */
  private watch(at: Location, id: number, p: Pending): void {
    const left = Math.max(p.sign + p.limit + p.deaf - Date.now(), 1);
    const due = Date.now() + left;
    const judge = () => {
      if (!at.pending.has(id)) return;
      if (Date.now() - p.sign < p.limit + p.deaf) return this.watch(at, id, p);
      const others = [...at.pending.values()].filter((o) => o !== p);
      if (at.sign > p.sign || others.some((o) => Date.now() - o.sign < o.limit + o.deaf && o.limit > p.limit)) {
        at.runner?.send({ id, drop: true });
        this.forget(at, id, p);
        p.done({ silent: 'notChecked' });
        return;
      }
      at.muteSince = Date.now();
      this.stop(at, 'noAnswer');
    };
    p.timer = setTimeout(() => {
      const late = Date.now() - due;
      if (late > DEAF_MS) p.deaf += late + Math.min(p.limit, HEAR_MS);
      // Les réponses déjà arrivées sont lues d'abord.
      setImmediate(judge);
    }, left);
  }

  private stop(at: Location, silent: Silent): void {
    clearTimeout(at.idle);
    at.runner?.stop();
    at.runner = null;
    for (const p of this.release(at)) p.done({ silent });
  }

  private release(at: Location): Pending[] {
    const waiting = [...at.pending.values()];
    for (const p of waiting) clearTimeout(p.timer);
    at.pending.clear();
    return waiting;
  }
}

/** Un seul pour tout le processus. */
export const sharedFolders = new SharedFolders();
