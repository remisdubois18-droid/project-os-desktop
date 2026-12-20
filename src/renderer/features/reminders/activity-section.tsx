/**
 * Section « Pour vous » du centre « Rappels » (BAO-21, étape 2 ; UC-16, UC-37, UC-42), placée après les rappels du jour, sur le modèle
 * de « Cartes du tableau » : présentation seule, rendu statique essayé. Chaque ligne ouvre l'élément. « Nouveau » est écrit (pas
 * seulement une couleur). « Tout marquer comme vu » pose la marque du poste et du compte. Placée dans le panneau par son emplacement
 * déclaré (`ReminderPanel`, propriété `extra`), juste avant « Réglages des rappels ».
 */
import type { ActivityLine } from '../../../core/activity';
import type { ApiError } from '../../api/client';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { MoreHelp } from '../../components/MoreHelp';
import type { Route } from '../../shell/navigation';
import type { ActivityLoad } from './activity-data';
import {
  ACTIVITY_EMPTY,
  ACTIVITY_HORIZON_NOTE,
  ACTIVITY_MARK_ALL,
  ACTIVITY_NEW,
  ACTIVITY_TITLE,
  ACTIVITY_UNIDENTIFIED,
  activityBadgeCount,
  activityLineMeta,
  activityRoute,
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
  const lines = load.result.lines;
  const unseen = activityBadgeCount(load);
  const isNew = (l: ActivityLine) => load.mark === null || l.seq > load.mark;
  const notes = activitySkippedMessages(load);
  // Audit du 18/12/2026 (C3, MOT-10) : sur un poste seul, tous les gestes sont les vôtres ; un bloc vide, sans avertissement
  // ni erreur, n'est pas montré (plus de phrase « reste normalement vide »).
  if (!load.team && load.identified && lines.length === 0 && notes.length === 0 && !error) return null;
  return (
    <section className="reminders-group activity" aria-label={ACTIVITY_TITLE} data-testid="activity-section">
      <h3>{load.identified ? activitySectionTitle(lines.length, unseen) : ACTIVITY_TITLE}</h3>
      {!load.identified ? (
        <p className="muted small reminders-note">{ACTIVITY_UNIDENTIFIED}</p>
      ) : (
        <>
          {notes.map((m) => (
            <div key={m} className="banner banner-info" role="status">
              {m}
            </div>
          ))}
          {lines.length === 0 && <p className="muted small">{ACTIVITY_EMPTY}</p>}
          {lines.length > 0 && (
            <ul className="reminders-list" data-testid="activity-list">
              {lines.map((l) => (
                <li key={l.key}>
                  <button type="button" className="reminders-line" data-activity-kind={l.kind} data-activity-ref={l.ref ?? undefined} onClick={() => onOpen(activityRoute(l))}>
                    {isNew(l) && <strong className="activity-new">{ACTIVITY_NEW} </strong>}
                    {l.ref && <span className="ref">{l.ref}</span>}
                    {l.title ?? ''}
                    <span className="reminders-meta">{activityLineMeta(l, formatDateTime(l.at))}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {onMarkSeen && load.markAvailable && unseen > 0 && (
            <Button size="sm" disabled={busy} onClick={onMarkSeen} data-testid="activity-mark-seen">
              {ACTIVITY_MARK_ALL}
            </Button>
          )}
          <ErrorBanner error={error} />
          {/* Audit du 18/12/2026 (MOT-09) : explications repliées sous « En savoir plus ». */}
          <MoreHelp>
            <p className="reminders-note">{ACTIVITY_HORIZON_NOTE}</p>
          </MoreHelp>
        </>
      )}
    </section>
  );
}
