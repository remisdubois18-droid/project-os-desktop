/**
 * Graphique tiré de l'historique, replié tant qu'on ne le demande pas (D-1550, D-1551) : l'historique n'est lu qu'à l'ouverture, depuis `start`.
 * Une copie partielle, qui n'a pas tout l'historique, le dit et ne lit rien.
 */
import { useState, type ReactNode } from 'react';
import type { BurndownEvent } from '../../../core/agile/burndown';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ReadFailed } from '../../components/query-state';
import { Spinner } from '../../components/ui';
import { CURVE_PARTIAL_COPY, CURVE_TOO_LONG } from './agile-texts';
import { burndownRefresh, loadItemEvents } from './burndown-load';

export function HistoryCurve({ title, name, projectId, copy, start, controls, children }: { title: string; name: string; projectId: string; copy: boolean; start: string; controls?: ReactNode; children: (events: readonly BurndownEvent[]) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const wanted = open && !copy;
  const q = useQuery(async () => (wanted ? { start, events: await loadItemEvents(projectId, start, (params) => call('history.list', params)) } : null), [projectId, start, wanted], burndownRefresh(projectId));
  // Une lecture faite depuis un autre jour ne dessine rien : il pourrait lui manquer le début.
  const events = q.data?.start === start ? q.data.events : undefined;
  return (
    <details className="agile-sprint-items" data-agile={name} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open &&
        (copy ? (
          <p className="muted">{CURVE_PARTIAL_COPY}</p>
        ) : (
          <>
            {controls}
            {q.error ? <ReadFailed what="l’historique du projet" error={q.error} onRetry={q.reload} /> : events === undefined ? <Spinner label="Lecture de l’historique…" /> : events === 'too-long' ? <p className="muted">{CURVE_TOO_LONG}</p> : children(events)}
          </>
        ))}
    </details>
  );
}
