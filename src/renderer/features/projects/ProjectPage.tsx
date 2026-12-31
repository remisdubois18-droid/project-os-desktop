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
import { missingRaidParts } from '../../../core/raid/config';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ChangeNotice, Item } from '../../../core/contracts/entities';
import type { ViewDef } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useNavigation, type Route } from '../../shell/navigation';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { DropCopyButton } from '../../components/ClosedCopy';
import { useRunner } from '../../components/use-runner';
import { ErrorBoundary } from '../../components/error-boundary';
import { PageActionsSlot, PageExportSlot } from '../../components/page-actions';
import { SmallWindowGroup } from '../../components/SmallWindowGroup';
import { ADD_FIELD_TITLE, AddFieldDialog } from './AddFieldDialog';
import { ExampleBanner } from './ExampleBanner';
import { ADD_SPACE_TITLE, AddSpaceDialog } from './AddSpaceDialog';
import { ProjectMenu } from './project-menu/ProjectMenu';
import { useLook } from '../../shell/looks';
import { ViewChoice } from '../../components/view-choice';
import { useProjectMenuSlot } from '../../shell/project-menu-slot';
import { canBeFavorite, useFavoriteTab } from '../../shell/menu/project-favorites';
import { publishProjectNav } from './current-project-nav';
import { afterLeaveGuards, afterLeaveScreen, afterLeaveSheet } from '../../components/leave-guard';
import { MenuButton } from '../../components/Menu';
import { analysisRenderer, documentGenerator, projectSharing, projectTabs } from '../registry';
import { type DocumentGenerator, type GenerateDocumentRequest, type ProjectContext, type TabOpening } from '../types';
import { entryTabOf, forgetNavTab, menuTabOf, projectNavGroups, shownTabs, rememberedNavTab, rememberNavTab, spaceOfTab, SPACE_PURPOSES, tabOfAddedSpace } from './projectNavAdapter';
import { BaselinesTab, hasChangeType } from './BaselinesTab';
import { CockpitView } from './CockpitView';
import { CopyBanner, CopyItemView, CopyItemsTable, CopyProjectSheet } from './copy';
import { copyScopeCount, isCopy, methodHeaderLabel, methodHeaderTitle } from './copy-text';
import { canAddSpaceTo } from './recent-projects';
import { PhaseStepper, PhasesTab } from './PhasesTab';
import { ItemEditor, type EditorTarget } from './ItemEditor';
import { useSheetSteps } from './sheet-order';
import { ModulePanels } from './module-panels';
import { ProjectHistory } from './ProjectHistory';
import { StatusRepeatWatcher } from './status-repeat/StatusRepeatWatcher';
import { ProposalsTab } from './ProposalsTab';
import { ProjectSheet } from './ProjectSheet';
import { CalendarView } from './views/CalendarView';
import { KanbanView } from './views/KanbanView';
import { ListTreeSwitch } from './wbs/ListTreeSwitch';
import { GalleryView } from './gallery/GalleryView';
import { PlanningSwitch } from './gantt/PlanningSwitch';
import { ViewActions } from './views/view-actions';
import { useToast } from '../../components/toast';
import { addedOutsideList } from './views/kanban-filter-messages';
import { staysInView, viewStartFields } from './views/use-view-condition';
import { itemNames } from '../../../core/domain/fields';
import { withProjectBoards } from '../../../core/domain/project-boards';
import { DEFAULT_VIEW_TABLE_OPTIONS } from '../../../core/domain/view-table';
import { ItemMenu } from './item-menu/ItemMenu';
import { UnreadableItems } from './UnreadableItems';
import { TrashedProjectNotice } from './TrashedProjectNotice';
import { createDeletedItemsLoader } from './deleted-items';
import { useRecordRecent } from './use-record-recent';
import { plural } from '../../components/text';
import { followupReadOnlyReason } from '../../../core/followups/config';
import { closedNote, hasItemRight, isBeside, isShared, itemReadOnlyReason, itemRightNote, projectWritable } from '../../../core/domain/project-writable';
import { teamTabNote } from '../../../core/domain/team-tabs';
import { vatOf } from '../../../core/vat';
import { absorbingModule, sameRowsModule } from '../../../core/ui/register-views';
import { groupedCreateTypes, primaryCreateType } from './create-menu';
import { FROM_TASK_TEMPLATE_ENTRY, TaskFromTemplateDialog } from './task-templates/TaskFromTemplateDialog';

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
      return <PlanningSwitch key={`${ctx.project.id}\u0000${view.key}`} view={view} ctx={ctx} />;
    case 'calendar':
      return <CalendarView key={`${ctx.project.id}\u0000${view.key}`} view={view} ctx={ctx} />;
    case 'gallery':
      return <GalleryView key={`${ctx.project.id}\u0000${view.key}`} view={view} ctx={ctx} />;
  }
}

