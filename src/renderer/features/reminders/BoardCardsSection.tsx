/**
 * Section « Cartes du tableau (N) » du centre « Rappels » (TL1B, UC-15, UC-16 ; D-69) : les cartes d'un tableau en retard ou
 * à échéance proche, à part des rappels du projet. Accroches d'essai propres (`board-cards-section`, `data-board-group`,
 * `data-board-ref`) : ni `data-group` ni `data-reminder-ref`, réservés aux groupes du projet. Aucune troncature : la liste défile.
 */
import { forwardRef } from 'react';
import type { BoardCardReminders } from '../../../core/reminders/board-cards';
import type { Route } from '../../shell/navigation';
import { boardGroups, boardSectionTitle } from './board-cards-model';
import { lineMeta, lineRoute } from './reminders-model';
import './board-cards.css';

export const BoardCardsSection = forwardRef<HTMLHeadingElement, { board: BoardCardReminders; onOpen: (route: Route) => void }>(function BoardCardsSection({ board, onOpen }, titleRef) {
  return (
    <section className="reminders-group board-cards" aria-label="Cartes du tableau" data-testid="board-cards-section">
      <h3 ref={titleRef} tabIndex={-1}>
        {boardSectionTitle(board.total)}
      </h3>
      {boardGroups(board).map((g) => (
        <div key={g.key} className="board-cards-group">
          <h4>
            {g.label} ({g.lines.length})
          </h4>
          <ul className="reminders-list" data-board-group={g.key}>
            {g.lines.map((l) => (
              <li key={`board:${g.key}:${l.itemId}`}>
                <button type="button" className="reminders-line" data-board-ref={l.ref ?? undefined} onClick={() => onOpen(lineRoute(l))}>
                  {l.ref && <span className="ref">{l.ref}</span>}
                  {l.title}
                  <span className="reminders-meta">{lineMeta(l)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
});
