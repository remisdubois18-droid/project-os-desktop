/**
 * File des lectures de l'écran (D-896). La partie locale répond aux appels un par un, dans l'ordre d'arrivée : cent lectures envoyées d'un
 * coup faisaient attendre l'enregistrement suivant, ou l'écran qu'on venait d'ouvrir. Quelques lectures partent à la fois, les autres
 * attendent ici ; une écriture ne passe jamais par cette file, et les lectures demandées depuis le dernier écran quitté passent d'abord.
 * Rien n'est abandonné : une lecture en attente finit toujours par partir.
 */

/** Lectures parties et sans réponse, au plus. */
export const LANE_WIDTH = 2;
/** Une lecture plus longue (service en ligne, dossier partagé) rend sa place : elle ne retient pas les autres. */
export const LANE_HOLD_MS = 500;

/** Lectures en attente, rangées par écran : le dernier ouvert est le dernier du tableau. */
let waiting: { screen: number; reply?: Promise<unknown>; start: () => void }[] = [];
let screen = 0;
let out = 0;

/** Un écran, ou une partie d'écran, vient d'être quitté : ce qui est demandé ensuite passe avant ce qui attend encore. */
export function screenLeft(): void {
  if (waiting.length > 0) screen += 1;
}

/** L'écran affiché attend lui aussi cette lecture, demandée par un écran quitté : elle prend le rang des siennes. */
export function wantedAgain(reply: Promise<unknown>): void {
  const i = waiting.findIndex((w) => w.reply === reply);
  if (i < 0 || waiting[i]!.screen === screen) return;
  const [read] = waiting.splice(i, 1);
  waiting.push({ ...read!, screen });
}

function next(): void {
  while (out < LANE_WIDTH && waiting.length > 0) {
    const newest = waiting.at(-1)!.screen;
    const [read] = waiting.splice(waiting.findIndex((w) => w.screen === newest), 1);
    read!.start();
  }
}

export function inReadLane<T>(send: () => Promise<T>): Promise<T> {
  const start = (): Promise<T> => {
    out += 1;
    let held = true;
    const free = () => {
      if (!held) return;
      held = false;
      clearTimeout(timer);
      out -= 1;
      next();
    };
    const timer = setTimeout(free, LANE_HOLD_MS);
    let reply: Promise<T>;
    try {
      reply = send();
    } catch (e) {
      reply = Promise.reject(e as Error);
    }
    reply.then(free, free);
    return reply;
  };
  if (out < LANE_WIDTH) return start();
  const place: (typeof waiting)[number] = { screen, start: () => undefined };
  const reply = new Promise<T>((ok, no) => (place.start = () => void start().then(ok, no)));
  place.reply = reply;
  waiting.push(place);
  return reply;
}
