/**
 * Page projet : rubriques issues des vues de la méthode, des modules et du noyau, choisies dans le menu du projet (D-348 :
 * posé dans la barre de gauche, espace « Projet » ; en tête de page hors du cadre de l'espace).
 * Toutes les vues partagent la même liste d'objets, rechargée après chaque écriture validée.
 *
 * Copie partielle (`project.copy`, L5-3b ; arbitrage REP-20261009-2200-K-U-VUE-PARTIELLE) : bandeau permanent
 * « Copie partielle — lecture seule », `data-partial="copy"`, onglets réduits aux vues de la méthode, à la liste
 * « Éléments » quand la méthode ou ses vues ne couvrent pas le périmètre, à la fiche projet et à l'historique —
 * aucun onglet de module (leurs données ne sont pas rendues en copie) et aucune écriture (création, modification,
 * transitions, phases, références, propositions). La liste des objets et l'historique restent des lectures.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { ViewDef } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useNavigation, type Route } from '../../shell/navigation';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { ProjectMenu } from './project-menu/ProjectMenu';
import { useProjectMenuSlot } from '../../shell/project-menu-slot';
import { publishProjectNav } from './current-project-nav';
import { afterLeaveGuards } from '../../components/leave-guard';
import { MenuButton } from '../../components/Menu';
import { documentGenerator, projectTabs } from '../registry';
import { type DocumentGenerator, type GenerateDocumentRequest, type ProjectContext, type TabOpening } from '../types';
import { entryTabOf, hiddenAdvancedTabs, methodHasAdvancedTools, projectNavGroups, rememberedNavTab, rememberNavTab, navScopeChanged, spaceOfTab, SPACE_PURPOSES, type ProjectNavInput } from './projectNavAdapter';
import { ADVANCED_TOOLS_LABEL, advancedToolsNote, SimpleScreensContext, simpleScreensOf, useAdvancedToolsSetting } from './advanced-tools';
import { BaselinesTab, hasChangeType } from './BaselinesTab';
import { CockpitView } from './CockpitView';
import { CopyBanner, CopyItemView, CopyItemsTable, CopyProjectSheet } from './copy';
import { copyScopeCount, isCopy, methodHeaderLabel, methodHeaderTitle } from './copy-text';
import { readItemCountLabel, useReadsEachItem } from './reads-each-item';
import { PhaseStepper, PhasesTab } from './PhasesTab';
import { ItemEditor, type EditorTarget } from './ItemEditor';
import { ModulePanels } from './module-panels';
import { ProjectHistory } from './ProjectHistory';
import { ProposalsTab } from './ProposalsTab';
import { ProjectSheet } from './ProjectSheet';
import { CalendarView } from './views/CalendarView';
import { KanbanView } from './views/KanbanView';
import { ListTreeSwitch } from './wbs/ListTreeSwitch';
import { PlanningSwitch } from './gantt/PlanningSwitch';
import { ViewActions } from './views/view-actions';
import { ViewToolbarExtra } from './views/view-toolbar-extra';
import { DEFAULT_VIEW_TABLE_OPTIONS } from '../../../core/domain/view-table';
import { TrashedProjectNotice } from './TrashedProjectNotice';
import { createDeletedItemsLoader } from './deleted-items';
import { useRecordRecent } from './use-record-recent';
import { projectReadOnlyReason, projectWritable } from '../../../core/domain/project-writable';
import { extendEndlessSeries } from '../../shell/series-opening';
import { absorbingModule } from '../../../core/ui/register-views';
import { groupedCreateTypes, primaryCreateType } from './create-menu';
import { PageActionSlot } from '../../components/page-action';
import { typesWithTrait } from '../../../core/domain/method-model';

/** Onglets propres à l'écran du projet (hors modules et vues), accessibles par `ProjectContext.showTab` —
 *  chaque clé produite par `projectNavAdapter` sans préfixe `tab:`/`view:` y figure. */
const SCREEN_TABS: ReadonlySet<string> = new Set(['cockpit', 'elements', 'phases', 'baselines', 'proposals', 'sheet', 'history']);

