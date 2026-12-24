/**
 * Saisies retenues d'une feuille de temps (D-562) : le temps enregistré a changé pendant la saisie (par le minuteur, par exemple), ou la
 * case ne s'écrit plus. Rien n'est remplacé sans que la personne l'ait vu et choisi.
 */
import { Fragment, type RefObject } from 'react';
import { dayLongName } from '../../../core/domain/calendar-weeks';
import { Button } from '../../components/ui';
import { KEEP_MINE } from '../projects/item-merge';
import { heldText, keepTyped, takeSaved, type Draft, type HeldCell } from './model';

const TAKE_SAVED = 'Prendre le temps enregistré';

export interface HeldGroup {
  id: string;
  /** Nommé seulement dans la feuille tous projets. */
  project?: string;
  unit: string;
  draft: Draft;
  cells: readonly HeldCell[];
}

export function HeldCells({ groups, table, disabled, onDraft }: { groups: readonly HeldGroup[]; table: RefObject<HTMLTableElement | null>; disabled: boolean; onDraft: (id: string, next: Draft) => void }) {
  if (!groups.some((g) => g.cells.length > 0)) return null;
  const choose = (g: HeldGroup, cell: HeldCell, next: Draft) => {
    // La ligne disparaît avec ses boutons : le clavier revient à la case (ou à la grille, si son groupe est replié).
    (table.current?.querySelector<HTMLElement>(`input[data-cell="${cell.key}"]`) ?? table.current?.querySelector<HTMLElement>('input:not(:disabled), button'))?.focus();
    onDraft(g.id, next);
  };
  return (
    <div className="timesheets-note" data-timesheets="saisies-retenues">
      {groups.map((g) => (
        <Fragment key={g.id}>
          {g.cells.map((c) => {
            const place = `${g.project ? `${g.project}, ` : ''}${c.ref}, ${dayLongName(c.day)}`;
            return (
              <p key={c.key}>
                <span role="alert">{heldText(c, g.unit, g.project)}</span>
                {c.why === 'changed' && (
                  <>
                    {' '}
                    <Button size="sm" disabled={disabled} aria-label={`${KEEP_MINE} : ${place}`} onClick={() => choose(g, c, keepTyped(g.draft, c))}>
                      {KEEP_MINE}
                    </Button>{' '}
                    <Button size="sm" disabled={disabled} aria-label={`${TAKE_SAVED} : ${place}`} onClick={() => choose(g, c, takeSaved(g.draft, c))}>
                      {TAKE_SAVED}
                    </Button>
                  </>
                )}
              </p>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
