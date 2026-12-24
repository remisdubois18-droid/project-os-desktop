/**
 * Rubrique « Toutes les tâches » du Portefeuille (D-614) : les tâches de tous les projets actifs sur un même Kanban, rangées par leur vrai
 * statut. La fiche s'ouvre dans son projet et se referme ici. Les filtres restent en place tant que l'application est ouverte.
 */
import { useMemo, useState } from 'react';
import { dueMatches, type DueFilter } from '../../../core/domain/all-tasks';
import { toIsoDate } from '../../../core/domain/dates';
import { projectPrefix } from '../../../core/domain/qualified-ref';
import { searchFold } from '../../../core/domain/search-text';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { StatusRepeatWatcher } from '../projects/status-repeat/StatusRepeatWatcher';
import { AllTasksBoard } from './AllTasksBoard';
import { useAllTasks, type ProjectTasks } from './data';

interface Filters {
  project: string;
  person: string;
  due: DueFilter;
  text: string;
  byProject: boolean;
}
const NO_FILTER: Filters = { project: '', person: '', due: 'all', text: '', byProject: false };
const NOBODY = '\u0000';
let remembered: Filters = NO_FILTER;

function filtered(projects: readonly ProjectTasks[], f: Filters, today: string): ProjectTasks[] {
  const words = searchFold(f.text).split(/\s+/).filter(Boolean);
  return projects.flatMap((p) => {
    if (f.project && p.project.id !== f.project) return [];
    const tasks = p.tasks.filter((t) => {
      if (f.person && (f.person === NOBODY ? t.person !== null : t.person !== f.person)) return false;
      if (!dueMatches(f.due, t.due, t.column !== 'done', today)) return false;
      if (words.length === 0) return true;
      const text = searchFold(`${projectPrefix(p.project)} ${t.item.ref} ${t.item.title}`);
      return words.every((w) => text.includes(w));
    });
    return tasks.length > 0 ? [{ ...p, tasks }] : [];
  });
}

export function AllTasksPage() {
  const { navigate } = useNavigation();
  const q = useAllTasks();
  const [filters, setFilters] = useState(remembered);
  const change = (next: Partial<Filters>) => {
    remembered = { ...filters, ...next };
    setFilters(remembered);
  };
  const all = q.data?.projects;
  const today = toIsoDate(new Date());
  const shown = useMemo(() => filtered(all ?? [], filters, today), [all, filters, today]);
  const people = useMemo(() => [...new Set((all ?? []).flatMap((p) => p.tasks.flatMap((t) => (t.person ? [t.person] : []))))].sort((a, b) => a.localeCompare(b, 'fr')), [all]);
  const total = (all ?? []).reduce((n, p) => n + p.tasks.length, 0);
  const count = shown.reduce((n, p) => n + p.tasks.length, 0);
  // Un projet clôturé depuis, ou une personne qui n'a plus de tâche : le filtre garde un choix lisible.
  const lostProject = filters.project !== '' && all !== undefined && !all.some((p) => p.project.id === filters.project);
  const lostPerson = filters.person !== '' && filters.person !== NOBODY && !people.includes(filters.person);
  const active = filters.project !== '' || filters.person !== '' || filters.due !== 'all' || filters.text.trim() !== '';

  return (
    <div className="page all-tasks">
      <header className="page-header">
        <div>
          <h1>Toutes les tâches</h1>
          <p className="muted">Les tâches de tous vos projets actifs. Déplacer une carte change son statut dans son projet.</p>
        </div>
      </header>
      <ErrorBanner error={q.error} />
      {q.loading && !q.data && <Spinner />}
      {q.data && q.data.failed.length > 0 && (
        <p className="muted small" role="status">
          {plural(q.data.failed.length, 'projet n’a pas pu être lu', 'projets n’ont pas pu être lus')} : {q.data.failed.join(', ')}. {q.data.failed.length > 1 ? 'Leurs' : 'Ses'} tâches ne sont pas montrées.
        </p>
      )}
      {all && total === 0 && !q.error && <EmptyState title="Aucune tâche">{all.length === 0 ? 'Vous n’avez pas de projet actif.' : 'Vos projets actifs n’ont pas encore de tâche.'}</EmptyState>}
      {all && total > 0 && (
        <>
          <div className="all-tasks-filters" role="group" aria-label="Filtrer les tâches">
            <FormField label="Projet" htmlFor="all-tasks-project">
              <select id="all-tasks-project" value={filters.project} onChange={(e) => change({ project: e.target.value })}>
                <option value="">Tous les projets</option>
                {lostProject && <option value={filters.project}>Projet absent de cette page</option>}
                {all.map((p) => (
                  <option key={p.project.id} value={p.project.id}>
                    {p.project.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Responsable" htmlFor="all-tasks-person">
              <select id="all-tasks-person" value={filters.person} onChange={(e) => change({ person: e.target.value })}>
                <option value="">Tout le monde</option>
                <option value={NOBODY}>Sans responsable</option>
                {lostPerson && <option value={filters.person}>{filters.person}</option>}
                {people.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Échéance" htmlFor="all-tasks-due">
              <select id="all-tasks-due" value={filters.due} onChange={(e) => change({ due: e.target.value as DueFilter })}>
                <option value="all">Toutes</option>
                <option value="late">En retard</option>
                <option value="week">Dans les 7 jours</option>
                <option value="none">Sans échéance</option>
              </select>
            </FormField>
            <FormField label="Rechercher" htmlFor="all-tasks-text">
              <input id="all-tasks-text" type="search" value={filters.text} onChange={(e) => change({ text: e.target.value })} />
            </FormField>
            <label className="check">
              <input type="checkbox" checked={filters.byProject} onChange={(e) => change({ byProject: e.target.checked })} />
              Ranger par projet
            </label>
            {active && (
              <Button variant="ghost" onClick={() => change({ ...NO_FILTER, byProject: filters.byProject })}>
                Tout montrer
              </Button>
            )}
            <span className="muted small" role="status" data-testid="all-tasks-count">
              {active ? `${count} sur ${plural(total, 'tâche', 'tâches')}` : plural(total, 'tâche', 'tâches')}
            </span>
          </div>
          <AllTasksBoard projects={shown} everyProject={all} byProject={filters.byProject} today={today} onOpen={(projectId, itemId) => navigate({ kind: 'project', projectId, itemId, returnTo: 'all-tasks' })} />
        </>
      )}
      <StatusRepeatWatcher defOf={(id) => all?.find((p) => p.project.id === id)?.def ?? null} />
    </div>
  );
}
