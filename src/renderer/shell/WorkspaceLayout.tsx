/**
 * Cadre de l'espace ouvert : menu latéral et contenu. Menu rangé par groupes selon la disposition du compte courant
 * (chantier U, lot U3 ; ADR-U1 v3) : modèle par défaut calculé (« Personne seule » pour une personne seule,
 * « Complet » en équipe), personnalisable ; groupe « Plus » replié (A1) ; rubrique inconnue des modèles dans « Autres rubriques » ; rubrique refusée masquée par défaut, toujours dans « Toutes les rubriques » ;
 * « Toutes les rubriques » et « Aide » toujours en bas ; compte, changement d'espace et bandeaux jamais masqués.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { WorkspaceInfo } from '../../core/contracts/entities';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { Button, ConfirmClose, FormField, Modal } from '../components/ui';
import { answerClose, dirtyGuards, registerGeneralClosePresenter } from '../components/leave-guard';
import { MenuIcon } from '../components/icons';
import { NetworkShareNotice } from './NetworkShareNotice';
import { useToast } from '../components/toast';
import { PeopleContext, peopleFrom } from '../components/people-context';
import { PeopleListProvider } from '../features/people/PeopleListProvider'; // RES-PERS
import { FEATURES, workspaceSections } from '../features/registry';
import { PanelBoundary } from '../features/projects/module-panel-list';
// Écrans chargés à la demande (US-018, D-327) : déclarés à la place de leur import, pour garder l'ordre des feuilles de style.
const ProjectPage = lazyScreen(() => import('../features/projects/ProjectPage'), 'ProjectPage');
const ProjectsPage = lazyScreen(() => import('../features/projects/ProjectsPage'), 'ProjectsPage');
const AllMeetingsPage = lazyScreen(() => import('../features/meetings/AllMeetingsPage'), 'AllMeetingsPage');
import { loadRemindersShared, localToday } from '../features/reminders/data';
const MyWorkPage = lazyScreen(() => import('../features/my-work/MyWorkPage'), 'MyWorkPage');
const HelpPage = lazyScreen(() => import('../features/help/HelpPage'), 'HelpPage');
// Écran d'arrivée par défaut (`DEFAULT_LANDING`, « Mon travail ») et pages des projets : lus avec le cadre, sans attendre leur
// premier affichage ni la lecture en tâche de fond (ouvrir un projet est le geste le plus courant).
preloadScreen(MyWorkPage);
preloadScreen(ProjectsPage);
preloadScreen(ProjectPage);
import { resolveMenu } from '../../core/ui/resolve';
import { SHELL_KEYS } from '../../core/ui/templates';
import { AllSectionsPage } from './menu/AllSectionsPage';
import { MenuCustomizer } from './menu/MenuCustomizer';
import { MenuModelChoice, showModelChoice } from './menu/MenuModelChoice';
import { groupsToShow, isPlusGroup, PlusGroup } from './menu/PlusGroup';
import { closeWorkspaceGuarded, guardedNavigator, keyOfRoute, routeOf, SHELL_ENTRIES, type GuardedNavigator } from './menu/model';
import { useMenuRights } from './menu/rights';
import { DEFAULT_LANDING, PreferencesContext, usePreferences } from './menu/usePreferences';
import { startLaunchReminder } from './launch-reminder';
import { NavigationContext, type LeaveGuard, type Route } from './navigation';
import { ReminderCenter } from '../features/reminders/ReminderCenter';
import { startBoardCardsReminder } from './board-reminder';
import { LentConfirmGate } from '../features/sharing/LentConfirmGate';
import { RelayEndNotices } from '../features/sharing/RelayEndNotices';
import { SearchButton, SearchDialog } from '../features/search/SearchDialog';
import { otherDialogOpen, shortcutOpensSearch } from '../features/search/use-search';
import { lazyScreen, preloadLazyScreens, preloadScreen } from '../components/lazy-screen';

export function WorkspaceLayout({ workspace }: { workspace: WorkspaceInfo }) {
  // Fermeture de la fenêtre (V2-6, D-9 d'AUD-8) : une saisie non enregistrée gardée par `dirtyGuards()` pose la question
  // (« Continuer la saisie » / « Abandonner les modifications » / « Enregistrer et fermer » si chaque saisie sait s'enregistrer).
  const [closeAsk, setCloseAsk] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  useEffect(() => registerGeneralClosePresenter(() => setCloseAsk(true)), []);
  // Premier écran monté : les morceaux des autres écrans sont lus en tâche de fond (US-018), la navigation reste immédiate.
  useEffect(() => preloadLazyScreens(), []);
  // Écran d'arrivée : celui de la disposition du compte ; sans disposition enregistrée, « Mon travail »
  // (`DEFAULT_LANDING`, R-50 Q2). Le premier écran monté est celui de `DEFAULT_LANDING` (MC73-UB-11).
  const [route, setRoute] = useState<Route>(() => routeOf(DEFAULT_LANDING));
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
  // Entrée/Espace ouvre, Échap replie, le voile referme au pointeur ; voir `.nav-toggle` dans styles.css).
  const [navOpen, setNavOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const navToggleRef = useRef<HTMLButtonElement>(null);
  // À l'ouverture le focus va sur la première entrée du menu : sans lui, le clavier devrait remonter toute la page.
  useEffect(() => {
    if (navOpen) sidebarRef.current?.querySelector<HTMLElement>('.nav-item')?.focus();
  }, [navOpen]);
  const go = (next: Route) => {
    setNavOpen(false);
    void navigator.current!.go(next);
  };
  const openEntry = (key: string) => {
    setNavOpen(false);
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
  const rights = useMenuRights();
  const [customizing, setCustomizing] = useState(false);
  // Premier choix du modèle de menu (UI-08) : proposé tant que le compte n'a pas de disposition de menu enregistrée ;
  // « Décider plus tard » l'écarte pour ce compte sur cette ouverture (le modèle par défaut s'applique, rien d'écrit).
  const [choiceDismissed, setChoiceDismissed] = useState<ReadonlySet<string>>(new Set());
  const dismissModelChoice = () => {
    const key = prefs.accountKey;
    if (key) setChoiceDismissed((s) => (s.has(key) ? s : new Set(s).add(key)));
  };
  const sections = useMemo(() => workspaceSections(), []);
  const available = useMemo(
    () => [...SHELL_ENTRIES.map((e) => ({ key: e.key, label: e.label })), ...sections.map((x) => ({ key: x.key, label: x.label }))],
    [sections],
  );
  const menu = resolveMenu(prefs.menu, available, rights.right);
  // Écran d'arrivée personnel, appliqué une fois quand la disposition est lue, sauf si la personne a déjà changé
  // d'écran entre-temps (MC73-UB-11 : son choix n'est jamais remplacé).
  const landingApplied = useRef(false);
  useEffect(() => {
    if (landingApplied.current || prefs.loading) return;
    landingApplied.current = true;
    const landing = prefs.menu.landing;
    if (navigator.current!.navigated || !landing || landing === DEFAULT_LANDING || !available.some((e) => e.key === landing)) return;
    setRoute(routeOf(landing));
  }, [prefs.loading, prefs.menu.landing, available]);
  const profile = useQuery(() => call('profile.get'), []);
  // Projets actifs, relus à chaque changement de projet ou d'espace.
  const projects = useQuery(
    () => call('projects.list', { status: ['active'] }),
    [],
    (n) => n.some((x) => x.entityKind === 'project' || x.entityKind === 'workspace'),
  );
  // Personnes proposées dans les champs « personne » (PIL-P) : le nom du profil.
  const people = useMemo(() => peopleFrom(profile.data), [profile.data]);
  const toast = useToast();
  // Recherche globale (T10) : fenêtre montée seulement ouverte (rien n'est gardé) ; Ctrl + K (Cmd + K) l'ouvre tant que l'espace
  // est ouvert, sauf dans un texte riche ou un commentaire, pendant une composition ou quand un autre dialogue est ouvert ; un
  // changement de compte la ferme.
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
  // Bandeaux des modules en tête de tout écran (D-3, fiche SAV).
  const banners = useMemo(() => FEATURES.flatMap((f) => f.moduleBanners ?? []).sort((a, b) => a.order - b.order), []);
  const [editingName, setEditingName] = useState<string | null>(null);
  // Rappel de bureau (P3a, EP-14) : chaque jour à l'heure réglée (ou au lancement), quel que soit l'écran d'arrivée.
  const sayRef = useRef(toast.info);
  sayRef.current = toast.info;
  useEffect(
    () =>
      startLaunchReminder({
        load: () => loadRemindersShared().then((d) => d.reminders.counts),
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
    if (!editingName?.trim()) return;
    try {
      await call('profile.update', { name: editingName.trim() });
      profile.reload();
      setEditingName(null);
      toast.success('Nom mis à jour');
    } catch (err) {
      toast.error('Impossible de modifier le nom', [String((err as Error).message)]);
    }
  };

  const close = async () => {
    // Garde consultée avant de quitter l'espace (U11-1) ; retirée seulement après une fermeture réussie (MC86-U-1).
    const r = await closeWorkspaceGuarded(navigator.current!, () => call('workspace.close'));
    if (r.outcome === 'failed') toast.error('Impossible de fermer l’espace', [String((r.error as Error).message)]);
  };

  const nav = {
    route,
    navigate: go,
    reselected,
    setLeaveGuard: (guard: LeaveGuard | null) => navigator.current!.setGuard(guard),
  };
  const current = route.kind === 'section' ? sections.find((s) => s.key === route.key) : undefined;
  const activeKey = keyOfRoute(route);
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
    : (menu.groups.flatMap((g) => g.entries).concat(menu.bottom).find((e) => e.key === activeKey)?.label ?? available.find((e) => e.key === activeKey)?.label);
  useEffect(() => {
    document.title = [screenName, workspace.name, 'Project OS'].filter(Boolean).join(' — ');
  }, [screenName, workspace.name]);
  useEffect(() => () => void (document.title = 'Project OS'), []);
  // D-336 (RGAA 12.7, WCAG 2.4.1) : lien d'évitement vers la zone principale, premier arrêt de la tabulation.
  const mainRef = useRef<HTMLElement>(null);
  // Entrée d'où l'on ouvre l'Aide : une rubrique qui correspond à une fonction principale ouvre l'onglet qui l'explique.
  const lastEntryBeforeHelp = useRef<string | null>(null);
  if (activeKey !== SHELL_KEYS.help) lastEntryBeforeHelp.current = activeKey;
  const entryButton = (key: string, label: string, isNew = false) => (
    <button
      type="button"
      className={activeKey === key ? 'nav-item active' : 'nav-item'}
      aria-current={activeKey === key && route.kind !== 'project' ? 'page' : undefined}
      onClick={() => openEntry(key)}
    >
      <MenuIcon entryKey={key} />
      <span className="nav-label">{label}</span>
      {isNew && <span className="nav-new"> Nouveau</span>}
    </button>
  );

  return (
    <NavigationContext.Provider value={nav}>
      <PreferencesContext.Provider value={prefs}>
      <div className={navOpen ? 'layout nav-open' : 'layout'}>
        <button
          type="button"
          className="skip-link"
          onClick={() => {
            // Focalisable le temps du saut seulement : un clic dans une zone vide ne doit pas lui donner le focus.
            const main = mainRef.current;
            if (!main) return;
            main.setAttribute('tabindex', '-1');
            main.focus();
            main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
          }}
        >
          Aller au contenu
        </button>
        <nav
          className="sidebar"
          id="workspace-menu"
          aria-label="Navigation de l’espace"
          ref={sidebarRef}
          onKeyDown={(e) => {
            // Échap replie le menu ouvert (petite fenêtre) et rend le focus au bouton « Menu ».
            if (e.key === 'Escape' && navOpen) {
              e.stopPropagation();
              setNavOpen(false);
              navToggleRef.current?.focus();
            }
          }}
        >
          <div className="sidebar-ws">
            <div className="sidebar-ws-head">
              <span className="sidebar-ws-label">Espace</span>
              <SearchButton onOpen={() => setSearchOpen(true)} />
            </div>
            <strong className="sidebar-ws-name" title={workspace.directory}>
              {workspace.name}
            </strong>
          </div>
          <ul className="sidebar-nav">
            {groupsToShow(menu.groups, prefs.loading).map((g) => (
              <li key={g.key} className="sidebar-group">
                {isPlusGroup(g) ? (
                  <PlusGroup group={g} activeKey={activeKey} entryButton={entryButton} />
                ) : (
                  <>
                    <span className="sidebar-group-label" id={`menu-group-${g.key}`}>
                      {g.label}
                    </span>
                    <ul className="sidebar-group-entries" aria-labelledby={`menu-group-${g.key}`}>
                      {g.entries.map((e) => (
                        <li key={e.key}>
                          {entryButton(e.key, e.label, e.isNew)}
                          {e.key === SHELL_KEYS.projects && !projects.error && projects.data && projects.data.length > 0 && (
                            // Lecture refusée (aucun compte choisi, droits retirés) : rien de la liste précédente (MC26-COORD-12).
                            <ul className="sidebar-sub">
                              {projects.data.slice(0, 12).map((p) => (
                                <li key={p.id}>
                                  <button
                                    type="button"
                                    className={route.kind === 'project' && route.projectId === p.id ? 'nav-sub active' : 'nav-sub'}
                                    aria-current={route.kind === 'project' && route.projectId === p.id ? 'page' : undefined}
                                    onClick={() => go({ kind: 'project', projectId: p.id })}
                                  >
                                    {p.name}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </li>
            ))}
          </ul>
          <ul className="sidebar-nav sidebar-bottom">
            {menu.bottom.map((e) => (
              <li key={e.key}>{entryButton(e.key, e.label)}</li>
            ))}
            <li>
              <button
                type="button"
                className="sidebar-link sidebar-customize"
                onClick={() => {
                  setNavOpen(false);
                  setCustomizing(true);
                }}
              >
                Personnaliser le menu
              </button>
            </li>
          </ul>
          <div className="sidebar-footer">
            <div className="muted small">
              Vous êtes : {profile.data?.name ?? '…'}{' '}
              <button type="button" className="sidebar-link" onClick={() => setEditingName(profile.data?.name ?? '')}>
                Modifier mon nom
              </button>
            </div>
            <Button size="sm" variant="ghost" onClick={() => void close()}>
              Changer d’espace
            </Button>
          </div>
        </nav>
        {/* Voile du menu replié (petite fenêtre) : un clic replie ; hors de la tabulation, Échap et « Menu » suffisent. */}
        <button type="button" className="nav-scrim" tabIndex={-1} aria-label="Fermer le menu" onClick={() => setNavOpen(false)} />
        {editingName !== null && (
          <Modal
            title="Votre nom"
            onClose={() => setEditingName(null)}
            footer={
              <>
                <Button onClick={() => setEditingName(null)}>Annuler</Button>
                <Button variant="primary" type="submit" form="profile-form" disabled={!editingName.trim()}>
                  Enregistrer
                </Button>
              </>
            }
          >
            <form id="profile-form" onSubmit={saveName}>
              <FormField label="Nom affiché dans l’historique" htmlFor="profile-name" hint="S’applique aux prochaines modifications ; l’historique existant n’est pas réécrit." required>
                <input id="profile-name" value={editingName} onChange={(e) => setEditingName(e.target.value)} maxLength={120} required />
              </FormField>
            </form>
          </Modal>
        )}
        {/* D-336 (RGAA 12.6) : zone principale identifiée ; focalisable par le lien d'évitement seulement. */}
        <main className="content" id="contenu" ref={mainRef}>
          {/* Replié sous ~720 px : ouvre la barre latérale par-dessus le contenu (styles.css, `.nav-toggle`). */}
          <button
            type="button"
            className="nav-toggle"
            ref={navToggleRef}
            aria-expanded={navOpen}
            aria-controls="workspace-menu"
            onClick={() => setNavOpen((v) => !v)}
          >
            Menu ▾
          </button>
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
          <ReminderCenter />
          <RelayEndNotices />
          {searchOpen && <SearchDialog onClose={() => setSearchOpen(false)} />}
          <LentConfirmGate />
          {showModelChoice(prefs, choiceDismissed) && <MenuModelChoice prefs={prefs} available={available} right={rights.right} onClose={dismissModelChoice} />}
          {/* Liste des personnes : écrans des projets, de « Mon travail » et des réunions seulement ; les rubriques (Studio
              compris) ne la reçoivent pas (D-PIL-13). */}
          <PeopleContext.Provider value={people}>
            {/* RES-PERS : la liste des personnes de l'espace complète les comptes proposés (personnes sans compte, autres écritures). */}
            <PeopleListProvider>
            {route.kind === 'my-work' && <MyWorkPage />}
            {route.kind === 'meetings' && <AllMeetingsPage />}
            {route.kind === 'projects' && <ProjectsPage />}
            {route.kind === 'project' && <ProjectPage key={route.projectId} projectId={route.projectId} initialTab={route.tab} initialItemId={route.itemId} initialAnchor={route.anchor} />}
            </PeopleListProvider>
          </PeopleContext.Provider>
          {route.kind === 'all-sections' && (
            <AllSectionsPage
              entries={available.filter((e) => e.key !== SHELL_KEYS.all)}
              menu={menu}
              rights={rights}
              prefs={prefs}
              onOpen={openEntry}
            />
          )}
          {route.kind === 'help' && <HelpPage from={lastEntryBeforeHelp.current} />}
          {route.kind === 'section' && current && current.render()}
        </main>
      </div>
      {customizing && <MenuCustomizer prefs={prefs} available={available} onClose={() => setCustomizing(false)} />}
      {closeAsk && (
        <ConfirmClose
          busy={closeBusy}
          onContinue={() => setCloseAsk(false)}
          onDiscard={() => {
            setCloseAsk(false);
            answerClose(true);
          }}
          onSave={
            dirtyGuards().every((g) => g.save)
              ? () => {
                  setCloseBusy(true);
                  void (async () => {
                    let saved = true;
                    for (const g of dirtyGuards()) saved = (await g.save!().catch(() => false)) && saved;
                    setCloseBusy(false);
                    setCloseAsk(false);
                    if (saved) answerClose(true);
                  })();
                }
              : undefined
          }
        />
      )}
      </PreferencesContext.Provider>
    </NavigationContext.Provider>
  );
}
