/**
 * Cadre de l'espace ouvert (D-348, cinq espaces) : en haut, le choix de l'espace (Ma journée, Portefeuille, Projet, Studio,
 * Paramètres) ; à gauche, le menu de l'espace ouvert (`spaceMenu`) ; dans l'espace « Projet », le menu du projet ouvert, que
 * la page du projet pose dans la barre (`ProjectMenuSlotContext`). Chaque espace rouvre le dernier écran qu'on y a vu pendant
 * la session. « Aide » toujours en bas ; compte, changement d'espace et bandeaux jamais masqués.
 */
import { distinctProjectNames } from '../../core/domain/project-homonyms';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { WorkspaceInfo } from '../../core/contracts/entities';
import { call, toApiError } from '../api/client';
import { saysSharedName } from '../api/refusal';
import { useQuery } from '../api/hooks';
import { exceptProjectContent } from '../api/refresh';
import { ReadFailures } from '../components/read-failures';
import { Button, ConfirmClose, FormField, Modal } from '../components/ui';
import { answerClose, dirtyGuards, registerGeneralClosePresenter, saveDirtyGuards } from '../components/leave-guard';
import { lockWorkspaceNow } from '../components/typing-shelter';
import { leaveField, windowTyping } from '../components/window-typing';
import { MenuIcon, Sign } from '../components/icons';
import { NetworkShareNotice } from './NetworkShareNotice';
import { ProgramFolderNotice } from './ProgramFolderNotice';
import { DeepFolderNotice } from './DeepFolderNotice';
import { RecoveryGate } from './RecoveryGate';
import { OpenFolderGate } from '../features/projectfolder/OpenFolderGate';
import { useToast } from '../components/toast';
import { useLastGestureKey } from '../components/undo/last-gestures';
import { notifyPeopleChanged, PeopleContext, peopleFrom } from '../components/people-context';
import { PeopleListProvider } from '../features/people/PeopleListProvider'; // RES-PERS
import { useMovedWaves } from '../features/rollout/wave-notices';
import { FEATURES, workspaceSections } from '../features/registry';
import { currentProjectNav, subscribeProjectNav } from '../features/projects/current-project-nav';
import { PanelBoundary } from '../features/projects/module-panel-list';
// Écrans chargés à la demande (US-018, D-327) : déclarés à la place de leur import, pour garder l'ordre des feuilles de style.
const ProjectPage = lazyScreen(() => import('../features/projects/ProjectPage'), 'ProjectPage');
const ProjectsPage = lazyScreen(() => import('../features/projects/ProjectsPage'), 'ProjectsPage');
const AllMeetingsPage = lazyScreen(() => import('../features/meetings/AllMeetingsPage'), 'AllMeetingsPage');
import { loadRemindersShared, localToday } from '../features/reminders/data';
const MyWorkPage = lazyScreen(() => import('../features/my-work/MyWorkPage'), 'MyWorkPage');
const HelpPage = lazyScreen(() => import('../features/help/HelpPage'), 'HelpPage');

/** Rubriques où l'on choisit une personne (D-575) : responsable d'une demande, commanditaire d'un programme, rôles d'un projet neuf (D-696). */
const PEOPLE_SECTIONS: ReadonlySet<string> = new Set(['requests', 'portfolio', ...PORTFOLIO_VIEWS.map((v) => v.key), 'all-tasks', 'studio-home', 'project-templates', 'work-templates']);
// Écran d'arrivée par défaut (« Mon travail ») et pages des projets : lus avec le cadre, sans attendre leur
// premier affichage ni la lecture en tâche de fond (ouvrir un projet est le geste le plus courant).
preloadScreen(MyWorkPage);
preloadScreen(ProjectsPage);
preloadScreen(ProjectPage);
import { SHELL_KEYS } from '../../core/ui/templates';
import { DEFAULT_SPACE, menuEntryOf, SPACES, spaceMenu, TWIN_ENTRIES, type SpaceKey } from '../../core/ui/spaces';
import { closeWorkspaceGuarded, guardedNavigator, keyOfRoute, routeOf, SHELL_ENTRIES, routeToRemember, spaceOfRoute, spaceRoute, type GuardedNavigator } from './menu/model';
import { keepPlace, placeToReopen } from './menu/last-place';
import { PreferencesContext, usePreferences } from './menu/usePreferences';
import { favoriteEntries, FavoritesDialog } from './menu/FavoritesDialog';
import { SpaceMenu, type MenuEntry } from './menu/SpaceMenu';
import { useLook } from './looks';
import { ViewChoice } from '../components/view-choice';
import { ProjectMenuSlotContext } from './project-menu-slot';
import { ProjectChoicePage } from './ProjectChoicePage';
import { keepMenuShown, menuShown, onWindowSize, windowSize } from './menu-fold';
import { appShortcut, newButton, projectSpaceButton, saveButton } from './shortcuts';
import './espaces.css';
import './menu-edges.css';
import './titres-fixes.css';
import { useBeside } from './beside/use-beside';
import { TrailButtons, useTrail } from './TrailButtons';
import { startLaunchReminder } from './launch-reminder';
import { NavigationContext, type LeaveGuard, type Route } from './navigation';
import { DueFlows } from '../features/flows/DueFlows';
import { ExpectedNews } from '../features/projects/ExpectedNews';
import { ReminderCenter } from '../features/reminders/ReminderCenter';
import { startBoardCardsReminder } from './board-reminder';
import { LentConfirmGate } from '../features/sharing/LentConfirmGate';
import { LaunchHost } from './LaunchHost';
import { RelayEndNotices } from '../features/sharing/RelayEndNotices';
import { SearchButton } from '../features/search/SearchDialog';
import { ShortcutsWindow } from '../features/help/shortcuts-help';
import { SearchWindow } from './SearchWindow';
import { PORTFOLIO_VIEWS, portfolioChoices } from '../features/portfolio/views';
import type { FrameAct } from '../features/search/gestures';
import { seeEntry, startNewMarks, useNewEntries } from './new-marks';
import { NewDot, newTitle } from '../components/new-dot';
import { readProjectFavorite, useProjectFavorites } from './menu/project-favorites';
import { otherDialogOpen, shortcutOpensSearch } from '../features/search/use-search';
import { lazyScreen, preloadLazyScreens, preloadScreen } from '../components/lazy-screen';
import { ErrorBoundary } from '../components/error-boundary';
import { LateDaysProvider, ProjectLateDays } from '../components/late-days';

