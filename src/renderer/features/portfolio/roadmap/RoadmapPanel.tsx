/**
 * Onglet « Feuille de route » du Portefeuille (BAO-17, D-259 ; UC-21) : une ligne par projet vu, barre de la période,
 * fins prévues des étapes (▲), jalons datés (◆), repère « aujourd'hui », nombre de dépendances en conflit. Lecture seule.
 * Marques distinguées par leur forme et leur texte, jamais par la seule couleur ; barres en HTML et CSS (jetons de
 * `styles.css`), sans ECharts. Chaque ligne a sa phrase pour le lecteur d'écran ; le nom du projet est un bouton
 * (clic ou Entrée) qui ouvre le projet. Lecture par `callIfAllowed` : sans le droit, aucun appel, aucun refus inscrit.
 */
import { useId } from 'react';
import type { PortfolioRoadmap, PortfolioRoadmapRow } from '../../../../core/contracts/api/portfolio';
import { formatDateFr } from '../../../../core/domain/dates';
import { ROADMAP_PHASES_NOT_READ } from '../../../../core/portfolio/roadmap';
import type { ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed } from '../../../components/permissions';
import { plural } from '../../../components/text';
import { ErrorBanner, Spinner } from '../../../components/ui';
import { Rules, useOpenProject } from '../shared';
import { barOf, markOf, monthsOf, rowSentence, scaleOf, type RoadmapScale } from './layout';
import './roadmap.css';
import './roadmap-mois.css';

export type RoadmapState = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'refused' } | { kind: 'data'; data: PortfolioRoadmap };

const projectLabel = (r: PortfolioRoadmapRow) => `${r.code ? `${r.code} — ` : ''}${r.name}`;
const STATUS_WORD: Record<string, string> = { closed: 'clôturé', archived: 'archivé' };

