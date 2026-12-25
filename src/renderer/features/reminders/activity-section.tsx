/**
 * Section « Pour vous » du centre « Rappels » (BAO-21, étape 2 ; UC-16, UC-37, UC-42), placée après les rappels du jour, sur le modèle
 * de « Cartes du tableau » : présentation seule, rendu statique essayé. Chaque ligne ouvre l'élément. « Nouveau » est écrit (pas
 * seulement une couleur). « Tout marquer comme vu » pose la marque du poste. Placée dans le panneau par son emplacement
 * déclaré (`ReminderPanel`, propriété `extra`), juste avant « Réglages des rappels ».
 */
import { useRef } from 'react';
import { codedRef } from '../../../core/domain/qualified-ref';
import type { ActivityLine } from '../../../core/activity';
import type { ApiError } from '../../api/client';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import type { Route } from '../../shell/navigation';
import type { ActivityLoad } from './activity-data';
import {
  ACTIVITY_EMPTY,
  ACTIVITY_HORIZON_NOTE,
  ACTIVITY_MARK_ALL,
  ACTIVITY_NEW,
  ACTIVITY_SOLO_NOTE,
  ACTIVITY_TEAM_NOTE,
  ACTIVITY_TITLE,
  ACTIVITY_UNIDENTIFIED,
  activityBadgeCount,
  activityLineMeta,
  activityRoute,
  activityRows,
  activitySectionTitle,
  activitySkippedMessages,
} from './activity-model';

export function ActivitySection({
  load,
  onOpen,
  onMarkSeen,
  busy = false,
  error = null,
}: {
  load: ActivityLoad;
  onOpen: (route: Route) => void;
  onMarkSeen?: () => void;
  busy?: boolean;
  error?: ApiError | null;
}) {
  const rows = activityRows(load.result.lines, load.mark);
  const title = useRef<HTMLHeadingElement>(null);
  const unseen = activityBadgeCount(load);
  const isNew = (l: ActivityLine) => load.mark === null || l.seq > load.mark;
  const notes = activitySkippedMessages(load);
  // Au-dessus de la liste, pour rester à portée ; il part avec le geste, la place au clavier va au titre.
  const markSeen = onMarkSeen && load.markAvailable && unseen > 0 && (
    <Button
      size="sm"
      disabled={busy}
      onClick={() => {
        title.current?.focus();
        onMarkSeen();
      }}
      data-testid="activity-mark-seen"
    >
      {ACTIVITY_MARK_ALL}
    </Button>
  );
  return (
    <section className="reminders-group activity" aria-label={ACTIVITY_TITLE} data-testid="activity-section">
      <h3 ref={title} tabIndex={-1}>{load.identified ? activitySectionTitle(rows.length, unseen) : ACTIVITY_TITLE}</h3>
      {!load.identified ? (
        <p className="muted small reminders-note">{ACTIVITY_UNIDENTIFIED}</p>
      ) : (
        <>
          {notes.map((m) => (
            <div key={m} className="banner banner-info" role="status">
              {m}
            </div>
          ))}
          {markSeen}
          {rows.length === 0 && <p className="muted small">{ACTIVITY_EMPTY}</p>}
          {rows.length > 0 && (
            <ul className="reminders-list" data-testid="activity-list">
              {rows.map(({ line: l, count }) => (
                <li key={l.key}>
                  <button type="button" className="reminders-line" data-activity-kind={l.kind} data-activity-ref={l.ref ?? undefined} onClick={() => onOpen(count > 1 ? { kind: 'project', projectId: l.projectId } : activityRoute(l))}>
                    {isNew(l) && <strong className="activity-new">{ACTIVITY_NEW} </strong>}
                    {count > 1 ? (
                      `${l.by ?? 'Une personne'} vous a confié ${count} éléments`
                    ) : (
                      <>
                        {l.ref && <span className="ref">{codedRef(l, l.ref)}</span>}
                        {l.title ?? ''}
                      </>
                    )}
                    <span className="reminders-meta">{count > 1 ? `${l.projectName} · ${formatDateTime(l.at)}` : activityLineMeta(l, formatDateTime(l.at))}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ErrorBanner error={error} />
          {!load.team && <p className="muted small reminders-note">{ACTIVITY_HORIZON_NOTE}</p>}
          <p className="muted small reminders-note">{load.team ? ACTIVITY_TEAM_NOTE : ACTIVITY_SOLO_NOTE}</p>
        </>
      )}
    </section>
  );
}