const NO_ITEMS: readonly Item[] = [];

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
  const dropping = useRunner({ once: true });
  const toast = useToast();
  const menuSlot = useProjectMenuSlot();
  const favorites = useFavoriteTab(projectId);
  const menuStyle = useLook('menu');
  // Changement d'espace : les lectures du projet repartent.
  const concerns = (n: ChangeNotice[]) =>
    n.some((x) => x.projectId === projectId || x.entityKind === 'workspace');
  const detail = useQuery(() => call('projects.get', { id: projectId }), [projectId], concerns);
  const items = useQuery(() => call('items.list', { projectId }), [projectId], concerns);
  // D-532 : dites en tête du projet et sur le tableau de bord imprimé ; une copie partielle ne les rend pas.
  const whole = !!detail.data && !isCopy(detail.data.project);
  const unreadable = useQuery(() => (whole ? call('items.unreadable', { projectId }) : Promise.resolve([])), [projectId, whole], concerns).data;
  useRecordRecent(projectId, !!detail.data?.project && !detail.data.project.deletedAt); // T9a : un projet ouvert remonte dans les récents
  // Projet quitté : sa copie, s'il a son dossier, part en fond (D-485). Un échec se lit sur sa Fiche.
  useEffect(() => () => void call('projectcopy.leave', { projectId }).catch(() => undefined), [projectId]);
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
  const proposals = useQuery(
    () => (detail.data && !isCopy(detail.data.project) ? call('proposals.list', { projectId }) : Promise.resolve(null)),
    [projectId, detail.data],
    concerns,
  );
  // UI-10 : sous-onglet repris de la session à l'arrivée (le lien demandé, `initialTab`, prime toujours).
  const [tab, setTab] = useState<string | null>(initialTab ?? rememberedNavTab(projectId));
  // Tranche l3-1b (L3.8-a) : paramètre d'ouverture de l'onglet demandé par `showTab(clé, opening)` (« Préparer le rapport » d'un
  // point). Il vit avec cet onglet seul : tout autre changement d'onglet (barre, vue, lien, projet) l'oublie (`goTab`).
  const [opening, setOpening] = useState<{ tab: string; seq: number; value: TabOpening } | null>(null);
  const openingSeq = useRef(0);
  const goTab = (key: string | null, value?: TabOpening) => {
    setTab(key);
    setOpening(key !== null && value ? { tab: key, seq: ++openingSeq.current, value } : null);
  };
  /** Emplacement des gestes de la rubrique, à droite de son titre (D-646). */
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const sheetNow = useRef(editor);
  sheetNow.current = editor;
  /** Montre la fiche d'un élément, à la place de celle qui est ouverte ; `leave` la quitte d'abord. Fiche déjà ouverte : rien n'est quitté. */
  const openSheet = useCallback((id: string, leave: (go: () => void) => void, before?: () => void) => {
    const show = () => {
      before?.();
      setEditor({ mode: 'edit', itemId: id });
    };
    const now = sheetNow.current;
    if (now?.mode === 'edit' && now.itemId === id) show();
    else leave(show);
  }, []);
  const [pendingItem, setPendingItem] = useState<string | null>(initialItemId ?? null);
  const [itemNotice, setItemNotice] = useState<string | null>(null);
  // Fenêtre de génération demandée par un onglet (D-274) : l'état vit hors du `useMemo` de `ctx` ; un autre projet la ferme.
  const generator = documentGenerator();
  const renderAnalysis = analysisRenderer();
  const [docRequest, setDocRequest] = useState<GenerateDocumentRequest | null>(null);
  const closeDocRequest = () => setDocRequest(null);
  useEffect(() => setDocRequest(null), [projectId]);
  const [fromTemplate, setFromTemplate] = useState(false);
  /** `null` : fenêtre fermée ; sinon, les rubriques cochées d'emblée (celle que la recherche a proposée). */
  const [addingSpace, setAddingSpace] = useState<readonly string[] | null>(null);
  /** Rubrique ajoutée à l'instant (D-887) : ouverte dès que l'écran a relu le projet qui la porte. */
  const [added, setAdded] = useState<{ projectId: string; space: string; rev: number } | null>(null);
  /** Champ ajouté depuis une fiche (D-915) : la fiche quittée se rouvre ensuite, avec la méthode que le projet suit alors. */
  const [addingField, setAddingField] = useState<{ typeKey: string | null; itemId: string | null } | null>(null);
  const [reopen, setReopen] = useState<{ itemId: string; methodKey: string; methodVersion: string } | null>(null);
  useEffect(() => setFromTemplate(false), [projectId]);

  // D-606 : à l'écran, les tableaux ajoutés au projet suivent ceux de sa méthode.
  const method = useMemo(() => detail.data && { ...detail.data.method, definition: withProjectBoards(detail.data.method.definition, detail.data.boards) }, [detail.data]);
  const ctx: ProjectContext | null = useMemo(
    () =>
      detail.data && items.data
        ? {
            project: detail.data.project,
            method: method ?? detail.data.method,
            boards: detail.data.boards,
            items: items.data,
            ...(unreadable?.length ? { unreadable: unreadable.length } : {}),
            moduleData: detail.data.moduleData,
            // Contexte interne (autre fiche, création, onglet) : la saisie non enregistrée demande d'abord (UI-02). Une rubrique qui change
            // laisse la fiche ouverte, avec sa saisie : seule la page est alors quittée (D-1385).
            openItem: (id) => {
              openSheet(id, afterLeaveScreen);
            },
            // Copie partielle : aucune création n'est proposée ; la commande reste sans effet par sécurité.
            createItem:
              detail.data.project.copy === true
                ? () => {}
                : (typeKey, preset) => {
                    const refused = itemRightNote(detail.data!.project, detail.data!.method.definition, typeKey);
                    if (refused) return setItemNotice(refused);
                    afterLeaveScreen(() => setEditor({ mode: 'create', typeKey, ...(preset ? { preset } : {}) }));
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
            ...(renderAnalysis ? { renderAnalysis } : {}),
          }
        : null,
    [detail.data, method, items.data, unreadable, generator, renderAnalysis, openSheet],
  );
  // Contexte remis à l'onglet ouvert avec un paramètre d'ouverture (tranche l3-1b) ; les autres onglets reçoivent `ctx`, sans lui.
  const openedCtx = useMemo(() => (ctx && opening ? { ...ctx, opening: opening.value } : ctx), [ctx, opening]);

  // Fiche demandée par un panneau de module ou un lien direct (P3-7) : un élément absent de ce projet n'est jamais ouvert ici.
  // Un élément supprimé (A5B) se lit par une lecture ciblée ; pour tout autre échec (introuvable, d'un autre projet, copie partielle),
  // une phrase le dit.
  const deletedLoader = useMemo(() => createDeletedItemsLoader(), []);
  const alive = useRef(true);
  const latestProject = useRef(detail.data?.project);
  latestProject.current = detail.data?.project;
  const heading = useRef<HTMLHeadingElement>(null);
  const openedByLink = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      deletedLoader.cancel();
    };
  }, [deletedLoader]);
  // ERG-14 : lien vers une fiche reçu alors que ce projet est déjà à l'écran (« Compléter », après une création).
  useEffect(() => {
    if (route.kind === 'project' && route.projectId === projectId && route.itemId) setPendingItem(route.itemId);
  }, [route, projectId]);
  useEffect(() => {
    if (!pendingItem) return;
    if (!items.data || !detail.data) return;
    const id = pendingItem;
    const project = detail.data.project;
    setPendingItem(null);
    // Projet supprimé : l'avis tient lieu de page, ni lecture ni ouverture.
    if (project.deletedAt) return;
    const open = () => {
      openSheet(id, afterLeaveScreen, () => (openedByLink.current = true));
    };
    if (items.data.some((i) => i.id === id)) return open();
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
  }, [pendingItem, items.data, detail.data, deletedLoader, openSheet]);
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
    navigate(screenBehind(route));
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

  const showItem = useCallback((id: string) => openSheet(id, afterLeaveSheet), [openSheet]);
  const steps = useSheetSteps({ itemId: editor?.mode === 'edit' ? editor.itemId : null, items: items.data ?? NO_ITEMS, projectId, route, open: showItem, navigate });

  // Lien profond arrivé pendant que la page reste montée (autre onglet du même projet) ou changement de
  // projet : le repère demandé gagne ; sans lien, la mémoire du projet (vidée pour un autre projet).
  // V-15 (audit du 21/12/2026) : suivre deux fois le même lien change deux fois l'écran. La demande de navigation elle-même compte
  // (`route` : un objet neuf à chaque geste), pas seulement le nom de l'onglet demandé, inchangé la seconde fois.
  const tabRequest = route.kind === 'project' && route.projectId === projectId && route.tab ? route : null;
  useEffect(() => {
    goTab(initialTab ?? rememberedNavTab(projectId), initialTab && initialAnchor ? { anchor: initialAnchor } : undefined);
  }, [projectId, initialTab, initialAnchor, tabRequest]);

  // S6 (D-443) : les rubriques sont rangées en huit espaces au plus par l'adaptateur de présentation — les clés restent celles
  // attendues par `showTab`, `showView`, `initialTab` et les liens réunions/portefeuille.
  const copy = ctx ? isCopy(ctx.project) : false;
  const moduleTabs = ctx && !copy ? projectTabs().filter((t) => t.isAvailable(ctx)) : [];
  const groups = ctx
    ? projectNavGroups({
        def: ctx.method.definition,
        items: ctx.items,
        moduleTabs,
        baselines: hasChangeType(ctx),
        proposals: (proposals.data?.length ?? 0) > 0,
        copy,
        merged: menuStyle !== 'full',
      })
    : [];
  const tabs = shownTabs(groups);
  // D-363 : une vue reprise par l'écran d'un module (lien d'un encart, `showView`, lien profond, repère de session) ouvre cet écran,
  // sur l'onglet interne de la vue.
  // L'écran du module est montré tout de suite ; l'état est ensuite remis sur sa clé, avec la vue en paramètre d'ouverture.
  const absorbedBy = ctx && tab?.startsWith('view:') ? absorbingModule(ctx.method.definition, tab.slice('view:'.length), moduleTabs.map((t) => t.key)) : null;
  const shownTab = absorbedBy ? `tab:${absorbedBy}` : tab;
  const active = tabs.length === 0 ? null : shownTab && tabs.some((t) => t.key === shownTab) ? shownTab : tabs[0]!.key;

  const menuTab = menuTabOf(groups, active);
  const activeLabel = menuTab?.label;
  const activeDisplay = menuTab?.views?.find((v) => v.key === active)?.label;
  // DSA-05 (audit du 21/12/2026) : rubrique choisie dite aux lecteurs d'écran, le focus restant sur le menu ; rien à l'arrivée.
  const announced = useRef<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    if (!active) return;
    if (announced.current !== null && announced.current !== active) setAnnouncement(`${[activeLabel, activeDisplay].filter(Boolean).join(', ')} : rubrique affichée`);
    announced.current = active;
  }, [active, activeLabel, activeDisplay]);

  // UI-10 : le dernier sous-onglet ouvert est mémorisé et repris à la prochaine ouverture dans la session.
  // S8 (D-444) : espaces et rubriques du projet affiché, pour « Rechercher ou demander » ; retirés quand la page s'en va.
  const openTabRef = useRef<(tab: string) => void>(() => undefined);
  openTabRef.current = (tab) => {
    menuSlot?.closeNav();
    goTab(tab);
  };
  const followed = ctx?.method;
  useEffect(() => {
    if (!reopen || followed?.key !== reopen.methodKey || followed.version !== reopen.methodVersion) return;
    setReopen(null);
    setEditor({ mode: 'edit', itemId: reopen.itemId });
  }, [reopen, followed]);
  const canAddSpace = !!ctx && canAddSpaceTo(ctx.project);
  // Publier coûte une affectation : refait à chaque nouveau contexte ou menu, sans comparer.
  useEffect(() => {
    if (ctx) publishProjectNav({ projectId: ctx.project.id, projectName: ctx.project.name, groups, activeKey: active ?? undefined, activeLabel, raidMissing: missingRaidParts(ctx.method.definition), openTab: (tab) => openTabRef.current(tab), addSpace: canAddSpace ? (space) => setAddingSpace(space ? [space] : []) : undefined, add: !copy && projectWritable(ctx.project) ? (typeKey) => ctx.createItem(typeKey) : undefined });
  });
  useEffect(() => () => publishProjectNav(null), []);
  // S6 (D-443) : la rubrique est aussi retenue pour son espace, rouverte quand on y revient.
  const activeSpace = active ? spaceOfTab(groups, active) : undefined;
  // V-10 : un onglet dont l'affichage a échoué n'est pas retenu, pour que le projet se rouvre toujours sur un onglet qui marche. La
  // barrière prévient avant cet effet (panne au premier affichage) ou bien après (panne à l'arrivée des données) : les deux cas sont tenus.
  const failedTab = useRef<string | null>(null);
  useEffect(() => {
    if (!active || failedTab.current === active) return;
    failedTab.current = null;
    rememberNavTab(projectId, active, activeSpace);
  }, [projectId, active, activeSpace]);
  const tabFailed = () => {
    if (!active) return;
    failedTab.current = active;
    forgetNavTab(projectId, active);
  };
  // Onglet demandé indisponible (l'écran en montre un autre) : le paramètre d'ouverture est oublié, il ne revient pas plus tard.
  useEffect(() => {
    if (opening && active !== null && opening.tab !== active) setOpening(null);
  }, [opening, active]);
  // D-363 (déclaré après l'effet précédent : son ouverture n'est pas effacée dans le même passage).
  useEffect(() => {
    if (absorbedBy && tab) goTab(`tab:${absorbedBy}`, { view: tab.slice('view:'.length) });
  }, [absorbedBy, tab]);

  const addedTab = added ? tabs.find((t) => t.key === `tab:${tabOfAddedSpace(added.space)}`)?.key : undefined;
  useEffect(() => {
    if (!added) return;
    if (added.projectId !== projectId) return setAdded(null);
    if (!ctx || ctx.project.id !== projectId || ctx.project.rev < added.rev) return;
    setAdded(null);
    if (addedTab) goTab(addedTab);
  }, [added, addedTab, ctx, projectId]);

  if (detail.error) return <div className="page"><ErrorBanner error={detail.error} /></div>;
  if (items.error) return <div className="page"><ErrorBanner error={items.error} /></div>;
  if (!ctx) return <div className="page"><Spinner /></div>;

  // Projet supprimé (A5) : un avis à la place du projet, aucun onglet rendu ; jamais l'avis d'un autre projet (état d'avant).
  if (ctx.project.id === projectId && ctx.project.deletedAt) return <TrashedProjectNotice key={projectId} project={ctx.project} />;

  const def = ctx.method.definition;
  const { project } = ctx;
  const activeView = active?.startsWith('view:') ? def.views.find((v) => `view:${v.key}` === active) : undefined;
  // UXE-23 : cette liste et la rubrique d'un module montrent les mêmes éléments ; dit une fois, avec le chemin de l'autre.
  const sameRows = activeView && !menuTab?.views ? sameRowsModule(def, activeView) : null;
  const sibling = sameRows ? moduleTabs.find((t) => t.key === sameRows) : undefined;
  // Créé depuis une vue réglée pour n'en montrer qu'une partie (D-597) : l'élément reçoit de quoi y rester.
  const createFromView = (typeKey: string) => {
    const fields = activeView ? viewStartFields(ctx, activeView, typeKey) : {};
    if (Object.keys(fields).length > 0) ctx.createItem(typeKey, { fields });
    else ctx.createItem(typeKey);
  };
  const activeModuleTab = active?.startsWith('tab:') ? moduleTabs.find((t) => `tab:${t.key}` === active) : undefined;
  const closed = copy ? undefined : project.teamRights?.closed;
  // La fenêtre « à côté » dit elle-même, dans sa barre, que tout s'y lit seulement (D-1393).
  const teamNote = copy || isBeside(project) ? null : closed ? closedNote(closed) : teamTabNote(project, def, active);
  const creatable = def.objectTypes.filter((t) => hasItemRight(project, def, t.key));
  // S2 (audit de simplicité) : le tableau de bord propose une action ; une rubrique sans type déclaré n'a pas de bouton dans l'en-tête.
  // S6 (D-443) puis audit du 21/12/2026 (ERG-06, choix du propriétaire du 21/12) : la frise et le Gantt proposent le seul bouton du
  // type de la vue (« + Action »), sans menu « Autre élément… » : on y crée ce qui se planifie.
  const planningView = activeView?.kind === 'timeline';
  const isAction = (k: string) => creatable.find((t) => t.key === k)?.traits?.includes('action') === true;
  const viewTypes = activeView ? (planningView ? [...activeView.typeKeys.filter(isAction), ...activeView.typeKeys] : activeView.typeKeys) : undefined;
  const shownTypes = active === 'cockpit' ? [] : (viewTypes ?? activeModuleTab?.createTypes?.(ctx));
  const primaryType = primaryCreateType(creatable, shownTypes);
  const editingItem = editor?.mode === 'edit' ? ctx.items.find((i) => i.id === editor.itemId) : undefined;
  const projectMenu = (
    <ProjectMenu
      groups={groups.map((g) => ({ ...g, purpose: SPACE_PURPOSES[g.key] }))}
      // `ctx` non nul : l'espace « Fiche projet » fournit toujours au moins une rubrique — `active` est défini.
      active={menuTab?.key ?? active!}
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
          if (k === (menuTab?.key ?? active)) setTab(active);
          else goTab(k);
        });
      }}
      onAddSpace={canAddSpace ? () => afterLeaveGuards(() => setAddingSpace([])) : undefined}
      favorite={favorites && menuTab && canBeFavorite(menuTab.key) ? { on: favorites.has(menuTab), toggle: () => void favorites.toggle(menuTab) } : undefined}
    />
  );

  return (
    <div className="page page-project" {...(copy ? { 'data-partial': 'copy' } : {})}>
      {!copy && <StatusRepeatWatcher defOf={(id) => (id === project.id ? ctx.method.definition : null)} />}
      {/* F1 (UI-R01) : en-tête resserré, la frise des étapes sur la ligne de la méthode, pour que le contenu de la rubrique arrive tôt. */}
      <header className="page-header project-header">
        {/* DSA-05 : la rubrique affichée est titrée à côté du nom du projet, sans prendre une ligne de plus. UXI-07 : ses gestes restent
            sur la ligne du titre ; la méthode et les étapes passent dessous, sur toute la largeur. */}
        <div className="project-heading">
          <h1 ref={heading} tabIndex={-1}>
            {project.name}
            {project.code && <span className="muted"> · {project.code}</span>}
          </h1>
          {activeLabel && (
            <h2 className="project-tab-title" data-testid="project-tab-title">
              {activeLabel}
            </h2>
          )}
        </div>
        <div className="page-actions" ref={setActionsSlot} />
        {!copy && projectWritable(project) && !teamNote && primaryType && <CreateItemGroup primaryType={primaryType} here={shownTypes} creatable={planningView ? [] : creatable} onCreate={createFromView} onFromTemplate={planningView ? undefined : () => afterLeaveGuards(() => setFromTemplate(true))} />}
        <div className="page-actions page-export" ref={setExportSlot} />
        <div className="project-meta">
          <Badge title={methodHeaderTitle(ctx.method, project)}>{methodHeaderLabel(ctx.method)}</Badge>
          {isBeside(project) ? isShared(project) && <Badge title="Ce projet est partagé avec votre équipe.">Partagé</Badge> : !copy && projectSharing(project)}
          {project.status !== 'active' && <Badge tone="warning">{project.status === 'closed' ? 'Clôturé' : 'Archivé'}</Badge>}
          <span className="muted small" data-testid="project-item-count">{copy ? copyScopeCount(ctx.items.length) : plural(ctx.items.length, 'élément', 'éléments', 'Aucun élément')}</span>
          {phases.data && (
            <SmallWindowGroup label={currentPhaseLabel(phases.data.phases)} testId="phase-group" early>
              <PhaseStepper overview={phases.data} phases={def.phases} />
            </SmallWindowGroup>
          )}
        </div>
      </header>
      <p className="sr-only" aria-live="polite" data-testid="project-tab-announce">
        {announcement}
      </p>
      {copy && <CopyBanner projectName={project.name} />}
      <ExampleBanner project={project} />
      {teamNote && (
        <p className="banner banner-info" role="note" data-testid="team-right-note">
          <strong>Consultation seule.</strong> {teamNote} {closed?.removable && <DropCopyButton project={project} runner={dropping} onDone={() => navigate({ kind: 'projects' })} />}
        </p>
      )}
      <ErrorBanner error={dropping.error} />
      {!copy && <UnreadableItems items={unreadable ?? []} />}
      {itemNotice && (
        <p className="muted small" role="status" data-testid="item-notice">
          {itemNotice}
        </p>
      )}
      {menuSlot?.element
        ? createPortal(projectMenu, menuSlot.element)
        : // Hors du cadre de l'espace (essais de composants) : le menu en tête de page.
          projectMenu}
      <PageActionsSlot value={actionsSlot}>
      <PageExportSlot value={exportSlot}>
      {menuTab?.views && <ViewChoice className="twin-choice" label={`Affichage de « ${menuTab.label} »`} options={menuTab.views} value={active!} onChange={(k) => afterLeaveGuards(() => goTab(k))} />}
      {sibling && (
        <p className="muted small" data-testid="same-rows">
          Les mêmes éléments que « {sibling.label} », en tableau à trier et à filtrer.{' '}
          <button type="button" className="link-button" onClick={() => afterLeaveGuards(() => goTab(`tab:${sibling.key}`))}>
            Ouvrir « {sibling.label} »
          </button>
        </p>
      )}
      <div className="tab-panel" data-project-panel={active ?? ''}>
        {/* V-10 : la panne d'un onglet reste dans l'onglet ; le menu du projet et l'en-tête restent là. Autre onglet : incident effacé. */}
        <ErrorBoundary level="screen" resetKey={`${active}\u0000${opening?.seq ?? 0}`} onFail={tabFailed}>
        {active === 'cockpit' && <CockpitView ctx={ctx} />}
        {active === 'cockpit' && (
          <ModulePanels
            placement="project"
            projectId={project.id}
            openItem={(pid, itemId) => (pid === project.id ? setPendingItem(itemId) : navigate({ kind: 'project', projectId: pid, itemId }))}
          />
        )}
        {activeView && renderView(activeView, ctx)}
        {activeView && activeView.kind !== 'kanban' && <ItemMenu key={activeView.key} owners={[{ project, def, items: ctx.items }]} onOpen={(i) => ctx.openItem(i.id)} />}
        {/* La Liste et la Galerie posent leur « Exporter… », avec leurs options. */}
        {activeView && activeView.kind !== 'list' && activeView.kind !== 'gallery' && <ViewActions view={activeView} ctx={ctx} options={DEFAULT_VIEW_TABLE_OPTIONS} />}
        {/* Ouvert avec un paramètre (l3-1b) : contexte qui le porte, et nouveau montage à chaque ouverture ainsi demandée. */}
        {activeModuleTab && (
          <Fragment key={opening && opening.tab === active ? `ouverture-${opening.seq}` : 'direct'}>
            {activeModuleTab.render(opening && opening.tab === active && openedCtx ? openedCtx : ctx)}
          </Fragment>
        )}
        {active === 'elements' && <CopyItemsTable ctx={ctx} />}
        {active === 'sheet' && copy && <CopyProjectSheet project={project} method={ctx.method} />}
        {/* D-332 : « Fiche projet » et « Étapes et jalons » reçoivent aussi le paramètre d'ouverture (décision montrée depuis le registre). */}
        {active === 'sheet' && !copy && <ProjectSheet key={project.id} project={project} method={ctx.method} ctx={opening?.tab === active && openedCtx ? openedCtx : ctx} onAddField={canAddSpace ? () => afterLeaveGuards(() => setAddingField({ typeKey: null, itemId: null })) : undefined} />}
        {active === 'phases' && <PhasesTab ctx={opening?.tab === active && openedCtx ? openedCtx : ctx} />}
        {active === 'baselines' && <BaselinesTab ctx={ctx} />}
        {active === 'history' && <ProjectHistory ctx={ctx} />}
        {active === 'proposals' && <ProposalsTab ctx={ctx} />}
        </ErrorBoundary>
      </div>
      </PageExportSlot>
      </PageActionsSlot>
      {/* V-10 : une fiche ou une fenêtre de génération qui échoue ne remplace pas la page ; elle reste une fenêtre qui se ferme. */}
      <ErrorBoundary level="dialog" resetKey={editor ? (editor.mode === 'edit' ? editor.itemId : `new-${editor.typeKey}`) : ''} frame={(panel) => <Modal title="Fiche" onClose={closeEditor}>{panel}</Modal>}>
      {editor &&
        (copy || editingItem?.copy === true ? (
          editingItem && <CopyItemView item={editingItem} method={ctx.method} projectId={project.id} names={itemNames(ctx.items)} onClose={closeEditor} />
        ) : (
          <ItemEditor
            key={editor.mode === 'edit' ? editor.itemId : `new-${editor.typeKey}`}
            target={editor}
            method={ctx.method}
            items={ctx.items}
            projectId={project.id}
            readOnly={followupReadOnlyReason(project, def, editingItem?.typeKey) ?? itemReadOnlyReason(project, def, editingItem?.typeKey ?? (editor.mode === 'edit' ? '' : editor.typeKey))}
            teamRights={project.teamRights}
            steps={steps}
            placeable
            vat={vatOf(project.fields)}
            deleteNote={editingItem ? itemRightNote(project, def, editingItem.typeKey, 'delete') : null}
            onClose={closeEditor}
            onSaved={(saved) => {
              // Créé depuis une vue réglée (D-612) : dit quand elle ne le montre pas.
              if (editor.mode === 'create' && activeView?.typeKeys.includes(saved.typeKey) && !staysInView(ctx, activeView, saved)) toast.info(addedOutsideList(1));
            }}
            onOpenItem={showItem}
            // Tranche suites-libelles, relance 1 (R4) : décision d'une réserve reliée → historique des décisions (« Étapes et jalons »),
            // ou « Fiche projet » pour une décision de clôture (panneau de clôture).
            onAddField={canAddSpace ? (typeKey, itemId) => afterLeaveScreen(() => {
              setEditor(null);
              setAddingField({ typeKey, itemId });
            }) : undefined}
            onShowDecisions={(closure) => {
              afterLeaveScreen(() => {
                closeEditor();
                goTab(closure ? 'sheet' : 'phases');
              });
            }}
          />
        ))}
      </ErrorBoundary>
      <ErrorBoundary level="dialog" resetKey={addingSpace ? 'ouverte' : ''} frame={(panel) => <Modal title={ADD_SPACE_TITLE} onClose={() => setAddingSpace(null)}>{panel}</Modal>}>
        {addingSpace && <AddSpaceDialog project={project} initial={addingSpace} onClose={() => setAddingSpace(null)} onAdded={(space, rev) => setAdded({ projectId: project.id, space, rev })} />}
      </ErrorBoundary>
      <ErrorBoundary level="dialog" resetKey={addingField ? 'ouverte' : ''} frame={(panel) => <Modal title={ADD_FIELD_TITLE} onClose={() => setAddingField(null)}>{panel}</Modal>}>
        {addingField && (
          <AddFieldDialog
            project={project}
            def={def}
            typeKey={addingField.typeKey}
            onClose={() => {
              setAddingField(null);
              if (addingField.itemId) setEditor({ mode: 'edit', itemId: addingField.itemId });
            }}
            onAdded={(moved) => {
              setAddingField(null);
              if (addingField.itemId) setReopen({ itemId: addingField.itemId, methodKey: moved.methodKey, methodVersion: moved.methodVersion });
            }}
          />
        )}
      </ErrorBoundary>
      <ErrorBoundary level="dialog" resetKey={fromTemplate ? 'ouverte' : ''} frame={(panel) => <Modal title="Créer depuis un modèle" onClose={() => setFromTemplate(false)}>{panel}</Modal>}>
        {fromTemplate && (
          <TaskFromTemplateDialog
            projectId={project.id}
            onClose={() => setFromTemplate(false)}
            onCreated={(id) => {
              setFromTemplate(false);
              ctx.openItem(id);
            }}
          />
        )}
      </ErrorBoundary>
      <ErrorBoundary level="dialog" resetKey={docRequest ? 'ouverte' : ''} frame={(panel) => <Modal title="Générer un document" onClose={closeDocRequest}>{panel}</Modal>}>
        {docRequest && generator && ctx.generateDocument && generator.render(ctx, docRequest, closeDocRequest)}
      </ErrorBoundary>
    </div>
  );
}

