/**
 * Onglet « Feuille de route » du Portefeuille (BAO-17, D-259 ; UC-21) : une ligne par projet vu, barre de la période,
 * fins prévues des étapes (▲), jalons datés (◆), repère « aujourd'hui », nombre de dépendances en conflit. Lecture seule.
 * Marques distinguées par leur forme et leur texte, jamais par la seule couleur ; dessin de la « Frise » du tableau de bord et
 * du planning (barres pleines, trait et pastille « Aujourd'hui »), en HTML et CSS, sans ECharts. Chaque ligne a sa phrase pour le lecteur d'écran ; le nom du projet est un bouton
 * (clic ou Entrée) qui ouvre le projet. Lecture par `call`.
 */
import { qualifiedRef } from '../../../../core/domain/qualified-ref';
import { useId, type CSSProperties } from 'react';
import type { PortfolioRoadmap, PortfolioRoadmapRow } from '../../../../core/contracts/api/portfolio';
import { formatDateFr } from '../../../../core/domain/dates';
import { ROADMAP_PHASES_NOT_READ } from '../../../../core/portfolio/roadmap';
import { call, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { ErrorBanner, Spinner } from '../../../components/ui';
import { ProjectName, Rules, useOpenProject } from '../shared';
import { bandOf, markOf, monthsOf, rowSentence, scaleOf, type RoadmapScale } from './layout';
import { TryBar, TryPanel, tryRange, useRoadmapTry, type RoadmapTry } from './RoadmapTry';
import { Sign } from '../../../components/icons';
import { freezeCovers } from '../../../../core/portfolio/releases';
import { freezeWhen } from '../releases/release-text';
import './roadmap.css';
import './roadmap-mois.css';

export type RoadmapState = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'data'; data: PortfolioRoadmap };

/** « du … au … », un seul jour écrit une seule fois. */
const spanText = (span: { start: string; end: string }) => (span.start === span.end ? formatDateFr(span.start) : `${formatDateFr(span.start)} → ${formatDateFr(span.end)}`);
const STATUS_WORD: Record<string, string> = { closed: 'clôturé', archived: 'archivé' };

type RoadmapFreeze = NonNullable<PortfolioRoadmap['freezes']>[number];

