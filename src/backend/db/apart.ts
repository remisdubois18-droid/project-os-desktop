/**
 * Travaux longs sur une base, menés par un programme à part (D-1120) : copier, compacter et contrôler un gros fichier retenait la partie
 * locale plusieurs secondes, et plus rien ne s'ouvrait ni ne s'enregistrait. Le programme (`dist/main/db-program.js`) ne travaille que sur le
 * fichier nommé, reçoit la clé par message, jamais par sa ligne de commande ni son environnement, et finit avec son travail.
 *
 * Petite base, ou programme absent (essais) : le travail se fait sur place, comme avant. Un programme qui n'a pas pu répondre
 * (`ApartUnavailable`) ne fait rien échouer : l'appelant refait le travail sur place.
 */
import { statSync } from 'node:fs';
import { PosError, type ErrorCode } from '../../core/contracts/errors';
import { nodeProcessHost } from '../util/node-process';
import { sqliteBinding } from './sqlite';

export type ApartJob =
  | { kind: 'copy'; source: string; target: string }
  | { kind: 'compact'; source: string; target: string; key: Uint8Array | null }
  | { kind: 'check'; path: string; key: Uint8Array | null };

export type ApartRequest = ApartJob & { binding: string | null };
export type ApartFailure = { pos: true; code: ErrorCode; message: string; details: unknown } | { pos: false; name: string; code: string | null; message: string };
export type ApartAnswer = { ok: true } | { ok: false; error: ApartFailure };

/** Le programme n'a pas pu être lancé, ou s'est arrêté sans répondre. */
export class ApartUnavailable extends Error {}

export interface ApartRun {
  /** Travail fini ; rejeté par l'erreur du travail, ou par `ApartUnavailable`. */
  readonly done: Promise<void>;
  /** Arrête le programme ; résolue quand il ne tient plus aucun fichier (cinq secondes au plus). */
  stop(): Promise<void>;
}

/** Au-dessous, le travail prend moins d'une demi-seconde : lancer un programme ne ferait que l'allonger. */
export const APART_RULES = { minBytes: 16 * 1024 * 1024 };

let modulePath: string | null = null;
/** Réglé une fois par la partie locale de l'application ; `null` : tout se fait sur place. */
export function useDbProgram(path: string | null): void {
  modulePath = path;
}

/** Vrai si un travail sur ce fichier se fait à part. */
export function worthApart(path: string): boolean {
  if (modulePath === null) return false;
  try {
    return statSync(path).size >= APART_RULES.minBytes;
  } catch {
    return false;
  }
}

/** Variables que Windows demande à un programme pour joindre ses disques et charger un module, rien d'autre. */
const KEPT = ['SystemRoot', 'windir', 'SystemDrive', 'USERPROFILE', 'USERNAME', 'USERDOMAIN', 'HOMEDRIVE', 'HOMEPATH', 'HOME', 'USER', 'LANG', 'TEMP', 'TMP'];
const STOP_WAIT_MS = 5_000;

export function runApart(job: ApartJob): ApartRun {
  const env: NodeJS.ProcessEnv = {};
  for (const name of KEPT) if (process.env[name] !== undefined) env[name] = process.env[name];
  let kill = (): void => undefined;
  let ended!: () => void;
  const over = new Promise<void>((resolve) => (ended = resolve));
  const done = new Promise<void>((resolve, reject) => {
    if (modulePath === null) throw new ApartUnavailable('programme absent');
    const child = nodeProcessHost().fork(modulePath, [], { env, serviceName: 'Travaux sur la base' });
    kill = () => child.kill();
    child.stdout.resume();
    child.stderr.resume();
    child.on('message', (m) => {
      const answer = m as ApartAnswer;
      if (answer.ok) resolve();
      else reject(errorOf(answer.error));
      child.kill();
    });
    child.on('error', (e) => {
      reject(new ApartUnavailable(e.message));
      ended();
    });
    child.on('exit', (code) => {
      reject(new ApartUnavailable(`arrêté sans répondre (${code ?? 'inconnu'})`));
      ended();
    });
    child.send({ ...job, binding: sqliteBinding() } satisfies ApartRequest);
  });
  done.catch((e: unknown) => {
    // Jamais lancé : rien à attendre.
    if (e instanceof ApartUnavailable) ended();
  });
  return {
    done,
    stop: async () => {
      kill();
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([over, new Promise<void>((resolve) => (timer = setTimeout(resolve, STOP_WAIT_MS)))]);
      clearTimeout(timer);
    },
  };
}

const errorOf = (e: ApartFailure): Error => (e.pos ? new PosError(e.code, e.message, e.details) : Object.assign(new Error(e.message), { name: e.name, ...(e.code === null ? {} : { code: e.code }) }));

/** Erreur d'un travail, telle qu'elle traverse vers la partie locale. */
export function failureOf(e: unknown): ApartFailure {
  if (PosError.is(e)) return { pos: true, code: e.code, message: e.message, details: e.details };
  const { name, message, code } = e as { name?: unknown; message?: unknown; code?: unknown };
  return { pos: false, name: typeof name === 'string' ? name : 'Error', code: typeof code === 'string' ? code : null, message: typeof message === 'string' ? message : String(e) };
}
