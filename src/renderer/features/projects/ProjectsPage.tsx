/** Liste des projets de l'espace et création (UC-04, UC-05). */
import { useMemo, useState } from 'react';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import { callIfAllowed } from '../../components/permissions';
import { plural } from '../../components/text';
import { useNavigation } from '../../shell/navigation';
import { ModulePanels } from './module-panels';
import { NewProjectWizard } from './NewProjectWizard';

const STATUS_LABEL = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' } as const;

export function ProjectsPage() {
  const { navigate } = useNavigation();
  const [filter, setFilter] = useState<'active' | 'closed' | 'archived' | 'all'>('active');
  const projects = useQuery(() => call('projects.list', filter === 'all' ? {} : { status: [filter] }), [filter]);
  const [creating, setCreating] = useState(false);
  // Retards par projet (R1) : calcul du noyau servi par `portfolio.overview`, appelé seulement si le droit est acquis
  // (lecture sans trace, MC69-U-2) ; sinon les cartes restent sans mention (aucun calcul refait à l'écran).
  const overview = useQuery(() => callIfAllowed('portfolio.overview', { today: toIsoDate(new Date()), includeClosed: filter !== 'active' }), [filter]);
  const overdueByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of overview.data?.rows ?? []) if (row.overdue.applicable) map.set(row.projectId, row.overdue.value.length);
    return map;
  }, [overview.data]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Projets</h1>
          <p className="muted">Chaque projet suit une méthode et une version précises.</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          Nouveau projet
        </Button>
      </header>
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
      </div>
      <ErrorBanner error={projects.error} />
      {overview.error && (
        <p className="muted small" role="status" data-testid="overdue-unavailable">
          Les retards par projet n’ont pas pu être lus : {overview.error.message}
        </p>
      )}
      {projects.loading && !projects.data && <Spinner />}
      {projects.data && projects.data.length === 0 && filter !== 'active' && <p className="muted">Aucun projet dans cette catégorie.</p>}
      {projects.data && projects.data.length === 0 && filter === 'active' && (
        <EmptyState
          title="Aucun projet pour l’instant"
          action={
            <Button variant="primary" onClick={() => setCreating(true)}>
              Créer mon premier projet
            </Button>
          }
        >
          Choisissez une méthode fournie ou la méthode vierge, puis donnez un nom au projet.
        </EmptyState>
      )}
      <ul className="project-grid">
        {projects.data?.map((p) => {
          const open = p.counts.todo + p.counts.active;
          const late = overdueByProject.get(p.id) ?? 0;
          return (
            <li key={p.id}>
              <button type="button" className="project-card" onClick={() => navigate({ kind: 'project', projectId: p.id })}>
                <span className="project-card-title">
                  {p.name}
                  {p.code && <span className="muted"> · {p.code}</span>}
                </span>
                <span className="project-card-meta">
                  <Badge>
                    {p.methodName} v{p.methodVersion}
                  </Badge>
                  {p.status !== 'active' && <Badge tone="warning">{STATUS_LABEL[p.status]}</Badge>}
                </span>
                <span className="project-card-counts">
                  {open} en cours ou à faire · {plural(p.counts.done, 'terminé', 'terminés')}
                  {late > 0 && (
                    <>
                      {' · '}
                      <span className="overdue-count" data-overdue="true">
                        {plural(late, 'élément en retard', 'éléments en retard')}
                      </span>
                    </>
                  )}
                </span>
                <span className="muted small">Modifié le {formatDateTime(p.updatedAt)}</span>
              </button>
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
