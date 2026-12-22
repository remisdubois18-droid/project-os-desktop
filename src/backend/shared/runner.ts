/** Ce qui exécute les gestes d'un emplacement : un programme à part dans l'application, la partie locale elle-même sous les essais. */
import { nodeProcessHost } from '../util/node-process';
import { serveGestures } from './serve';
import type { FromProgram, ToProgram } from './wire';

export interface Runner {
  send(message: ToProgram): void;
  stop(): void;
}
export interface RunnerEvents {
  message(m: FromProgram): void;
  /** Vraiment fini : plus aucun appel au disque n'est en cours. `error` : il n'a pas pu être lancé. */
  ended(error?: Error): void;
}
export type Launch = (events: RunnerEvents) => Runner;

/** Variables gardées : ce que Windows demande à un programme pour joindre ses lecteurs réseau, rien d'autre. */
const KEPT = ['SystemRoot', 'windir', 'SystemDrive', 'USERPROFILE', 'USERNAME', 'USERDOMAIN', 'HOMEDRIVE', 'HOMEPATH', 'HOME', 'USER', 'LANG'];

export function programLauncher(modulePath: string): Launch {
  return (events) => {
    const env: NodeJS.ProcessEnv = { UV_THREADPOOL_SIZE: '16' };
    for (const name of KEPT) if (process.env[name] !== undefined) env[name] = process.env[name];
    const child = nodeProcessHost().fork(modulePath, [], { env, serviceName: 'Dossiers partagés' });
    child.stdout.resume();
    child.stderr.resume();
    child.on('message', (m) => events.message(m as FromProgram));
    child.on('exit', () => events.ended());
    child.on('error', (e) => events.ended(e));
    return { send: (m) => child.send(m), stop: () => child.kill() };
  };
}

/** Dans la partie locale (essais) : `stop` ne peut pas interrompre un appel ; les gestes en cours cessent seulement d'écrire. */
export const launchHere: Launch = (events) => {
  let stopped = false;
  let ended = false;
  const running = new Set<number>();
  const settle = () => {
    if (!stopped || ended || running.size > 0) return;
    ended = true;
    events.ended();
  };
  const receive = serveGestures(
    (m) => {
      if (!stopped) events.message(m);
    },
    (id) => {
      running.delete(id);
      settle();
    },
    () => stopped,
  );
  return {
    send: (m) => {
      if (!('drop' in m)) running.add(m.id);
      receive(m);
    },
    stop: () => {
      stopped = true;
      queueMicrotask(settle);
    },
  };
};
