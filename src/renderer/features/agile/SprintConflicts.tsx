/** Sprints en cours ensemble ou aux dates croisées (D-868) : dit, jamais refusé. */
import { StatusIcon } from '../../components/icons';

export function SprintConflicts({ list }: { list: readonly string[] }) {
  if (list.length === 0) return null;
  return (
    <p className="agile-plan-over" role="note" data-agile="croisements">
      <StatusIcon kind="warning" /> {list.join(' ')}
    </p>
  );
}
