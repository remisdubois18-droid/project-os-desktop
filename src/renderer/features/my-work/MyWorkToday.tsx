/**
 * « À faire aujourd'hui » de « Mon travail » (D-454, audit de simplicité ; ERG-15, audit du 21/12/2026).
 *
 * Une seule partie de l'écran, en deux listes : ce qui est à rendre aujourd'hui ou en retard sous le titre « À faire aujourd'hui »,
 * puis le reste des sept jours sous « Plus tard cette semaine ». Le titre ne promet donc plus des dates à venir. Douze lignes au plus
 * pour les deux listes ensemble ; le surplus de chaque famille s'ouvre en entier (UI-09). De vieux retards ne cachent jamais le travail
 * du jour (D-1505) : le jour d'abord, puis les retards du plus récent au plus ancien, et des lignes gardées pour la suite de la semaine.
 * Données déjà chargées par `data.ts`.
 */
import type { ReactNode } from 'react';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { weekdayOf } from '../../components/dates';
import { plural } from '../../components/text';
import { Button } from '../../components/ui';
import { ItemCheck, PostponeLate, RowMenu } from './ItemGestures';
import { rowMeta, type MyWorkRow } from './data';
import { useLateCount } from '../../components/late-days';
import { lateText } from '../../../core/domain/late-days';

/** Nombre de lignes montrées, les deux listes ensemble. */
const SHOWN = 12;
/** Lignes gardées pour « Plus tard cette semaine » quand la première liste est longue. */
const LATER_KEPT = 4;

const NONE: ReadonlySet<string> = new Set();

type Line = { kind: 'overdue' | 'week'; row: MyWorkRow };

