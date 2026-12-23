/** Exécute les gestes reçus par message ; même code dans le programme à part et, sous les essais, dans la partie locale. */
import { GESTURES, type GestureName } from './gestures';
import { Abandoned, type Tick } from './tick';
import { toWire, type FromProgram, type ToProgram } from './wire';

/**
 * Rend la fonction qui reçoit les demandes. `after` : appelée quand un geste est fini, réponse envoyée. `isDead` : l'exécutant a été
 * arrêté, plus aucun geste ne doit écrire (sous les essais ; un vrai programme arrêté n'exécute plus rien).
 */
export function serveGestures(answer: (message: FromProgram) => void, after: (id: number) => void = () => undefined, isDead: () => boolean = () => false): (message: ToProgram) => void {
  const dropped = new Set<number>();
  return (message) => {
    const { id } = message;
    if ('drop' in message) {
      dropped.add(id);
      return;
    }
    const late = () => dropped.has(id) || isDead();
    const tick: Tick = {
      late,
      alive: (moved) => {
        if (late()) throw new Abandoned();
        answer(moved === undefined ? { id, alive: true } : { id, alive: true, moved });
      },
    };
    const gesture = GESTURES[message.do as GestureName] as (args: unknown, tick: Tick) => Promise<unknown>;
    void Promise.resolve()
      .then(() => gesture(message.args, tick))
      .then(
        (value) => answer({ id, value }),
        (e: unknown) => answer({ id, error: toWire(e) }),
      )
      .finally(() => {
        dropped.delete(id);
        after(id);
      });
  };
}
