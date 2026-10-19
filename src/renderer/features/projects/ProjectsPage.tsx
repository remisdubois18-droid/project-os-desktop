/** Liste des projets de l'espace et création (UC-04, UC-05). */
import { useMemo, useState } from 'react';
import type { ProjectReach } from '../../../core/contracts/api/access';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, Spinner } from '../../components/ui';
import { callIfAllowed } from '../../components/permissions';
import { plural } from '../../components/text';
import { useNavigation } from '../../shell/navigation';
import { copyScopeCount, isCopy, neutralDateTime } from './copy-text';
import { ModulePanels } from './module-panels';
import { NewProjectWizard } from './NewProjectWizard';
import { ListErrorNotice } from './partial-read-notice';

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

export function ProjectsPage() {
  const { navigate } = useNavigation();
  const [filter, setFilter] = useState<'active' | 'closed' | 'archived' | 'all'>('active');
  const projects = useQuery(() => call('projects.list', filter === 'all' ? {} : { status: [filter] }), [filter]);
  const [creating, setCreating] = useState(false);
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
      {/* Liste refusée : message expliqué avec « Détails » (fiche `uc08-visibilite`, T0) ; autre erreur : bandeau habituel. */}
      <ListErrorNotice error={projects.error} />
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
          Choisissez une méthode fournie ou la méthode vierge : l’assistant explique chaque choix et annonce
          les champs obligatoires de la méthode retenue. La méthode simple fonctionne sans serveur ni service externe.
        </EmptyState>
      )}
      <ul className="project-grid">
        {projects.data?.map((p) => {
          // Copie partielle (L5-3b) : compteurs et dates du périmètre seulement — jamais de totaux implicites
          // (les éléments d'une copie ne portent pas d'état) ni de date invalide ; badge de réception conservé.
          const copy = isCopy(p);
          const open = p.counts.todo + p.counts.active;
          const late = overdueByProject.get(p.id) ?? 0;
          const reach = reachByProject.get(p.id);
          const modified = neutralDateTime(p.updatedAt);
          return (
            <li key={p.id}>
              <button type="button" className="project-card" onClick={() => navigate({ kind: 'project', projectId: p.id })}>
                <span className="project-card-title">
                  {p.name}
                  {p.code && <span className="muted"> · {p.code}</span>}
                </span>
                <span className="project-card-meta">
                  <Badge>{p.methodName ? `${p.methodName} v${p.methodVersion}` : 'Méthode inconnue sur ce poste'}</Badge>
                  {p.status !== 'active' && <Badge tone="warning">{STATUS_LABEL[p.status]}</Badge>}
                  {copy && (
                    <Badge tone="warning" title="Rendue d'une copie reçue du point : éléments du périmètre seulement, lecture seule">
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
                  ) : (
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
                    </>
                  )}
                </span>
                {modified && <span className="muted small">Modifié le {modified}</span>}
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
