/** Cadre de l'espace ouvert : menu latéral (projets, sections des modules) et contenu. */
import { Fragment, useMemo, useState, type FormEvent } from 'react';
import type { WorkspaceInfo } from '../../core/contracts/entities';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { Button, FormField, Modal } from '../components/ui';
import { NetworkShareNotice } from './NetworkShareNotice';
import { useToast } from '../components/toast';
import { workspaceSections } from '../features/registry';
import { ProjectPage } from '../features/projects/ProjectPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { NavigationContext, type Route } from './navigation';

export function WorkspaceLayout({ workspace }: { workspace: WorkspaceInfo }) {
  const [route, setRoute] = useState<Route>({ kind: 'projects' });
  // R12 (chantier U, constat 20 de l'audit) : un clic sur la rubrique déjà ouverte la ramène à son écran de départ
  // (catalogue des méthodes…), comme un changement de rubrique le fait déjà.
  const [visit, setVisit] = useState(0);
  const openSection = (key: string) => {
    if (route.kind === 'section' && route.key === key) setVisit((v) => v + 1);
    else setRoute({ kind: 'section', key });
  };
  const sections = useMemo(() => workspaceSections(), []);
  const profile = useQuery(() => call('profile.get'), []);
  // Mode équipe (demande K-2) : le compte courant sur ce poste est l'auteur des écritures ; `access.status` est toujours
  // permise. Relue à chaque navigation et à chaque changement de compte ou de mode.
  const access = useQuery(() => call('access.status'), [route], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  // Projets lisibles par le compte courant : relus aussi au changement de compte ou de droits (MC26-COORD-1 : la liste
  // du compte précédent restait affichée jusqu'au rechargement de la fenêtre).
  const projects = useQuery(
    () => call('projects.list', { status: ['active'] }),
    [],
    (n) => n.some((x) => x.entityKind === 'project' || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  const toast = useToast();
  const [editingName, setEditingName] = useState<string | null>(null);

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
              {/* Lecture refusée (aucun compte choisi, droits retirés) : rien de la liste précédente (MC26-COORD-12). */}
              {!projects.error && projects.data && projects.data.length > 0 && (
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
                  onClick={() => openSection(s.key)}
                >
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="sidebar-footer">
            {access.data?.team ? (
              <div className="muted small" data-testid="current-account">
                {access.data.currentAccount ? (
                  <>Compte : {access.data.currentAccount.name} </>
                ) : (
                  <>Aucun compte choisi sur ce poste : les opérations sont refusées. </>
                )}
                <button type="button" className="sidebar-link" onClick={() => setRoute({ kind: 'section', key: 'access' })}>
                  {access.data.currentAccount ? 'Changer de compte' : 'Choisir mon compte'}
                </button>
              </div>
            ) : (
              <div className="muted small">
                Connecté localement : {profile.data?.name ?? '…'}{' '}
                <button type="button" className="sidebar-link" onClick={() => setEditingName(profile.data?.name ?? '')}>
                  Modifier mon nom
                </button>
              </div>
            )}
            <Button size="sm" variant="ghost" onClick={() => void close()}>
              Changer d’espace
            </Button>
          </div>
        </nav>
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
        <div className="content">
          {workspace.networkShare && <NetworkShareNotice />}
          {route.kind === 'projects' && <ProjectsPage />}
          {route.kind === 'project' && <ProjectPage key={route.projectId} projectId={route.projectId} initialTab={route.tab} initialItemId={route.itemId} />}
          {route.kind === 'section' && current && <Fragment key={`${current.key}:${visit}`}>{current.render()}</Fragment>}
        </div>
      </div>
    </NavigationContext.Provider>
  );
}
