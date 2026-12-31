/** Liste des projets de l'espace et création (UC-04, UC-05). */
import { PROPOSE_ENTRY, useHasAssistant } from '../../components/ai-propose/use-proposal';
import { lateCounts, workCountsLine } from './progress-counts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { matchesProjectSearch, searchFieldShown } from '../../../core/domain/project-marks';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { projectsFilterOf, useNavigation } from '../../shell/navigation';
import { copyScopeCount, isCopy, neutralDateTime } from './copy-text';
import { ModulePanels } from './module-panels';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const NewProjectWizard = lazyScreen(() => import('./NewProjectWizard'), 'NewProjectWizard');
// Modèles de projet (D-696).
const ProposePlanDialog = lazyScreen(() => import('./project-templates/ProposePlanDialog'), 'ProposePlanDialog');
const CreateFromTemplateDialog = lazyScreen(() => import('./project-templates/CreateFromTemplateDialog'), 'CreateFromTemplateDialog');
import { FROM_TEMPLATE_ENTRY } from './project-templates/template-texts';
import { TrashedProjects, ProjectsNoticeRegion, takeProjectsNotice } from './TrashedProjects';
import { trashedChipLabel, trashedProjects, TRASHED_LIST_TITLE } from './project-trash-model';
import { NewBoardField } from './NewBoardField';
import { NewFromModelDialog } from './NewFromModelDialog';
import { FROM_MODEL_ENTRY } from './new-from-model-messages';
import { NEW_BOARD } from './new-board-messages';
import { FavoriteStar, FAVORITES_TITLE_ID, MarksReason, ProjectMarksBlocks, ProjectSignals } from './ProjectMarks';
import { ProjectSearchField } from './ProjectSearchField';
import { FAVORITE_FAILED, FAVORITES_FULL, LIST_TITLE, RECENT_CLEARED, cutName, favoriteAnnounced } from './project-marks-messages';
import { useProjectMarks } from './use-project-marks';
import './projects-tools.css';
import { ProjectCopyDialog } from './project-copy/ProjectCopyDialog';
import { PROJECT_COPY_ENTRY } from './project-copy/project-copy-messages';
import { lazyScreen } from '../../components/lazy-screen';
import { ErasedCopiesNotice } from '../../components/erased-copies';
import { OtherActions } from '../../components/OtherActions';
import { askOpenFolder, OPEN_FOLDER } from '../../components/open-folder-request';
import { usePrefs } from '../../shell/menu/usePreferences';
import { OpenExampleButton } from './OpenExampleButton';

/** Repli des façons de créer autres que « Nouveau projet » (S4, D-450). */
export const OTHER_WAYS_TO_CREATE = 'Autres façons de créer';
/** Reprendre un projet tenu ailleurs (UXE-08) : la rubrique « Import » n'est pas là où on le cherche. */
export const IMPORT_ENTRY = 'Importer un fichier (Excel, MS Project)…';

const STATUS_LABEL = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' } as const;

/** Puce « Supprimés (N) » (A5) : n'existe que s'il y a au moins un projet supprimé ; le nombre est dans son nom. */
export function TrashedChip({ count, pressed, onClick }: { count: number; pressed: boolean; onClick: () => void }) {
  if (count === 0) return null;
  return (
    <Button size="sm" variant="secondary" aria-pressed={pressed} onClick={onClick}>
      {trashedChipLabel(count)}
    </Button>
  );
}

