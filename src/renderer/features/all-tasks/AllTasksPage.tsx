/**
 * Rubrique « Toutes les tâches » du Portefeuille (D-614 à D-616) : le travail de tous les projets actifs en Kanban, en calendrier et en planning.
 * La fiche s'ouvre dans son projet et se referme ici. L'affichage et les filtres restent en place tant que l'application est ouverte.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FILTER_VALUE_LENGTH } from '../../../core/contracts/filter-rules';
import type { ExportSheet } from '../../../core/contracts/api/documents-exports';
import type { CommonView, DueFilter } from '../../../core/domain/all-tasks';
import { toIsoDate } from '../../../core/domain/dates';
import { taskFields } from '../../../core/domain/all-tasks-list';
import { filledRules, readyRules, ruleCount, rulesWords } from '../../../core/domain/filter-rules';
import { ALL_TASKS_LISTS, type ListDisplay } from '../../../core/ui/layout';
import { call } from '../../api/client';
import { ListFilters } from '../../components/ListFilters';
import { FilterRulesEditor } from '../../components/FilterRulesEditor';
import { focusLost } from '../../components/focus-back';
import { aliasChoice, usePeople } from '../../components/people-context';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';
import { exportColors } from '../../components/print/export-looks';
import { plural } from '../../components/text';
import { Button, EmptyState, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { AddInProject } from '../projects/AddInProject';
import { useCreateProject } from '../projects/use-create-project';
import { sectionAnchorOf, useNavigation } from '../../shell/navigation';
import '../projects/gantt/gantt-switch.css';
import { StatusRepeatWatcher } from '../projects/status-repeat/StatusRepeatWatcher';
import { AllTasksBoard } from './AllTasksBoard';
import { AllTasksList, listColumns, listLines, START_DISPLAY } from './AllTasksList';
import { AllTasksCalendar } from './AllTasksCalendar';
import { AllTasksTimeline } from './AllTasksTimeline';
import { forView, useAllTasks, type ProjectTasks } from './data';
import { useTaskColors } from './use-task-colors';
import { NO_FILTER, NOBODY, filtered, filtersOf, storedOf, type Filters } from './filters';
import { ItemColorsButton, ItemColorsLegend } from '../projects/colors/ItemColorsBar';
import type { ItemColors } from '../projects/colors/use-color-rules';
import { ItemMenu } from '../projects/item-menu/ItemMenu';
import { keepOutside, orderAround } from '../projects/sheet-order';
import { useListDisplay } from '../projects/tasks/use-list-display';

const VIEWS: readonly { key: CommonView; label: string; lead: string }[] = [
  { key: 'list', label: 'Liste', lead: 'Les tâches de tous vos projets actifs, à trier et à corriger sur place.' },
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
  /** Couleur donnée par une condition (D-1165). */
  colorOf: ItemColors['of'];
  /** Élément dont la fiche vient de se refermer : sa tranche est dessinée d'emblée. */
  back: string | null;
}

