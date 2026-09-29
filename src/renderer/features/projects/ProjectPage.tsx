/**
 * Page projet : onglets issus des vues de la méthode, des modules et du noyau.
 * Toutes les vues partagent la même liste d'objets, rechargée après chaque écriture validée.
 */
import { useEffect, useMemo, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { ViewDef } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useNavigation } from '../../shell/navigation';
import { Badge, Button, ErrorBanner, Spinner, TabGroups } from '../../components/ui';
import { projectTabs } from '../registry';
import type { ProjectContext, ProjectTabGroup } from '../types';
import { BaselinesTab, hasChangeType } from './BaselinesTab';
import { CockpitView } from './CockpitView';
import { PhaseStepper, PhasesTab } from './PhasesTab';
import { ItemEditor, type EditorTarget } from './ItemEditor';
import { ModulePanels } from './module-panels';
import { ProjectHistory } from './ProjectHistory';
import { ProposalsTab } from './ProposalsTab';
import { ProjectSheet } from './ProjectSheet';
import { CalendarView } from './views/CalendarView';
import { KanbanView } from './views/KanbanView';
import { ListView } from './views/ListView';
import { TimelineView } from './views/TimelineView';
import { ViewActions } from './views/view-actions';
import { DEFAULT_VIEW_TABLE_OPTIONS } from '../../../core/domain/view-table';

function renderView(view: ViewDef, ctx: ProjectContext) {
  switch (view.kind) {
    case 'list':
      return <ListView view={view} ctx={ctx} />;
    case 'kanban':
      return <KanbanView view={view} ctx={ctx} />;
    case 'timeline':
      return <TimelineView view={view} ctx={ctx} />;
    case 'calendar':
      return <CalendarView view={view} ctx={ctx} />;
  }
}