function Row({ row, scale, today, onOpen, onConflicts }: { row: PortfolioRoadmapRow; scale: RoadmapScale; today: string; onOpen: (row: PortfolioRoadmapRow) => void; onConflicts?: (() => void) | undefined }) {
  const id = useId();
  const status = STATUS_WORD[row.status];
  return (
    <li className="roadmap-row" data-roadmap-row={row.name}>
      <div className="roadmap-head">
        <button type="button" className="link-button roadmap-name" onClick={() => onOpen(row)} aria-describedby={`${id}-texte`}>
          {projectLabel(row)}
        </button>
        {status && <span className="portfolio-flag">{status}</span>}
        <div className="muted small roadmap-dates">
          {row.span ? `${formatDateFr(row.span.start)} → ${formatDateFr(row.span.end)}` : 'Aucune date'}
          {!row.phases.applicable && row.phases.reason === ROADMAP_PHASES_NOT_READ ? ` · ${ROADMAP_PHASES_NOT_READ}` : ''}
        </div>
        {row.dependencyConflicts > 0 &&
          (onConflicts ? (
            <button type="button" className="link-button roadmap-conflicts" onClick={onConflicts}>
              ⚠ {plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')}
            </button>
          ) : (
            <span className="roadmap-conflicts">⚠ {plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')}</span>
          ))}
        <p id={`${id}-texte`} className="sr-only">
          {rowSentence(row)}
        </p>
      </div>
      {/* Dessin seulement : la phrase ci-dessus dit la même chose au lecteur d'écran. Clic : ouvre le projet. */}
      <div className="roadmap-track" aria-hidden="true" onClick={() => onOpen(row)}>
        {row.span ? (
          <div className="roadmap-bar" data-roadmap-bar="" style={{ left: `${barOf(scale, row.span).left}%`, width: `${barOf(scale, row.span).width}%` }} title={`${formatDateFr(row.span.start)} → ${formatDateFr(row.span.end)}`} />
        ) : (
          <span className="roadmap-none">Aucune date</span>
        )}
        {row.phases.applicable &&
          row.phases.value
            .filter((p) => p.plannedEnd)
            .map((p) => (
              <span
                key={p.key}
                className={`roadmap-mark roadmap-step${p.late ? ' roadmap-late' : ''}`}
                data-roadmap-step={p.key}
                style={{ left: `${markOf(scale, p.plannedEnd!)}%` }}
                title={`${p.milestoneLabel} : ${formatDateFr(p.plannedEnd)}${p.late ? ' (dépassée)' : ''}`}
              >
                ▲{p.late ? '!' : ''}
              </span>
            ))}
        {row.milestones.map((m) => (
          <span key={m.itemId} className="roadmap-mark roadmap-milestone" data-roadmap-milestone={m.ref} style={{ left: `${markOf(scale, m.date)}%` }} title={`${m.ref} ${m.title} : ${formatDateFr(m.date)}`}>
            ◆
          </span>
        ))}
        <span className="roadmap-today" style={{ left: `${markOf(scale, today)}%` }} />
      </div>
    </li>
  );
}

/** Contenu de l'onglet selon l'état du chargement (rendu pur, essayé seul). */
export function RoadmapBody({ state, onOpen, onConflicts }: { state: RoadmapState; onOpen: (row: PortfolioRoadmapRow) => void; onConflicts?: () => void }) {
  if (state.kind === 'loading') return <Spinner />;
  if (state.kind === 'error') return <ErrorBanner error={state.error} />;
  if (state.kind === 'refused')
    return (
      <p className="muted" data-roadmap="refus">
        Votre rôle ne permet pas de lire la feuille de route du portefeuille.
      </p>
    );
  const d = state.data;
  const scale = scaleOf(d.range);
  return (
    <div className="portfolio-panel roadmap" data-roadmap="feuille">
      <p className="portfolio-summary">
        {plural(d.rows.length, 'projet', 'projets')}. Lecture seule : la feuille de route ne change rien aux projets.
        {d.excluded.count > 0 ? ` ${plural(d.excluded.count, 'projet clôturé ou archivé masqué', 'projets clôturés ou archivés masqués')}.` : ''}
      </p>
      {d.rows.length === 0 ? (
        <p className="muted" data-roadmap="vide">
          Aucun projet à montrer. Créez un projet, ou cochez « Inclure les projets clôturés et archivés ».
        </p>
      ) : (
        <>
          <p className="roadmap-legend muted small" aria-hidden="true">
            <span className="roadmap-legend-bar" /> période des éléments datés · <span className="roadmap-step">▲</span> fin prévue d’une étape (▲! dépassée) ·{' '}
            <span className="roadmap-milestone">◆</span> jalon · <span className="roadmap-legend-today" /> aujourd’hui ({formatDateFr(d.today)})
          </p>
          <div className="roadmap-scale" aria-hidden="true">
            <div className="roadmap-head" />
            <div className="roadmap-months">
              {monthsOf(scale).map((m) => (
                <span key={`${m.full}-${m.left}`} className="roadmap-month" title={m.full} style={{ left: `${m.left}%`, width: `${m.width}%` }}>
                  <span className="roadmap-month-full">{m.full}</span>
                  <span className="roadmap-month-short">{m.short}</span>
                  <span className="roadmap-month-tiny">{m.month}</span>
                </span>
              ))}
            </div>
          </div>
          <ol className="roadmap-rows" aria-label={`Feuille de route, du ${formatDateFr(d.range.start)} au ${formatDateFr(d.range.end)} ; aujourd’hui : ${formatDateFr(d.today)}`}>
            {d.rows.map((r) => (
              <Row key={r.projectId} row={r} scale={scale} today={d.today} onOpen={onOpen} onConflicts={onConflicts} />
            ))}
          </ol>
        </>
      )}
      <Rules rules={d.rules} />
    </div>
  );
}

/** Lecture de la feuille de route : sans le droit, aucun appel (donc aucun refus inscrit) et `null`. */
export const loadRoadmap = (today: string, includeClosed: boolean) => callIfAllowed('portfolio.roadmap', { today, includeClosed });

export function RoadmapPanel({ today, includeClosed, onShowDependencies }: { today: string; includeClosed: boolean; onShowDependencies?: () => void }) {
  const open = useOpenProject();
  const q = useQuery(() => loadRoadmap(today, includeClosed), [today, includeClosed]);
  const state: RoadmapState = q.error ? { kind: 'error', error: q.error } : q.data === undefined ? { kind: 'loading' } : q.data === null ? { kind: 'refused' } : { kind: 'data', data: q.data };
  return <RoadmapBody state={state} onOpen={(r) => open(r.projectId, r.phases.applicable ? 'phases' : 'cockpit')} {...(onShowDependencies ? { onConflicts: onShowDependencies } : {})} />;
}
