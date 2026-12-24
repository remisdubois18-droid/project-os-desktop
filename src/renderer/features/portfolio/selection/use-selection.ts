/** File d'enregistrement des essais (D-576) reliée à l'écran : redessine à chaque geste, relit après un refus. */
import { useEffect, useRef, useState } from 'react';
import type { PortfolioSelection } from '../../../../core/contracts/api/portfolio-selection';
import { call, toApiError } from '../../../api/client';
import { SelectionQueue, type SelectionPatch } from './selection-queue';

export function useSelectionEdits(reload: () => void) {
  const [, redraw] = useState(0);
  const onRefused = useRef(reload);
  useEffect(() => {
    onRefused.current = reload;
  });
  const [queue] = useState(
    () =>
      new SelectionQueue(
        (s) => call('portfolio.saveSelection', { id: s.id, rev: s.rev, name: s.name, budget: s.budget, currency: s.currency, loadDays: s.loadDays, note: s.note, entries: s.entries }),
        (event) => {
          redraw((n) => n + 1);
          if (event === 'refused') onRefused.current();
        },
      ),
  );
  return {
    shown: (saved: PortfolioSelection) => queue.shown(saved),
    change: (saved: PortfolioSelection, patch: SelectionPatch) => queue.change(saved, patch),
    settled: () => queue.settled(),
    error: queue.refused === null ? null : toApiError(queue.refused),
  };
}