export function AllTasksPage() {
  const { navigate, route } = useNavigation();
  const q = useAllTasks();
  const create = useCreateProject();
  const [chosen, setFilters] = useState(remembered);
  const known = usePeople();
  const currentName = useMemo(() => (name: string) => aliasChoice(name, known ?? [])?.name ?? name, [known]);
  // Une personne renommée ou fusionnée depuis reste choisie, sous son nom d'aujourd'hui.
  const filters = useMemo<Filters>(() => ({ ...chosen, person: currentName(chosen.person) }), [chosen, currentName]);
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
    if (!focusLost()) return;
    const find = (selector: string) => document.querySelector<HTMLElement>(`.all-tasks ${selector}`);
    const trigger = find(`[data-item-id="${CSS.escape(back)}"] :is(.kanban-card-open, .calendar-chip, .calendar-list button, .link-button)`) ?? (openedFrom ? find(openedFrom) : null);
    trigger?.scrollIntoView({ block: 'center', inline: 'nearest' });
    (trigger ?? heading.current)?.focus({ preventScroll: true });
  }, [all, back]);
  const fields = useMemo(() => {
    const named = new Set([...(known ?? []).map((p) => p.name), ...(all ?? []).flatMap((p) => p.tasks.flatMap((t) => t.person ?? []))]);
    return taskFields(all ?? [], [...named].sort((a, b) => a.localeCompare(b, 'fr')));
  }, [all, known]);
  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const list = useListDisplay(ALL_TASKS_LISTS, 'list');
  const display = list.current ?? START_DISPLAY;
  const hideClosed = view === 'list' && display.hideClosed;
  const shown = useMemo(() => {
    const kept = filtered(all ?? [], filters, { today, fields: byKey, currentName });
    return hideClosed ? kept.map((p) => ({ ...p, tasks: p.tasks.filter((t) => t.column !== 'done') })).filter((p) => p.tasks.length > 0) : kept;
  }, [all, filters, today, byKey, currentName, hideClosed]);
  const colors = useTaskColors(all, useMemo(() => ({ fields, currentName }), [fields, currentName]), today);
  /** Ce que l'export reçoit : en liste, ses colonnes, son ordre et ses totaux (D-1169). */
  const exported = (): Extract<ExportSheet, { kind: 'tasks' }> => {
    const ids = shown.flatMap((p) => p.tasks.map((t) => t.item.id));
    const painted = exportColors(colors, ids);
    const { totals } = display;
    return {
      kind: 'tasks',
      projects: shown.map((p) => ({ projectId: p.project.id, ids: p.tasks.map((t) => t.item.id) })),
      ...(painted ? { colors: painted } : {}),
      ...(view === 'list' ? { list: { columns: listColumns(fields, display).map((key) => ({ key, label: byKey.get(key)!.label })), order: listLines(shown, display, byKey).map((l) => l.task.item.id), ...(totals ? { totals } : {}) } } : {}),
    };
  };
  const [asking, setAsking] = useState(false);
  const ready = readyRules(filters.rules, byKey);
  // Condition d'une vue enregistrée sur une information qu'aucun projet montré n'a plus.
  const elsewhere = filledRules(filters.rules)?.groups.flatMap((g) => g.rules).filter((r) => !byKey.has(r.field)).length ?? 0;
  const showView = (next: ListDisplay) => {
    list.setCurrent(next);
    if (next.filter !== undefined) change(filtersOf(next));
  };
  const people = useMemo(() => [...new Set((all ?? []).flatMap((p) => p.tasks.flatMap((t) => (t.person ? [t.person] : []))))].sort((a, b) => a.localeCompare(b, 'fr')), [all]);
  const total = (all ?? []).reduce((n, p) => n + p.tasks.length, 0);
  const count = shown.reduce((n, p) => n + p.tasks.length, 0);
  // Un projet clôturé depuis, ou une personne qui n'a plus de tâche : le filtre garde un choix lisible.
  const lostProject = filters.project !== '' && all !== undefined && !all.some((p) => p.project.id === filters.project);
  const lostPerson = filters.person !== '' && filters.person !== NOBODY && !people.includes(filters.person);
  const active = filters.project !== '' || filters.person !== '' || filters.due !== 'all' || filters.text.trim() !== '' || ready !== null || elsewhere > 0;
  const counted = (n: number) => (view === 'kanban' || view === 'list' ? plural(n, 'tâche', 'tâches') : plural(n, 'élément', 'éléments'));

  // Chaque filtre dit ce qu'il filtre par son premier choix : tous tiennent sur une ligne, sans titre au-dessus.
  const tools = (own?: ReactNode) => (
    <div className="all-tasks-filters" role="group" aria-label="Filtrer les tâches">
      <input type="search" aria-label="Rechercher" placeholder="Rechercher" maxLength={FILTER_VALUE_LENGTH} value={filters.text} onChange={(e) => change({ text: e.target.value })} />
      <ListFilters active={[filters.project, filters.person, filters.due !== 'all', ready].filter(Boolean).length}>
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
        <Button size="sm" aria-haspopup="dialog" onClick={() => setAsking(true)}>
          {ready ? `Conditions (${ruleCount(ready)})…` : 'Conditions…'}
        </Button>
      </ListFilters>
      <ItemColorsButton colors={colors} />
      {active && (
        <Button variant="ghost" size="sm" onClick={() => change({ ...NO_FILTER, byProject: filters.byProject })}>
          Tout montrer
        </Button>
      )}
      <span className="muted small" role="status" data-testid="all-tasks-count">
        {active || hideClosed ? `${count} sur ${counted(total)}` : counted(total)}
      </span>
      {own && <div className="all-tasks-own">{own}</div>}
      {elsewhere > 0 && (
        <p className="all-tasks-rules muted small" data-testid="all-tasks-rules-elsewhere">
          {elsewhere === 1 ? 'Une condition porte sur une information que ces projets n’ont pas : elle ne cache rien.' : `${elsewhere} conditions portent sur des informations que ces projets n’ont pas : elles ne cachent rien.`}
        </p>
      )}
      {ready && (
        <p className="all-tasks-rules muted small" data-testid="all-tasks-rules">
          {rulesWords(ready, byKey, currentName)}
        </p>
      )}
      <ItemColorsLegend colors={colors} />
    </div>
  );
  const onOpen: CommonViewProps['onOpen'] = (projectId, itemId, from) => {
    openedFrom = from;
    const projectOf = new Map(shown.flatMap((p) => p.tasks.map((t) => [t.item.id, p.project.id] as const)));
    keepOutside(orderAround(itemId, document.querySelector('main'), () => undefined).flatMap((id) => (projectOf.has(id) ? [{ projectId: projectOf.get(id)!, itemId: id }] : [])));
    navigate({ kind: 'project', projectId, itemId, returnTo: 'all-tasks' });
  };
  const props: CommonViewProps = { projects: shown, everyProject: all ?? [], today, tools, onOpen, colorOf: colors.of, back };

  return (
    <div className="page all-tasks">
      {create.dialog}
      {asking && (
        <Modal
          title="Conditions"
          onClose={() => setAsking(false)}
          footer={
            <Button onClick={() => setAsking(false)}>
              Fermer
            </Button>
          }
        >
          <p className="muted">Elles s’ajoutent aux filtres de la page. Une information n’existe pas toujours dans tous les projets : elle y compte comme vide.</p>
          <FilterRulesEditor fields={fields} value={filters.rules} currentName={currentName} legend="Garder les tâches selon leurs informations" onChange={(rules) => change({ rules })} />
        </Modal>
      )}
      <header className="page-header">
        <div>
          <h1 ref={heading} tabIndex={-1}>Toutes les tâches</h1>
          <p className="muted">{VIEWS.find((v) => v.key === view)!.lead}</p>
        </div>
        <div className="page-header-actions">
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
        {all && all.length > 0 && <AddInProject kind="task" />}
        {count > 0 && (
          <ScreenExportButton
            testId="all-tasks"
            title="Exporter les tâches"
            intro={view === 'list' ? `Votre liste telle qu’affichée (${counted(count)}) : ses colonnes, son ordre et ses totaux, avec le retard en plus.` : `Ce que la page montre (${counted(count)}) : projet, statut, responsable, début et échéance.`}
            notes={['Les filtres de la page s’appliquent au fichier.', ...(shown.some((p) => p.tasks.some((t) => colors.byId.has(t.item.id))) ? ['Vos couleurs y sont aussi, avec ce que chacune veut dire.'] : [])]}
            formatDetails={{ xlsx: 'classeur d’une feuille, avec de vraies dates' }}
            fileStem={`taches-${today}`}
            onExport={(format, target) =>
              call('documents.exportSheet', { sheet: exported(), today, format, targetPath: target.path, overwrite: target.replaceConfirmed })
            }
          />
        )}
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
      {all && total > 0 && view === 'list' && <AllTasksList {...props} fields={fields} display={display} state={list} stored={storedOf(filters)} onDisplay={showView} onReset={() => list.setCurrent(null)} />}
      {all && total > 0 && view === 'kanban' && <AllTasksBoard {...props} byProject={filters.byProject} onByProject={(byProject) => change({ byProject })} />}
      {all && total > 0 && view === 'calendar' && <AllTasksCalendar {...props} />}
      {all && total > 0 && view === 'timeline' && <AllTasksTimeline {...props} />}
      {all && total > 0 && <ItemMenu key={view} owners={all} onOpen={(i) => onOpen(i.projectId, i.id)} />}
      <StatusRepeatWatcher defOf={(id) => all?.find((p) => p.project.id === id)?.def ?? null} />
    </div>
  );
}
