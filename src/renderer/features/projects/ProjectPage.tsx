/**
 * Page projet : onglets issus des vues de la méthode, des modules et du noyau.
 * Toutes les vues partagent la même liste d'objets, rechargée après chaque écriture validée.
 *
 * Copie partielle (`project.copy`, L5-3b ; arbitrage REP-20261009-2200-K-U-VUE-PARTIELLE) : bandeau permanent
 * « Copie partielle — lecture seule », `data-partial="copy"`, onglets réduits aux vues de la méthode, à la liste
 * « Éléments » quand la méthode ou ses vues ne couvrent pas le périmètre, à la fiche projet et à l'historique —
 * aucun onglet de module (leurs données ne sont pas rendues en copie) et aucune écriture (création, modification,
 * transitions, phases, références, propositions). La liste des objets et l'historique restent des lectures.
 */
import { useEffect, useMemo, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { ViewDef } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useNavigation } from '../../shell/navigation';
import { Badge, Button, ErrorBanner, Spinner, TabGroups } from '../../components/ui';
import { confirmLeaveGuards } from '../../components/leave-guard';
import { MenuButton } from '../../components/Menu';
import { plural } from '../../components/text';
import { projectTabs } from '../registry';
import type { ProjectContext, ProjectTabGroup } from '../types';
import { BaselinesTab, hasChangeType } from './BaselinesTab';
import { CockpitView } from './CockpitView';
import { CopyBanner, CopyItemView, CopyItemsTable, CopyProjectSheet } from './copy';
import { copyScopeCount, isCopy, methodBadgeLabel } from './copy-text';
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
import { callIfAllowed } from '../../components/permissions';