export function ProjectPage({
  projectId,
  initialTab,
  initialItemId,
}: {
  projectId: string;
  initialTab?: string | undefined;
  /** Fiche à ouvrir à l'arrivée (panneaux des modules, P3-7) : ouverte seulement si l'objet appartient au projet. */
  initialItemId?: string | undefined;
}) {
  const { navigate } = useNavigation();
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  const detail = useQuery(() => call('projects.get', { id: projectId }), [projectId], concerns);
  const items = useQuery(() => call('items.list', { projectId }), [projectId], concerns);
  const phases = useQuery(
    () => (detail.data && detail.data.method.definition.phases.length > 0 ? call('phases.overview', { projectId }) : Promise.resolve(null)),
    [projectId, detail.data?.method.key, detail.data?.method.version],
    concerns,
  );
  // Propositions du projet (P3-6) : l'onglet « Propositions » n'apparaît que s'il y en a.
  const proposals = useQuery(() => call('proposals.list', { projectId }), [projectId], concerns);
  const [tab, setTab] = useState<string | null>(initialTab ?? null);
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [createMenu, setCreateMenu] = useState(false);
  const [pendingItem, setPendingItem] = useState<string | null>(initialItemId ?? null);
  const [itemNotice, setItemNotice] = useState<string | null>(null);

  const ctx: ProjectContext | null = useMemo(
    () =>
      detail.data && items.data
        ? {
            project: detail.data.project,
            method: detail.data.method,
            items: items.data,
            moduleData: detail.data.moduleData,
            openItem: (id) => setEditor({ mode: 'edit', itemId: id }),
            createItem: (typeKey, preset) => setEditor({ mode: 'create', typeKey, ...(preset ? { preset } : {}) }),
            showTab: (tabKey) => setTab(`tab:${tabKey}`),
            showView: (viewKey) => setTab(`view:${viewKey}`),
          }
        : null,
    [detail.data, items.data],
  );

  // Fiche demandée par un panneau de module (P3-7) : un objet absent de ce projet n'est jamais ouvert ici.
  useEffect(() => {
    if (!pendingItem || !items.data) return;
    if (items.data.some((i) => i.id === pendingItem)) setEditor({ mode: 'edit', itemId: pendingItem });
    else setItemNotice('L’objet demandé n’appartient pas à ce projet ou n’est plus disponible.');
    setPendingItem(null);
  }, [pendingItem, items.data]);

  if (detail.error) return <div className="page"><ErrorBanner error={detail.error} /></div>;
  if (!ctx) return <div className="page"><Spinner /></div>;

  const def = ctx.method.definition;
  const moduleTabs = projectTabs().filter((t) => t.isAvailable(ctx));
  const moduleTabsOf = (group: ProjectTabGroup) =>
    moduleTabs.filter((t) => (t.group ?? 'suivi') === group).map((t) => ({ key: `tab:${t.key}`, label: t.label }));
  const groups = [
    {
      key: 'pilotage',
      label: 'Pilotage',
      tabs: [
        { key: 'cockpit', label: 'Tableau de bord' },
        ...(def.phases.length > 0 ? [{ key: 'phases', label: 'Phases et jalons' }] : []),
        ...(hasChangeType(ctx) ? [{ key: 'baselines', label: 'Références' }] : []),
        ...moduleTabsOf('pilotage'),
      ],
    },
    { key: 'vues', label: 'Vues', tabs: [...def.views.map((v) => ({ key: `view:${v.key}`, label: v.label })), ...moduleTabsOf('vues')] },
    {
      key: 'suivi',
      label: 'Suivi',
      tabs: [...((proposals.data?.length ?? 0) > 0 ? [{ key: 'proposals', label: 'Propositions' }] : []), ...moduleTabsOf('suivi')],
    },
    {
      key: 'projet',
      label: 'Projet',
      tabs: [{ key: 'sheet', label: 'Fiche projet' }, { key: 'history', label: 'Historique' }, ...moduleTabsOf('projet')],
    },
  ];
  const tabs = groups.flatMap((g) => g.tabs);
  const active = tab && tabs.some((t) => t.key === tab) ? tab : tabs[0]!.key;
  const activeView = active.startsWith('view:') ? def.views.find((v) => `view:${v.key}` === active) : undefined;
  const activeModuleTab = active.startsWith('tab:') ? moduleTabs.find((t) => `tab:${t.key}` === active) : undefined;
  const creatable = def.objectTypes;
  const primaryType =
    (activeView && creatable.find((t) => activeView.typeKeys.includes(t.key))) ?? creatable.find((t) => t.traits.includes('action')) ?? creatable[0];
  const { project } = ctx;

  return (
    <div className="page page-project">
      <header className="page-header">
        <div>
          <h1>
            {project.name}
            {project.code && <span className="muted"> · {project.code}</span>}
          </h1>
          <div className="project-meta">
            <Badge title="Méthode et version épinglées pour ce projet">
              {ctx.method.name} · v{project.methodVersion}
            </Badge>
            {project.status !== 'active' && <Badge tone="warning">{project.status === 'closed' ? 'Clôturé' : 'Archivé'}</Badge>}
            <span className="muted small">{ctx.items.length} élément(s)</span>
          </div>
        </div>
        {project.status === 'active' && primaryType && (
          <div className="create-group">
            <Button variant="primary" onClick={() => ctx.createItem(primaryType.key)}>
              + {primaryType.label}
            </Button>
            {creatable.length > 1 && (
              <div className="menu-anchor">
                <Button aria-haspopup="menu" aria-expanded={createMenu} onClick={() => setCreateMenu(!createMenu)} aria-label="Créer un autre type d’élément">
                  ▾
                </Button>
                {createMenu && (
                  <ul className="menu" role="menu">
                    {creatable.map((t) => (
                      <li key={t.key} role="none">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setCreateMenu(false);
                            ctx.createItem(t.key);
                          }}
                        >
                          {t.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </header>
      {phases.data && <PhaseStepper overview={phases.data} />}
      {itemNotice && (
        <p className="muted small" role="status" data-testid="item-notice">
          {itemNotice}
        </p>
      )}
      <TabGroups label="Rubriques du projet" groups={groups} active={active} onChange={setTab} />
      <div className="tab-panel" role="tabpanel">
        {active === 'cockpit' && <CockpitView ctx={ctx} />}
        {active === 'cockpit' && (
          <ModulePanels
            placement="project"
            projectId={project.id}
            openItem={(pid, itemId) => (pid === project.id ? setPendingItem(itemId) : navigate({ kind: 'project', projectId: pid, itemId }))}
          />
        )}
        {activeView && activeView.kind !== 'list' && (
          <div className="view-toolbar">
            <ViewActions view={activeView} ctx={ctx} options={DEFAULT_VIEW_TABLE_OPTIONS} />
          </div>
        )}
        {activeView && renderView(activeView, ctx)}
        {activeModuleTab && activeModuleTab.render(ctx)}
        {active === 'sheet' && <ProjectSheet key={`${project.id}:${project.rev}`} project={project} method={ctx.method} ctx={ctx} />}
        {active === 'phases' && <PhasesTab ctx={ctx} />}
        {active === 'baselines' && <BaselinesTab ctx={ctx} />}
        {active === 'history' && <ProjectHistory ctx={ctx} />}
        {active === 'proposals' && <ProposalsTab ctx={ctx} />}
      </div>
      {editor && (
        <ItemEditor
          key={editor.mode === 'edit' ? editor.itemId : `new-${editor.typeKey}`}
          target={editor}
          method={ctx.method}
          items={ctx.items}
          projectId={project.id}
          onClose={() => setEditor(null)}
          onOpenItem={(id) => setEditor({ mode: 'edit', itemId: id })}
        />
      )}
    </div>
  );
}
