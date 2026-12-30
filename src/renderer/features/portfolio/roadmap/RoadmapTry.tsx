/**
 * Essayer un projet plus tôt ou plus tard dans la feuille de route (D-1052, UC-21) : la barre se glisse, de semaine en semaine, ou le cadre « Essayer un
 * déplacement » fait la même chose au clavier. L'effet (dates, dépendances, charge) est calculé par `portfolio.tryShift` ; rien n'est écrit.
 */
import { useRef, useState, type PointerEvent } from 'react';
import type { PortfolioRoadmap, PortfolioRoadmapRow, ProjectShiftTrial } from '../../../../core/contracts/api/portfolio';
import { addDays, formatDateFr } from '../../../../core/domain/dates';
import { call, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Sign } from '../../../components/icons';
import { plural } from '../../../components/text';
import { Button, ErrorBanner, Spinner } from '../../../components/ui';
import { barOf, type RoadmapScale } from './layout';
import './roadmap-try.css';

/** Au plus dix ans, comme le contrat. */
const WEEKS_MAX = 520;

export interface RoadmapTry {
  projectId: string | null;
  weeks: number;
  result: ProjectShiftTrial | null;
  busy: boolean;
  error: ApiError | null;
  set: (projectId: string | null, weeks: number) => void;
}

export function useRoadmapTry(today: string, includeClosed: boolean): RoadmapTry {
  const [at, setAt] = useState<{ projectId: string | null; weeks: number }>({ projectId: null, weeks: 0 });
  const asks = at.projectId !== null && at.weeks !== 0;
  const q = useQuery(() => (asks ? call('portfolio.tryShift', { today, projectId: at.projectId!, days: at.weeks * 7, includeClosed }) : Promise.resolve(null)), [today, includeClosed, at.projectId, at.weeks]);
  // Une réponse d'un essai précédent n'est jamais montrée pour celui-ci.
  const result = asks && q.data && q.data.projectId === at.projectId && q.data.days === at.weeks * 7 ? q.data : null;
  return { ...at, result, busy: asks && result === null && !q.error, error: asks ? (q.error ?? null) : null, set: (projectId, weeks) => setAt({ projectId, weeks: Math.max(-WEEKS_MAX, Math.min(WEEKS_MAX, weeks)) }) };
}

/** L'échelle s'élargit pour montrer le projet là où on l'essaie. */
export function tryRange(d: PortfolioRoadmap, trial: RoadmapTry | undefined): { start: string; end: string } {
  const to = trial?.result?.after;
  if (!to) return d.range;
  return { start: to.start < d.range.start ? to.start : d.range.start, end: to.end > d.range.end ? to.end : d.range.end };
}

export const weeksText = (weeks: number): string => `${plural(Math.abs(weeks), 'semaine', 'semaines')} plus ${weeks < 0 ? 'tôt' : 'tard'}`;
const spanText = (s: { start: string; end: string } | null): string => (s ? `du ${formatDateFr(s.start)} au ${formatDateFr(s.end)}` : 'sans date');

