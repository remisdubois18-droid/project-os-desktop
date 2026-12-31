/**
 * Grand geste du Gantt (D-1366, UC-16) : au-delà de `SHIFT_MAX` tâches déplacées ensemble, la personne le confirme. Avant, le geste était refusé et la
 * phrase conseillait une tâche plus proche de la fin : une tâche du début d'un grand planning ne se déplaçait pas à la souris.
 */
import { SHIFT_MAX } from '../../../../core/domain/successor-shift';
import { askConfirm } from '../../../components/confirm-dialog';
import { BIG_MOVE_LEFT, bigMoveQuestion } from '../gantt/gantt-messages';

export const isBigMove = (count: number): boolean => count > SHIFT_MAX;

/** Pose la question ; `go` n'est appelé que sur un « oui », et relit le planning à ce moment-là. */
export function askBigMove(count: number, say: (text: string) => void, go: () => void): void {
  void agreesBigMove(count, say).then((yes) => yes && go());
}
export const agreesBigMove = (count: number, say: (text: string) => void): Promise<boolean> =>
  askConfirm(bigMoveQuestion(count)).then((yes) => {
    if (!yes) say(BIG_MOVE_LEFT);
    return yes;
  });