/**
 * D-274 (demande 5 de BAO-14, CH-270) : `ProjectContext.generateDocument` n'existe que si un module fournit la fenêtre de
 * génération (`documentGenerator()` du registre) et hors copie partielle (aucune écriture n'y est proposée) ; il ouvre la demande
 * (`open` : un `setState`, stable). Sans fournisseur, la clé est absente : l'onglet appelant cache son bouton. Aucun droit décidé ici.
 */
export function generateDocumentEntry(
  generator: DocumentGenerator | null,
  copy: boolean,
  open: (request: GenerateDocumentRequest) => void,
): Pick<ProjectContext, 'generateDocument' | 'prepareDocumentTemplate'> {
  if (!generator || copy) return {};
  const prepare = generator.prepareTemplate;
  return { generateDocument: open, ...(prepare ? { prepareDocumentTemplate: (def, libraryKey, docTypeKey) => prepare(def, libraryKey, docTypeKey) } : {}) };
}

function renderView(view: ViewDef, ctx: ProjectContext) {
  switch (view.kind) {
    case 'list':
      return <ListTreeSwitch view={view} ctx={ctx} />;
    case 'kanban':
      return <KanbanView view={view} ctx={ctx} />;
    case 'timeline':
      return <PlanningSwitch view={view} ctx={ctx} />;
    case 'calendar':
      return <CalendarView view={view} ctx={ctx} />;
  }
}

