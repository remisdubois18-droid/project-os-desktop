/** Liste des projets de l'espace et création (UC-04, UC-05). */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectReach } from '../../../core/contracts/api/access';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { matchesProjectSearch, searchFieldShown } from '../../../core/domain/project-marks';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, Spinner } from '../../components/ui';
import { callIfAllowed, readProjectRights } from '../../components/permissions';
import { plural } from '../../components/text';
import { projectsFilterOf, useNavigation } from '../../shell/navigation';
import { copyScopeCount, isCopy, neutralDateTime } from './copy-text';
import { ModulePanels } from './module-panels';
import { NewProjectWizard } from './NewProjectWizard';
import { ListErrorNotice } from './partial-read-notice';
import { TrashedProjects, ProjectsNoticeRegion, takeProjectsNotice } from './TrashedProjects';
import { trashedChipLabel, trashedProjects, TRASHED_LIST_TITLE } from './project-trash-model';
import { NewBoardField } from './NewBoardField';
import { NewFromModelDialog } from './NewFromModelDialog';
import { FROM_MODEL_ENTRY } from './new-from-model-messages';
import { NEW_BOARD } from './new-board-messages';
import { FavoriteStar, FAVORITES_TITLE_ID, MarksReason, ProjectMarksBlocks } from './ProjectMarks';
import { ProjectSearchField } from './ProjectSearchField';
import { CARD_PARTIAL_READ, readsEachItem } from './reads-each-item';
import { FAVORITE_FAILED, FAVORITES_FULL, LIST_TITLE, RECENT_CLEARED, cutName, favoriteAnnounced } from './project-marks-messages';
import { useProjectMarks } from './use-project-marks';
import { ProjectCopyDialog } from './project-copy/ProjectCopyDialog';
import { PROJECT_COPY_ENTRY } from './project-copy/project-copy-messages';

const STATUS_LABEL = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' } as const;

/**
 * Réception d'un projet par le poste du compte courant quand elle n'est pas entière (R-48, lot L3.4) : dit « partie »
 * ou « invité » en lecture seule sur la carte du projet — même donnée que la réception détaillée de « Membres et
 * rôles » (`EffectivePermissions.reach`). Un projet listé a toujours une réception `entire` ou `partial` (`guest` et
 * `none` gardés pour la forme ; un projet non listé n'a de toute façon pas de carte ici).
 */
const REACH_BADGE: Record<Exclude<ProjectReach, 'entire'>, { label: string; tone: string }> = {
  partial: { label: 'Partie en lecture seule', tone: 'warning' },
  guest: { label: 'Invité : lecture seule', tone: 'info' },
  none: { label: 'Non reçu par ce poste', tone: 'muted' },
};