/** Étape en cours, dite par le bouton qui remplace la frise des étapes en petite fenêtre (DSA-02). */
export function currentPhaseLabel(phases: readonly { label: string; status: string }[]): string {
  const i = phases.findIndex((p) => p.status === 'active');
  return i < 0 ? `Étapes (${phases.length})` : `Étape ${i + 1} sur ${phases.length} : ${phases[i]!.label}`;
}

/** Bouton et menu de création d'un élément ; le noyau contrôle chaque création. */
export function CreateItemGroup({
  primaryType,
  here,
  creatable,
  onCreate,
  onFromTemplate,
}: {
  primaryType: { key: string; label: string };
  /** Types que la rubrique affichée montre : en tête d'« Autre élément… » (D-1289). */
  here?: readonly string[] | undefined;
  creatable: readonly { key: string; label: string; traits?: readonly string[] }[];
  onCreate: (typeKey: string) => void;
  /** D-716 : une tâche et ses sous-tâches, depuis un modèle du Studio. */
  onFromTemplate?: (() => void) | undefined;
}) {
  return (
    <div className="create-group">
      {/* ERG-18 : Ctrl + N clique ce bouton (`shell/shortcuts.ts`). */}
      <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => onCreate(primaryType.key)}>
        + {primaryType.label}
      </Button>
      {(creatable.length > 1 || onFromTemplate) && (
        <MenuButton
          // ACC-R01 (lot G4) : le nom lu commence par le texte visible « Autre élément… » (WCAG 2.5.3), le complément est lu seulement.
          label={<>Autre élément…<span className="sr-only"> : créer un autre type d’élément</span></>}
          testId="create-other"
          // UX-N07 (C5) : types rangés par famille, séparées d'un trait ; sans celui du bouton voisin (D-644).
          entries={[
            ...groupedCreateTypes(creatable.filter((t) => t.key !== primaryType.key), here).map(({ type: t, separatorBefore }) => ({ key: t.key, label: t.label, separatorBefore, onSelect: () => onCreate(t.key) })),
            ...(onFromTemplate ? [{ key: 'modele:', label: FROM_TASK_TEMPLATE_ENTRY, testId: 'create-from-template', separatorBefore: creatable.length > 1, onSelect: onFromTemplate }] : []),
          ]}
        />
      )}
    </div>
  );
}