export function ProjectPage({
  projectId,
  initialTab,
  initialItemId,
  initialAnchor,
}: {
  projectId: string;
  initialTab?: string | undefined;
  /** Fiche à ouvrir à l'arrivée (panneaux des modules, P3-7) : ouverte seulement si l'objet appartient au projet. */
  initialItemId?: string | undefined;
  /** D-332 : repère de la ligne à montrer dans `initialTab` à l'arrivée (paramètre d'ouverture de l'onglet). */
  initialAnchor?: string | undefined;
}) {
  const { navigate, route } = useNavigation();
  const menuSlot = useProjectMenuSlot();
  // Changement de compte ou d'espace : les lectures du projet repartent sous le nouveau compte (UI-10 —
  // aucun résultat de l'ancien compte), et les repères de session sont effacés (plus bas).
  const concerns = (n: ChangeNotice[]) =>
    n.some((x) => x.projectId === projectId || x.entityKind === 'workspace');
  // V1 individuelle (D-313) : une seule clé de repères, celle du poste.
  const accountKey = 'local';
  const detail = useQuery(() => call('projects.get', { id: projectId }), [projectId], concerns);
  const items = useQuery(() => call('items.list', { projectId }), [projectId], concerns);
  // EQUIPE-DROITS, relance 1 de 1b, décision (f) : la liste ne rend que les éléments lus ; l'en-tête ne dit « N éléments » qu'à un compte qui
  // lit chaque élément (aide commune, sans trace), sinon « N éléments que vous lisez » ; rien tant que ce n'est pas lu.
  const readsEach = useReadsEachItem({ id: projectId, copy: detail.data?.project.copy });
  useRecordRecent(projectId, !!detail.data?.project && !detail.data.project.deletedAt); // T9a : un projet ouvert remonte dans les récents
  // Copie partielle : ni phases ni propositions ne sont rendues — aucun appel (les données ne sont pas rendues en copie).
  const phases = useQuery(
    () =>
      detail.data && !isCopy(detail.data.project) && detail.data.method.definition.phases.length > 0
        ? call('phases.overview', { projectId })
        : Promise.resolve(null),
    [projectId, detail.data?.method.key, detail.data?.method.version, detail.data?.project.copy],
    concerns,
  );
  // Propositions du projet (P3-6) : l'onglet « Propositions » n'apparaît que s'il y en a.
  // Lectures facultatives : appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  // D6 (audit du 18/12/2026, D-479) : réglage « Afficher les outils avancés » de la personne, éteint par défaut.
  const tools = useAdvancedToolsSetting();
  const proposals = useQuery(
    () => (detail.data && !isCopy(detail.data.project) ? call('proposals.list', { projectId }) : Promise.resolve(null)),
    [projectId, detail.data],
    concerns,
  );
  // UI-10 : sous-onglet repris de la session à l'arrivée (le lien demandé, `initialTab`, prime toujours).
  const [tab, setTab] = useState<string | null>(initialTab ?? rememberedNavTab(projectId));
  // Tranche l3-1b (L3.8-a) : paramètre d'ouverture de l'onglet demandé par `showTab(clé, opening)` (« Préparer le rapport » d'un
  // point). Il vit avec cet onglet seul : tout autre changement d'onglet (barre, vue, lien, projet, compte) l'oublie (`goTab`).
  const [opening, setOpening] = useState<{ tab: string; seq: number; value: TabOpening } | null>(null);
  const openingSeq = useRef(0);
  const goTab = (key: string | null, value?: TabOpening) => {
    setTab(key);
    setOpening(key !== null && value ? { tab: key, seq: ++openingSeq.current, value } : null);
  };
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [pendingItem, setPendingItem] = useState<string | null>(initialItemId ?? null);
  const [itemNotice, setItemNotice] = useState<string | null>(null);
  // Fenêtre de génération demandée par un onglet (D-274) : l'état vit hors du `useMemo` de `ctx` ; un autre projet la ferme.
  const generator = documentGenerator();
  const [docRequest, setDocRequest] = useState<GenerateDocumentRequest | null>(null);
  const closeDocRequest = () => setDocRequest(null);
  useEffect(() => setDocRequest(null), [projectId]);
  // R3 (D-481) : à l'ouverture du projet, ses réunions qui se répètent jusqu'à sa fermeture sont complétées, sans rien demander
  // (rien pour un projet clôturé, archivé ou supprimé : la partie locale le refuse d'elle-même).
  const reloadItems = items.reload;
  useEffect(() => {
    let gone = false;
    void extendEndlessSeries(projectId).then((n) => {
      if (!gone && n > 0) reloadItems();
    });
    return () => {
      gone = true;
    };
  }, [projectId, reloadItems]);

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
              afterLeaveGuards(() => setEditor({ mode: 'edit', itemId: id }));
            },
            // Copie partielle : aucune création n'est proposée ; la commande reste sans effet par sécurité.
            createItem:
              detail.data.project.copy === true
                ? () => {}
                : (typeKey, preset) => {
                    afterLeaveGuards(() => setEditor({ mode: 'create', typeKey, ...(preset ? { preset } : {}) }));
                  },
            // Onglets propres à l'écran du projet (« Fiche projet », « Historique ») atteints aussi par leur clé (R11).
            // Tranche l3-1b : le paramètre d'ouverture est donné par l'appelant (« Préparer le rapport » : `{ reportId }`) ; un geste
            // abandonné à la garde de sortie ne laisse aucun choix en attente.
            showTab: (tabKey, opening) => {
              afterLeaveGuards(() => goTab(SCREEN_TABS.has(tabKey) ? tabKey : `tab:${tabKey}`, opening));
            },
            showView: (viewKey) => {
              afterLeaveGuards(() => goTab(`view:${viewKey}`));
            },
            ...generateDocumentEntry(generator, isCopy(detail.data.project), setDocRequest),
          }
        : null,
    [detail.data, items.data, generator],
  );
  // Contexte remis à l'onglet ouvert avec un paramètre d'ouverture (tranche l3-1b) ; les autres onglets reçoivent `ctx`, sans lui.
  const openedCtx = useMemo(() => (ctx && opening ? { ...ctx, opening: opening.value } : ctx), [ctx, opening]);

  // Fiche demandée par un panneau de module ou un lien direct (P3-7) : un élément absent de ce projet n'est jamais ouvert ici.
  // Un élément supprimé (A5B) se lit par une lecture ciblée, pour qui lit tout le projet ; pour tout autre échec (introuvable,
  // d'un autre projet, droit non acquis, copie partielle) la même phrase, afin que rien ne dise si un identifiant existe.
  const deletedLoader = useMemo(createDeletedItemsLoader, []);
  const alive = useRef(true);
  const latestProject = useRef(detail.data?.project);
  latestProject.current = detail.data?.project;
  const heading = useRef<HTMLHeadingElement>(null);
  // D1 : emplacement du bouton bleu dans l'en-tête, fourni aux rubriques (`CreateButton`).
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null);
  const actionSlotValue = useMemo(() => ({ present: true as const, element: actionSlot }), [actionSlot]);
  const openedByLink = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      deletedLoader.cancel();
    };
  }, [deletedLoader]);
  useEffect(() => {
    if (!pendingItem) return;
    // Lecture de base abstenue (droit partiel ou absent) : la demande est oubliée, elle ne suit pas un changement de compte.
    if (detail.data === null || items.data === null) return setPendingItem(null);
    if (!items.data || !detail.data) return;
    const id = pendingItem;
    const project = detail.data.project;
    setPendingItem(null);
    // Projet supprimé : l'avis tient lieu de page, ni lecture ni ouverture.
    if (project.deletedAt) return;
    const open = () => {
      afterLeaveGuards(() => {
        openedByLink.current = true;
        setEditor({ mode: 'edit', itemId: id });
      });
    };
    // D4 de l'audit du 18/12/2026 (TRV-09) : une réunion demandée par un lien (Mon travail, Portefeuille…) s'ouvre sur sa page, onglet
    // « Préparation », comme depuis la recherche ; « Fiche et statut » reste dans l'en-tête de la réunion.
    const found = items.data.find((i) => i.id === id);
    const meetingTypes = typesWithTrait(detail.data.method.definition, 'meeting');
    if (found && !isCopy(project) && meetingTypes.some((t) => t.key === found.typeKey) && projectTabs().some((t) => t.key === 'meetings')) {
      // Une fiche ouverte depuis Mon travail y ramène à sa fermeture : pas « Fiche et statut » ouverte ensuite depuis la réunion.
      returnOf.current = { ...returnOf.current, itemId: null };
      return afterLeaveGuards(() => goTab('tab:meetings', { meetingId: id }));
    }
    if (found) return open();
    const unavailable = () =>
      setItemNotice(
        isCopy(project)
          ? 'L’élément demandé n’est pas visible dans votre périmètre.'
          : 'L’élément demandé n’appartient pas à ce projet ou n’est plus disponible.',
      );
    if (isCopy(project)) return unavailable();
    void deletedLoader.load(project, [id]).then((found) => {
      const now = latestProject.current;
      if (!alive.current || now?.id !== project.id || now.deletedAt) return;
      if (found.some((i) => i.id === id && i.projectId === project.id)) open();
      else unavailable();
    });
  }, [pendingItem, items.data, detail.data]);
  // Projet supprimé pendant qu'une fiche est ouverte : l'avis remplace la page, la fiche est fermée (elle ne se rouvre pas à
  // la restauration du projet) et le focus va à l'avis.
  useEffect(() => {
    if (detail.data?.project.deletedAt) setEditor(null);
  }, [detail.data?.project.deletedAt]);
  // Fiche ouverte par un lien direct puis fermée : si rien n'a repris le focus, il va au titre de la page.
  // Mandat D-288, suites-v2 (S33) : fiche ouverte depuis « Mon travail » (route `returnTo: 'my-work'`) — retenue pour cette route ; la fermeture de
  // **cette** fiche ramène à « Mon travail » (focus ordinaire de l'écran, mode non repris) ; toute autre fiche (passage depuis la fiche, ouverture
  // depuis le projet) laisse sur le projet. Le retour est consommé à la première fermeture. Règles : `myWorkReturnOf`, `closesToMyWork` (bas du fichier).
  const returnOf = useRef<{ route: unknown; itemId: string | null }>({ route: null, itemId: null });
  if (returnOf.current.route !== route) {
    returnOf.current = { route, itemId: myWorkReturnOf(route, projectId) };
  }
  // La navigation part une fois la fiche **retirée de l'écran** : React retire la garde de saisie de la fiche démontée avant cet effet, la
  // navigation ne redemande donc rien (« Quitter sans enregistrer ? » une seule fois). Un délai ne suffit pas : après « Enregistrer et fermer »
  // ou « Enregistrer », la fermeture vient d'une promesse, le rendu n'est pas encore fait et la garde, encore « sale », bloquait le retour.
  const [backToMyWork, setBackToMyWork] = useState(false);
  useEffect(() => {
    if (!backToMyWork || editor !== null) return;
    setBackToMyWork(false);
    navigate({ kind: 'my-work' });
  }, [backToMyWork, editor]);
  const closeEditor = () => {
    const back = closesToMyWork(editor, returnOf.current.itemId);
    returnOf.current = { ...returnOf.current, itemId: null };
    setEditor(null);
    if (back) {
      openedByLink.current = false;
      setBackToMyWork(true);
      return;
    }
    if (!openedByLink.current) return;
    openedByLink.current = false;
    window.setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) heading.current?.focus();
    }, 0);
  };

  // UI-10 : les repères mémorisés appartiennent au compte observé ; à un changement de compte ils sont
  // effacés et l'écran repart du premier onglet (ou du lien explicitement demandé).
  useEffect(() => {
    if (navScopeChanged(accountKey)) goTab(initialTab ?? null);
  }, [accountKey]);

  // Lien profond arrivé pendant que la page reste montée (autre onglet du même projet) ou changement de
  // projet : le repère demandé gagne ; sans lien, la mémoire du projet (vidée pour un autre projet).
  useEffect(() => {
    goTab(initialTab ?? rememberedNavTab(projectId), initialTab && initialAnchor ? { anchor: initialAnchor } : undefined);
  }, [projectId, initialTab, initialAnchor]);

  // S6 (D-443) : les rubriques sont rangées en huit espaces au plus par l'adaptateur de présentation — les clés restent celles
  // attendues par `showTab`, `showView`, `initialTab` et les liens réunions/portefeuille.
  const copy = ctx ? isCopy(ctx.project) : false;
  const moduleTabs = ctx && !copy ? projectTabs().filter((t) => t.isAvailable(ctx)) : [];
  // D-363 : une vue reprise par l'écran d'un module (lien d'un encart, `showView`, lien profond, repère de session) ouvre cet écran,
  // sur l'onglet interne de la vue.
  // L'écran du module est montré tout de suite ; l'état est ensuite remis sur sa clé, avec la vue en paramètre d'ouverture.
  const absorbedBy = ctx && tab?.startsWith('view:') ? absorbingModule(ctx.method.definition, tab.slice('view:'.length), moduleTabs.map((t) => t.key)) : null;
  const shownTab = absorbedBy ? `tab:${absorbedBy}` : tab;
  // D6 (D-479) : la rubrique demandée reste au menu même rangée derrière « Afficher les outils avancés » (un lien aboutit toujours).
  const navInput: ProjectNavInput | null = ctx
    ? {
        def: ctx.method.definition,
        items: ctx.items,
        moduleTabs,
        baselines: hasChangeType(ctx),
        proposals: (proposals.data?.length ?? 0) > 0,
        copy,
        advanced: { on: tools.on, keep: shownTab, moduleData: ctx.moduleData },
      }
    : null;
  const groups = navInput ? projectNavGroups(navInput) : [];
  const hiddenCount = navInput ? hiddenAdvancedTabs(navInput).length : 0;
  const methodDef = ctx?.method.definition;
  const simpleScreens = useMemo(() => (methodDef ? simpleScreensOf(methodDef, tools.on) : new Set<never>()), [methodDef, tools.on]);
  const tabs = groups.flatMap((g) => g.tabs);
  const active = tabs.length === 0 ? null : shownTab && tabs.some((t) => t.key === shownTab) ? shownTab : tabs[0]!.key;

  // UI-10 : le dernier sous-onglet ouvert est mémorisé et repris à la prochaine ouverture dans la session.
  // S8 (D-444) : espaces et rubriques du projet affiché, pour « Rechercher ou demander » ; retirés quand la page s'en va.
  const openTabRef = useRef<(tab: string) => void>(() => undefined);
  openTabRef.current = (tab) => {
    menuSlot?.closeNav();
    goTab(tab);
  };
  // Publier coûte une affectation : refait à chaque nouveau contexte ou menu, sans comparer.
  useEffect(() => {
    if (ctx) publishProjectNav({ projectId: ctx.project.id, projectName: ctx.project.name, groups, openTab: (tab) => openTabRef.current(tab) });
  });
  useEffect(() => () => publishProjectNav(null), []);
  // S6 (D-443) : la rubrique est aussi retenue pour son espace, rouverte quand on y revient.
  const activeSpace = active ? spaceOfTab(groups, active) : undefined;
  useEffect(() => {
    if (active) rememberNavTab(projectId, active, activeSpace);
  }, [projectId, active, activeSpace]);
  // Onglet demandé indisponible (l'écran en montre un autre) : le paramètre d'ouverture est oublié, il ne revient pas plus tard.
  useEffect(() => {
    if (opening && active !== null && opening.tab !== active) setOpening(null);
  }, [opening, active]);
  // D-363 (déclaré après l'effet précédent : son ouverture n'est pas effacée dans le même passage).
  useEffect(() => {
    if (absorbedBy && tab) goTab(`tab:${absorbedBy}`, { view: tab.slice('view:'.length) });
  }, [absorbedBy, tab]);

  if (detail.error) return <div className="page"><ErrorBanner error={detail.error} /></div>;
  if (items.error) return <div className="page"><ErrorBanner error={items.error} /></div>;
  if (!ctx) return <div className="page"><Spinner /></div>;

  // Projet supprimé (A5) : un avis à la place du projet, aucun onglet rendu ; jamais l'avis d'un autre projet (état d'avant).
  if (ctx.project.id === projectId && ctx.project.deletedAt) return <TrashedProjectNotice key={projectId} project={ctx.project} />;

  const def = ctx.method.definition;
  const { project } = ctx;
  const activeView = active?.startsWith('view:') ? def.views.find((v) => `view:${v.key}` === active) : undefined;
  const activeModuleTab = active?.startsWith('tab:') ? moduleTabs.find((t) => `tab:${t.key}` === active) : undefined;
  const creatable = def.objectTypes;
  // S2 (audit de simplicité) : le tableau de bord propose une action ; une rubrique sans type déclaré n'a pas de bouton dans l'en-tête.
  // S6 (D-443) : la frise et le Gantt servent à ajuster les dates — pas de bouton de création dans l'espace « Planning ».
  const primaryType = primaryCreateType(
    creatable,
    active === 'cockpit' ? [] : activeView ? (activeView.kind === 'timeline' ? undefined : activeView.typeKeys) : activeModuleTab?.createTypes?.(ctx),
  );
  const editingItem = editor?.mode === 'edit' ? ctx.items.find((i) => i.id === editor.itemId) : undefined;
  const projectMenu = (
    <ProjectMenu
      groups={groups.map((g) => ({ ...g, purpose: SPACE_PURPOSES[g.key] }))}
      // `ctx` non nul : l'espace « Fiche projet » fournit toujours au moins une rubrique — `active` est défini.
      active={active!}
      onSpace={(g) => {
        const k = entryTabOf(projectId, { key: g.key as NonNullable<typeof activeSpace>, label: g.label, tabs: g.tabs });
        if (!k) return;
        afterLeaveGuards(() => {
          menuSlot?.closeNav();
          goTab(k);
        });
      }}
      onChange={(k) => {
        // Rubrique changée : un formulaire « sali » (fiche projet, autre panneau) demande d'abord (UI-02) ; le menu replié sur petite
        // fenêtre ne se ferme qu'une fois le départ accepté.
        // Reclic sur la rubrique déjà affichée : `setTab` seul, comme avant l3-1b (même valeur, rien ne change) — la rubrique ouverte sur
        // un point garde son paramètre, donc sa sélection et la saisie non enregistrée (relecture R1 de l3-1b).
        afterLeaveGuards(() => {
          menuSlot?.closeNav();
          if (k === active) setTab(k);
          else goTab(k);
        });
      }}
      footer={
        !copy && methodHasAdvancedTools(def) ? (
          <div className="project-menu-tools" data-testid="advanced-tools">
            <label className="small">
              <input type="checkbox" checked={tools.on} onChange={(e) => tools.set(e.target.checked)} data-testid="advanced-tools-toggle" /> {ADVANCED_TOOLS_LABEL}
            </label>
            <p className="muted small" data-testid="advanced-tools-note">
              {tools.note ?? advancedToolsNote(hiddenCount, tools.on)}
            </p>
          </div>
        ) : null
      }
    />
  );

  return (
    <div className="page page-project" {...(copy ? { 'data-partial': 'copy' } : {})}>
      {/* F1 (UI-R01) : en-tête resserré, la frise des étapes sur la ligne de la méthode, pour que le contenu de la rubrique arrive tôt. */}
      <header className="page-header project-header">
        <div className="project-title">
          <h1 ref={heading} tabIndex={-1}>
            {project.name}
            {project.code && <span className="muted"> · {project.code}</span>}
          </h1>
          <div className="project-meta">
            <Badge title={methodHeaderTitle(ctx.method, project)}>{methodHeaderLabel(ctx.method)}</Badge>
            {project.status !== 'active' && <Badge tone="warning">{project.status === 'closed' ? 'Clôturé' : 'Archivé'}</Badge>}
            {/* U1 (audit du 18/12/2026, PIL-03) : le nombre de l'en-tête compte tout le projet, pas la rubrique affichée : il le dit. */}
            <span className="muted small" data-testid="project-item-count">{copy ? copyScopeCount(ctx.items.length) : readsEach === null ? '' : `${readItemCountLabel(ctx.items.length, readsEach)} dans le projet`}</span>
            {phases.data && <PhaseStepper overview={phases.data} />}
          </div>
        </div>
        {/* D1 (VIS-01, REG-11) : une seule place pour le bouton bleu — ici, à droite du titre. Le bouton des types de la rubrique, ou
            celui qu'une rubrique à fenêtre propre y porte (`CreateButton`, emplacement ci-dessous). */}
        <div className="page-action" data-page-action-slot="">
          {!copy && projectWritable(project) && primaryType && <CreateItemGroup projectId={project.id} primaryType={primaryType} creatable={creatable} onCreate={ctx.createItem} />}
          <div className="page-action-slot" ref={setActionSlot} />
        </div>
      </header>
      {copy && <CopyBanner projectName={project.name} />}
      {itemNotice && (
        <p className="muted small" role="status" data-testid="item-notice">
          {itemNotice}
        </p>
      )}
      {menuSlot?.element
        ? createPortal(projectMenu, menuSlot.element)
        : // Hors du cadre de l'espace (essais de composants) : le menu en tête de page.
          projectMenu}
      <PageActionSlot.Provider value={actionSlotValue}>
      <SimpleScreensContext.Provider value={simpleScreens}>
      <div className="tab-panel" data-project-panel={active ?? ''}>
        {active === 'cockpit' && <CockpitView ctx={ctx} />}
        {active === 'cockpit' && (
          <ModulePanels
            placement="project"
            projectId={project.id}
            openItem={(pid, itemId) => (pid === project.id ? setPendingItem(itemId) : navigate({ kind: 'project', projectId: pid, itemId }))}
          />
        )}
        {/* F1 (UI-R01) : « Exporter… » des vues autres que la Liste rejoint la ligne du bouton « Filtrer » (la Liste a le sien, avec ses options). */}
        {activeView && (
          <ViewToolbarExtra.Provider value={activeView.kind !== 'list' ? <ViewActions view={activeView} ctx={ctx} options={DEFAULT_VIEW_TABLE_OPTIONS} /> : null}>
            {renderView(activeView, ctx)}
          </ViewToolbarExtra.Provider>
        )}
        {/* Ouvert avec un paramètre (l3-1b) : contexte qui le porte, et nouveau montage à chaque ouverture ainsi demandée. */}
        {activeModuleTab && (
          <Fragment key={opening && opening.tab === active ? `ouverture-${opening.seq}` : 'direct'}>
            {activeModuleTab.render(opening && opening.tab === active && openedCtx ? openedCtx : ctx)}
          </Fragment>
        )}
        {active === 'elements' && <CopyItemsTable ctx={ctx} />}
        {active === 'sheet' && copy && <CopyProjectSheet project={project} method={ctx.method} />}
        {/* D-332 : « Fiche projet » et « Étapes et jalons » reçoivent aussi le paramètre d'ouverture (décision montrée depuis le registre). */}
        {active === 'sheet' && !copy && <ProjectSheet key={`${project.id}:${project.rev}`} project={project} method={ctx.method} ctx={opening?.tab === active && openedCtx ? openedCtx : ctx} />}
        {active === 'phases' && <PhasesTab ctx={opening?.tab === active && openedCtx ? openedCtx : ctx} />}
        {active === 'baselines' && <BaselinesTab ctx={ctx} />}
        {active === 'history' && <ProjectHistory ctx={ctx} />}
        {active === 'proposals' && <ProposalsTab ctx={ctx} />}
      </div>
      </SimpleScreensContext.Provider>
      </PageActionSlot.Provider>
      {editor &&
        (copy || editingItem?.copy === true ? (
          editingItem && <CopyItemView item={editingItem} method={ctx.method} projectId={project.id} onClose={closeEditor} />
        ) : (
          <ItemEditor
            key={editor.mode === 'edit' ? editor.itemId : `new-${editor.typeKey}`}
            target={editor}
            method={ctx.method}
            items={ctx.items}
            projectId={project.id}
            readOnly={projectReadOnlyReason(project)}
            onClose={closeEditor}
            onOpenItem={(id) => {
              afterLeaveGuards(() => setEditor({ mode: 'edit', itemId: id }));
            }}
            // Tranche suites-libelles, relance 1 (R4) : décision d'une réserve reliée → historique des décisions (« Étapes et jalons »),
            // ou « Fiche projet » pour une décision de clôture (panneau de clôture).
            onShowDecisions={(closure) => {
              afterLeaveGuards(() => {
                closeEditor();
                goTab(closure ? 'sheet' : 'phases');
              });
            }}
          />
        ))}
      {docRequest && generator && ctx.generateDocument && generator.render(ctx, docRequest, closeDocRequest)}
    </div>
  );
}