function Row({ row, scale, today, freezes, trial, onOpen, onConflicts }: { trial?: RoadmapTry | undefined; row: PortfolioRoadmapRow; scale: RoadmapScale; today: string; freezes: readonly RoadmapFreeze[]; onOpen: (row: PortfolioRoadmapRow) => void; onConflicts?: (() => void) | undefined }) {
  const id = useId();
  const status = STATUS_WORD[row.status];
  return (
    <li className="roadmap-row" data-roadmap-row={row.name}>
      <div className="roadmap-head">
        <button type="button" className="link-button roadmap-name" onClick={() => onOpen(row)} aria-describedby={`${id}-texte`}>
          <ProjectName code={row.code} name={row.name} />
        </button>
        {status && <span className="portfolio-flag">{status}</span>}
        <div className="muted small roadmap-dates">
          {row.span ? spanText(row.span) : 'Aucune date'}
          {!row.phases.applicable && row.phases.reason === ROADMAP_PHASES_NOT_READ ? ` · ${ROADMAP_PHASES_NOT_READ}` : ''}
        </div>
        {row.dependencyConflicts > 0 &&
          (onConflicts ? (
            <button type="button" className="link-button roadmap-conflicts" onClick={onConflicts}>
              <Sign kind="warning" /> {plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')}
            </button>
          ) : (
            <span className="roadmap-conflicts"><Sign kind="warning" /> {plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')}</span>
          ))}
        <p id={`${id}-texte`} className="sr-only">
          {rowSentence(row, freezes)}
        </p>
      </div>
      {/* Dessin seulement : la phrase ci-dessus dit la même chose au lecteur d'écran. Clic : ouvre le projet. */}
      <div className="roadmap-track" aria-hidden="true" onClick={() => onOpen(row)}>
        {freezes.map((f) => (
          <span key={f.id} className="roadmap-freeze" data-roadmap-freeze={f.title} style={{ left: `${bandOf(scale, f).left}%`, width: `${bandOf(scale, f).width}%` }} title={`Période interdite : ${f.title}, ${freezeWhen(f)}`} />
        ))}
        <span className="roadmap-today" style={{ left: `${markOf(scale, today)}%` }} />
        {row.span ? (
          <TryBar row={{ projectId: row.projectId, span: row.span }} scale={scale} title={spanText(row.span)} trial={row.status === 'active' ? trial : undefined} />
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
          <span key={m.itemId} className="roadmap-mark roadmap-milestone" data-roadmap-milestone={m.ref} style={{ left: `${markOf(scale, m.date)}%` }} title={`${qualifiedRef(row, m.ref)} ${m.title} : ${formatDateFr(m.date)}`}>
            ◆
          </span>
        ))}
      </div>
    </li>
  );
}

/** Contenu de l'onglet selon l'état du chargement (rendu pur, essayé seul). */
export function RoadmapBody({ state, trial, onOpen, onConflicts }: { state: RoadmapState; trial?: RoadmapTry | undefined; onOpen: (row: PortfolioRoadmapRow) => void; onConflicts?: () => void }) {
  if (state.kind === 'loading') return <Spinner />;
  if (state.kind === 'error') return <ErrorBanner error={state.error} />;
  const d = state.data;
  const scale = scaleOf(tryRange(d, trial));
  const freezes = d.freezes ?? [];
  return (
    <div className="portfolio-panel roadmap" data-roadmap="feuille">
      <p className="portfolio-summary muted">
        {plural(d.rows.length, 'projet', 'projets')}. Lecture seule : la feuille de route ne change rien aux projets.
        {d.excluded.count > 0 ? ` ${plural(d.excluded.count, 'projet clôturé ou archivé masqué', 'projets clôturés ou archivés masqués')}.` : ''}
      </p>
      {trial && <TryPanel rows={d.rows} trial={trial} />}
      {d.rows.length === 0 ? (
        <p className="muted" data-roadmap="vide">
          Aucun projet à montrer. Créez un projet, ou cochez « Inclure les projets clôturés et archivés ».
        </p>
      ) : (
        <>
          <p className="roadmap-legend muted small" aria-hidden="true">
            <span className="roadmap-legend-bar" /> période des éléments datés · <span className="roadmap-step">▲</span> fin prévue d’une étape (▲! dépassée) ·{' '}
            <span className="roadmap-milestone">◆</span> jalon
            {freezes.length > 0 && (
              <>
                {' '}
                · <span className="roadmap-legend-freeze" /> période sans mise en production
              </>
            )}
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
              <strong className="roadmap-now" title={formatDateFr(d.today)} style={{ '--roadmap-now': `${markOf(scale, d.today)}%` } as CSSProperties}>
                Aujourd’hui
              </strong>
            </div>
          </div>
          <ol className="cockpit-list roadmap-rows" aria-label={`Feuille de route, du ${formatDateFr(d.range.start)} au ${formatDateFr(d.range.end)} ; aujourd’hui : ${formatDateFr(d.today)}`}>
            {d.rows.map((r) => (
              <Row key={r.projectId} row={r} scale={scale} today={d.today} freezes={r.status === 'active' ? freezes.filter((f) => freezeCovers(f, r.projectId)) : []} trial={trial} onOpen={onOpen} onConflicts={onConflicts} />
            ))}
          </ol>
        </>
      )}
      <Rules rules={d.rules} />
    </div>
  );
}

/** Lecture de la feuille de route. */
export const loadRoadmap = (today: string, includeClosed: boolean) => call('portfolio.roadmap', { today, includeClosed });

export function RoadmapPanel({ today, includeClosed, onShowDependencies }: { today: string; includeClosed: boolean; onShowDependencies?: () => void }) {
  const open = useOpenProject();
  const q = useQuery(() => loadRoadmap(today, includeClosed), [today, includeClosed]);
  const trial = useRoadmapTry(today, includeClosed);
  const state: RoadmapState = q.error ? { kind: 'error', error: q.error } : q.data === undefined ? { kind: 'loading' } : { kind: 'data', data: q.data };
  return <RoadmapBody state={state} trial={trial} onOpen={(r) => open(r.projectId, r.phases.applicable ? 'phases' : 'cockpit')} {...(onShowDependencies ? { onConflicts: onShowDependencies } : {})} />;
}