export function ProjectsPage() {
  const { navigate, route } = useNavigation();
  const requested = projectsFilterOf(route);
  const [filter, setFilter] = useState<'active' | 'closed' | 'archived' | 'all' | 'trashed'>(requested);
  // Ouverture demandée sur un filtre (W5-1) : le filtre suit la demande, y compris si l'écran est déjà affiché.
  const requestedOnce = useRef(route);
  useEffect(() => {
    if (requestedOnce.current === route) return;
    requestedOnce.current = route;
    if (route.kind === 'projects' && route.filter) setFilter(route.filter);
  }, [route]);
  const projects = useQuery(() => (filter === 'trashed' ? Promise.resolve([]) : call('projects.list', { order: 'activity', ...(filter === 'all' ? {} : { status: [filter] }) })), [filter]);
  // Favoris, récents et recherche (T9a) : raccourcis de la personne, rien n'est écrit dans un projet. Les blocs lisent la
  // liste sans filtre d'état (un favori clôturé ou archivé s'y montre avec son statut même quand le filtre vaut « Actifs »).
  const [query, setQuery] = useState('');
  // D-421 (SEC-N15) : après l'effacement définitif d'un projet, dire quelles sauvegardes en gardent une copie.
  const [erasedAt, setErasedAt] = useState<string | null>(null);
  const [markAnnounce, setMarkAnnounce] = useState('');
  const [markProblem, setMarkProblem] = useState('');
  const pendingFocus = useRef<{ kind: 'favorite'; id: string } | { kind: 'title' } | null>(null);
  const [creating, setCreating] = useState(false);
  const [newBoard, setNewBoard] = useState(false);
  // T9b : « Créer à partir d'un modèle ou d'un tableau… » (le focus revient au bouton qui l'a ouvert).
  const [fromModel, setFromModel] = useState(false);
  // BAO-18 (étape B) : « Dupliquer un projet… » (le focus revient au bouton qui l'a ouvert, `Modal`).
  const [duplicating, setDuplicating] = useState(false);
  // D-696 : partir d'un modèle de projet, d'ici ou de « Nouveau projet ».
  const [fromTemplate, setFromTemplate] = useState(false);
  // D-720 : décrire son projet et relire le plan proposé par l'IA ; sans service branché, rien ne paraît.
  const [describing, setDescribing] = useState(false);
  const hasAssistant = useHasAssistant();
  const boardTrigger = useRef<HTMLElement | null>(null);
  const openNewBoard = (e: { currentTarget: HTMLElement }) => {
    boardTrigger.current = e.currentTarget;
    setNewBoard(true);
  };
  // Blocages et retards par projet (R1) : calcul du noyau servi par `portfolio.overview` ; aucun calcul refait à l'écran.
  const overview = useQuery(() => call('portfolio.overview', { today: toIsoDate(new Date()), includeClosed: filter !== 'active' }), [filter]);
  const signals = useMemo(() => {
    const rows = overview.data?.rows ?? [];
    return { blocked: new Map(rows.flatMap((r) => (r.status === 'active' && r.blocked.applicable ? [[r.projectId, r.blocked.value.length] as const] : []))), late: lateCounts(rows) };
  }, [overview.data]);
  // Dernier changement dans chaque projet, le même que « Dernière activité » du portefeuille ; rien tant qu'il n'est pas lu.
  const lastChange = useMemo(() => new Map((overview.data?.rows ?? []).map((r) => [r.projectId, r.lastActivity?.at])), [overview.data]);
  // Projets supprimés (A5), après les lectures existantes.
  const trashed = useQuery(() => call('projects.list', { deleted: 'only' }), []);
  const trashedList = useMemo(() => trashedProjects(Array.isArray(trashed.data) ? trashed.data : []), [trashed.data]);
  const [notice, setNotice] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  // Vue « supprimés » : pas de recherche, le texte est vidé en y entrant (T9a).
  useEffect(() => {
    if (filter === 'trashed') setQuery('');
  }, [filter]);
  // Le champ n'existe que pour une liste d'au moins 6 projets : sans lui, aucun texte caché ne filtre la liste ni ne revient plus tard.
  useEffect(() => {
    if (!searchFieldShown((filter === 'trashed' ? [] : (projects.data ?? [])).length)) setQuery('');
  }, [filter, projects.data]);
  // Message laissé par une suppression depuis la fiche : annoncé une fois, le titre prend le focus.
  useEffect(() => {
    const m = takeProjectsNotice();
    if (m) {
      setNotice(m);
      title.current?.focus();
    }
  }, []);
  // La dernière suppression restaurée : retour aux projets actifs (la puce disparaît).
  useEffect(() => {
    if (filter === 'trashed' && trashed.data && trashedList.length === 0) setFilter('active');
  }, [filter, trashed.data, trashedList.length]);
  // Lectures de T9a placées après les lectures existantes (l'ordre des lectures de la page ne change pas).
  const marks = useProjectMarks();
  const everyone = useQuery(() => call('projects.list', {}), []);

  const listed = filter === 'trashed' ? [] : (projects.data ?? []);
  const fieldShown = filter !== 'trashed' && searchFieldShown(listed.length);
  const searchText = fieldShown ? query : '';
  const searching = searchText.trim() !== '';
  const shown = searching ? listed.filter((p) => matchesProjectSearch(searchText, p)) : listed;
  // Liste complète non lue : la personne ne doit pas croire que l'espace n'a aucun projet.
  const onlyClosedExist = (everyone.failed && !everyone.data) || (everyone.data ?? []).some((p) => p.status !== 'active' && p.handedBack === undefined);
  // Aucun projet actif : tant que la liste complète n'est pas lue, « mon premier projet » pourrait être faux.
  const emptyActive = filter === 'active' && projects.data?.length === 0;
  const everyoneRead = !!everyone.data || everyone.failed;
  const prefs = usePrefs();
  const byId = useMemo(() => new Map((everyone.data ?? []).map((p) => [p.id, p] as const)), [everyone.data]);
  // Liste non lue : tous les favoris sont dits connus, sinon le 31e effacerait les 30 autres (`addFavorite`).
  const knownIds = useMemo(() => new Set(everyone.data ? byId.keys() : marks.favorites), [everyone.data, byId, marks.favorites]);
  // Un identifiant qu'aucune liste ne montre (projet supprimé) est ignoré, sans le dire.
  const favoriteProjects = marks.favorites.map((id) => byId.get(id)).filter((p): p is ProjectSummary => !!p);
  // D-644 : avec peu de projets, « Récents » redirait la liste juste au-dessous ; il paraît avec le champ de recherche.
  const recentShown = searchFieldShown((everyone.data ?? []).filter((p) => p.status === 'active').length);
  const recentProjects = !recentShown ? [] : marks.recent.map((id) => byId.get(id)).filter((p): p is ProjectSummary => !!p);
  const showBlocks = filter !== 'trashed' && !searching;
  const toggleFavorite = async (p: ProjectSummary) => {
    setMarkProblem('');
    const r = await marks.toggleFavorite(p.id, knownIds).catch(() => 'failed' as const);
    if (r === 'full') setMarkProblem(FAVORITES_FULL);
    else if (r === 'failed') setMarkProblem(FAVORITE_FAILED);
    else setMarkAnnounce(favoriteAnnounced(cutName(p.name), r === 'added'));
    return r;
  };
  // Le focus ne se perd pas quand un bloc disparaît (leçon 5) : après un retrait, l'étoile du même projet dans la liste,
  // sinon le titre du bloc, sinon le titre de la page.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    if (target.kind === 'favorite' && marks.favorites.includes(target.id)) return; // pas encore relu
    pendingFocus.current = null;
    const el =
      target.kind === 'favorite'
        ? (document.querySelector(`.project-grid:not(.mark-grid) [data-mark-star="${target.id}"]`) as HTMLElement | null) ??
          document.getElementById(FAVORITES_TITLE_ID)
        : null;
    (el ?? title.current)?.focus();
  }, [marks.favorites, marks.recent]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 tabIndex={-1} ref={title}>
            Projets
          </h1>
          <p className="muted">Chaque projet suit une méthode et une version précises.</p>
        </div>
        <div className="input-row">
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
            Nouveau projet
          </Button>
        </div>
      </header>
      {/* Audit de simplicité (S4, D-450) : un seul bouton de création en tête ; les trois autres façons sont repliées. */}
      {/* UXE-04 : la recherche et ces autres façons sur une seule ligne, les projets récents plus haut. */}
      <div className="projects-tools">
        {fieldShown && <ProjectSearchField value={searchText} found={shown.length} onChange={setQuery} />}
        <OtherActions label={OTHER_WAYS_TO_CREATE}>
          <div className="input-row">
            <Button onClick={() => setFromTemplate(true)} data-testid="from-template-open-dialog">
              {FROM_TEMPLATE_ENTRY}
            </Button>
            {hasAssistant && <Button onClick={() => setDescribing(true)}>{PROPOSE_ENTRY}</Button>}
            <Button onClick={openNewBoard}>{NEW_BOARD}</Button>
            <Button onClick={() => setFromModel(true)} data-testid="from-model-open">
              {FROM_MODEL_ENTRY}
            </Button>
            <Button onClick={() => setDuplicating(true)} data-testid="project-copy-open-dialog">
              {PROJECT_COPY_ENTRY}
            </Button>
            <Button onClick={() => askOpenFolder(true)}>{OPEN_FOLDER}</Button>
            <Button onClick={() => navigate({ kind: 'section', key: 'imports' })}>{IMPORT_ENTRY}</Button>
            {/* La liste complète dit si l'exemple est déjà là : avant, le bouton en créerait un second. */}
            {everyone.data && <OpenExampleButton today={toIsoDate(new Date())} existing={everyone.data.find((p) => p.id === prefs?.start.example)?.id} />}
          </div>
        </OtherActions>
      </div>
      {newBoard && (
        <NewBoardField
          trigger={boardTrigger.current}
          onClose={() => setNewBoard(false)}
          onCreated={(id) => {
            navigate({ kind: 'project', projectId: id, tab: 'view:kanban' });
          }}
        />
      )}
      {fromModel && <NewFromModelDialog projects={everyone.data ?? []} onClose={() => setFromModel(false)} onOpen={(id) => { setFromModel(false); navigate({ kind: 'project', projectId: id, tab: 'view:kanban' }); }} />}
      {fromTemplate && (
        <CreateFromTemplateDialog
          onClose={() => setFromTemplate(false)}
          onOpen={(id) => {
            setFromTemplate(false);
            navigate({ kind: 'project', projectId: id });
          }}
          onManage={() => {
            setFromTemplate(false);
            navigate({ kind: 'section', key: 'project-templates', anchor: 'creer' });
          }}
        />
      )}
      {describing && (
        <ProposePlanDialog
          onClose={() => setDescribing(false)}
          onOpen={(id) => {
            setDescribing(false);
            navigate({ kind: 'project', projectId: id });
          }}
          onKept={(t) => {
            setDescribing(false);
            navigate({ kind: 'section', key: 'project-templates', anchor: `modele-${t.id}` });
          }}
        />
      )}
      {duplicating && <ProjectCopyDialog projects={everyone.data ?? []} onClose={() => setDuplicating(false)} onOpen={(id) => { setDuplicating(false); navigate({ kind: 'project', projectId: id }); }} />}
      {/* S4 (D-450) : les filtres d'état n'apparaissent que s'il existe un projet clôturé, archivé ou supprimé. */}
      {(onlyClosedExist || trashedList.length > 0 || filter !== 'active') && (
      <div className="view-toolbar" role="group" aria-label="Filtrer les projets">
        {(
          [
            ['active', 'Actifs'],
            ['closed', 'Clôturés'],
            ['archived', 'Archivés'],
            ['all', 'Tous'],
          ] as const
        ).map(([key, label]) => (
          <Button key={key} size="sm" variant="secondary" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </Button>
        ))}
        <TrashedChip count={trashedList.length} pressed={filter === 'trashed'} onClick={() => setFilter('trashed')} />
      </div>
      )}
      <p className="sr-only" role="status" data-testid="project-marks-announce">
        {markAnnounce}
      </p>
      {markProblem && (
        <p className="muted small" role="alert">
          {markProblem}
        </p>
      )}
      <ProjectsNoticeRegion message={notice} />
      <ErrorBanner error={projects.error} />
      {overview.error && (
        <p className="muted small" role="status" data-testid="overdue-unavailable">
          Les blocages et les retards par projet n’ont pas pu être lus : {overview.error.message}
        </p>
      )}
      {filter === 'trashed' && (
        <>
          <h2 className="ptrash-heading">{TRASHED_LIST_TITLE}</h2>
          <TrashedProjects
            projects={trashedList}
            announce={setNotice}
            focusTitle={() => title.current?.focus()}
            onErased={setErasedAt}
          />
        </>
      )}
      {erasedAt && <ErasedCopiesNotice key={erasedAt} at={erasedAt} onClose={() => setErasedAt(null)} />}
      {((filter !== 'trashed' && projects.loading && !projects.data) || (emptyActive && !everyoneRead)) && <Spinner />}
      {filter !== 'trashed' && projects.data && projects.data.length === 0 && filter !== 'active' && <p className="muted">Aucun projet dans cette catégorie.</p>}
      {emptyActive && everyoneRead && (
        // Des projets clôturés ou archivés existent : la personne ne doit pas croire avoir perdu son projet (W4-6, D-222).
        <EmptyState
          title={onlyClosedExist ? 'Aucun projet actif pour l’instant' : 'Aucun projet pour l’instant'}
          action={
            <>
              <Button variant="primary" onClick={() => setCreating(true)}>
                {onlyClosedExist ? 'Créer un projet' : 'Créer mon premier projet'}
              </Button>
              {onlyClosedExist && <Button onClick={() => setFilter('all')}>Voir tous mes projets</Button>}
              <Button onClick={openNewBoard}>{NEW_BOARD}</Button>
            </>
          }
        >
          {onlyClosedExist
            ? 'Vos projets clôturés ou archivés restent dans « Projets ». Choisissez « Clôturés », « Archivés » ou « Tous » ci-dessus pour les retrouver.'
            : 'Dites de quel projet il s’agit, puis donnez-lui un nom : ses rubriques sont prêtes. Rien ne quitte votre ordinateur.'}
        </EmptyState>
      )}
      {showBlocks && (
        <ProjectMarksBlocks
          favorites={favoriteProjects}
          recent={recentProjects}
          blockedOf={(id) => signals.blocked.get(id) ?? 0}
          lateOf={(id) => signals.late.get(id) ?? 0}
          canSave={marks.canSave}
          onOpen={(id) => navigate({ kind: 'project', projectId: id })}
          onRemoveFavorite={(p) => {
            pendingFocus.current = { kind: 'favorite', id: p.id };
            void toggleFavorite(p);
          }}
          onClearRecent={() => {
            pendingFocus.current = { kind: 'title' };
            setMarkAnnounce(RECENT_CLEARED);
            void marks.clearRecent();
          }}
        />
      )}
      {showBlocks && (favoriteProjects.length > 0 || recentProjects.length > 0) && <h2 className="mark-heading mark-list-title">{LIST_TITLE}</h2>}
      {filter !== 'trashed' && !marks.canSave && shown.length > 0 && <MarksReason reason={marks.cannotSaveReason} />}
      <ul className="project-grid">
        {shown.map((p) => {
          // Copie partielle (L5-3b) : compteurs et dates du périmètre seulement — jamais de totaux implicites
          // (les éléments d'une copie ne portent pas d'état) ni de date invalide ; badge de réception conservé.
          const copy = isCopy(p);
          // D-422 (FUN-N23) : même compte que l'avancement (types de travail).
          const counts = workCountsLine(p, signals.late.get(p.id) ?? 0);
          const modified = lastChange.has(p.id) ? neutralDateTime(lastChange.get(p.id) ?? p.updatedAt) : null;
          return (
            <li key={p.id} className="project-item">
              <button type="button" className="project-card" onClick={() => navigate({ kind: 'project', projectId: p.id })}>
                <span className="project-card-title">
                  {p.name}
                  {p.code && <span className="muted"> · {p.code}</span>}
                </span>
                <span className="project-card-meta">
                  <Badge title={p.methodName ? `Méthode « ${p.methodName} », version ${p.methodVersion}` : undefined}>{p.methodName ?? 'Méthode inconnue sur ce poste'}</Badge>
                  {p.teamRights && <Badge title="Ce projet est partagé avec votre équipe.">Partagé</Badge>}
                  {p.status !== 'active' && <Badge tone="warning">{STATUS_LABEL[p.status]}</Badge>}
                  {copy && (
                    <Badge tone="warning" title="Rendue d’une copie reçue du point : éléments du périmètre seulement, lecture seule">
                      Copie partielle
                    </Badge>
                  )}
                </span>
                {!copy && <ProjectSignals blocked={signals.blocked.get(p.id) ?? 0} late={signals.late.get(p.id) ?? 0} />}
                <span className="project-card-counts">
                  {copy ? copyScopeCount(p.counts.total) : <span title={counts.title}>{counts.text}</span>}
                </span>
                {modified && <span className="muted small">Modifié le {modified}</span>}
              </button>
              <FavoriteStar project={p} pressed={marks.isFavorite(p.id)} enabled={marks.canSave} onToggle={() => void toggleFavorite(p)} />
            </li>
          );
        })}
      </ul>
      <ModulePanels placement="workspace" projectId={null} openItem={(projectId, itemId) => navigate({ kind: 'project', projectId, itemId })} />
      {creating && (
        <NewProjectWizard
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            navigate({ kind: 'project', projectId: id });
          }}
        />
      )}
    </div>
  );
}
