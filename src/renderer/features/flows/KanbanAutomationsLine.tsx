/** Sous la liste des automatismes et dans l'état vide : ce que le Kanban du projet fait déjà, et le chemin qui y mène. */
import type { KanbanAutomations } from './kanban-automations';

export function KanbanAutomationsLine({ found, onOpen }: { found: KanbanAutomations | null; onOpen(viewKey: string): void }) {
  if (!found) return null;
  return (
    <p data-testid="flows-kanban">
      {found.text}{' '}
      <button type="button" className="link-button" onClick={() => onOpen(found.viewKey)}>
        Ouvrir le Kanban
      </button>
    </p>
  );
}
