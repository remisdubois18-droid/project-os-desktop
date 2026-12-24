/**
 * Demandes en colonnes, par statut (D-575). Glisser une carte vers « En qualification » s'écrit aussitôt ; vers une colonne de décision,
 * la fiche s'ouvre sur la décision, car elle demande une justification. Au clavier, tout se fait depuis la fiche, ouverte par Entrée.
 */
import { useState } from 'react';
import type { PortfolioRequest } from '../../../../core/contracts/api/portfolio-demand';
import { REQUEST_URGENCY_LABELS } from '../../../../core/contracts/api/portfolio-demand';
import { columnOf, REQUEST_COLUMNS, requestMove, WAITING_STATUSES, type RequestColumnKey } from '../../../../core/portfolio/request-follow';
import { Avatar } from '../../../components/Avatar';
import { plural } from '../../../components/text';
import { AnswerTag, costLabel, scoreLabel, StatusTag } from './request-text';

/** Cartes montrées dans « Terminées » : les plus récentes ; la liste donne toutes les autres. */
const DONE_SHOWN = 10;

export function RequestBoard({
  requests,
  today,
  busy,
  onOpen,
  onMove,
}: {
  requests: readonly PortfolioRequest[];
  today: string;
  busy: boolean;
  onOpen: (id: string) => void;
  onMove: (r: PortfolioRequest, to: RequestColumnKey) => void;
}) {
  const [dragged, setDragged] = useState<PortfolioRequest | null>(null);
  const [over, setOver] = useState<RequestColumnKey | null>(null);
  const accepts = (key: RequestColumnKey) => dragged !== null && !busy && requestMove(dragged.status, key) !== null;
  return (
    <div className="kanban demand-board" data-demandes-tableau="">
      {REQUEST_COLUMNS.map((col) => {
        const all = requests.filter((r) => columnOf(r.status) === col.key);
        const cards = col.key === 'done' ? [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, DONE_SHOWN) : all;
        return (
          <section
            key={col.key}
            className={`kanban-col ${over === col.key && accepts(col.key) ? 'drop-target' : ''}`}
            aria-label={col.label}
            data-colonne={col.key}
            onDragOver={(e) => {
              if (!accepts(col.key)) return;
              e.preventDefault();
              setOver(col.key);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              if (dragged && accepts(col.key)) onMove(dragged, col.key);
              setDragged(null);
            }}
          >
            <h2 className="kanban-col-header">
              <span>{col.label}</span>
              <span className="count">{all.length}</span>
            </h2>
            <ul className="kanban-cards demand-cards">
              {cards.map((r) => (
                <li
                  key={r.id}
                  className={`kanban-card ${dragged?.id === r.id ? 'dragging' : ''}`}
                  data-demande={r.ref}
                  draggable={!busy && r.status !== 'converted'}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', r.ref);
                    setDragged(r);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setOver(null);
                  }}
                >
                  <button type="button" className="kanban-card-open" onClick={() => onOpen(r.id)}>
                    <span className="kanban-card-title">{r.title}</span>
                  </button>
                  <p className="demand-card-from muted small">{[r.ref, r.direction || r.requester].filter(Boolean).join(' · ')}</p>
                  <div className="demand-card-facts">
                    {col.key === 'done' && <StatusTag status={r.status} />}
                    {WAITING_STATUSES.has(r.status) && <AnswerTag request={r} today={today} />}
                    {r.urgency === 'high' && <span className="demand-tag">Urgence {REQUEST_URGENCY_LABELS.high.toLowerCase()}</span>}
                    {r.score !== null && <span className="demand-tag">Score {scoreLabel(r)}</span>}
                    {costLabel(r) && <span className="demand-tag">{costLabel(r)}</span>}
                    {r.owner && (
                      <span className="demand-card-owner" title={r.owner}>
                        <Avatar name={r.owner} />
                        <span className="sr-only">Responsable : {r.owner}</span>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {all.length > cards.length && <p className="muted small">{plural(all.length - cards.length, 'autre, plus ancienne', 'autres, plus anciennes')} : Liste, puis Afficher « Toutes ».</p>}
          </section>
        );
      })}
    </div>
  );
}