/** Puce « Supprimés (N) » (A5) : n'existe que s'il y a au moins un projet supprimé ; le nombre est dans son nom. */
export function TrashedChip({ count, pressed, onClick }: { count: number; pressed: boolean; onClick: () => void }) {
  if (count === 0) return null;
  return (
    <Button size="sm" variant={pressed ? 'primary' : 'secondary'} aria-pressed={pressed} onClick={onClick}>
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
  const projects = useQuery(() => (filter === 'trashed' ? Promise.resolve([]) : call('projects.list', filter === 'all' ? {} : { status: [filter] })), [filter]);
  // Favoris, récents et recherche (T9a) : raccourcis de la personne, rien n'est écrit dans un projet. Les blocs lisent la
  // liste sans filtre d'état (un favori clôturé ou archivé s'y montre avec son statut même quand le filtre vaut « Actifs »).
  const [query, setQuery] = useState('');
  const [markAnnounce, setMarkAnnounce] = useState('');
  const [markProblem, setMarkProblem] = useState('');
  const pendingFocus = useRef<{ kind: 'favorite'; id: string } | { kind: 'title' } | null>(null);
  const [creating, setCreating] = useState(false);
  const [newBoard, setNewBoard] = useState(false);
  // T9b : « Créer à partir d'un modèle ou d'un tableau… » (le focus revient au bouton qui l'a ouvert).
  const [fromModel, setFromModel] = useState(false);
  // BAO-18 (étape B) : « Dupliquer un projet… » (le focus revient au bouton qui l'a ouvert, `Modal`).
  const [duplicating, setDuplicating] = useState(false);
  const boardTrigger = useRef<HTMLElement | null>(null);
  const openNewBoard = (e: { currentTarget: HTMLElement }) => {
    boardTrigger.current = e.currentTarget;
    setNewBoard(true);
  };
  // Réception par projet du compte courant (L3.4) : `access.myPermissions` est toujours permise — aucun refus inscrit.
  // Mode individuel ou aucun compte choisi : `reach` vide, aucun badge.
  const mine = useQuery(() => call('access.myPermissions', {}), []);
  const reachByProject = useMemo(() => {
    const map = new Map<string, ProjectReach>();
    for (const e of mine.data?.reach ?? []) if (e.projectId !== null) map.set(e.projectId, e.reach);
    return map;
  }, [mine.data]);
  // Retards par projet (R1) : calcul du noyau servi par `portfolio.overview`, appelé seulement si le droit est acquis
  // (lecture sans trace, MC69-U-2) ; sinon les cartes restent sans mention (aucun calcul refait à l'écran).
  const overview = useQuery(() => callIfAllowed('portfolio.overview', { today: toIsoDate(new Date()), includeClosed: filter !== 'active' }), [filter]);
  const overdueByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of overview.data?.rows ?? []) if (row.overdue.applicable) map.set(row.projectId, row.overdue.value.length);
    return map;
  }, [overview.data]);
  // Projets supprimés (A5), après les lectures existantes : lus sans trace ; un compte qui ne peut pas les restaurer n'en reçoit aucun.
  const trashed = useQuery(() => callIfAllowed('projects.list', { deleted: 'only' }), []);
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
  const rightsOf = useQuery(
    async () => {
      if (trashedList.length === 0) return {} as Record<string, boolean>;
      const rights = await readProjectRights(['projects.restore']);
      const out: Record<string, boolean> = {};
      for (const p of trashedList) out[p.id] = (await rights.forProject(p.id))('projects.restore');
      return out;
    },
    [trashedList.map((p) => p.id).join(',')],
  );
  // Lectures de T9a placées après les lectures existantes (l'ordre des lectures de la page ne change pas).
  const marks = useProjectMarks();
  const everyone = useQuery(() => callIfAllowed('projects.list', {}).then((r) => r ?? ([] as ProjectSummary[])).catch(() => [] as ProjectSummary[]), []);

  const listed = filter === 'trashed' ? [] : (projects.data ?? []);
  const fieldShown = filter !== 'trashed' && searchFieldShown(listed.length);
  const searchText = fieldShown ? query : '';
  const searching = searchText.trim() !== '';
  const shown = searching ? listed.filter((p) => matchesProjectSearch(searchText, p)) : listed;
  // EQUIPE-DROITS 1b-suite (m6, suite de (f)) : le compte lit-il chaque élément de chaque projet montré (cartes, favoris, récents) ? Aide
  // commune, lue sans trace après les lectures existantes ; une lecture en échec vaut non (au plus prudent). Sans réponse : aucun nombre.
  const cardIds = [...new Set([...listed, ...(everyone.data ?? [])].filter((p) => !isCopy(p)).map((p) => p.id))].sort().join(',');
  const readsEachRead = useQuery(
    async () => new Map(await Promise.all(cardIds.split(',').filter((id) => id !== '').map(async (id) => [id, await readsEachItem({ id }).catch(() => false)] as const))),
    [cardIds],
    (notices) => notices.some((n) => n.entityKind.startsWith('access') || n.entityKind === 'workspace'),
  );
  const readsEachBy = readsEachRead.data ?? new Map<string, boolean>();
  const onlyClosedExist = (everyone.data ?? []).some((p) => p.status !== 'active' && p.handedBack === undefined);
  const byId = useMemo(() => new Map((everyone.data ?? []).map((p) => [p.id, p] as const)), [everyone.data]);
  const knownIds = useMemo(() => new Set(byId.keys()), [byId]);
  // Un identifiant qu'aucune liste ne montre (projet supprimé, projet que le compte ne lit plus) est ignoré, sans le dire.
  const favoriteProjects = marks.favorites.map((id) => byId.get(id)).filter((p): p is ProjectSummary => !!p);
  const recentProjects = marks.recent.map((id) => byId.get(id)).filter((p): p is ProjectSummary => !!p);
  const showBlocks = filter !== 'trashed' && !searching;
  const toggleFavorite = async (p: ProjectSummary) => {
    setMarkProblem('');
    const r = await marks.toggleFavorite(p.id, knownIds);
    if (r === 'full') setMarkProblem(FAVORITES_FULL);
    else if (r === 'impossible') setMarkProblem(FAVORITE_FAILED);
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
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nouveau projet
          </Button>
          <Button onClick={openNewBoard}>{NEW_BOARD}</Button>
          <Button onClick={() => setFromModel(true)} data-testid="from-model-open">
            {FROM_MODEL_ENTRY}
          </Button>
          <Button onClick={() => setDuplicating(true)} data-testid="project-copy-open-dialog">
            {PROJECT_COPY_ENTRY}
          </Button>
        </div>
      </header>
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
      {duplicating && <ProjectCopyDialog projects={everyone.data ?? []} onClose={() => setDuplicating(false)} onOpen={(id) => { setDuplicating(false); navigate({ kind: 'project', projectId: id }); }} />}
      <div className="view-toolbar" role="group" aria-label="Filtrer les projets">
        {(
          [
            ['active', 'Actifs'],
            ['closed', 'Clôturés'],
            ['archived', 'Archivés'],
            ['all', 'Tous'],
          ] as const
        ).map(([key, label]) => (
          <Button key={key} size="sm" variant={filter === key ? 'primary' : 'secondary'} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </Button>
        ))}
        <TrashedChip count={trashedList.length} pressed={filter === 'trashed'} onClick={() => setFilter('trashed')} />
      </div>
      {fieldShown && <ProjectSearchField value={searchText} found={shown.length} onChange={setQuery} />}
      <p className="sr-only" role="status" data-testid="project-marks-announce">
        {markAnnounce}
      </p>
      {markProblem && (
        <p className="muted small" role="alert">
          {markProblem}
        </p>
      )}
      <ProjectsNoticeRegion message={notice} />
      {/* Liste refusée : message expliqué avec « Détails » (fiche `uc08-visibilite`, T0) ; autre erreur : bandeau habituel. */}
      <ListErrorNotice error={projects.error} />
      {overview.error && (
        <p className="muted small" role="status" data-testid="overdue-unavailable">
          Les retards par projet n’ont pas pu être lus : {overview.error.message}
        </p>
      )}
      {filter === 'trashed' && (
        <>
          <h2 className="ptrash-heading">{TRASHED_LIST_TITLE}</h2>
          <TrashedProjects
            projects={trashedList}
            canRestore={(id) => rightsOf.data?.[id] === true}
            announce={setNotice}
            focusTitle={() => title.current?.focus()}
          />
        </>
      )}
      {filter !== 'trashed' && projects.loading && !projects.data && <Spinner />}
      {filter !== 'trashed' && projects.data && projects.data.length === 0 && filter !== 'active' && <p className="muted">Aucun projet dans cette catégorie.</p>}
      {filter !== 'trashed' && projects.data && projects.data.length === 0 && filter === 'active' && (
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
            : 'Choisissez une méthode fournie ou la méthode vierge : l’assistant explique chaque choix et annonce les champs obligatoires de la méthode retenue. La méthode simple fonctionne sans serveur ni service externe.'}
        </EmptyState>
      )}
      {showBlocks && (
        <ProjectMarksBlocks
          favorites={favoriteProjects}
          recent={recentProjects}
          lateOf={(id) => overdueByProject.get(id) ?? 0}
          readsEachOf={(id) => readsEachBy.get(id) ?? null}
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
      {showBlocks && (favoriteProjects.length > 0 || recentProjects.length > 0) && <h2 className="mark-heading">{LIST_TITLE}</h2>}
      {filter !== 'trashed' && !marks.canSave && shown.length > 0 && <MarksReason reason={marks.cannotSaveReason} />}
      <ul className="project-grid">
        {shown.map((p) => {
          // Copie partielle (L5-3b) : compteurs et dates du périmètre seulement — jamais de totaux implicites
          // (les éléments d'une copie ne portent pas d'état) ni de date invalide ; badge de réception conservé.
          const copy = isCopy(p);
          const readsEach = copy ? null : (readsEachBy.get(p.id) ?? null);
          const open = p.counts.todo + p.counts.active;
          const late = overdueByProject.get(p.id) ?? 0;
          const reach = reachByProject.get(p.id);
          const modified = neutralDateTime(p.updatedAt);
          return (
            <li key={p.id} className="project-item">
              <button type="button" className="project-card" onClick={() => navigate({ kind: 'project', projectId: p.id })}>
                <span className="project-card-title">
                  {p.name}
                  {p.code && <span className="muted"> · {p.code}</span>}
                </span>
                <span className="project-card-meta">
                  <Badge>{p.methodName ? `${p.methodName} v${p.methodVersion}` : 'Méthode inconnue sur ce poste'}</Badge>
                  {p.status !== 'active' && <Badge tone="warning">{STATUS_LABEL[p.status]}</Badge>}
                  {copy && (
                    <Badge tone="warning" title="Rendue d’une copie reçue du point : éléments du périmètre seulement, lecture seule">
                      Copie partielle
                    </Badge>
                  )}
                  {reach && reach !== 'entire' && (
                    <Badge tone={REACH_BADGE[reach].tone} title="Ce que le poste reçoit de ce projet à la synchronisation">
                      {REACH_BADGE[reach].label}
                    </Badge>
                  )}
                </span>
                <span className="project-card-counts">
                  {copy ? (
                    copyScopeCount(p.counts.total)
                  ) : readsEach === null ? null : (
                    <>
                      {open} en cours ou à faire · {plural(p.counts.done, 'terminé', 'terminés')}
                      {late > 0 && (
                        <>
                          {' · '}
                          <span className="overdue-count" data-overdue="true">
                            {plural(late, 'élément en retard', 'éléments en retard')}
                          </span>
                        </>
                      )}
                      {readsEach === false && <span data-testid="project-card-partial"> ({CARD_PARTIAL_READ})</span>}
                    </>
                  )}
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
