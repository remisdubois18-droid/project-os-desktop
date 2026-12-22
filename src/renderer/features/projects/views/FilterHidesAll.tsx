/**
 * V-21 (audit du 21/12/2026) : au Planning, un filtre qui cache tout le dit et propose de l'effacer, au lieu d'inviter à ajouter une date.
 * Le bouton passe par « Effacer » du bandeau du filtre, qui rend le focus à « Filtrer ».
 */
import { Button } from '../../../components/ui';

export const CLEAR_FILTER = 'Effacer le filtre';

export function FilterHidesAll({ text }: { text: string }) {
  return (
    <p className="muted" role="status" data-testid="view-filter-empty">
      {text}{' '}
      <Button size="sm" onClick={(e) => e.currentTarget.closest('[data-filter-frame]')?.querySelector<HTMLElement>('[data-testid="kanban-filter-clear"]')?.click()}>
        {CLEAR_FILTER}
      </Button>
    </p>
  );
}

/** Le filtre est la cause d'un planning vide : il cache des éléments datés, ou il ne garde aucun élément. */
export function filterEmptiesPlanning(a: { active: boolean; total: number; kept: number; hasDated: boolean }): boolean {
  return a.active && a.total > 0 && (a.hasDated || a.kept === 0);
}