/** Barre d'un projet ; avec `trial`, elle se glisse et montre l'endroit essayé. Un clic sans glisser ouvre le projet, comme avant. */
export function TryBar({ row, scale, title, trial }: { row: { projectId: string; span: { start: string; end: string } }; scale: RoadmapScale; title: string; trial?: RoadmapTry | undefined }) {
  const [drag, setDrag] = useState<number | null>(null);
  const from = useRef<{ x: number; perDay: number; weeks: number } | null>(null);
  const place = barOf(scale, row.span);
  const mine = trial?.projectId === row.projectId ? trial : null;
  const weeks = drag ?? mine?.weeks ?? 0;
  const shown = weeks === 0 ? null : drag === null && mine?.result ? mine.result.after : { start: addDays(row.span.start, weeks * 7), end: addDays(row.span.end, weeks * 7) };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const track = e.currentTarget.parentElement?.getBoundingClientRect().width ?? 0;
    if (e.button !== 0 || track === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: e.clientX, perDay: track / scale.days, weeks: mine?.weeks ?? 0 };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = from.current;
    if (!f || (drag === null && Math.abs(e.clientX - f.x) < 4)) return;
    setDrag(Math.max(-WEEKS_MAX, Math.min(WEEKS_MAX, f.weeks + Math.round((e.clientX - f.x) / f.perDay / 7))));
  };
  const dragged = useRef(false);
  const up = () => {
    from.current = null;
    if (drag === null) return;
    dragged.current = true;
    trial?.set(row.projectId, drag);
    setDrag(null);
  };
  const cancel = () => {
    from.current = null;
    setDrag(null);
  };
  const handlers = trial
    ? {
        onPointerDown: down,
        onPointerMove: move,
        onPointerUp: up,
        onPointerCancel: cancel,
        onClick: (e: { stopPropagation: () => void }) => {
          if (dragged.current) e.stopPropagation();
          dragged.current = false;
        },
      }
    : {};
  const tried = shown ? barOf(scale, shown) : null;
  return (
    <>
      <div className={`roadmap-bar${trial ? ' roadmap-bar-free' : ''}${tried ? ' is-left' : ''}`} data-roadmap-bar="" style={{ left: `${place.left}%`, width: `${place.width}%` }} title={trial ? `${title}. Glissez pour essayer d’autres dates.` : title} {...handlers} />
      {tried && (
        <div className="roadmap-bar roadmap-bar-tried" data-roadmap-tried="" style={{ left: `${tried.left}%`, width: `${tried.width}%` }}>
          {drag !== null && <span className="roadmap-tried-tip">{weeks === 0 ? 'Dates actuelles' : weeksText(weeks)}</span>}
        </div>
      )}
    </>
  );
}

/** « 1 date limite dépassée et 2 dates imposées non tenues » (D-1242). */
export function limitsText(limits: ProjectShiftTrial['limits']): string {
  const late = limits.filter((l) => l.kind === 'deadline').length;
  const held = limits.length - late;
  return [late > 0 ? plural(late, 'date limite serait dépassée', 'dates limites seraient dépassées') : '', held > 0 ? plural(held, 'date imposée ne serait plus tenue', 'dates imposées ne seraient plus tenues') : ''].filter(Boolean).join(' et ');
}

function Effect({ r }: { r: ProjectShiftTrial }) {
  return (
    <ul className="roadmap-try-effect" data-testid="roadmap-try-effect">
      <li>
        {r.after && r.before && r.after.end !== r.before.end ? (
          <>
            Fin le <strong>{formatDateFr(r.after.end)}</strong>, au lieu du {formatDateFr(r.before.end)}.
          </>
        ) : (
          <>La fin ne change pas : {spanText(r.after)}.</>
        )}{' '}
        {plural(r.moved, 'élément déplacé', 'éléments déplacés')}
        {r.held > 0 ? `, ${plural(r.held, 'déjà commencé ou terminé garde ses dates', 'déjà commencés ou terminés gardent leurs dates')}` : ''}.
      </li>
      {r.past > 0 && (
        <li>
          <Sign kind="warning" /> {plural(r.past, 'élément pas encore commencé débuterait', 'éléments pas encore commencés débuteraient')} avant aujourd’hui.
        </li>
      )}
      {r.unread > 0 && <li>{plural(r.unread, 'élément n’a pas pu être déplacé', 'éléments n’ont pas pu être déplacés')} : jours de travail illisibles ou date trop lointaine.</li>}
      {r.broken.length === 0 ? (
        <li>
          Toutes les dépendances qui tiennent aujourd’hui tiendraient.{r.mended > 0 ? ` ${plural(r.mended, 'conflit disparaîtrait', 'conflits disparaîtraient')}.` : ''}
        </li>
      ) : (
        <li>
          <Sign kind="warning" /> <strong>{plural(r.broken.length, 'dépendance ne tiendrait plus', 'dépendances ne tiendraient plus')}</strong>
          {r.mended > 0 ? `, ${plural(r.mended, 'conflit disparaîtrait', 'conflits disparaîtraient')}` : ''}.
          <ul>
            {r.broken.slice(0, 5).map((b) => (
              <li key={b.linkId}>{b.message}</li>
            ))}
            {r.broken.length > 5 && <li>Et {r.broken.length - 5} de plus.</li>}
          </ul>
        </li>
      )}
      {r.limits.length > 0 && (
        <li>
          <Sign kind="warning" /> <strong>{limitsText(r.limits)}</strong>.
          <ul>
            {r.limits.slice(0, 5).map((l) => (
              <li key={`${l.kind} ${l.itemId}`}>{l.message}</li>
            ))}
            {r.limits.length > 5 && <li>Et {r.limits.length - 5} de plus.</li>}
          </ul>
        </li>
      )}
      {r.limitsKept > 0 && <li>{plural(r.limitsKept, 'date limite ou imposée, dépassée aujourd’hui, serait tenue', 'dates limites ou imposées, dépassées aujourd’hui, seraient tenues')}.</li>}
      {r.overloads.length === 0 ? (
        <li>Aucune surcharge de plus.{r.relieved > 0 ? ` ${plural(r.relieved, 'surcharge disparaîtrait', 'surcharges disparaîtraient')}.` : ''}</li>
      ) : (
        <li>
          <Sign kind="warning" /> <strong>{plural(r.overloads.length, 'personne passerait en surcharge', 'personnes passeraient en surcharge')}</strong>
          {r.relieved > 0 ? `, ${plural(r.relieved, 'autre surcharge disparaîtrait', 'autres surcharges disparaîtraient')}` : ''}.
          <ul>
            {r.overloads.slice(0, 5).map((o) => (
              <li key={`${o.unit} ${o.resource}`}>
                {o.resource} : {o.periods.slice(0, 4).join(', ')}
                {o.periods.length > 4 ? ` et ${plural(o.periods.length - 4, 'autre semaine', 'autres semaines')}` : ''}
              </li>
            ))}
            {r.overloads.length > 5 && <li>Et {r.overloads.length - 5} de plus.</li>}
          </ul>
        </li>
      )}
    </ul>
  );
}

