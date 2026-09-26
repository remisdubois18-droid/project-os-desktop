/** Cadre de l'espace ouvert : menu latéral (projets, sections des modules) et contenu. */
import { useMemo, useState } from 'react';
import type { WorkspaceInfo } from '../../core/contracts/entities';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { Button } from '../components/ui';
import { useToast } from '../components/toast';
import { workspaceSections } from '../features/registry';
import { ProjectPage } from '../features/projects/ProjectPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { NavigationContext, type Route } from './navigation';

export function WorkspaceLayout({ workspace }: { workspace: WorkspaceInfo }) {
  const [route, setRoute] = useState<Route>({ kind: 'projects' });
  const sections = useMemo(() => workspaceSections(), []);
  const profile = useQuery(() => call('profile.get'), []);
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), [], (n) => n.some((x) => x.entityKind === 'project'));
  const toast = useToast();

  const close = async () => {
    try {
      await call('workspace.close');
    } catch (e) {
      toast.error('Impossible de fermer l’espace', [String((e as Error).message)]);
    }
  };

  const nav = { route, navigate: setRoute };
  const current = route.kind === 'section' ? sections.find((s) => s.key === route.key) : undefined;

  return (
    <NavigationContext.Provider value={nav}>
      <div className="layout">
        <nav className="sidebar" aria-label="Navigation de l’espace">
          <div className="sidebar-ws">
            <span className="sidebar-ws-label">Espace</span>
            <strong className="sidebar-ws-name" title={workspace.directory}>
              {workspace.name}
            </strong>
          </div>
          <ul className="sidebar-nav">
            <li>
              <button type="button" className={route.kind !== 'section' ? 'nav-item active' : 'nav-item'} aria-current={route.kind === 'projects' ? 'page' : undefined} onClick={() => setRoute({ kind: 'projects' })}>
                Projets
              </button>
              {projects.data && projects.data.length > 0 && (
                <ul className="sidebar-sub">
                  {projects.data.slice(0, 12).map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={route.kind === 'project' && route.projectId === p.id ? 'nav-sub active' : 'nav-sub'}
                        aria-current={route.kind === 'project' && route.projectId === p.id ? 'page' : undefined}
                        onClick={() => setRoute({ kind: 'project', projectId: p.id })}
                      >
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
            {sections.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  className={route.kind === 'section' && route.key === s.key ? 'nav-item active' : 'nav-item'}
                  aria-current={route.kind === 'section' && route.key === s.key ? 'page' : undefined}
                  onClick={() => setRoute({ kind: 'section', key: s.key })}
                >
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="sidebar-footer">
            <div className="muted small">Connecté localement : {profile.data?.name ?? '…'}</div>
            <Button size="sm" variant="ghost" onClick={() => void close()}>
              Changer d’espace
            </Button>
          </div>
        </nav>
        <div className="content">
          {route.kind === 'projects' && <ProjectsPage />}
          {route.kind === 'project' && <ProjectPage key={route.projectId} projectId={route.projectId} initialTab={route.tab} />}
          {route.kind === 'section' && current && current.render()}
        </div>
      </div>
    </NavigationContext.Provider>
  );
}