export function WorkspaceLayout({ workspace }: { workspace: WorkspaceInfo }) {
  // Fermeture de la fenêtre (V2-6, D-9 d'AUD-8) : une saisie non enregistrée gardée par `dirtyGuards()` pose la question
  // (« Continuer la saisie » / « Abandonner les modifications » / « Enregistrer et fermer » si chaque saisie sait s'enregistrer).
  const [closeAsk, setCloseAsk] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  useEffect(() => registerGeneralClosePresenter(() => setCloseAsk(true)), []);
  useLastGestureKey(); // D-1296
  // Premier écran monté : les morceaux des autres écrans sont lus en tâche de fond (US-018), la navigation reste immédiate.
  useEffect(() => preloadLazyScreens(), []);
  // Écran d'arrivée : « Mon travail », dans « Ma journée » (R-50 Q2 ; D-348) ; après un verrouillage, la page où l'on était (D-888).
  const [route, setRoute] = useState<Route>(() => placeToReopen(workspace) ?? { kind: 'my-work' });
  const routeRef = useRef(route);
  routeRef.current = route;
  // R12 : un clic sur la rubrique déjà ouverte est seulement signalé (`reselected`) ; la rubrique décide, sans perte.
  const [reselected, setReselected] = useState(0);
  // Navigation gardée (MC71-UA-5, MC73-UB-1) : la garde de l'écran courant est consultée avant tout changement
  // d'écran, au nouveau clic et avant de quitter l'espace ; même écran : ni consultée ni retirée. Un écran retire sa
  // garde lui-même à son démontage (`setLeaveGuard(null)`).
  const navigator = useRef<GuardedNavigator | null>(null);
  navigator.current ??= guardedNavigator(
    () => routeRef.current,
    (next) => {
      routeRef.current = next;
      setRoute(next);
    },
  );
  // Menu repliable (UI-12) : sous ~720 px la barre latérale se replie derrière le bouton « Menu » (clavier :
  // Entrée/Espace ouvre, Échap replie, le voile referme au pointeur ; voir `.nav-toggle` dans accessibilite.css).
  const [navOpen, setNavOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const navToggleRef = useRef<HTMLButtonElement>(null);
  // À l'ouverture le focus va sur la première entrée du menu : sans lui, le clavier devrait remonter toute la page.
  useEffect(() => {
    if (navOpen) sidebarRef.current?.querySelector<HTMLElement>('.nav-item')?.focus();
  }, [navOpen]);
  const navOpenRef = useRef(navOpen);
  navOpenRef.current = navOpen;
  // ERG-04 (audit du 21/12/2026) : au-delà de 720 px, le même bouton montre ou masque le menu, choix retenu sur ce poste.
  const [size, setSize] = useState(() => windowSize());
  const [navShown, setNavShown] = useState(() => menuShown(windowSize()));
  useEffect(
    () =>
      onWindowSize((next) => {
        setSize(next);
        setNavShown(menuShown(next));
        setNavOpen(false);
      }),
    [],
  );
  const small = size === 'petite';
  const menuVisible = small ? navOpen : navShown;
  // Menu masqué par un redimensionnement ou un zoom alors que le clavier y était : le focus va au bouton qui le rouvre.
  // Écouteur du DOM, pas de React : le menu du projet est posé dans la barre par un portail. Le focus peut être encore sur
  // l'élément qui vient d'être masqué : le navigateur ne le retire qu'à l'affichage suivant.
  const navHadFocus = useRef(false);
  useEffect(() => {
    const bar = sidebarRef.current;
    const onFocus = (e: FocusEvent) => (navHadFocus.current = bar?.contains(e.target as Node) ?? false);
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, []);
  useEffect(() => {
    if (menuVisible || !navHadFocus.current) return;
    navHadFocus.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || sidebarRef.current?.contains(active)) navToggleRef.current?.focus();
  }, [menuVisible]);
  const toggleMenu = () => {
    if (small) return setNavOpen((v) => !v);
    keepMenuShown(size, !navShown);
    setNavShown(!navShown);
  };
  // DSA-01 : au très grand zoom, les cinq parties se rangent sous un bouton qui porte le nom de la partie ouverte.
  const [partsOpen, setPartsOpen] = useState(false);
  const partsToggleRef = useRef<HTMLButtonElement>(null);
  // Échap replie le menu ouvert (petite fenêtre) et rend le focus au bouton « Menu ». Écouteur du DOM, pas de React : le menu
  // du projet est posé dans la barre par un portail, dont les événements React remontent à la page du projet, pas ici.
  useEffect(() => {
    const bar = sidebarRef.current;
    if (!bar) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !navOpenRef.current) return;
      e.stopPropagation();
      setNavOpen(false);
      navToggleRef.current?.focus();
    };
    bar.addEventListener('keydown', onKey);
    return () => bar.removeEventListener('keydown', onKey);
  }, []);
  const goTo = (next: Route): Promise<boolean> => {
    setNavOpen(false);
    return navigator.current!.go(next);
  };
  const go = (next: Route) => void goTo(next);
  const openEntry = (key: string) => {
    setNavOpen(false);
    const pinned = readProjectFavorite(key);
    if (pinned) return go({ kind: 'project', ...pinned });
    const next = routeOf(key);
    if (next.kind === 'section' && route.kind === 'section' && route.key === next.key) {
      void navigator.current!.reselect().then((ok) => {
        if (ok) setReselected((n) => n + 1);
      });
      return;
    }
    go(next);
  };
  const prefs = usePreferences();
  const sections = useMemo(() => workspaceSections(), []);
  const available = useMemo(
    () => [...SHELL_ENTRIES.map((e) => ({ key: e.key, label: e.label })), ...sections.map((x) => ({ key: x.key, label: x.label }))],
    [sections],
  );
  // Espace affiché (D-348) : celui de l'écran ; « Aide » garde l'espace d'où l'on vient.
  const lastSpace = useRef<SpaceKey>(DEFAULT_SPACE);
  const space = spaceOfRoute(route) ?? lastSpace.current;
  lastSpace.current = space;
  // Dernier écran vu dans chaque espace, pour la session : un espace se rouvre là où on l'a laissé (sauf « Ma journée », `spaceRoute`).
  const lastRouteOf = useRef(new Map<SpaceKey, Route>());
  const routeSpace = spaceOfRoute(route);
  if (routeSpace) lastRouteOf.current.set(routeSpace, routeToRemember(route));
  useEffect(() => keepPlace(workspace, routeToRemember(route)), [workspace, route]);
  const menuStyle = useLook('menu');
  // D-1418 : sur la racine, pour que les listes des fenêtres suivent aussi.
  const rows = useLook('rows');
  useEffect(() => void document.documentElement.toggleAttribute('data-tight-rows', rows === 'tight'), [rows]);
  const projectFavorites = useProjectFavorites(prefs.favorites);
  const favorites = useMemo(() => favoriteEntries(prefs.favorites, [...available, ...projectFavorites]), [prefs.favorites, available, projectFavorites]);
  // D-1415 : fonctions nouvelles signalées jusqu'à l'ouverture de leur rubrique.
  useEffect(() => startNewMarks(workspace.createdAt), [workspace.createdAt]);
  const newOnes = useNewEntries(menuStyle);
  const [choosingFavorites, setChoosingFavorites] = useState(false);
  const menuGroups = spaceMenu(space, available, menuStyle);
  const help = available.find((e) => e.key === SHELL_KEYS.help);
  const openSpace = (target: SpaceKey) => {
    setPartsOpen(false);
    go(spaceRoute(target, lastRouteOf.current.get(target), spaceMenu(target, available, menuStyle)[0]?.entries[0]?.key));
  };
  // Place du menu du projet dans la barre de gauche (espace « Projet ») : un état, pour que la page du projet s'y pose dès
  // qu'elle est en page.
  const [projectSlot, setProjectSlot] = useState<HTMLElement | null>(null);
  // Rubrique du projet choisie : sur petite fenêtre, le menu se replie et le focus va au contenu (il ne tombe pas sur la page).
  const projectMenuSlot = useMemo(
    () => ({
      element: projectSlot,
      closeNav: () => {
        if (!navOpenRef.current) return;
        setNavOpen(false);
        focusMain();
      },
    }),
    [projectSlot],
  );
  const profile = useQuery(() => call('profile.get'), [], exceptProjectContent);
  // « Verrouiller » (D-888) n'a de sens que si la réouverture demande le mot de passe sur ce poste.
  const protection = useQuery(() => call('workspace.keyStatus').catch(() => null), [], exceptProjectContent).data;
  const canLock = !!protection?.passwordSet && !protection.remembered;
  // Projets actifs, relus à chaque changement de projet ou d'espace.
  const projects = useQuery(
    () => call('projects.list', { status: ['active'] }),
    [],
    (n) => n.some((x) => x.entityKind === 'project' || x.entityKind === 'workspace'),
  );
  // Personnes proposées dans les champs « personne » (PIL-P) : le nom du profil.
  const people = useMemo(() => peopleFrom(profile.data), [profile.data]);
  useMovedWaves(); // D-864
  const toast = useToast();
  // Recherche globale (T10) : fenêtre montée seulement ouverte (rien n'est gardé) ; Ctrl + K (Cmd + K) l'ouvre tant que l'espace
  // est ouvert, sauf dans un texte riche ou un commentaire, pendant une composition ou quand un autre dialogue est ouvert.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchOpenRef = useRef(false);
  searchOpenRef.current = searchOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!shortcutOpensSearch(e, { searchOpen: searchOpenRef.current, otherDialogOpen: otherDialogOpen() })) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // ERG-18 et D-601 : raccourcis généraux (`shortcuts.ts`). Une fenêtre ouverte garde la main, sauf pour Ctrl + S, qui enregistre la sienne.
  const openSpaceRef = useRef(openSpace);
  openSpaceRef.current = openSpace;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = appShortcut(e);
      if (!s) return;
      e.preventDefault();
      if (s.kind === 'save') {
        // Comme à la souris : le champ où l'on écrit est quitté d'abord, sa valeur part avec le reste ; le curseur y revient ensuite.
        const field = leaveField();
        const button = saveButton(field ?? document.activeElement);
        if (button === 'auto') sayRef.current('Cette fiche s’enregistre toute seule.');
        else if (button === 'none') sayRef.current('Ctrl + S ne sert pas ici : utilisez les boutons de l’écran.');
        else if (button === 'idle') sayRef.current('Rien à enregistrer pour le moment, ou il manque une information.');
        else if (button === 'several') sayRef.current('Placez d’abord le curseur dans ce que vous voulez enregistrer.');
        else button.click();
        if (field?.isConnected && document.activeElement === document.body) field.focus();
        return;
      }
      if (searchOpenRef.current || otherDialogOpen()) return;
      if (s.kind !== 'help') {
        // Une valeur prise à la sortie du champ ne se perd pas en changeant d'écran ; si une question suit, le curseur reviendra au champ.
        const field = leaveField();
        if (field?.isConnected && dirtyGuards().length > 0) field.focus();
      }
      if (s.kind === 'space') return openSpaceRef.current(SPACES[s.index]!.key);
      if (s.kind === 'help') return setShortcutsOpen(true);
      if (s.kind === 'project-space') {
        const space = projectSpaceButton(s.index);
        if (space) space.click();
        else sayRef.current(currentProjectNav() ? 'Le menu de ce projet n’a pas autant de rubriques.' : 'Ouvrez d’abord un projet.');
        return;
      }
      const button = newButton();
      if (button) button.click();
      else sayRef.current('Rien à créer sur cet écran.');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  // Bandeaux des modules en tête de tout écran (D-3, fiche SAV).
  const banners = useMemo(() => FEATURES.flatMap((f) => f.moduleBanners ?? []).sort((a, b) => a.order - b.order), []);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [sharedName, setSharedName] = useState<{ name: string; said: string } | null>(null);
  // Rappel de bureau (P3a, EP-14) : chaque jour à l'heure réglée (ou au lancement), quel que soit l'écran d'arrivée.
  const sayRef = useRef(toast.info);
  sayRef.current = toast.info;
  useEffect(
    () =>
      startLaunchReminder({
        load: async () => {
          const { counts } = (await loadRemindersShared()).reminders;
          // Réservations non lues : les autres rappels partent quand même.
          const clashes = await call('bookings.conflicts', {}).catch(() => []);
          return clashes.length > 0 ? { ...counts, bookings: clashes.length } : counts;
        },
        notify: (counts) => call('shell.notifyDesktop', counts),
        settings: () => call('shell.getReminderSettings'),
        say: (message) => sayRef.current(message),
        today: localToday,
        hour: () => new Date().getHours(),
      }),
    [],
  );
  // Notification des cartes du tableau (TL1B, D-69) : son propre déclencheur, indépendant du précédent.
  useEffect(() => startBoardCardsReminder((message) => sayRef.current(message)), []);

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    const name = editingName?.trim();
    if (!name) return;
    try {
      await call('profile.update', { name, sharedName: name === sharedName?.name });
      profile.reload();
      notifyPeopleChanged(); // sans fiche marquée, « moi » se déduit du nom du profil
      setEditingName(null);
      toast.success('Nom mis à jour');
    } catch (err) {
      const error = toApiError(err);
      if (saysSharedName(error)) return setSharedName({ name, said: error.message });
      toast.error('Impossible de modifier le nom', [String((err as Error).message)]);
    }
  };

  const close = async () => {
    // Garde consultée avant de quitter l'espace (U11-1) ; retirée seulement après une fermeture réussie (MC86-U-1).
    const r = await closeWorkspaceGuarded(navigator.current!, () => call('workspace.close'));
    if (r.outcome === 'failed') toast.error('Impossible de fermer l’Espace de travail', [String((r.error as Error).message)]);
  };

  /** Gestes du cadre choisis dans « Rechercher ou demander ». */
  const act = (what: FrameAct) => {
    if (what === 'favorites') setChoosingFavorites(true);
    else if (what === 'beside') beside.show();
    else if (what === 'back') trail.go(-1);
    else if (what === 'lock') lockWorkspaceNow();
    else void close();
  };

  const nav = {
    route,
    navigate: go,
    reselected,
    setLeaveGuard: (guard: LeaveGuard | null) => navigator.current!.setGuard(guard),
  };
  const current = route.kind === 'section' ? sections.find((s) => s.key === route.key) : undefined;
  const activeKey = keyOfRoute(route);
  const markedKey = activeKey === null ? null : menuEntryOf(activeKey, menuStyle);
  useEffect(() => (markedKey === null ? undefined : seeEntry(markedKey, menuStyle)), [markedKey, menuStyle, newOnes]);
  // D-815 : rubriques réunies dans le menu ; le choix entre elles est en haut de la page.
  const twins = markedKey === null || menuStyle === 'full' ? [] : available.filter((e) => e.key === markedKey || TWIN_ENTRIES[e.key] === markedKey);
  // D-336 (RGAA 8.6, WCAG 2.4.2) : le titre de la fenêtre nomme l'écran affiché, puis l'espace.
  // Projet ouvert hors de la liste des actifs (clôturé, archivé, ouvert depuis « Récents ») : son nom est relu à part.
  const openProjectId = route.kind === 'project' ? route.projectId : null;
  const [otherProjectName, setOtherProjectName] = useState<{ id: string; name: string } | null>(null);
  const listedName = openProjectId ? projects.data?.find((p) => p.id === openProjectId)?.name : undefined;
  useEffect(() => {
    if (!openProjectId || listedName || !projects.data) return;
    let live = true;
    call('projects.get', { id: openProjectId })
      .then((p) => live && setOtherProjectName({ id: openProjectId, name: p.project.name }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [openProjectId, listedName, projects.data]);
  const screenName = openProjectId
    ? (listedName ?? (otherProjectName?.id === openProjectId ? otherProjectName.name : undefined))
    : route.kind === 'project-choice'
      ? 'Choisir un projet'
      : available.find((e) => e.key === activeKey)?.label;
  // DSA-05 (audit du 21/12/2026) : dans un projet, la rubrique affichée d'abord (« Kanban — Intranet — … »).
  const projectNav = useSyncExternalStore(subscribeProjectNav, currentProjectNav, currentProjectNav);
  const trail = useTrail(route, projectNav, goTo);
  const beside = useBeside(openProjectId, projects.data);
  const acts: FrameAct[] = ['favorites', ...(beside.offered ? (['beside'] as const) : []), ...(trail.back ? (['back'] as const) : []), ...(canLock ? (['lock'] as const) : []), 'leave'];
  const tabName = openProjectId && projectNav?.projectId === openProjectId ? projectNav.activeLabel : undefined;
  useEffect(() => {
    document.title = [tabName, screenName, workspace.name, 'Project OS'].filter(Boolean).join(' — ');
  }, [tabName, screenName, workspace.name]);
  useEffect(() => () => void (document.title = 'Project OS'), []);
  useEffect(() => () => void (portfolioChoices.withClosed = false), []);
  // D-336 (RGAA 12.7, WCAG 2.4.1) : lien d'évitement vers la zone principale, premier arrêt de la tabulation.
  const mainRef = useRef<HTMLElement>(null);
  // Focalisable le temps du saut seulement : un clic dans une zone vide ne doit pas lui donner le focus.
  function focusMain(): void {
    const main = mainRef.current;
    if (!main) return;
    main.setAttribute('tabindex', '-1');
    main.focus();
    main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
  }
  // Entrée d'où l'on ouvre l'Aide : une rubrique qui correspond à une fonction principale ouvre l'onglet qui l'explique.
  const lastEntryBeforeHelp = useRef<string | null>(null);
  if (activeKey !== SHELL_KEYS.help) lastEntryBeforeHelp.current = activeKey;
  // Un favori n'est jamais marqué « page affichée » : sa place habituelle, dans les groupes, l'est déjà.
  const entryButton = (key: string, label: string, favorite = false, project?: string) => (
    <button type="button" className={!favorite && markedKey === key ? 'nav-item active' : 'nav-item'} aria-current={!favorite && markedKey === key ? 'page' : undefined} title={favorite ? undefined : newTitle(newOnes.get(key))} onClick={() => openEntry(key)}>
      <MenuIcon entryKey={project ? 'partie:projet' : key} />
      <span className="nav-label">
        {label}
        {project && <span className="nav-of"> {project}</span>}
      </span>
      {!favorite && <NewDot of={newOnes.get(key)} />}
    </button>
  );
  // Projets actifs (12 au plus) : dans « Ma journée », sous « Projets » dans le portefeuille, et à choisir dans l'espace « Projet »
  // sans projet ouvert.
  // FUN-N24 : deux projets actifs de même nom se distinguent par leur code, sinon par leur date de création.
  const sidebarNames = distinctProjectNames(projects.data ?? []);
  // Des projets qui arrivent allongent le menu : la rubrique ouverte reste visible. Le clavier ne bouge pas.
  const projectCount = projects.data?.length ?? 0;
  useEffect(() => {
    // Jamais `scrollIntoView` : le navigateur ferait partir de là la touche Tab, et « Aller au contenu » ne serait plus son premier arrêt.
    const current = document.querySelector('.sidebar [aria-current="page"]');
    let box = current?.parentElement ?? null;
    while (box && !(box.scrollHeight > box.clientHeight && ['auto', 'scroll'].includes(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!current || !box) return;
    const [line, frame] = [current.getBoundingClientRect(), box.getBoundingClientRect()];
    if (line.top < frame.top) box.scrollTop += line.top - frame.top;
    else if (line.bottom > frame.bottom) box.scrollTop += line.bottom - frame.bottom;
  }, [projectCount]);
  const [allProjects, setAllProjects] = useState(false);
  const projectList = (shown: number) => !projects.failed && projects.data && projects.data.length > 0 && (
    // Lecture en échec : rien de la liste précédente.
    <ul className="sidebar-sub">
      {projects.data.slice(0, shown).map((p) => (
        <li key={p.id}>
          <button
            type="button"
            className={route.kind === 'project' && route.projectId === p.id ? 'nav-sub active' : 'nav-sub'}
            aria-current={route.kind === 'project' && route.projectId === p.id ? 'page' : undefined}
            onClick={() => go({ kind: 'project', projectId: p.id })}
            title={sidebarNames.get(p.id) ?? p.name}
          >
            {sidebarNames.get(p.id) ?? p.name}
          </button>
        </li>
      ))}
      {shown < Math.min(12, projects.data.length) && (
        <li>
          <button type="button" className="nav-sub nav-sub-more" onClick={(e) => {
              // Le bouton s'en va : le clavier reprend sur le premier projet qu'il montre.
              const list = e.currentTarget.closest('ul');
              flushSync(() => setAllProjects(true));
              list?.querySelectorAll<HTMLElement>('.nav-sub')[shown]?.focus();
            }}>
            {projects.data.length > 12 ? `Voir ${12 - shown} autres projets` : projects.data.length - shown === 1 ? 'Voir l’autre projet' : `Voir les ${projects.data.length - shown} autres`}
          </button>
        </li>
      )}
    </ul>
  );
  const projectLinks = projectList(12);

  return (
    <NavigationContext.Provider value={nav}>
      <PreferencesContext.Provider value={prefs}>
      <LateDaysProvider unit={prefs.lateUnit}>
      <ProjectMenuSlotContext.Provider value={projectMenuSlot}>
      <div data-menu-style={menuStyle} className={`${navOpen ? 'layout nav-open' : 'layout'}${!small && !navShown ? ' nav-hidden' : ''}`}>
        <button
          type="button"
          className="skip-link"
          onClick={() => {
            // Focalisable le temps du saut seulement : un clic dans une zone vide ne doit pas lui donner le focus.
            focusMain();
          }}
        >
          Aller au contenu
        </button>
        {/* D-348 : choix de la partie de l'application (« espace » dans le code), en haut de l'écran ; le menu de gauche suit. */}
        <nav
          className={partsOpen ? 'spaces-bar parts-open' : 'spaces-bar'}
          aria-label="Parties de l’application"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !partsOpen) return;
            e.stopPropagation();
            setPartsOpen(false);
            partsToggleRef.current?.focus();
          }}
          onBlur={(e) => {
            if (partsOpen && !e.currentTarget.contains(e.relatedTarget as Node | null)) setPartsOpen(false);
          }}
        >
          {/* ERG-04 : montre ou masque le menu de gauche, à toute largeur ; en petite fenêtre, il s'ouvre par-dessus la page. */}
          <button
            type="button"
            className="nav-toggle"
            ref={navToggleRef}
            aria-expanded={menuVisible}
            aria-controls="workspace-menu"
            title={menuVisible ? 'Masquer le menu' : 'Afficher le menu'}
            onClick={toggleMenu}
          >
            <Sign kind="menu" /> <span className="nav-toggle-label">Menu</span>
          </button>
          <TrailButtons trail={trail} />
          {/* Frise : nom de l'application en tête de la barre de gauche (cadre.css) ; déjà dans le titre de la fenêtre pour un lecteur d'écran. */}
          <span className="rail-brand" aria-hidden="true">
            {menuStyle === 'columns' ? SPACES.find((s) => s.key === space)?.label : 'Project OS'}
          </span>
          {/* Montré seulement au très grand zoom (accessibilite.css) : la liste s'ouvre alors sous lui. */}
          <button type="button" className="spaces-toggle" ref={partsToggleRef} aria-expanded={partsOpen} aria-controls="spaces-list" onClick={() => setPartsOpen((v) => !v)}>
            {SPACES.find((s) => s.key === space)?.label}
            <span className="sr-only"> : changer de partie</span> <Sign kind="open" />
          </button>
          <ul className="spaces-list" id="spaces-list">
            {SPACES.map((s) => {
              // UXI-20 : dans l'Aide, seule « Aide » est marquée ; la partie d'où l'on vient garde son menu.
              const marked = s.key === space && route.kind !== 'help';
              return (
                <li key={s.key}>
                  <button type="button" className={marked ? 'space-tab active' : 'space-tab'} aria-current={marked ? 'true' : undefined} data-space={s.key} onClick={() => openSpace(s.key)}>
                    <MenuIcon entryKey={`partie:${s.key}`} />
                    {s.label}
                  </button>
                </li>
              );
            })}
          </ul>
          {/* S8 (D-444) : une seule entrée, toujours au même endroit, pour chercher, aller à un geste ou demander à l'assistant. */}
          <SearchButton onOpen={() => setSearchOpen(true)} />
        </nav>
        {/* DSA-16 : posé à droite de la barre du haut, donc juste après elle dans l'ordre du clavier (avant le menu de gauche). */}
        <ReminderCenter />
        <DueFlows />
        <ExpectedNews />
        <nav
          className="sidebar"
          id="workspace-menu"
          aria-label="Navigation de l’Espace de travail"
          ref={sidebarRef}
        >
          <div className="sidebar-ws">
            <div className="sidebar-ws-head">
              <span className="sidebar-ws-label">Espace de travail</span>
            </div>
            <strong className="sidebar-ws-name" title={workspace.directory}>
              {workspace.name}
            </strong>
          </div>
          {space === 'projet' ? (
            // Espace « Projet » : le projet ouvert pose ici son menu ; sans projet ouvert, les projets actifs à choisir.
            <div className="sidebar-project">
              {route.kind !== 'project' && (
                <div className="sidebar-group">
                  <span className="sidebar-group-label" id="menu-group-choix-projet">
                    Projets actifs
                  </span>
                  {projectLinks || (projects.data && !projects.failed && <p className="sidebar-empty">Aucun projet actif.</p>)}
                </div>
              )}
              {route.kind === 'project' && (
                <div className="project-menu-head">
                  <span className="sidebar-ws-label">Projet ouvert</span>
                  <strong className="project-menu-name" title={screenName}>{screenName ?? '…'}</strong>
                  <span className="project-menu-acts">
                    <button type="button" className="sidebar-link" title="Ouvrir un autre projet" onClick={() => go({ kind: 'project-choice' })}>
                      Autre projet
                    </button>
                    {beside.offered && (
                      <button type="button" className="sidebar-link" aria-label="Regarder un autre projet à côté" title="Regarder un autre projet à côté, dans une seconde fenêtre" onClick={beside.show}>
                        <Sign kind="beside" />
                      </button>
                    )}
                  </span>
                </div>
              )}
              {/* Place vide, réservée au portail du menu du projet : React n'y rend rien lui-même. */}
              <div ref={setProjectSlot} />
            </div>
          ) : (
            <SpaceMenu
              key={menuStyle}
              space={space}
              favorites={favorites}
              groups={menuGroups}
              marked={markedKey}
              folding={menuStyle === 'groups'}
              fresh={newOnes}
              onChooseFavorites={() => setChoosingFavorites(true)}
              entry={(e: MenuEntry, favorite) => (
                <>
                  {entryButton(e.key, e.label, favorite, e.project)}
                  {!favorite && e.key === SHELL_KEYS.projects && menuStyle !== 'short' && projectList(menuStyle !== 'full' && !allProjects ? 3 : 12)}
                </>
              )}
            >
              {/* Avant la liste des projets, qui peut être longue (D-1288). Dès qu'il y a un favori, le bouton est en tête du menu. */}
              {favorites.length === 0 && (
                <li className="sidebar-group">
                  <button type="button" className="sidebar-link favorites-choose" onClick={() => setChoosingFavorites(true)}>
                    Choisir mes favoris
                  </button>
                </li>
              )}
              {space === 'journee' && projectLinks && (
                // Accès direct aux projets en cours depuis la journée (le même accès que sous « Projets » du portefeuille).
                <li className="sidebar-group">
                  <span className="sidebar-group-label" id="menu-group-projets-en-cours">
                    Projets en cours
                  </span>
                  {projectLinks}
                </li>
              )}
            </SpaceMenu>
          )}
          {help && (
            <ul className="sidebar-nav sidebar-bottom">
              <li>{entryButton(help.key, help.label)}</li>
            </ul>
          )}
          <div className="sidebar-footer">
            <div className="muted small">
              <span className="rail-word">Vous êtes : </span>{profile.data?.name ?? '…'}{' '}
              <button type="button" className="sidebar-link" title="Modifier mon nom" onClick={() => setEditingName(profile.data?.name ?? '')}>
                Modifier mon nom
              </button>
            </div>
            <div className="sidebar-ws-acts">
              {canLock && (
                <Button size="sm" variant="ghost" title="Verrouiller l’Espace de travail : votre saisie est gardée, le mot de passe sera redemandé" onClick={lockWorkspaceNow}>
                  <Sign kind="lock" /> <span className="rail-word">Verrouiller l’Espace de travail</span>
                </Button>
              )}
              <Button size="sm" variant="ghost" title="Changer d’Espace de travail" onClick={() => void close()}>
                Changer<span className="rail-word"> d’Espace de travail</span>
              </Button>
            </div>
          </div>
        </nav>
        {/* Voile du menu replié (petite fenêtre) : un clic replie ; hors de la tabulation, Échap et « Menu » suffisent. */}
        <button type="button" className="nav-scrim" tabIndex={-1} aria-label="Fermer le menu" onClick={() => setNavOpen(false)} />
        {choosingFavorites && <FavoritesDialog entries={available.filter((e) => e.key !== SHELL_KEYS.help)} pinned={projectFavorites} projectId={openProjectId} prefs={prefs} onClose={() => setChoosingFavorites(false)} />}
        {editingName !== null && (
          <Modal
            title="Votre nom"
            onClose={() => setEditingName(null)}
            footer={
              <>
                <Button onClick={() => setEditingName(null)}>Annuler</Button>
                <Button data-shortcut="save" variant="primary" type="submit" form="profile-form" disabled={!editingName.trim()}>
                  {sharedName?.name === editingName.trim() ? 'Garder ce nom quand même' : 'Enregistrer'}
                </Button>
              </>
            }
          >
            <form id="profile-form" onSubmit={saveName}>
              <FormField label="Nom affiché dans l’historique" htmlFor="profile-name" hint="S’applique aux prochaines modifications ; l’historique existant n’est pas réécrit." required>
                <input id="profile-name" value={editingName} onChange={(e) => setEditingName(e.target.value)} maxLength={120} required />
              </FormField>
              {sharedName?.name === editingName.trim() && (
                <p className="field-error" role="alert">
                  {sharedName.said}
                </p>
              )}
            </form>
          </Modal>
        )}
        {/* D-336 (RGAA 12.6) : zone principale identifiée ; focalisable par le lien d'évitement seulement. */}
        <main className="content" id="contenu" ref={mainRef} data-partie={space}>
          <ReadFailures />
          {banners.length > 0 && (
            <div className="module-banners" data-module-banners="">
              {banners.map((b) => (
                <PanelBoundary key={b.key} panelKey={b.key}>
                  {b.render()}
                </PanelBoundary>
              ))}
            </div>
          )}
          {workspace.networkShare && <NetworkShareNotice />}
          {workspace.inProgramFolder && <ProgramFolderNotice />}
          <DeepFolderNotice directory={workspace.directory} />
          {/* D-485 : proposée à l'arrivée dans un espace neuf seulement, avant son premier projet. */}
          <RecoveryGate workspaceId={workspace.id} offerHere={route.kind === 'my-work' && projects.data?.length === 0} />
          <OpenFolderGate onOpenProject={(projectId) => go({ kind: 'project', projectId })} />
          <RelayEndNotices />
          <LaunchHost onSearch={() => setSearchOpen(true)} />
          {searchOpen && (
            <SearchWindow people={people} entries={available} acts={acts} onAct={act} onClose={() => setSearchOpen(false)} />
          )}
          {shortcutsOpen && <ShortcutsWindow onClose={() => setShortcutsOpen(false)} />}
          <LentConfirmGate />
          {twins.length > 1 && <ViewChoice className="twin-choice twin-choice-page" label="Rubriques réunies" options={twins} value={activeKey!} onChange={openEntry} />}
          {/* RCI-02 : une erreur d'affichage d'un écran ne remplace que lui ; le menu reste. Autre écran : incident effacé. */}
          <ErrorBoundary level="screen" resetKey={JSON.stringify(route)}>
          {/* Liste des personnes : écrans des projets, de « Mon travail », des réunions et des rubriques de `PEOPLE_SECTIONS` ; les
              autres rubriques (Studio compris) ne la reçoivent pas (D-PIL-13). */}
          <PeopleContext.Provider value={people}>
            {/* RES-PERS : la liste des personnes de l'espace complète le nom du profil (autres personnes, autres écritures). */}
            <PeopleListProvider>
            {route.kind === 'my-work' && <MyWorkPage />}
            {route.kind === 'meetings' && <AllMeetingsPage />}
            {route.kind === 'projects' && <ProjectsPage />}
            {route.kind === 'project' && (
              <ProjectLateDays projectId={route.projectId}>
                <ProjectPage key={route.projectId} projectId={route.projectId} initialTab={route.tab} initialItemId={route.itemId} initialAnchor={route.anchor} />
              </ProjectLateDays>
            )}
            {route.kind === 'project-choice' && <ProjectChoicePage projects={projects.data} error={projects.error} onOpen={(projectId) => go({ kind: 'project', projectId })} onAll={() => go({ kind: 'projects' })} />}
            {route.kind === 'section' && current && PEOPLE_SECTIONS.has(current.key) && current.render()}
            </PeopleListProvider>
          </PeopleContext.Provider>
          {route.kind === 'help' && <HelpPage from={lastEntryBeforeHelp.current} />}
          {route.kind === 'section' && current && !PEOPLE_SECTIONS.has(current.key) && current.render()}
          </ErrorBoundary>
        </main>
      </div>
      {closeAsk && (
        <ConfirmClose
          busy={closeBusy}
          onContinue={() => setCloseAsk(false)}
          onDiscard={() => {
            setCloseAsk(false);
            answerClose(true);
          }}
          onSave={
            !windowTyping() && dirtyGuards().every((g) => g.save)
              ? () => {
                  setCloseBusy(true);
                  void (async () => {
                    const saved = await saveDirtyGuards();
                    setCloseBusy(false);
                    setCloseAsk(false);
                    if (saved) answerClose(true);
                  })();
                }
              : undefined
          }
        />
      )}
      </ProjectMenuSlotContext.Provider>
      </LateDaysProvider>
      </PreferencesContext.Provider>
    </NavigationContext.Provider>
  );
}