/** Cadre de l'essai : le projet, les semaines, l'effet. Fermé, un seul bouton. */
export function TryPanel({ rows, trial }: { rows: readonly PortfolioRoadmapRow[]; trial: RoadmapTry }) {
  const free = rows.filter((r) => r.status === 'active' && r.span);
  if (free.length === 0) return null;
  const at = free.find((r) => r.projectId === trial.projectId);
  if (!at)
    return (
      <p>
        <Button size="sm" onClick={() => trial.set(free[0]!.projectId, 0)} data-testid="roadmap-try-open">
          Essayer un déplacement
        </Button>{' '}
        <span className="muted small">Ou glissez la barre d’un projet : l’application montre l’effet, sans rien changer.</span>
      </p>
    );
  return (
    <section className="roadmap-try" aria-label="Essai d’un déplacement" data-testid="roadmap-try">
      <div className="roadmap-try-line">
        <label>
          Projet{' '}
          <select value={at.projectId} onChange={(e) => trial.set(e.target.value, 0)} data-testid="roadmap-try-project">
            {free.map((r) => (
              <option key={r.projectId} value={r.projectId}>
                {r.code ? `${r.code} — ${r.name}` : r.name}
              </option>
            ))}
          </select>
        </label>
        <Button size="sm" onClick={() => trial.set(at.projectId, trial.weeks - 1)}>
          Une semaine plus tôt
        </Button>
        <Button size="sm" onClick={() => trial.set(at.projectId, trial.weeks + 1)}>
          Une semaine plus tard
        </Button>
        <strong data-testid="roadmap-try-weeks">{trial.weeks === 0 ? 'Dates actuelles' : weeksText(trial.weeks)}</strong>
        <Button size="sm" onClick={() => trial.set(null, 0)} data-testid="roadmap-try-close">
          Arrêter l’essai
        </Button>
      </div>
      <ErrorBanner error={trial.error} title="L’essai n’a pas pu être calculé." />
      <div role="status">
        {trial.busy && <Spinner label="Calcul de l’effet…" />}
        {trial.result && <Effect r={trial.result} />}
      </div>
      <p className="muted small">Rien n’est écrit. Pour déplacer vraiment le projet, ouvrez son planning.</p>
    </section>
  );
}