export function TodaySection({
  today,
  offAhead,
  overdue: allOverdue,
  week: allWeek,
  hasBlocked = false,
  lateShown = true,
  planned = NONE,
  mineTail,
  onOpen,
  onFull,
  children,
}: {
  /** Jour du chargement (AAAA-MM-JJ). */
  today: string | undefined;
  /** Jours non travaillés à venir (`MyWork.offAhead`). */
  offAhead?: readonly string[] | undefined;
  overdue: MyWorkRow[];
  /** Éléments à échéance d'aujourd'hui à dans six jours, par date. */
  week: MyWorkRow[];
  /** Des éléments bloqués sont montrés plus haut (`MyWorkBlocked.tsx`) : `withoutBlocked` les a retirés des deux listes, et la phrase vide le dit. */
  hasBlocked?: boolean;
  /** La famille des retards est affichée ; masquée, la phrase vide n'en dit rien. */
  lateShown?: boolean;
  /** Éléments déjà dans le plan du jour, montré au-dessus : ils ne sont pas listés deux fois. */
  planned?: ReadonlySet<string>;
  mineTail: string;
  onOpen: (projectId: string, itemId: string) => void;
  /** Ouvre la liste complète d'une famille. */
  onFull: (kind: 'overdue' | 'week') => void;
  /** Suite de la partie (« À venir »). */
  children?: ReactNode;
}) {
  const overdue = allOverdue.filter(({ e }) => !planned.has(e.id));
  const week = allWeek.filter(({ e }) => !planned.has(e.id));
  const inPlan = allOverdue.length + allWeek.length - overdue.length - week.length;
  const byDate = (a: MyWorkRow, b: MyWorkRow) => (a.e.date ?? '').localeCompare(b.e.date ?? '');
  const free = [...week].sort(byDate);
  const dueToday = free.filter(({ e }) => e.date === today);
  const later = free.filter(({ e }) => e.date !== today);
  const lateRows = [...overdue].sort((a, b) => byDate(b, a)); // le retard le plus récent d'abord, tous projets réunis
  const now: Line[] = [...dueToday.map((row) => ({ kind: 'week' as const, row })), ...lateRows.map((row) => ({ kind: 'overdue' as const, row }))];
  const countLate = useLateCount();
  const shownNow = now.slice(0, SHOWN - Math.min(later.length, LATER_KEPT));
  const shownLater = later.slice(0, SHOWN - shownNow.length);
  const shownToday = Math.min(dueToday.length, shownNow.length);
  const moreOverdue = shownNow.length - shownToday < lateRows.length;
  const moreWeek = shownToday + shownLater.length < free.length;
  const line = ({ kind, row }: Line) => {
    const late = today && row.e.date ? countLate(row.e.date, today, row.e.assignee, row.p.project.id) : null;
    return (
    <li key={row.e.id} className={`cockpit-entry${row.p.def ? ' has-gestures' : ''}`} data-item-ref={row.e.ref} data-today={kind}>
      {row.p.def && <ItemCheck projectId={row.p.project.id} def={row.p.def} itemId={row.e.id} checkable={row.p.checkable?.has(row.e.id) ?? false} name={qualifiedRef(row.p.project, row.e.ref)} checked={false} />}
      <button type="button" className="link-button" onClick={() => onOpen(row.p.project.id, row.e.id)}>
        <span className="ref">{qualifiedRef(row.p.project, row.e.ref)}</span> {row.e.title}
      </button>
      {kind === 'overdue' && (
        <strong className="my-work-late">
          {late && late.days > 0 && <span>{lateText(late)}</span>}
          <span className={late && late.days > 0 ? 'sr-only' : undefined}>En retard · </span>
        </strong>
      )}
      {kind === 'week' && row.e.date && <strong className="my-work-when">{row.e.date === today ? 'Aujourd’hui' : weekdayOf(row.e.date)}</strong>}
      <span className="small muted my-work-meta">{rowMeta(kind, row)}</span>
      {today && <RowMenu row={row} today={today} off={offAhead} />}
    </li>
    );
  };
  const weekButton = moreWeek && (
    <li className="cockpit-entry">
      <Button variant="ghost" size="sm" onClick={() => onFull('week')}>
        Voir les {week.length} éléments
        {later.length > 0 && dueToday.length > 0 ? ' de la semaine, aujourd’hui compris' : ' de la semaine'}
      </Button>
    </li>
  );
  return (
    <section className="my-work-today" aria-labelledby="my-work-today-title" data-cockpit="my-work-today">
      <h2 id="my-work-today-title">
        À faire aujourd’hui
        <span className="cockpit-count">{now.length}</span>
        {dueToday.length > 0 && lateRows.length > 0 && <span className="small muted my-work-now-late">dont {lateRows.length} en retard</span>}
        {today && <PostponeLate rows={lateRows} today={today} off={offAhead} />}
      </h2>
      {now.length === 0 ? (
        <p className="muted small">
          {!lateShown ? `Rien à faire aujourd’hui${mineTail}.` : hasBlocked ? `Rien d’autre en retard ni à faire aujourd’hui${mineTail}.` : later.length === 0 ? `Aucun élément en retard ni à faire cette semaine${mineTail}.` : `Aucun élément en retard ni à faire aujourd’hui${mineTail}.`}
        </p>
      ) : (
        <ul className="cockpit-list my-work-today-list">
          {shownNow.map(line)}
          {moreOverdue && (
            <li className="cockpit-entry">
              <Button variant="ghost" size="sm" onClick={() => onFull('overdue')}>
                Voir les {overdue.length} éléments
                {' en retard'}
              </Button>
            </li>
          )}
          {later.length === 0 && weekButton}
        </ul>
      )}
      {later.length > 0 && (
        <>
          <h3 id="my-work-later-title" className="my-work-later-title">
            Plus tard cette semaine
            <span className="cockpit-count">{later.length}</span>
          </h3>
          <ul className="cockpit-list my-work-later-list" aria-labelledby="my-work-later-title">
            {shownLater.map((row) => line({ kind: 'week', row }))}
            {weekButton}
          </ul>
        </>
      )}
      {inPlan > 0 && <p className="muted small">{plural(inPlan, 'autre élément est', 'autres éléments sont')} dans votre plan du jour.</p>}
      {children}
    </section>
  );
}
