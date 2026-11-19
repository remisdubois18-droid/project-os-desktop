/**
 * Section « Pour vous » du centre « Rappels » (BAO-21, étape 2 ; UC-16, UC-37, UC-42), placée après les rappels du jour, sur le modèle
 * de « Cartes du tableau » : présentation seule, rendu statique essayé. Chaque ligne ouvre l'élément. « Nouveau » est écrit (pas
 * seulement une couleur). « Tout marquer comme vu » pose la marque du poste et du compte.
 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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
          <p className="muted small reminders-note">{ACTIVITY_HORIZON_NOTE}</p>
          {!load.team && <p className="muted small reminders-note">{ACTIVITY_SOLO_NOTE}</p>}
        </>
      )}
    </section>
  );
}

/**
 * Place la section dans le panneau flottant des rappels (`.reminders-panel`, rendu par `ReminderPanel`, inchangé) : la section est
 * déclarée après `<ReminderPanel />` dans la région du panneau, et rendue **dans** le panneau, dans un emplacement posé juste avant
 * « Réglages des rappels » (après les rappels du jour et les cartes du tableau), pour qu'elle se lise sans faire défiler les réglages.
 * Sans panneau (chargement des rappels en échec) : rendue à sa place dans la région, comme le message d'erreur.
 */
export function InReminderPanel({ regionId, children }: { regionId: string; children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const panel = document.getElementById(regionId)?.querySelector<HTMLElement>('[data-testid="reminders-panel"]') ?? null;
    if (!panel) {
      if (host !== null) setHost(null);
      return;
    }
    let slot = host && host.parentElement === panel ? host : null;
    if (!slot) {
      slot = document.createElement('div');
      slot.className = 'activity-slot';
    }
    const settings = panel.querySelector<HTMLElement>(':scope > .reminders-settings');
    if (settings) {
      if (slot.nextElementSibling !== settings) panel.insertBefore(slot, settings);
    } else if (slot.parentElement !== panel) panel.appendChild(slot);
    if (slot !== host) setHost(slot);
  });
  return host ? createPortal(children, host) : <>{children}</>;
}
