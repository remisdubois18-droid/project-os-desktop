/**
 * Rubrique « Toutes les tâches » du Portefeuille (D-614 à D-616) : le travail de tous les projets actifs en Kanban, en calendrier et en planning.
 * La fiche s'ouvre dans son projet et se referme ici. L'affichage et les filtres restent en place tant que l'application est ouverte.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dueMatches, type CommonView, type DueFilter } from '../../../core/domain/all-tasks';
import { toIsoDate } from '../../../core/domain/dates';
import { projectPrefix } from '../../../core/domain/qualified-ref';
import { searchFold } from '../../../core/domain/search-text';
import { call } from '../../api/client';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { useCreateProject } from '../projects/use-create-project';
import { sectionAnchorOf, useNavigation } from '../../shell/navigation';
import '../projects/gantt/gantt-switch.css';
import { StatusRepeatWatcher } from '../projects/status-repeat/StatusRepeatWatcher';
import { AllTasksBoard } from './AllTasksBoard';
import { AllTasksCalendar } from './AllTasksCalendar';
import { AllTasksTimeline } from './AllTasksTimeline';
import { forView, useAllTasks, type ProjectTasks } from './data';

interface Filters {
  project: string;
  person: string;
  due: DueFilter;
  text: string;
  byProject: boolean;
}
const NO_FILTER: Filters = { project: '', person: '', due: 'all', text: '', byProject: false };
const NOBODY = '\u0000';
const VIEWS: readonly { key: CommonView; label: string; lead: string }[] = [
  { key: 'kanban', label: 'Kanban', lead: 'Les tâches de tous vos projets actifs. Déplacer une carte change son statut dans son projet.' },
  { key: 'calendar', label: 'Calendrier', lead: 'Les dates de tous vos projets actifs. Déplacer un élément change sa date dans son projet.' },
  { key: 'timeline', label: 'Planning', lead: 'Les périodes de tous vos projets actifs, projet par projet.' },
];
let remembered: Filters = NO_FILTER;
let rememberedView: CommonView = 'kanban';
/** Ce qui reçoit le focus au retour d'une fiche si son élément n'est pas dessiné. */
let openedFrom: string | undefined;

/** Ce que reçoit chaque affichage. */
export interface CommonViewProps {
  /** Projets et éléments que les filtres gardent ; un projet sans rien à montrer n'y est pas. */
  projects: readonly ProjectTasks[];
  /** Tous les projets lus, avec les éléments de cet affichage. */
  everyProject: readonly ProjectTasks[];
  today: string;
  /** Ligne d'outils : les filtres communs, puis les réglages propres à l'affichage. */
  tools: (own?: ReactNode) => ReactNode;
  /** Ouvre la fiche. `from` : sélecteur du bouton qui y a mené, repris au retour si l'élément lui-même n'est pas dessiné. */
  onOpen: (projectId: string, itemId: string, from?: string) => void;
  /** Élément dont la fiche vient de se refermer : sa tranche est dessinée d'emblée. */
  back: string | null;
}

function filtered(projects: readonly ProjectTasks[], f: Filters, today: string): ProjectTasks[] {
  const words = searchFold(f.text).split(/\s+/).filter(Boolean);
  return projects.flatMap((p) => {
    if (f.project && p.project.id !== f.project) return [];
    const tasks = p.tasks.filter((t) => {
      if (f.person && (f.person === NOBODY ? t.person !== null : t.person !== f.person)) return false;
      if (!dueMatches(f.due, t.due, t.late, today)) return false;
      if (words.length === 0) return true;
      const text = searchFold(`${projectPrefix(p.project)} ${t.item.ref} ${t.item.title}`);
      return words.every((w) => text.includes(w));
    });
    return tasks.length > 0 ? [{ ...p, tasks }] : [];
  });
}

