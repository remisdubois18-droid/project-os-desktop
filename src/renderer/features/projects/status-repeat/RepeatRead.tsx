/** Répétition d'une échéance dans une fiche en consultation : son rythme et sa pause, sans commande ; rien sans répétition. */
import type { DueRepeatRecord } from '../../../../core/contracts/api/automations';
import { cadenceText, DUE_SECTION } from '../views/automation-due-messages';
import { STATUS_PAUSED_NOTE, STATUS_PROJECT_PAUSED_NOTE } from './status-repeat-messages';

export function RepeatRead({ itemId, state }: { itemId: string; state: { dueRepeats: readonly DueRepeatRecord[]; paused: boolean } }) {
  const repeat = state.dueRepeats.find((r) => r.cardId === itemId && r.archivedAt === null);
  if (!repeat) return null;
  return (
    <section className="card-automations due-repeat" data-testid="repeat-read" aria-label={DUE_SECTION}>
      <h3>{DUE_SECTION}</h3>
      <p className="small">{cadenceText(repeat)}</p>
      {repeat.paused && <p className="small muted">{STATUS_PAUSED_NOTE}</p>}
      {state.paused && <p className="small muted">{STATUS_PROJECT_PAUSED_NOTE}</p>}
    </section>
  );
}
