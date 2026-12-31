/** Historique d'un élément, dans sa fiche et dans la table du projet : séries de modifications réunies, détail à un clic (D-478). */
import type { ReactNode } from 'react';
import type { HistoryEvent } from '../../../core/contracts/entities';
import { formatDateTime } from '../../components/ui';
import { plural } from '../../components/text';
import { historySeries, type HistorySeries } from './history-groups';
import { withFlowNames } from './history-text';
import './item-save.css';

/** Texte d'une série : changements réunis, puis champs revenus à leur valeur de départ. */
export function seriesText(series: HistorySeries, describe: (ev: HistoryEvent) => string): string {
  if (series.events.length === 1) return describe(series.shown);
  const back = plural(series.backToStart.length, 'champ remis à sa valeur de départ', 'champs remis à leur valeur de départ');
  return [series.shown.changes.length ? describe(series.shown) : '', series.backToStart.length ? back : ''].filter(Boolean).join(' ; ');
}

/** Date d'une ligne ; une série donne son début et sa fin. */
export function seriesDate(series: HistorySeries): string {
  const last = formatDateTime(series.events[0]!.at);
  const first = formatDateTime(series.events.at(-1)!.at);
  return first === last ? last : `${first} → ${last}`;
}

/** « 10 modifications, une par une » ; rien pour un événement seul. */
export function SeriesDetail({ series, describe, actions }: { series: HistorySeries; describe: (ev: HistoryEvent) => string; actions?: ((ev: HistoryEvent) => ReactNode) | undefined }) {
  if (series.events.length === 1) return null;
  return (
    <details className="history-series small">
      <summary>{series.events.length} modifications, une par une</summary>
      <ol>
        {series.events.map((ev) => (
          <li key={ev.id}>
            <span className="muted">{formatDateTime(ev.at)}</span> <span className="history-text">{describe(ev)}</span>
            {actions?.(ev)}
          </li>
        ))}
      </ol>
    </details>
  );
}

/** ACC-N08 (lot G4) : liste qui défile, atteignable au clavier pour être lue en entier. */
export function ItemHistoryList({ events, describe: say, actions }: { events: readonly HistoryEvent[]; describe: (ev: HistoryEvent) => string; /** Gestes d'une ligne (D-1362). */ actions?: ((ev: HistoryEvent) => ReactNode) | undefined }) {
  const describe = withFlowNames(events, say);
  return (
    <ol className="history-list" tabIndex={0} aria-label="Historique">
      {historySeries(events).map((series) => (
        <li key={series.events.at(-1)!.id}>
          <span className="small muted">
            {seriesDate(series)} · {series.shown.actorName}
          </span>
          <span className="small history-text">{seriesText(series, describe)}</span>
          {actions?.(series.shown)}
          <SeriesDetail series={series} describe={describe} actions={actions} />
        </li>
      ))}
    </ol>
  );
}