export function AllTasksPage() {
  const { navigate, route } = useNavigation();
  const q = useAllTasks();
  const create = useCreateProject();
  const [filters, setFilters] = useState(remembered);
  const [view, setView] = useState(rememberedView);
  const change = (next: Partial<Filters>) => {
    remembered = { ...filters, ...next };
    setFilters(remembered);
  };
  const read = q.data?.projects;
  const today = toIsoDate(new Date());
  const all = useMemo(() => read && forView(read, view), [read, view]);
  const [back, setBack] = useState(() => sectionAnchorOf(route, 'all-tasks'));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!all || back === null) return;
    setBack(null);
    // Un geste fait pendant la lecture passe avant : le focus n'est rendu que si personne ne l'a.
    if (document.activeElement && document.activeElement !== document.body) return;
    const find = (selector: string) => document.querySelector<HTMLElement>(`.all-tasks ${selector}`);
    const trigger = find(`[data-item-id="${CSS.escape(back)}"] :is(.kanban-card-open, .calendar-chip, .calendar-list button, .link-button)`) ?? (openedFrom ? find(openedFrom) : null);
    trigger?.scrollIntoView({ block: 'center', inline: 'nearest' });
    (trigger ?? heading.current)?.focus({ preventScroll: true });
  }, [all, back]);
  const shown = useMemo(() => filtered(all ?? [], filters, today), [all, filters, today]);
  const people = useMemo(() => [...new Set((all ?? []).flatMap((p) => p.tasks.flatMap((t) => (t.person ? [t.person] : []))))].sort((a, b) => a.localeCompare(b, 'fr')), [all]);
  const total = (all ?? []).reduce((n, p) => n + p.tasks.length, 0);
  const count = shown.reduce((n, p) => n + p.tasks.length, 0);
  // Un projet clôturé depuis, ou une personne qui n'a plus de tâche : le filtre garde un choix lisible.
  const lostProject = filters.project !== '' && all !== undefined && !all.some((p) => p.project.id === filters.project);
  const lostPerson = filters.person !== '' && filters.person !== NOBODY && !people.includes(filters.person);
  const active = filters.project !== '' || filters.person !== '' || filters.due !== 'all' || filters.text.trim() !== '';
  const counted = (n: number) => (view === 'kanban' ? plural(n, 'tâche', 'tâches') : plural(n, 'élément', 'éléments'));

  // Chaque filtre dit ce qu'il filtre par son premier choix : tous tiennent sur une ligne, sans titre au-dessus.
  const tools = (own?: ReactNode) => (
    <div className="all-tasks-filters" role="group" aria-label="Filtrer les tâches">
      <select aria-label="Projet" value={filters.project} onChange={(e) => change({ project: e.target.value })}>
        <option value="">Tous les projets</option>
        {lostProject && <option value={filters.project}>Projet absent de cette page</option>}
        {(all ?? []).map((p) => (
          <option key={p.project.id} value={p.project.id}>
            {p.project.name}
          </option>
        ))}
      </select>
      <select aria-label="Responsable" value={filters.person} onChange={(e) => change({ person: e.target.value })}>
        <option value="">Tout le monde</option>
        <option value={NOBODY}>Sans responsable</option>
        {lostPerson && <option value={filters.person}>{filters.person}</option>}
        {people.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <select aria-label="Échéance" value={filters.due} onChange={(e) => change({ due: e.target.value as DueFilter })}>
        <option value="all">Toutes les échéances</option>
        <option value="late">En retard</option>
        <option value="week">Dans les 7 jours</option>
        <option value="none">Sans échéance</option>
      </select>
      <input type="search" aria-label="Rechercher" placeholder="Rechercher" value={filters.text} onChange={(e) => change({ text: e.target.value })} />
      {active && (
        <Button variant="ghost" size="sm" onClick={() => change({ ...NO_FILTER, byProject: filters.byProject })}>
          Tout montrer
        </Button>
      )}
      <span className="muted small" role="status" data-testid="all-tasks-count">
        {active ? `${count} sur ${counted(total)}` : counted(total)}
      </span>
      {own && <div className="all-tasks-own">{own}</div>}
    </div>
  );
  const onOpen: CommonViewProps['onOpen'] = (projectId, itemId, from) => {
    openedFrom = from;
    navigate({ kind: 'project', projectId, itemId, returnTo: 'all-tasks' });
  };
  const props: CommonViewProps = { projects: shown, everyProject: all ?? [], today, tools, onOpen, back };

  return (
    <div className="page all-tasks">
      {create.dialog}
      <header className="page-header">
        <div>
          <h1 ref={heading} tabIndex={-1}>Toutes les tâches</h1>
          <p className="muted">{VIEWS.find((v) => v.key === view)!.lead}</p>
        </div>
        <div className="page-header-actions">
        {count > 0 && (
          <ScreenExportButton
            testId="all-tasks"
            title="Exporter les tâches"
            intro={`Ce que la page montre (${counted(count)}) : projet, statut, responsable, début et échéance.`}
            notes={['Les filtres de la page s’appliquent au fichier.']}
            formatDetails={{ xlsx: 'classeur d’une feuille, avec de vraies dates' }}
            fileStem={`taches-${today}`}
            onExport={(format, target) =>
              call('documents.exportSheet', { sheet: { kind: 'tasks', projects: shown.map((p) => ({ projectId: p.project.id, ids: p.tasks.map((t) => t.item.id) })) }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })
            }
          />
        )}
        <div className="gantt-switch" role="radiogroup" aria-label="Affichage des tâches">
          {VIEWS.map((v) => (
            <label key={v.key} className={`gantt-switch-option${v.key === view ? ' is-checked' : ''}`}>
              <input
                type="radio"
                name="all-tasks-view"
                checked={v.key === view}
                onChange={() => {
                  rememberedView = v.key;
                  setView(v.key);
                }}
              />
              <span>{v.label}</span>
            </label>
          ))}
        </div>
        </div>
      </header>
      <ErrorBanner error={q.error} />
      {q.loading && !q.data && <Spinner />}
      {q.data && q.data.failed.length > 0 && (
        <p className="muted small" role="status">
          {plural(q.data.failed.length, 'projet n’a pas pu être lu', 'projets n’ont pas pu être lus')} : {q.data.failed.join(', ')}. {q.data.failed.length > 1 ? 'Leurs' : 'Ses'} tâches ne sont pas montrées.
        </p>
      )}
      {all && total === 0 && !q.error && <EmptyState title="Aucune tâche" action={all.length === 0 && q.data?.failed.length === 0 ? create.button : undefined}>{all.length === 0 ? 'Vous n’avez pas de projet actif.' : 'Vos projets actifs n’ont pas encore de tâche.'}</EmptyState>}
      {all && total > 0 && view === 'kanban' && <AllTasksBoard {...props} byProject={filters.byProject} onByProject={(byProject) => change({ byProject })} />}
      {all && total > 0 && view === 'calendar' && <AllTasksCalendar {...props} />}
      {all && total > 0 && view === 'timeline' && <AllTasksTimeline {...props} />}
      <StatusRepeatWatcher defOf={(id) => all?.find((p) => p.project.id === id)?.def ?? null} />
    </div>
  );
}
