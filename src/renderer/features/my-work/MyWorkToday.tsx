/**
 * « À faire aujourd'hui » de « Mon travail » (D-454, audit de simplicité ; ERG-15, audit du 21/12/2026).
 *
 * Une seule partie de l'écran, en deux listes : ce qui est en retard ou à rendre aujourd'hui sous le titre « À faire aujourd'hui »,
 * puis le reste des sept jours sous « Plus tard cette semaine ». Le titre ne promet donc plus des dates à venir. Douze lignes au plus
 * pour les deux listes ensemble ; le surplus de chaque famille s'ouvre en entier (UI-09). Données déjà chargées par `data.ts`.
 */
import type { ReactNode } from 'react';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { Button } from '../../components/ui';
import { rowMeta, type MyWorkRow } from './data';

/** Nombre de lignes montrées, les deux listes ensemble. */
const SHOWN = 12;

type Line = { kind: 'overdue' | 'week'; row: MyWorkRow };

export function TodaySection({
  today,
  overdue,
  week,
  mineTail,
  onOpen,
  onFull,
  children,
}: {
  /** Jour du chargement (AAAA-MM-JJ). */
  today: string | undefined;
  overdue: MyWorkRow[];
  /** Éléments à échéance d'aujourd'hui à dans six jours, par date. */
  week: MyWorkRow[];
  mineTail: string;
  onOpen: (projectId: string, itemId: string) => void;
  /** Ouvre la liste complète d'une famille. */
  onFull: (kind: 'overdue' | 'week') => void;
  /** Suite de la partie (« À venir »). */
  children?: ReactNode;
}) {
  const dueToday = week.filter(({ e }) => e.date === today);
  const later = week.filter(({ e }) => e.date !== today);
  const now: Line[] = [...overdue.map((row) => ({ kind: 'overdue' as const, row })), ...dueToday.map((row) => ({ kind: 'week' as const, row }))];
  const shownNow = now.slice(0, SHOWN);
  const shownLater = later.slice(0, SHOWN - shownNow.length);
  const moreOverdue = overdue.length > SHOWN;
  const moreWeek = shownNow.length - Math.min(overdue.length, SHOWN) + shownLater.length < week.length;
  const line = ({ kind, row }: Line) => (
    <li key={row.e.id} className="cockpit-entry" data-item-ref={row.e.ref} data-today={kind}>
      <button type="button" className="link-button" onClick={() => onOpen(row.p.project.id, row.e.id)}>
        <span className="ref">{qualifiedRef(row.p.project, row.e.ref)}</span> {row.e.title}
      </button>
      <span className="small muted">
        {kind === 'overdue' && <strong className="my-work-late">En retard · </strong>}
        {rowMeta(kind, row)}
      </span>
    </li>
  );
  const weekButton = moreWeek && (
    <li className="cockpit-entry">
      <Button variant="ghost" size="sm" onClick={() => onFull('week')}>
        Voir les {week.length} éléments
        <span className="sr-only"> à faire cette semaine</span>
      </Button>
    </li>
  );
  return (
    <section className="my-work-today" aria-labelledby="my-work-today-title" data-cockpit="my-work-today">
      <h2 id="my-work-today-title">
        À faire aujourd’hui
        <span className="cockpit-count">{now.length}</span>
      </h2>
      {now.length === 0 ? (
        <p className="muted small">
          {later.length === 0 ? `Aucun élément en retard ni à faire cette semaine${mineTail}.` : `Aucun élément en retard ni à faire aujourd’hui${mineTail}.`}
        </p>
      ) : (
        <ul className="cockpit-list my-work-today-list">
          {shownNow.map(line)}
          {moreOverdue && (
            <li className="cockpit-entry">
              <Button variant="ghost" size="sm" onClick={() => onFull('overdue')}>
                Voir les {overdue.length} éléments
                <span className="sr-only"> en retard</span>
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
      {children}
    </section>
  );
}