/**
 * Bouton et menu de création d'un élément (EQUIPE-DROITS étape 3a, inventaire n° 27, première moitié) : toujours montrés
 * (V1 sans comptes ni droits, D-428). Le noyau contrôle chaque création.
 */
export function CreateItemGroup({
  primaryType,
  creatable,
  onCreate,
}: {
  projectId: string;
  primaryType: { key: string; label: string };
  creatable: readonly { key: string; label: string; traits?: readonly string[] }[];
  onCreate: (typeKey: string) => void;
}) {
  return (
    <div className="create-group" data-create-right="yes">
      <Button variant="primary" onClick={() => onCreate(primaryType.key)}>
        + {primaryType.label}
      </Button>
      {creatable.length > 1 && (
        <MenuButton
          // ACC-R01 (lot G4) : le nom lu est le texte visible (WCAG 2.5.3). Audit du 18/12/2026 (MOT-13) : « Autre… » disait mal
          // ce que le menu contient ; « Créer autre chose… » le dit sans complément lu seulement.
          label={<>Créer autre chose… <span aria-hidden="true">▾</span></>}
          testId="create-other"
          // UX-N07 (C5) : types rangés par famille, séparées d'un trait.
          entries={groupedCreateTypes(creatable).map(({ type: t, separatorBefore }) => ({ key: t.key, label: t.label, separatorBefore, onSelect: () => onCreate(t.key) }))}
        />
      )}
    </div>
  );
}

/**
 * Retour à « Mon travail » (mandat D-288, suites-v2, S33) : les deux règles de `closeEditor`, pures pour être essayées seules.
 * `myWorkReturnOf` : l'élément dont la fermeture de la fiche ramène à « Mon travail » — celui d'une route du projet `projectId` venue de
 * « Mon travail » (`returnTo: 'my-work'`) ; `null` sans élément, sans retour ou pour un autre projet.
 * `closesToMyWork` : la fiche fermée est-elle cet élément ? Fiche de création, autre fiche ou retour déjà consommé (`null`) : non.
 */
export function myWorkReturnOf(route: Route, projectId: string): string | null {
  return route.kind === 'project' && route.projectId === projectId && route.returnTo === 'my-work' ? (route.itemId ?? null) : null;
}

export function closesToMyWork(editor: EditorTarget | null, returnItemId: string | null): boolean {
  return editor?.mode === 'edit' && returnItemId !== null && editor.itemId === returnItemId;
}