/** Onglets de l'écran du projet, hors modules, accessibles par `ProjectContext.showTab`. */
const SCREEN_TABS: ReadonlySet<string> = new Set(['sheet', 'history']);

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
  // Copie partielle : ni phases ni propositions ne sont rendues — aucun appel (les données ne sont pas rendues en copie).
  const phases = useQuery(
    () =>
      detail.data && !isCopy(detail.data.project) && detail.data.method.definition.phases.length > 0
        ? callIfAllowed('phases.overview', { projectId }, projectId)
        : Promise.resolve(null),
    [projectId, detail.data?.method.key, detail.data?.method.version, detail.data?.project.copy],
    concerns,
  );
  // Propositions du projet (P3-6) : l'onglet « Propositions » n'apparaît que s'il y en a.
  // Lectures facultatives : appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const proposals = useQuery(
    () => (detail.data && !isCopy(detail.data.project) ? callIfAllowed('proposals.list', { projectId }, projectId) : Promise.resolve(null)),
    [projectId, detail.data],
    concerns,
  );
  const [tab, setTab] = useState<string | null>(initialTab ?? null);
  const [editor, setEditor] = useState<EditorTarget | null>(null);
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
            // Contexte interne (autre fiche, création, onglet) : la saisie non enregistrée demande d'abord (UI-02).
            openItem: (id) => {
              if (confirmLeaveGuards()) setEditor({ mode: 'edit', itemId: id });
            },
            // Copie partielle : aucune création n'est proposée ; la commande reste sans effet par sécurité.
            createItem:
              detail.data.project.copy === true
                ? () => {}
                : (typeKey, preset) => {
                    if (confirmLeaveGuards()) setEditor({ mode: 'create', typeKey, ...(preset ? { preset } : {}) });
                  },
            // Onglets propres à l'écran du projet (« Fiche projet », « Historique ») atteints aussi par leur clé (R11).
            showTab: (tabKey) => {
              if (confirmLeaveGuards()) setTab(SCREEN_TABS.has(tabKey) ? tabKey : `tab:${tabKey}`);
            },
            showView: (viewKey) => {
              if (confirmLeaveGuards()) setTab(`view:${viewKey}`);
            },
          }
        : null,
    [detail.data, items.data],
  );

  // Fiche demandée par un panneau de module (P3-7) : un objet absent de ce projet n'est jamais ouvert ici.
  useEffect(() => {
    if (!pendingItem || !items.data) return;
    if (items.data.some((i) => i.id === pendingItem) && confirmLeaveGuards()) setEditor({ mode: 'edit', itemId: pendingItem });
    else if (!items.data.some((i) => i.id === pendingItem))
      setItemNotice(
        isCopy(detail.data?.project)
          ? 'L’élément demandé n’est pas visible dans votre périmètre.'
          : 'L’objet demandé n’appartient pas à ce projet ou n’est plus disponible.',
      );
    setPendingItem(null);
  }, [pendingItem, items.data, detail.data]);

  if (detail.error) return <div className="page"><ErrorBanner error={detail.error} /></div>;
  if (!ctx) return <div className="page"><Spinner /></div>;

  const def = ctx.method.definition;
  const { project } = ctx;
  const copy = isCopy(project);
  // Copie partielle : les onglets de module ne sont jamais évalués (leurs données ne sont pas rendues en copie).
  const moduleTabs = copy ? [] : projectTabs().filter((t) => t.isAvailable(ctx));
  const moduleTabsOf = (group: ProjectTabGroup) =>
    moduleTabs.filter((t) => (t.group ?? 'suivi') === group).map((t) => ({ key: `tab:${t.key}`, label: t.label }));
  // Copie : vues de la méthode honnêtes seulement — un kanban serait toujours vide (les éléments d'une copie ne
  // portent pas d'état) ; « Éléments » (liste complète du périmètre) quand la méthode est inconnue ou qu'un
  // élément détenu n'entre dans aucune vue retenue.
  const copyViews = def.views.filter((v) => v.kind !== 'kanban');
  const needsElementsTab = copyViews.length === 0 || ctx.items.some((i) => !copyViews.some((v) => v.typeKeys.includes(i.typeKey)));
  const groups = copy
    ? [
        {
          key: 'vues',
          label: 'Vues',
          tabs: [...(needsElementsTab ? [{ key: 'elements', label: 'Éléments' }] : []), ...copyViews.map((v) => ({ key: `view:${v.key}`, label: v.label }))],
        },
        {
          key: 'projet',
          label: 'Projet',
          tabs: [
            { key: 'sheet', label: 'Fiche projet' },
            { key: 'history', label: 'Historique' },
          ],
        },
      ]
    : [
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
  const editingItem = editor?.mode === 'edit' ? ctx.items.find((i) => i.id === editor.itemId) : undefined;

  return (
    <div className="page page-project" {...(copy ? { 'data-partial': 'copy' } : {})}>
      <header className="page-header">
        <div>
          <h1>
            {project.name}
            {project.code && <span className="muted"> · {project.code}</span>}
          </h1>
          <div className="project-meta">
            <Badge title="Méthode et version épinglées pour ce projet">{methodBadgeLabel(ctx.method, project)}</Badge>
            {project.status !== 'active' && <Badge tone="warning">{project.status === 'closed' ? 'Clôturé' : 'Archivé'}</Badge>}
            <span className="muted small">{copy ? copyScopeCount(ctx.items.length) : plural(ctx.items.length, 'élément', 'éléments', 'Aucun élément')}</span>
          </div>
        </div>
        {!copy && project.status === 'active' && primaryType && (
          <div className="create-group">
            <Button variant="primary" onClick={() => ctx.createItem(primaryType.key)}>
              + {primaryType.label}
            </Button>
            {creatable.length > 1 && (
              <MenuButton
                label="Autre… ▾"
                ariaLabel="Créer un autre type d’élément"
                entries={creatable.map((t) => ({ key: t.key, label: t.label, onSelect: () => ctx.createItem(t.key) }))}
              />
            )}
          </div>
        )}
      </header>
      {copy && <CopyBanner projectName={project.name} />}
      {phases.data && <PhaseStepper overview={phases.data} />}
      {itemNotice && (
        <p className="muted small" role="status" data-testid="item-notice">
          {itemNotice}
        </p>
      )}
      <TabGroups
        label="Rubriques du projet"
        groups={groups}
        active={active}
        onChange={(k) => {
          // Onglet changé : un formulaire « sali » (fiche projet, autre panneau) demande d'abord (UI-02).
          if (confirmLeaveGuards()) setTab(k);
        }}
        panelClassName="tab-panel"
      >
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
        {active === 'elements' && <CopyItemsTable ctx={ctx} />}
        {active === 'sheet' && copy && <CopyProjectSheet project={project} method={ctx.method} />}
        {active === 'sheet' && !copy && <ProjectSheet key={`${project.id}:${project.rev}`} project={project} method={ctx.method} ctx={ctx} />}
        {active === 'phases' && <PhasesTab ctx={ctx} />}
        {active === 'baselines' && <BaselinesTab ctx={ctx} />}
        {active === 'history' && <ProjectHistory ctx={ctx} />}
        {active === 'proposals' && <ProposalsTab ctx={ctx} />}
      </TabGroups>
      {editor &&
        (copy || editingItem?.copy === true ? (
          editingItem && <CopyItemView item={editingItem} method={ctx.method} projectId={project.id} onClose={() => setEditor(null)} />
        ) : (
          <ItemEditor
            key={editor.mode === 'edit' ? editor.itemId : `new-${editor.typeKey}`}
            target={editor}
            method={ctx.method}
            items={ctx.items}
            projectId={project.id}
            onClose={() => setEditor(null)}
            onOpenItem={(id) => {
              if (confirmLeaveGuards()) setEditor({ mode: 'edit', itemId: id });
            }}
          />
        ))}
    </div>
  );
}
