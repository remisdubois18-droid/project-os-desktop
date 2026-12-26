/** Répétition d'une échéance dans une fiche en consultation : son rythme, sa pause et ce qui est déjà passé, sans commande ; rien sans répétition. */
import type { DueOccurrenceRecord, DueRepeatRecord } from '../../../../core/contracts/api/automations';
import { cadenceText, DUE_SECTION, previousLinkCount } from '../views/automation-due-messages';

interface RepeatReadProps {
  itemId: string;
  state: { dueRepeats: readonly DueRepeatRecord[]; dueOccurrences: readonly DueOccurrenceRecord[]; paused: boolean };
  /** Phrases de la pause : elles diffèrent selon que l'élément a des statuts ou une case « Terminé ». */
  notes: { repeatPaused: string; projectPaused: string };
}

export function RepeatRead({ itemId, state, notes }: RepeatReadProps) {
  const repeat = state.dueRepeats.find((r) => r.cardId === itemId && r.archivedAt === null);
  if (!repeat) return null;
  const before = state.dueOccurrences.filter((o) => o.series === repeat.series && !o.undone).length;
  return (
    <section className="card-automations due-repeat" data-testid="repeat-read" aria-label={DUE_SECTION}>
      <h3>{DUE_SECTION}</h3>
      <p className="small">{cadenceText(repeat)}</p>
      {repeat.paused && <p className="small muted">{notes.repeatPaused}</p>}
      {state.paused && <p className="small muted">{notes.projectPaused}</p>}
      {before > 0 && <p className="small muted">{previousLinkCount(repeat.unit, before)}</p>}
    </section>
  );
}
