/**
 * Fenêtre « à côté » (D-1393) : un seul projet, en lecture, pendant qu'on travaille dans la fenêtre principale. Une barre (menu, projet montré,
 * ouvrir dans la fenêtre principale) et la page du projet, la même qu'ailleurs. Rien de ce qui agit sur l'Espace de travail n'est ici.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { distinctProjectNames } from '../../../core/domain/project-homonyms';
import { BESIDE_REFUSAL } from '../../../core/ui/beside';
import type { BesideBridge } from '../../api/beside';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { ErrorBoundary } from '../../components/error-boundary';
import { Sign } from '../../components/icons';
import { LateDaysProvider, ProjectLateDays } from '../../components/late-days';
import { PeopleContext, peopleFrom } from '../../components/people-context';
import { ReadFailures } from '../../components/read-failures';
import { useToast } from '../../components/toast';
import { Badge, Button } from '../../components/ui';
import { PeopleListProvider } from '../../features/people/PeopleListProvider';
import { currentProjectNav } from '../../features/projects/current-project-nav';
import { ProjectPage } from '../../features/projects/ProjectPage';
import { otherDialogOpen } from '../../features/search/use-search';
import { onWindowSize, windowSize } from '../menu-fold';
import { PreferencesContext, usePreferences } from '../menu/usePreferences';
import { NavigationContext, type Route } from '../navigation';
import { ProjectMenuSlotContext } from '../project-menu-slot';
import './beside.css';

type ProjectRoute = Extract<Route, { kind: 'project' }>;

export function BesideView({ bridge }: { bridge: BesideBridge }) {
  const [route, setRoute] = useState<ProjectRoute>({ kind: 'project', projectId: bridge.projectId });
  useEffect(() => bridge.onShow((projectId) => setRoute((r) => (r.projectId === projectId ? r : { kind: 'project', projectId }))), [bridge]);
  const toast = useToast();
  const saved = usePreferences();
  const prefs = useMemo(() => ({ ...saved, canSave: false, cannotSaveReason: BESIDE_REFUSAL }), [saved]);
  const profile = useQuery(() => call('profile.get'), [], exceptProjectContent);
  const people = useMemo(() => peopleFrom(profile.data), [profile.data]);
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), [], (n) => n.some((x) => x.entityKind === 'project' || x.entityKind === 'workspace')).data ?? [];
  const names = distinctProjectNames(projects);
  const shown = names.get(route.projectId) ?? projects.find((p) => p.id === route.projectId)?.name;
  useEffect(() => void (document.title = [shown, 'à côté', 'Project OS'].filter(Boolean).join(' — ')), [shown]);

  // Fenêtre large : le menu est à côté de la page. Étroite : par-dessus, et il se replie après un choix.
  const [small, setSmall] = useState(() => windowSize() === 'petite');
  const [menu, setMenu] = useState(!small);
  useEffect(
    () =>
      onWindowSize((size) => {
        setSmall(size === 'petite');
        setMenu(size !== 'petite');
      }),
    [],
  );
  const toggle = useRef<HTMLButtonElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // Par-dessus la page : le clavier entre dans le menu ouvert, Échap le replie. Écouteur du DOM : le menu est posé là par un portail.
  useEffect(() => {
    if (!small || !menu) return;
    slot?.querySelector<HTMLElement>('.nav-item')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || otherDialogOpen()) return;
      setMenu(false);
      toggle.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [slot, small, menu]);
  const menuSlot = useMemo(() => ({ element: slot, closeNav: () => small && setMenu(false) }), [slot, small]);
  const nav = {
    route,
    navigate: (next: Route) => {
      if (next.kind === 'project') setRoute(next);
      else toast.info('Cette page s’ouvre dans la fenêtre principale.');
    },
  };
  return (
    <NavigationContext.Provider value={nav}>
      <PreferencesContext.Provider value={prefs}>
        <LateDaysProvider unit={prefs.lateUnit}>
          <ProjectMenuSlotContext.Provider value={menuSlot}>
            <div className={menu ? 'beside beside-menu-open' : 'beside'}>
              <header className="beside-bar">
                <button ref={toggle} type="button" className="beside-toggle" aria-expanded={menu} aria-controls="beside-menu" onClick={() => setMenu(!menu)}>
                  <Sign kind="menu" /> Menu
                </button>
                <select aria-label="Projet montré à côté" value={route.projectId} onChange={(e) => setRoute({ kind: 'project', projectId: e.target.value })}>
                  {!shown && <option value={route.projectId}>Projet affiché</option>}
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {names.get(p.id) ?? p.name}
                    </option>
                  ))}
                </select>
                <Badge title={BESIDE_REFUSAL}>Lecture seule</Badge>
                <Button size="sm" onClick={() => bridge.openInMain(route.projectId, currentProjectNav()?.activeKey)}>
                  Ouvrir dans la fenêtre principale
                </Button>
              </header>
              {/* Toujours en page : le projet y pose son menu. */}
              <nav id="beside-menu" className="beside-menu" aria-label="Navigation dans le projet" hidden={!menu}>
                <div ref={setSlot} />
              </nav>
              <main className="content" id="contenu">
                <ReadFailures />
                <ErrorBoundary level="screen" resetKey={JSON.stringify(route)}>
                  <PeopleContext.Provider value={people}>
                    <PeopleListProvider>
                      <ProjectLateDays projectId={route.projectId}>
                        <ProjectPage key={route.projectId} projectId={route.projectId} initialTab={route.tab} initialItemId={route.itemId} initialAnchor={route.anchor} />
                      </ProjectLateDays>
                    </PeopleListProvider>
                  </PeopleContext.Provider>
                </ErrorBoundary>
              </main>
            </div>
          </ProjectMenuSlotContext.Provider>
        </LateDaysProvider>
      </PreferencesContext.Provider>
    </NavigationContext.Provider>
  );
}