/**
 * Retour à « Mon travail » (mandat D-288, suites-v2, S33) : les deux règles de `closeEditor`, pures pour être essayées seules.
 * `myWorkReturnOf` : l'élément dont la fermeture de la fiche ramène à « Mon travail » — celui d'une route du projet `projectId` venue de
 * « Mon travail », d'une rubrique de tous les projets ou d'« À vérifier » (`returnTo`) ; `null` sans élément, sans retour ou pour un autre projet.
 * `closesToMyWork` : la fiche fermée est-elle cet élément ? Fiche de création, autre fiche ou retour déjà consommé (`null`) : non.
 */
export function myWorkReturnOf(route: Route, projectId: string): string | null {
  return route.kind === 'project' && route.projectId === projectId && route.returnTo !== undefined ? (route.itemId ?? null) : null;
}

/** Écran d'où la fiche a été ouverte : « Toutes les tâches » (D-614) ou « Risques et problèmes » (D-638) ou le « Registre des décisions » ou « Mises en production », qui reprend à l'élément refermé, « À vérifier » de la page Équipe, sinon « Mon travail ». */
export function screenBehind(route: Route): Route {
  if (route.kind === 'project' && route.returnTo === 'team-review') return { kind: 'section', key: 'team', anchor: 'a-verifier' };
  if (route.kind === 'project' && route.returnTo !== undefined && route.returnTo !== 'my-work') return { kind: 'section', key: route.returnTo, anchor: route.itemId };
  return { kind: 'my-work', anchor: route.kind === 'project' ? route.itemId : undefined };
}

export function closesToMyWork(editor: EditorTarget | null, returnItemId: string | null): boolean {
  return editor?.mode === 'edit' && returnItemId !== null && editor.itemId === returnItemId;
}
