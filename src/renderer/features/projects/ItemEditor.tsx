/**
 * Fiche d'un objet (création ou modification) : champs configurés, statut et transitions
 * expliquées, provenance et historique. Même fiche quelle que soit la vue d'origine (UC-16).
 */
import { revealCreated } from '../../components/reveal-created';
import { SUPERSEDES_LINK_KIND } from '../../../core/decisions/follow-up';
import { RESERVE_LINK_KIND } from '../../../core/deliverables/follow-up';
import { DELIVERABLE_LINK_KIND } from '../../../core/documents/deliverable-item';
import { useContext, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { DEROGATE_BUTTON } from './status-texts';
import { ItemTransitionForm } from './ItemTransitionForm';
import { SheetJumps, statusButtonLabel } from './SheetJumps';
import type { FieldValue, FieldValues, HistoryEvent, Item, Link, MethodVersionRecord, MilestoneDecision, ProjectTeamRights, TransitionOption } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { typeForItem } from '../../../core/procurement/credit-notes';
import { resolveQualityConfig } from '../../../core/quality/config';
import { decisionPlace, FOLLOWED_KIND, followedFrom, RESERVES_DECISION_LABEL } from '../../../core/quality/reserve-follow';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { fieldHint } from '../../../core/domain/sample-options';
import { amountFieldText, type Vat } from '../../../core/vat';
import { applyFormulas } from '../../../core/domain/expressions';
import { clearDependents } from '../../../core/domain/field-rules';
import { useShownFields } from '../../components/use-shown-fields';
import { toIsoDate } from '../../../core/domain/dates';
import { futureDecisionText } from '../../../core/decisions/future-date';
import { sheetDoubts } from '../../../core/sitelog/doubts';
import { findState, findType, findWorkflow, formSections } from '../../../core/domain/method-model';
import { referenceChoices } from '../../../core/domain/reference-choices';
import { evaluateRules } from '../../../core/domain/rules';
import { failureCauseText } from '../../../core/connectors/failure-cause';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { SectionFold } from '../../components/SectionFold';
import { FileOwnerContext } from '../../components/FilesInput';
import { typingRecord } from '../../components/typing-record';
import { leaveAnswered, leaveField, typingWatch } from '../../components/window-typing';
import { Badge, Button, ConfirmClose, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { dirtyGuards, fieldsDiffer, focusField, InSheet, issueTargetId, registerSheet, useDirtyGuard } from '../../components/leave-guard';
import { nextRank } from '../../components/typing-ledger';
import { ReadFailed } from '../../components/query-state';
import { CHANGED_ELSEWHERE_TITLE, CONFLICT_INTRO, KEEP_MINE, TAKE_THEIRS, conflictLine, type ItemKey } from './item-merge';
import { itemControlId, useFieldGestures, useItemAutosave } from './use-item-autosave';
import { ItemSaveBar } from './ItemSaveBar';
import { saveState } from './item-save-text';
import { useToast } from '../../components/toast';
import { ItemHistoryList } from './item-history-list';
import { PastTextButtons, type OpenSheet } from './PastTextButtons';
import { describeItemEvent, PROPOSAL_SOURCE_LABELS } from './history-text';
import { CopyItemView } from './copy';
import './item-read-only.css';
import { FormSections } from './FormSections';
import { EstimateDialog } from './estimate/EstimateDialog';
import { EstimateLoad, loadUnitOf } from './estimate/EstimateLoad';
import type { WorkTemplate } from '../../../core/contracts/api/worktemplates';
import { StateBadge } from './StateBadge';
import { ATTENDANCE_LABELS } from '../../components/attendance';
import { FIELDS_HELP_TITLE, FieldsHelpModal, fieldsHelpApplies } from './fields-help';
import { ChecklistPanel } from './ChecklistPanel';
import { checklistTemplateOf } from '../../../core/domain/checklist-templates';
import { CardAutomations } from './CardAutomations';
import { StatusRepeatSection } from './status-repeat/StatusRepeatSection';
import { publishStatusReached } from './status-repeat/status-events';
import { CardComments } from './CardComments';
import { CardFiles } from './CardFiles';
import { ItemDoneSection } from './views/KanbanDoneBox';
import { ItemArchiveSection, focusBoardFallback } from './views/KanbanArchivePanel';
import { CardReuse } from './CardReuse';
import { childrenWarning, WbsSection } from './wbs/WbsSection';
import { removalWarning } from './removal-conflicts';
import { ItemSchedulingSection } from './ItemSchedulingSection';
import { ItemRollups } from './ItemRollups';
import { ItemLinksSection } from './tasks/ItemLinksSection';
import { ItemTimeSection } from './time/ItemTimeSection';
import { BookingNotice } from './BookingNotice';
import { RepeatNotice } from './status-repeat/RepeatNotice';
import { TimerNotice } from './time/StopTimer';
import { Sign } from '../../components/icons';
import { ItemProgressSection } from './ItemProgressSection';
import { DescriptionField } from './DescriptionField';
import { DeletedItemBanner, useRestoreItem } from '../../components/restore-item';
import { hasItemRight } from '../../../core/domain/project-writable';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { itemFieldMarks } from '../registry';
import type { ItemFieldMarks } from '../types';
import { heldMessages, issuePlace, messagesByPlace, missingLeadText } from './item-issues';
import { MoreHelp } from '../../components/MoreHelp';
import { DropZone } from '../../components/drop/DropZone';
import type { DropTarget } from '../../components/drop/DropDialog';
import { publishCardCreated } from './views/rules-events';
import { NavigationContext } from '../../shell/navigation';
import { useLook } from '../../shell/looks';
import type { SheetSteps } from './sheet-order';
import { SheetTools, shownPlace, useOpenMark } from './SheetTools';
import { Avatar } from '../../components/Avatar';
import { overdueIds } from '../../components/overdue';
import { ItemBlockedBox, ItemLabels, ItemLabelsDialog, ItemStateAdvice, ItemTitleField, LateDays, useItemLabels } from './ItemSheetParts';
import { isEmpty } from '../../../core/domain/empty';
import { isWideField, startValue } from '../../../core/domain/fields';
import { filledLater } from '../../../core/domain/filled-later';
import './item-editor-lead.css';
import './item-sheet.css';
import { createTitle } from '../../components/create-words';
import { assigneeOf } from '../../../core/reminders/compute';
import { stepDues } from '../../../core/domain/work-due';

/* ------------------------------------------------------------------ Éléments reliés (tranche suites-libelles) */

/**
 * Section « Éléments reliés » de la fiche (mandat D-288, tranche suites-libelles, suite de ch-rd) : les éléments reliés par le lien
 * simple (`CHAIN_LINK_KIND`, `relates`) ou le lien livrable → document (`DELIVERABLE_LINK_KIND`, D-366), dans les deux sens, chacun avec un lien vers sa fiche ; puis, pour une réserve suivie (la fiche
 * elle-même ou un élément relié), la décision « Validé avec réserves » dont elle vient (règle unique `followedFrom`). Seuls les éléments
 * déjà lus par la fiche sont montrés (un élément relié absent de la vue n'est jamais nommé). Rien n'est écrit.
 */
export const RELATED_TITLE = 'Éléments reliés';
/**
 * Ce que le champ « Étape » change pour les jalons (audit du 16/12/2026, FUN-N14, D-366) : le jalon de l'étape compte l'élément, et un
 * élément resté ouvert après le jalon de son étape est compté par le jalon de l'étape en cours (`isCarriedOver`).
 */
export const PHASE_FIELD_HINT = 'Le jalon de cette étape compte l’élément ; s’il reste ouvert une fois l’étape passée, le jalon de l’étape suivante le compte aussi.';
export const RELATED_UNREAD = 'Les éléments reliés n’ont pas pu être lus. Rouvrez la fiche pour réessayer.';
export const RELATED_DECISION_HINT = 'rubrique « Étapes et jalons », historique des décisions';
/** Décision de clôture : son historique est dans la fiche du projet. */
export const RELATED_CLOSURE_HINT = 'rubrique « Fiche projet », clôture du projet';

export interface RelatedEntry {
  item: Item;
  typeLabel: string;
  stateLabel: string | null;
}
export interface RelatedDecision {
  id: string;
  text: string;
  /** Décision de clôture (`phaseKey` nul) : l'aide nomme la fiche du projet. */
  closure: boolean;
}

const two = (n: number) => String(n).padStart(2, '0');
const dateFr = (iso: string) => {
  const d = new Date(iso);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** Connexion d'un autre poste (projet reçu par fichier) : elle n'existe pas ici, ce n'est pas une lecture en échec. */
const absentHere = (e: unknown): null => {
  if (toApiError(e).code === 'NOT_FOUND') return null;
  throw e;
};

/**
 * Provenance lisible d'un élément repris d'un outil (S35-a, mandat D-288 x-c-connecteurs) : « Repris de <outil> le <date> »,
 * la référence externe quand elle existe, le détail de la source et, pour une connexion, l'issue de sa dernière
 * synchronisation si elle a pu être lue.
 */
function TakenFrom({ item, projectId }: { item: Item; projectId: string }) {
  const origin = item.origin;
  const connectionId = origin.kind === 'connector' ? origin.connectionId : null;
  // Historique de la connexion seulement (aucune lecture du coffre, contrairement au résumé de la connexion).
  const syncs = useQuery(() => (connectionId ? call('connectors.syncs', { connectionId }).catch(absentHere) : Promise.resolve(null)), [connectionId, projectId], (n) => n.some((x) => x.entityKind === 'connector_sync'));
  // Outil connecté remplacé (x-c-titre, D-310 Q9) : source active qui suit l'élément aujourd'hui, si ce n'est pas celle d'origine.
  const following = useQuery(
    () => (origin.kind === 'import' || origin.kind === 'connector' ? call('connectors.list', { projectId, followingItemId: item.id }) : Promise.resolve(null)),
    [item.id, origin.kind, projectId],
    (n) => n.some((x) => x.entityKind === 'connector' || x.entityKind === 'connector_sync'),
  );
  const now = following.data?.find((c) => c.id !== connectionId && c.following) ?? null;
  if (origin.kind !== 'import' && origin.kind !== 'connector') return null;
  const tool = origin.tool ?? null;
  const last = syncs.data?.[0] ?? null;
  return (
    <>
      <br />
      <span data-testid="provenance-reprise">
        {tool ? `Repris de ${tool}` : origin.kind === 'import' ? 'Repris d’un fichier importé' : 'Repris d’une connexion'} le {formatDateTime(item.createdAt)}
        {origin.externalKey ? ` — référence externe : ${origin.externalKey}` : ''}
        {now?.following ? <span data-testid="provenance-suivi"> · suivi aujourd’hui par {now.following.tool}, numéro {now.following.key}</span> : null}
      </span>
      <br />
      {/* Détail de la source, mots inchangés (essais e2e imports et connecteurs). */}
      <span className="muted">{origin.kind === 'import' ? `Importée depuis ${origin.sourceLabel}` : `Issue d’une synchronisation de connecteur : ${origin.sourceLabel}`}</span>
      {last && (
        <>
          <br />
          <span className="muted" data-testid="provenance-derniere-synchro">
            Dernière synchronisation de la connexion le {formatDateTime(last.at)} : {last.outcome === 'applied' ? 'réussie' : `en échec${last.cause ? ` (${failureCauseText(last.cause)})` : ''}`}
          </span>
        </>
      )}
    </>
  );
}

/** Liens montrés sur la fiche : simple, livrable et document, décision remplacée (D-572), réserve d'un livrable (D-574). */
const RELATED_KINDS: ReadonlySet<string> = new Set([CHAIN_LINK_KIND, DELIVERABLE_LINK_KIND, SUPERSEDES_LINK_KIND, RESERVE_LINK_KIND]);

/** Éléments reliés et décisions d'origine des réserves concernées, par référence ; fonction pure. */
export function relatedOf(item: Item, links: readonly Link[], items: readonly Item[], def: MethodDefinition, decisions: readonly MilestoneDecision[]): { entries: RelatedEntry[]; decisions: RelatedDecision[] } {
  const ids = new Set<string>();
  for (const l of links) {
    if (!RELATED_KINDS.has(l.kind)) continue;
    if (l.fromId === item.id) ids.add(l.toId);
    else if (l.toId === item.id) ids.add(l.fromId);
  }
  ids.delete(item.id);
  const entries = items
    .filter((i) => ids.has(i.id) && !i.deletedAt)
    .sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }))
    .map((i) => ({ item: i, typeLabel: findType(def, i.typeKey)?.label ?? i.typeKey, stateLabel: i.state ? (findState(findWorkflow(def, i.typeKey), i.state)?.label ?? null) : null }));
  const reserveKey = resolveQualityConfig(def).config?.reserves?.typeKey;
  const reserves = new Set([item, ...entries.map((e) => e.item)].filter((i) => reserveKey && i.typeKey === reserveKey).map((i) => i.id));
  const found = reserves.size === 0
    ? []
    : decisions
        .filter((d) => d.kind === FOLLOWED_KIND && followedFrom(def, d, items).some((f) => reserves.has(f.item.id)))
        .map((d) => ({ id: d.id, text: `« ${RESERVES_DECISION_LABEL} » du ${dateFr(d.decidedAt)} (${d.decidedBy}), ${decisionPlace(def, d)}`, closure: d.phaseKey === null }));
  return { entries, decisions: found };
}

/** Rendu de la section ; rien quand il n'y a ni élément relié ni décision, la phrase de panne quand la lecture a échoué. */
export function RelatedItemsView(p: { entries: RelatedEntry[]; decisions: RelatedDecision[]; failed: boolean; onOpen?: ((id: string) => void) | undefined; onShowDecisions?: ((closure: boolean) => void) | undefined; onRemove?: ((item: Item) => void) | undefined }) {
  if (!p.failed && p.entries.length === 0 && p.decisions.length === 0) return null;
  return (
    <section data-testid="related-items" aria-label={RELATED_TITLE}>
      <h3>{RELATED_TITLE}</h3>
      {p.failed ? (
        <p className="small muted" role="status">{RELATED_UNREAD}</p>
      ) : (
        <ul className="small">
          {p.entries.map((e) => (
            <li key={e.item.id}>
              {e.typeLabel} :{' '}
              {p.onOpen ? (
                <button type="button" className="link-button" onClick={() => p.onOpen!(e.item.id)}>
                  {e.item.ref} « {e.item.title} »
                </button>
              ) : (
                `${e.item.ref} « ${e.item.title} »`
              )}
              {e.stateLabel ? ` (${e.stateLabel})` : ''}
              {p.onRemove && (
                <button type="button" className="task-line-remove" aria-label={`Retirer le lien avec ${e.item.ref}`} onClick={() => p.onRemove!(e.item)}>
                  <Sign kind="no" />
                </button>
              )}
            </li>
          ))}
          {p.decisions.map((d) => (
            <li key={d.id}>
              Décision :{' '}
              {p.onShowDecisions ? (
                <button type="button" className="link-button" onClick={() => p.onShowDecisions!(d.closure)}>
                  {d.text}
                </button>
              ) : (
                <>
                  {d.text} ({d.closure ? RELATED_CLOSURE_HINT : RELATED_DECISION_HINT})
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Section branchée : liens lus sans trace (droit acquis d'abord), décisions lues seulement si une réserve suivie est en jeu. */
export function RelatedItemsSection({ item, def, projectId, items, onOpenItem, onShowDecisions, onUnlink }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; onOpenItem?: ((id: string) => void) | undefined; onShowDecisions?: ((closure: boolean) => void) | undefined; onUnlink?: ((links: Link[], other: Item) => void) | undefined }) {
  // Lien simple et lien livrable → document (D-366) : tous les liens de l'élément, triés par `relatedOf`.
  const links = useQuery(() => call('links.list', { projectId, itemId: item.id }), [projectId, item.id]);
  const reserveKey = resolveQualityConfig(def).config?.reserves?.typeKey;
  const involved = !!reserveKey && (item.typeKey === reserveKey || (links.data ?? []).some((l) => l.kind === CHAIN_LINK_KIND && items.some((i) => i.typeKey === reserveKey && (i.id === l.fromId || i.id === l.toId) && i.id !== item.id)));
  const overview = useQuery(() => (involved && def.phases.length > 0 ? call('phases.overview', { projectId }) : Promise.resolve(null)), [projectId, involved]);
  // Relance 1 (R3) : `phases.overview` ne rend pas les décisions de clôture ; elles se lisent dans `projects.closureOverview` (même droit lu
  // sans trace d'abord), avec ou sans étapes.
  const closure = useQuery(() => (involved ? call('projects.closureOverview', { id: projectId }) : Promise.resolve(null)), [projectId, involved]);
  const decisions = [...(overview.data?.decisions ?? []), ...(closure.data?.decisions ?? [])].filter((d, i, all) => all.findIndex((x) => x.id === d.id) === i);
  const related = relatedOf(item, links.data ?? [], items, def, decisions);
  return <RelatedItemsView entries={related.entries} decisions={related.decisions} failed={!!links.error} onOpen={onOpenItem} onShowDecisions={onShowDecisions} onRemove={onUnlink ? (other) => onUnlink((links.data ?? []).filter((l) => (l.kind === CHAIN_LINK_KIND || l.kind === DELIVERABLE_LINK_KIND) && (l.fromId === other.id || l.toId === other.id)), other) : undefined} />;
}

/** Où la personne écrit dans la fiche : le titre, puis le formulaire. */
const ITEM_FIELDS = '#item-title, #item-form';

const nothing = () => {};

/** Événements lus pour la section « Historique » ; les séries de modifications y sont regroupées. */
const ITEM_HISTORY_PAGE = 200;

export type EditorTarget = { mode: 'create'; typeKey: string; preset?: { title?: string; phase?: string; fields?: Record<string, unknown> } } | { mode: 'edit'; itemId: string };

export function ItemEditor({
  target,
  method,
  items,
  projectId,
  onClose,
  onSaved,
  onOpenItem,
  onShowDecisions,
  onAddField,
  readOnly = null,
  deleteNote = null,
  teamRights,
  steps,
  placeable = false,
  vat = null,
}: {
  target: EditorTarget;
  method: MethodVersionRecord;
  items: Item[];
  projectId: string;
  onClose: () => void;
  onSaved?: (item: Item) => void;
  /** Ouvre la fiche d'un autre objet du projet (ex. la réunion d'origine), à la place de celle-ci : la page la quitte d'abord (`afterLeaveSheet`). */
  onOpenItem?: (id: string) => void;
  /** Ouvre l'historique des décisions (« Étapes et jalons », ou « Fiche projet » pour une clôture) ; absent : décision nommée, sans lien. */
  onShowDecisions?: (closure: boolean) => void;
  /** Ajoute un champ à cette fiche (D-915) ; absent : le geste n'est pas offert. La page quitte d'abord la fiche. */
  onAddField?: ((typeKey: string, itemId: string) => void) | undefined;
  /**
   * Audit du 2026-12-16, FUN-N28 : phrase dite en tête quand le projet est en lecture (clôturé, archivé, copie rendue) ; la fiche s'ouvre
   * alors en consultation : champs et gestes d'écriture inactifs, ni enregistrement, ni « Supprimer », ni changement de statut.
   * La partie locale reste l'autorité (elle refuse toute écriture) ; l'écran ne fait plus croire le contraire.
   */
  readOnly?: string | null;
  /** Pourquoi la suppression est grisée dans un projet partagé (D-535). */
  deleteNote?: string | null;
  /** Droits de la personne dans un projet partagé (D-535). */
  teamRights?: ProjectTeamRights | undefined;
  /** Fiches voisines sur l'écran d'où celle-ci s'ouvre (D-1385). */
  steps?: SheetSteps | null;
  /** La personne peut poser la fiche à côté de la page : jamais par-dessus une autre fenêtre. */
  placeable?: boolean;
  /** TVA du projet, quand il la gère : chaque montant dit s'il s'écrit en HT ou en TTC (D-1459). */
  vat?: Vat | null;
}) {
  const aside = useLook('item') === 'side' && placeable && target.mode === 'edit';
  const toast = useToast();
  // Navigation facultative (fiche rendue seule dans les essais) : sans elle, pas de lien « Voir les éléments supprimés ».
  const nav = useContext(NavigationContext);
  // D-478 (ERG-07) : la fiche d'un élément existant s'enregistre seule, champ par champ ; la création garde son bouton « Créer ».
  const { engine, snapshot: auto } = useItemAutosave(projectId, target.mode === 'edit' ? target.itemId : null, method.definition, items, onSaved);
  const { frame, whenOf } = useFieldGestures(engine, auto.unsaved);
  const existing = useQuery(
    () =>
      target.mode === 'edit'
        ? call('items.get', { id: target.itemId }).then((read) => {
            engine?.receive(read);
            return read;
          })
        : Promise.resolve(null),
    [target.mode === 'edit' ? target.itemId : null],
    (n) => target.mode === 'edit' && n.some((x) => x.entityId === target.itemId),
  );
  const item = auto.item;
  useOpenMark(item?.ref, target.mode === 'edit' ? target.itemId : null, aside);
  const tools = target.mode === 'edit' ? <SheetTools steps={steps} placeable={placeable} /> : null;
  const step = steps ? (delta: 1 | -1) => (delta === 1 ? steps.next : steps.previous)?.() : undefined;
  const typeKey = target.mode === 'create' ? target.typeKey : item?.typeKey;
  const type = useMemo(() => {
    const own = typeKey ? findType(method.definition, typeKey) : undefined;
    return own && item ? typeForItem(method.definition, own, item.fields) : own;
  }, [method.definition, typeKey, item]);
  /** Une réunion et un document portent leurs fichiers ailleurs. */
  const hasFiles = !!type && !type.traits.includes('meeting') && !type.traits.includes('document');
  const workflow = typeKey ? findWorkflow(method.definition, typeKey) : undefined;

  // Saisie d'une création, gardée ici jusqu'à « Créer ».
  const [draft, setDraft] = useState<ReadonlyMap<ItemKey, FieldValue>>(new Map());
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingTransition, setPendingTransition] = useState<{ option: TransitionOption; derogation: boolean } | null>(null);

  /** Champ de charge qu'une estimation va remplir (D-1346). */
  const [estimating, setEstimating] = useState<{ field: FieldDef; unit: string; abaci: readonly WorkTemplate[] } | null>(null);
  /** Détail d'une estimation faite à la création (D-1347) : écrit en commentaire une fois l'élément créé, si la charge est restée la même. */
  const estimated = useRef<{ field: string; load: number; detail: string } | null>(null);
  /** Charge estimée d'une fiche existante : son détail n'est écrit que si elle est vraiment enregistrée (borne, règle ou conflit la retiennent). */
  const putLoad = async (key: ItemKey, load: number, detail: string | null) => {
    if (!item || !engine) return;
    setError(null);
    const saved = await engine.put(key, load);
    if (!detail) return;
    if (saved) await keepDetail(item.id, detail);
    else toast.info('La charge estimée n’est pas encore enregistrée : son détail n’a pas été gardé en commentaire.');
  };
  const keepDetail = (itemId: string, detail: string) =>
    call('comment.add', { itemId, text: detail }).catch((e: unknown) => toast.error('La charge est reprise, mais son détail n’a pas été gardé en commentaire', [toApiError(e).message]));

  const initialValues = useMemo<Record<string, FieldValue>>(() => {
    if (item) return item.fields;
    const preset = target.mode === 'create' ? target.preset?.fields ?? {} : {};
    const defaults: Record<string, FieldValue> = {};
    for (const f of type?.fields ?? []) if (f.defaultValue !== undefined) defaults[f.key] = startValue(f) as FieldValue;
    return { ...defaults, ...(preset as Record<string, FieldValue>) };
  }, [item, type, target]);
  // Saisie gardée telle quelle : jamais remplacée sous les doigts de la personne.
  const typed = engine ? auto.values : draft;
  const fieldEdits = useMemo(() => Object.fromEntries([...typed].filter(([k]) => k.startsWith('fields.')).map(([k, v]) => [k.slice('fields.'.length), v])), [typed]);
  const phaseTouched = typed.has('phase');
  const phaseEdit = phaseTouched ? (typed.get('phase') as string | null) : target.mode === 'create' ? target.preset?.phase : undefined;
  /** Frappes de la personne : un refus qui revient après une nouvelle frappe ne déplace pas le curseur. */
  const strokes = useRef(0);
  const change = (key: ItemKey, value: FieldValue, def: FieldDef | null = null) => {
    // Liste dont d'autres dépendent (D-595) : leurs choix sans rapport partent dans le même geste, et reviennent avec lui.
    const next = type && def?.options ? clearDependents(type.fields, currentValues, { ...currentValues, [def.key]: value }, new Set([def.key])) : currentValues;
    const cleared = (type?.fields ?? []).filter((f) => f.optionsFrom && f.key !== def?.key && next[f.key] !== currentValues[f.key]).map((f): [ItemKey, FieldValue] => [`fields.${f.key}`, next[f.key] ?? null]);
    if (engine) {
      // Refus d'un geste précédent (statut, suppression) : lu, la personne a repris sa saisie.
      if (error) setError(null);
      engine.edit(key, value, whenOf(key, def), cleared);
    } else setDraft((d) => new Map([...d, [key, value], ...cleared]));
  };
  const presetTitle = target.mode === 'create' ? (target.preset?.title ?? '') : '';
  const currentTitle = typed.has('title') ? String(typed.get('title') ?? '') : (item?.title ?? presetTitle);
  // Aperçu immédiat des champs calculés et des contrôles (le backend reste l'autorité).
  const currentValues = useMemo(() => {
    const merged = { ...initialValues, ...fieldEdits };
    return type ? applyFormulas(type.fields, merged, currentTitle) : merged;
  }, [type, fieldEdits, initialValues, currentTitle]);
  const itemState = item?.state ?? workflow?.initial ?? null;
  // Champs montrés et obligatoires dans la situation du moment (D-595).
  const shown = useShownFields(type?.fields ?? [], currentValues, { title: currentTitle, state: itemState }, item?.id ?? `new:${typeKey}`);
  const ruleCheck = type ? evaluateRules(type, { title: currentTitle, state: itemState, fields: currentValues }) : { errors: [], warnings: [] };
  const futureDecision = type ? futureDecisionText(method.definition, { typeKey: type.key, state: itemState, fields: currentValues }, toIsoDate(new Date())) : null;
  const dayDoubts = type ? sheetDoubts(method.definition, type.key, currentValues, toIsoDate(new Date())) : [];
  // Fiche existante : une erreur se lit une fois le champ quitté, pas pendant la frappe (`auto.held`) ; s'y ajoute ce que l'élément
  // enregistré ne respecte déjà pas.
  const ruleErrors = item && type ? evaluateRules(type, { title: item.title, state: item.state, fields: item.fields }).errors : ruleCheck.errors;

  const transitions = useQuery(
    () => (item && !item.deletedAt && workflow ? call('items.availableTransitions', { id: item.id }) : Promise.resolve([] as TransitionOption[])),
    [item?.id, item?.rev],
  );
  const deletedProject =
    useQuery(
      () => (item?.deletedAt ? call('projects.get', { id: projectId }).then((d) => d?.project ?? null) : Promise.resolve(null)),
      [projectId, item?.id, item?.deletedAt],
    ).data ?? null;
  const restoring = useRestoreItem(() => void window.setTimeout(() => sheet.current?.querySelector<HTMLElement>('.modal-header h2')?.focus(), 150));
  // Le focus va au titre de la fiche (D-1314) une fois le bandeau et le bouton disparus (jamais sur un bouton qui n'existe plus).
  const restoreHere = async () => {
    if (!item) return;
    // Projet relu s'il ne l'est pas encore (clic avant la fin de la lecture, poste lent : le message disait « ce projet »,
    // recette du PC du 18/12) : le message nomme toujours le projet où l'élément revient.
    const project = deletedProject ?? (await call('projects.get', { id: projectId }).then((d) => d?.project ?? null, () => null));
    await restoring.restore(item, project);
  };
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  // Historique de l'élément : lu seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const history = useQuery(() => (item ? call('history.list', { entityId: item.id, limit: ITEM_HISTORY_PAGE }) : Promise.resolve([] as HistoryEvent[])), [item?.id, item?.rev]);

  // Garde de sortie (UI-02). Création : diff effectif avec les valeurs initiales ; revenir aux valeurs initiales n'est plus une
  // modification, et un champ calculé seul n'en est jamais une. Fiche existante : saisie pas encore enregistrée.
  const newDirty = useMemo(
    () => !engine && (currentTitle !== presetTitle || (phaseTouched && phaseEdit !== null) || fieldsDiffer(type?.fields ?? [], initialValues, currentValues)),
    [engine, currentTitle, presetTitle, phaseTouched, phaseEdit, type, initialValues, currentValues],
  );
  const dirty = engine ? auto.dirty : newDirty;
  const inFlight = useRef(false);
  /** Statut affiché : reçoit le focus du clavier après un changement de statut (le bouton utilisé disparaît ; ACC-N04, D-380). */
  const stateNow = useRef<HTMLParagraphElement>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  /** Cadre de la fiche. Un commentaire, une case, un réglage : ces saisies attendent leur propre bouton, la fiche ne les enregistre pas. */
  const sheet = useRef<HTMLDivElement>(null);
  const otherTyping = () => !!engine && !!sheet.current && typingWatch.get()?.typedIn(sheet.current) === true;
  /** La personne vient d'accepter de perdre ces autres saisies : la même fermeture ne le redemande pas. */
  const othersGivenUp = useRef(false);
  /** Fait `go`, qui quitte la fiche, si aucune autre saisie n'est perdue ou si la personne l'accepte ; `stay` si elle préfère continuer. */
  const leaveOthers = (go: () => void, stay: () => void = nothing) => {
    if (othersGivenUp.current || !otherTyping()) return go();
    let gone = false;
    const accepted = () => {
      gone = true;
      go();
    };
    void typingWatch.get()!.leave(otherTyping, accepted).finally(() => gone || stay());
  };
  /** Ce qui empêche de fermer, puis les autres saisies que la fermeture perdrait aussi. */
  const exitMessage = () =>
    [
      type ? saveState(auto, type).text.replace(/([^.!?…])$/, '$1.') : '',
      !othersGivenUp.current && (otherTyping() || sectionDrafts().length > 0) ? 'Un autre texte commencé dans cette fiche n’est pas enregistré non plus.' : '',
      readOnly || item?.deletedAt ? 'Votre saisie ne peut plus être enregistrée ici : copiez-la avant de fermer si vous voulez la garder.' : 'Que souhaitez-vous faire ?',
    ]
      .filter(Boolean)
      .join(' ');
  // « Comprendre les champs » (UI-05) : dialogue ouvert par-dessus la fiche — la saisie n'est ni perdue ni modifiée.
  const [fieldsHelpOpen, setFieldsHelpOpen] = useState(false);
  /** « Enregistrer et fermer » : création valide, ou enregistrement en échec à réessayer. */
  const canSave = engine ? auto.failure !== null && !readOnly && !item?.deletedAt : type !== undefined && currentTitle.trim() !== '';
  /** Enregistre puis ferme ; l'appelant garde la fiche ouverte en cas d'échec. */
  const saveAndClose = async () => (engine ? engine.flush() : (await create()) !== null);
  // Fiche existante : seule une saisie que quelque chose empêche d'enregistrer est « à perdre » ; le reste part tout seul. Au verrouillage
  // de l'espace (D-481) : le champ quitté s'enregistre, et ce qui ne peut pas l'être va dans la copie proposée à la réouverture.
  useDirtyGuard(engine ? () => engine.blocked() : dirty, canSave ? saveAndClose : undefined, 'copy', undefined, true);
  // Saisies qu'une section garde jusqu'à son propre bouton (« Dates imposées », commentaire ; planning-11). Ouvertes après la fiche, dans
  // son cadre : celles de l'écran du dessous, ou de la page à côté, n'en font pas partie.
  const openedAt = useRef(0);
  openedAt.current ||= nextRank();
  const sectionDrafts = () => dirtyGuards().filter((g) => g.inSheet && (g.since ?? 0) > openedAt.current);
  /** « Enregistrer et fermer » : la fiche, puis chaque section ; la première qui refuse garde la fiche ouverte et dit pourquoi. Une saisie
   * qui ne s'enregistre que par son propre bouton (commentaire) est demandée ensuite (`leaveSheet`). */
  const saveAll = async () => {
    if (!(await saveAndClose())) return false;
    for (const g of sectionDrafts()) if (g.save && !(await g.save())) return false;
    return true;
  };
  /** Champ à corriger ou à trancher en premier. */
  const focusBlocked = () => {
    const s = engine?.snapshot();
    const key = s?.conflicts[0]?.key ?? (s ? [...s.held.keys()][0] : undefined);
    if (key) focusField(itemControlId(key));
  };
  /** Départ en cours : `go` quitte la fiche, `stay` dit qu'elle reste ouverte. Un seul à la fois. */
  const exit = useRef<{ go: () => void; stay: () => void } | null>(null);
  const endExit = (how: 'go' | 'stay') => {
    const asked = exit.current;
    exit.current = null;
    othersGivenUp.current = false;
    asked?.[how]();
  };
  const goNow = () => endExit('go');
  const stayHere = () => endExit('stay');
  /** Quitte la fiche. Une seule question : celle des textes commencés ou, à défaut, celle des sections remplies par des boutons. */
  const leaveSheet = (left = () => sectionDrafts().length > 0) => leaveOthers(() => (!othersGivenUp.current && !leaveAnswered() && left() ? setConfirmExit(true) : goNow()), stayHere);
  const newDirtyNow = useRef(newDirty);
  newDirtyNow.current = newDirty;
  /**
   * Fermeture, fiche suivante, autre élément ouvert à sa place, écran quitté : toujours le même chemin (D-1385). La saisie du moment est d'abord
   * enregistrée ; ce qui ne peut pas l'être (ou une création) ouvre le dialogue de sortie. `given` : la personne vient de renoncer au reste.
   */
  const requestLeave = (go: () => void, stay: () => void = nothing, given = false) => {
    if (exit.current) return stay();
    exit.current = { go, stay };
    othersGivenUp.current = given || leaveAnswered();
    // Au clavier, on est encore dans un champ : on le quitte comme à la souris (une date à moitié tapée n'est lue qu'à ce moment).
    leaveField(sheet.current ?? document);
    if (!engine) return newDirtyNow.current ? setConfirmExit(true) : goNow();
    const now = engine.snapshot();
    if (!now.dirty && !now.failure) return leaveSheet();
    void engine.flush().then((ok) => (ok ? leaveSheet() : setConfirmExit(true)));
  };
  const requestClose = () => requestLeave(onClose);
  const latestLeave = useRef(requestLeave);
  latestLeave.current = requestLeave;
  useEffect(() => {
    const release = registerSheet({ leave: (go, stay) => latestLeave.current(go, stay) });
    return () => {
      release();
      // Fiche retirée pendant la question (projet supprimé) : qui attendait la réponse n'attend plus.
      exit.current?.stay();
      exit.current = null;
    };
  }, []);

  // Archiver (T4a) : la carte du tableau Kanban du projet, s'il y en a un.
  const kanbanView = method.definition.views.find((v) => v.kind === 'kanban');
  // D-606 : l'étiquette fait entrer un élément dans un tableau ajouté, même si le premier tableau n'a pas ce type.
  const labelled = !!item && method.definition.views.some((v) => v.kind === 'kanban' && v.typeKeys.includes(item.typeKey));
  const itemLabels = useItemLabels(projectId, labelled);
  // NOV-11 (audit du 21/12) : une seule erreur, sous le champ à corriger ; le cadre du haut ne sert plus qu'à ce qui n'a pas de champ.
  const issues = !type ? new Map<string, string>() : engine ? heldMessages(type, auto.held, ruleErrors) : messagesByPlace(type, error?.issues ?? [], ruleErrors);
  const looseRules = type ? ruleErrors.filter((e) => issuePlace(type, e.path) === null) : [];
  const placedError = !!error && !!type && error.issues.length > 0 && error.reasons.length === 0 && error.issues.every((i) => issuePlace(type, i.path) !== null);
  const referenceOptions = (refType: string | undefined) => referenceChoices(items, refType, item?.id);

  // Élément d'une copie partielle (`copy`, L5-3b) : fiche en lecture seule, avant toute lecture de la méthode
  // (le type peut être inconnu sur ce poste) et avant tout contrôle d'écriture ou de transition.
  if (item?.copy === true) {
    return <CopyItemView item={item} method={method} projectId={projectId} onClose={onClose} />;
  }

  if (!type) {
    return (
      <Modal title="Élément" onClose={onClose} wide aside={aside} tools={tools} onStep={step}>
        {/* RCI-03 : première lecture de l'élément en échec : dit, avec « Réessayer ». */}
        {existing.error && !item ? (
          <ReadFailed what="cet élément" error={existing.error} onRetry={existing.reload} testId="item-non-lu" />
        ) : existing.loading ? (
          'Chargement…'
        ) : (
          <ErrorBanner error={{ message: 'Type inconnu dans la méthode du projet.' }} />
        )}
      </Modal>
    );
  }

  /** Crée l'élément ; rend l'élément créé, ou `null` (erreur affichée). La fiche reste ouverte. */
  const create = async (): Promise<Item | null> => {
    if (inFlight.current) return null; // double soumission empêchée (double clic, double validation)
    inFlight.current = true;
    setError(null);
    const typedBefore = strokes.current;
    try {
      const input = Object.fromEntries(Object.entries(currentValues).filter(([k]) => !type.fields.find((f) => f.key === k)?.formula));
      const saved = await call('items.create', { projectId, typeKey: type.key, title: currentTitle, fields: input, ...(phaseEdit !== undefined ? { phase: phaseEdit } : {}) });
      // NOV-19 (audit du 21/12) : la notification nomme l'élément par son titre, la référence après.
      // ERG-14 : ce qui manque est dit, avec le chemin pour le compléter.
      const missing = missingLeadText(type, saved.fields);
      const complete = nav ? () => nav.navigate({ kind: 'project', projectId, itemId: saved.id }) : onOpenItem ? () => onOpenItem(saved.id) : null;
      toast.success(`« ${saved.title} » créé${missing ? ` ${missing}` : ''} (${saved.ref})`, missing && complete ? { actions: [{ label: 'Compléter', run: complete }] } : undefined);
      revealCreated(saved.ref);
      const e = estimated.current;
      if (e && saved.fields[e.field] === e.load) await keepDetail(saved.id, e.detail);
      setDraft(new Map());
      onSaved?.(saved);
      return saved;
    } catch (err) {
      const apiErr = toApiError(err);
      setError(apiErr);
      // Saisie conservée après l'échec ; focus sur le premier champ invalide une fois la section dépliée, sauf si la personne a repris
      // sa frappe entre-temps : la suite tomberait dans le mauvais champ.
      requestAnimationFrame(() => {
        if (strokes.current === typedBefore) focusField(issueTargetId(issuePlace(type, apiErr.issues[0]?.path) ?? undefined, { title: 'item-title' }, 'item-f-'));
      });
      return null;
    } finally {
      inFlight.current = false;
    }
  };

  const countStroke = () => {
    strokes.current += 1;
  };

  /** Entrée dans un champ d'une ligne d'une fiche existante : la saisie s'enregistre, le curseur reste. Sans bouton d'envoi, le navigateur n'en fait rien. */
  const saveOnEnter = (e: KeyboardEvent) => {
    if (!engine || e.key !== 'Enter' || e.defaultPrevented || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    void engine.flush();
  };

  /** « Créer », ou Entrée dans un champ de la création. */
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (engine) return;
    if (!currentTitle.trim()) return;
    setBusy(true);
    try {
      if (await create()) onClose();
    } finally {
      setBusy(false);
    }
  };

  const doTransition = async (opt: TransitionOption, answer?: { comment: string; fields: FieldValues | undefined }, derogation = false) => {
    if (!engine) return;
    if ((opt.commentRequired || derogation || opt.ask?.length || opt.warning) && !answer) {
      setPendingTransition({ option: opt, derogation });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Après l'enregistrement en cours, avant le suivant : deux écritures de la même fiche ne se croisent jamais.
      const r = await engine.exclusive((latest) =>
        call('items.transition', {
          id: latest.id,
          rev: latest.rev,
          to: opt.to,
          ...(answer?.comment && !derogation ? { comment: answer.comment } : {}),
          ...(answer?.comment && derogation ? { derogation: { reason: answer.comment } } : {}),
          ...(answer?.fields ? { fields: answer.fields } : {}),
        }),
      );
      // ERG-19 : le message cite le titre, comme les autres.
      toast.success(`« ${r.title} » : ${findState(workflow, r.state)?.label ?? r.state} (${r.ref})`);
      publishStatusReached({ projectId, itemId: r.id, state: r.state });
      setPendingTransition(null);
      window.setTimeout(() => stateNow.current?.focus(), 0);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  /** Bouton de statut : attend l'enregistrement de la saisie, relit les conditions, puis change le statut. */
  const changeStatus = async (opt: TransitionOption, derogation = false) => {
    if (!item || !engine) return;
    setBusy(true);
    setError(null);
    let fresh: TransitionOption | undefined;
    try {
      if (!(await engine.flush())) {
        toast.error(`« ${opt.label} » attend l’enregistrement de la fiche`, [saveState(engine.snapshot(), type).text]);
        focusBlocked();
        return;
      }
      fresh = (await call('items.availableTransitions', { id: item.id })).find((o) => o.to === opt.to);
    } catch (err) {
      setError(toApiError(err));
      return;
    } finally {
      setBusy(false);
    }
    if (!fresh) {
      transitions.reload();
      return;
    }
    if (!fresh.allowed && !derogation) {
      toast.error(`« ${opt.label} » reste impossible`, fresh.reasons);
      return;
    }
    await doTransition(fresh, undefined, derogation);
  };

  /** « Annuler la dernière modification » : le curseur va au champ remis en place, sauf si la personne a repris sa saisie ailleurs. */
  const undo = async () => {
    const key = await engine?.undo();
    const at = document.activeElement;
    if (key && (!at || at === document.body || !at.closest(ITEM_FIELDS))) focusField(itemControlId(key));
  };

  /** « Éléments reliés » (D-560) : retire un lien simple ; « Annuler » le remet. */
  const unlink = async (links: Link[], other: Item) => {
    try {
      for (const l of links) await call('links.delete', { id: l.id });
      const back = () =>
        void Promise.all(links.map((l) => call('links.create', { projectId: l.projectId, fromId: l.fromId, toId: l.toId, kind: l.kind }))).catch((e: unknown) => toast.error('Rien n’a été annulé', [toApiError(e).message]));
      toast.success(`Le lien avec ${other.ref} est retiré.`, { actions: [{ label: 'Annuler', run: back }] });
    } catch (e) {
      toast.error('Le lien n’a pas été retiré', [toApiError(e).message]);
    }
  };

  const askRemove = async () => {
    if (!item || !engine) return;
    await engine.flush();
    // La saisie du titre vient peut-être de partir : la question nomme ce qui est enregistré, pas la version affichée au clic.
    const current = engine.snapshot().item ?? item;
    // Dépendances entrantes (UC-21) : d'autres éléments, éventuellement d'autres projets, attendent celui-ci.
    const warning = (await removalWarning(projectId, item.id)) + childrenWarning(items, item.id) + (otherTyping() || engine.blocked() ? '\n\nUn texte commencé dans cette fiche n’est pas enregistré : il sera perdu.' : '');
    setRemoving(`Supprimer ${current.ref} « ${current.title} » ? Vous pourrez le restaurer depuis la rubrique « Éléments supprimés » du projet.${warning}`);
  };
  const remove = async () => {
    setRemoving(null);
    if (!item || !engine) return;
    try {
      const deleted = await engine.exclusive((latest) => call('items.delete', { id: latest.id, rev: latest.rev }));
      // NOV-19, ERG-05 (audit du 21/12) : le titre, « Annuler » pendant au moins 10 secondes (restauration ordinaire, mêmes contrôles
      // que depuis la corbeille), et le chemin vers les éléments supprimés.
      toast.success(`« ${deleted.title} » est dans la corbeille (${deleted.ref})`, {
        about: [item.id],
        actions: [
          {
            label: 'Annuler',
            run: () => {
              void call('items.restore', { id: item.id, rev: deleted.rev })
                .then((r) => toast.success(`« ${r.title} » est restauré (${r.ref})`))
                .catch(async (e: unknown) => {
                  // Déjà restauré ailleurs (corbeille) entre-temps : c'est le résultat voulu, dit comme tel.
                  const now = await call('items.get', { id: item.id }).catch(() => null);
                  if (now && !now.deletedAt) toast.success(`« ${now.title} » est déjà restauré (${now.ref})`);
                  else toast.error('La restauration a échoué', [toApiError(e).message]);
                });
            },
          },
          ...(nav ? [{ label: 'Voir les éléments supprimés', run: () => nav.navigate({ kind: 'project', projectId, tab: 'tab:trash' }) }] : []),
        ],
      });
      engine.abandon();
      onClose();
    } catch (err) {
      setError(toApiError(err));
    }
  };

  // NOV-10 point 3, ERG-03 (audit du 21/12) : champs « responsable » et « échéance » de la méthode (rôles), montrés sous le titre ;
  // les autres sections gardent leur ordre. Rien n'est masqué ni retiré. D-1293 : le début juste avant l'échéance, une période se lit
  // dans l'ordre, quel que soit celui des champs de la méthode.
  const leadKeys = [...new Set([type.roles?.assignee, type.roles?.due && type.roles.start, type.roles?.due].filter((k): k is string => !!k))];
  const leadFields = leadKeys.map((k) => shown.find((f) => f.key === k)).filter((f): f is NonNullable<typeof f> => !!f);
  const leadSet = new Set(leadFields.map((f) => f.key));
  // Frise (D-514) : une information courte est une case sous le statut ; un texte long vient après. Les sections nommées de la méthode
  // restent telles quelles.
  const isLong = isWideField;
  // D-1108 : à la création, un champ que remplira un autre geste attend sous « Plus de champs ». Un champ déjà rempli ou en erreur reste en vue.
  const laterKeys = target.mode === 'create' ? filledLater(method.definition, type) : null;
  const isLater = (f: FieldDef) => laterKeys !== null && laterKeys.has(f.key) && !f.required && !leadSet.has(f.key) && isEmpty(initialValues[f.key]) && !issues.has(`fields.${f.key}`);
  const later = shown.filter(isLater);
  const sections = formSections({ ...type, fields: shown.filter((f) => !isLater(f)) }).map((section) => ({ ...section, fields: section.fields.filter((f) => !leadSet.has(f.key)) }));
  const tileFields = [...leadFields, ...sections.filter((section) => section.label === null).flatMap((section) => section.fields.filter((f) => !isLong(f)))];
  const restSections = sections
    .map((section) => (section.label === null ? { ...section, fields: section.fields.filter(isLong) } : section))
    .concat({ key: '_plus-tard', label: 'Plus de champs', description: 'Remplis plus tard, par un autre bouton de l’application. Vous pouvez aussi les écrire maintenant.', collapsed: true, fields: later })
    .filter((section) => section.fields.length > 0);
  const late = !!item && !item.deletedAt && overdueIds(method.definition, [item]).has(item.id);
  const lateKey = (item && stepDues(method.definition, item)?.[0]?.key) ?? type.roles?.due;
  const renderField = (f: FieldDef, _at?: number, all?: readonly FieldDef[]) => {
    const tile = all === tileFields;
    const loadUnit = !readOnly && !item?.deletedAt ? loadUnitOf(method.definition, type.key, f) : null;
    const person = tile && f.type === 'person' && f.key === type.roles?.assignee && typeof currentValues[f.key] === 'string' ? String(currentValues[f.key]) : '';
    const told = amountFieldText(method.definition, vat, { typeKey: type.key, fields: { ...item?.fields, ...currentValues } }, items, f);
    return (
    <div key={f.key} className={tile ? `item-tile${person ? ' has-avatar' : ''}` : isLong(f) ? 'span-2' : ''} {...frame(`fields.${f.key}`)}>
      <FormField label={told.label} htmlFor={`item-f-${f.key}`} required={f.required} hint={fieldHint(told)} error={issues.get(`fields.${f.key}`)}>
        {type.roles?.description === f.key && f.type === 'longtext' && !f.formula ? (
          <DescriptionField
            key={item?.id ?? 'new'}
            id={`item-f-${f.key}`}
            name={f.key}
            value={typeof currentValues[f.key] === 'string' ? (currentValues[f.key] as string) : ''}
            onChange={(v) => change(`fields.${f.key}`, v, f)}
            readOnly={!!item?.deletedAt}
          />
        ) : (
          <FieldInput
            key={auto.resets.get(`fields.${f.key}`) ?? 0}
            def={f}
            id={`item-f-${f.key}`}
            value={currentValues[f.key]}
            onChange={(v) => change(`fields.${f.key}`, v, f)}
            siblings={currentValues}
            referenceOptions={referenceOptions(f.refType)}
          />
        )}
      </FormField>
      {loadUnit !== null && <EstimateLoad onOpen={(abaci) => setEstimating({ field: f, unit: loadUnit, abaci })} />}
      {person && <Avatar name={person} />}
      {late && f.key === lateKey && (tile || lateKey !== type.roles?.due) && typeof item.fields[f.key] === 'string' && <LateDays due={String(item.fields[f.key])} who={assigneeOf(method.definition, item)} />}
      {/* Chantier IA-ANON (relance 1) : marque d'un module à côté du champ (« rempli par l'assistant »). */}
      {item && itemFieldMarks().map((m) => m.renderField && <div key={m.key}>{m.renderField({ projectId, item, type, def: method.definition, dirty, fieldKey: f.key })}</div>)}
    </div>
    );
  };

  /** Encarts des modules à un emplacement de la fiche. */
  const marks = (placement: 'status' | undefined) =>
    item &&
    itemFieldMarks()
      .filter((m) => m.placement === placement)
      .reduce<ItemFieldMarks[][]>((lines, m) => {
        const last = lines.at(-1);
        if (m.row && last?.[0]!.row) last.push(m);
        else lines.push([m]);
        return lines;
      }, [])
      .map((line) => (
        <div key={line[0]!.key} className={line[0]!.row && 'item-gestures'}>
          {line.map((m) => (
            <div key={m.key}>{m.render({ projectId, item, type, def: method.definition, dirty, ...(onOpenItem ? { sheet: { method, items, writable: !readOnly, teamRights, openItem: onOpenItem } } : {}) })}</div>
          ))}
        </div>
      ));

  // D-930 : fichiers et courriels déposés sur la fiche, joints ici ou repris en tâche reliée.
  const dropTarget: DropTarget | null =
    item && hasFiles && !readOnly && !item.deletedAt
      ? {
          projectId,
          def: method.definition,
          project: { teamRights },
          items,
          cue: `pour joindre à ${item.ref} ou créer une tâche reliée`,
          here: { kind: 'item', itemId: item.id, ref: item.ref },
          source: { id: item.id, typeKey: item.typeKey, ref: item.ref, link: CHAIN_LINK_KIND },
          onOpenItem,
          onTaskCreated: (id) => publishCardCreated(projectId, id),
        }
      : null;

  const heading = target.mode === 'create' ? createTitle(type.label) : item ? (
      // Le titre est écrit en grand juste dessous : ici, la référence seule se voit ; le nom lu de la fenêtre reste entier.
      <>
        {item.ref}
        <span className="sr-only"> — {item.title}</span>
      </>
    ) : (
      type.label
    );

  // Champs et gestes d'écriture inactifs : projet en lecture, ou élément supprimé (rien ne s'y enregistre).
  const writable = !readOnly && !item?.deletedAt;
  // Un texte repris de l'Historique (D-1362) passe par la fiche : elle l'enregistre comme une frappe.
  const sheetTexts: OpenSheet = { textOf: (key) => (typeof currentValues[key] === 'string' ? (currentValues[key] as string) : ''), isUnsaved: (key) => auto.unsaved.has(`fields.${key}`), take: (key, text) => change(`fields.${key}`, text, type.fields.find((f) => f.key === key) ?? null) };

  /** Sections à demander avant de sortir ; « Enregistrer et fermer » s'il y a quelque chose que ce bouton enregistre. */
  const waiting = confirmExit ? sectionDrafts() : [];
  /** La question de sortie parle des champs de la fiche, et non d'une section seule. */
  const aboutFields = !!engine && (engine.blocked() || waiting.length === 0);
  const canSaveAll = canSave || (!engine?.blocked() && waiting.some((g) => g.save));

  // Sortie (UI-02, D-478) : croix, Échap, fond, « Fermer » et « Annuler » passent par `requestClose`.
  return (
    <InSheet value={true}>
    {/* V-13 : fiche où l'on écrit ; aucune en création (la fiche peut s'ouvrir par-dessus une réunion ou un document). Sans effet sur la mise en page. */}
    <div style={{ display: 'contents' }} {...typingRecord('item', target.mode === 'edit' ? target.itemId : null)} ref={sheet}>
    <Modal
      title={heading}
      onClose={requestClose}
      // Les champs de l'élément répondent pour eux-mêmes ; un commentaire, une case ou un réglage en cours est demandé par la fenêtre.
      ownQuestion={engine ? () => engine.blocked() : true}
      wide
      aside={aside}
      tools={tools}
      onStep={step}
      returnTo={target.mode === 'edit' ? (from) => shownPlace(from, target.itemId, item?.ref) : undefined}
      startOnWindow={target.mode === 'edit'}
      footer={
        <>
          {item && !item.deletedAt && !readOnly && (
            <Button variant="danger" onClick={() => void askRemove()} className="footer-left" disabled={deleteNote !== null} title={deleteNote ?? undefined}>
              Supprimer
            </Button>
          )}
          {readOnly || item?.deletedAt ? (
            <Button onClick={requestClose}>Fermer</Button>
          ) : engine ? (
            <>
              {item && <ItemSaveBar snapshot={auto} type={type} onRetry={() => void engine.flush()} onUndo={() => void undo()} />}
              <Button onClick={requestClose}>
                Fermer
              </Button>
            </>
          ) : (
            <>
              <span className="muted small footer-left" role="status" data-testid="item-save-state">
                {busy ? 'Enregistrement en cours…' : dirty ? 'Modifications non enregistrées' : ''}
              </span>
              <Button onClick={requestClose}>Annuler</Button>
              {/* NOV-10 point 4 (audit du 21/12) : la raison d'un « Créer » grisé est écrite. */}
              {!busy && !currentTitle.trim() && (
                <span className="small muted" id="item-submit-why" data-testid="item-submit-why">
                  Remplissez « {type.titleLabel ?? 'Titre'} »
                </span>
              )}
              <Button variant="primary" type="submit" form="item-form" disabled={busy || !currentTitle.trim()} aria-describedby={!busy && !currentTitle.trim() ? 'item-submit-why' : undefined}>
                Créer
              </Button>
            </>
          )}
        </>
      }
    >
      {readOnly && (
        <div className="banner banner-info" role="status" data-testid="item-read-only">
          <strong>Consultation seule.</strong> {readOnly}
        </div>
      )}
      <ErrorBanner error={placedError ? null : error} />
      {/* RCI-03 : relecture de la fiche en échec ; la version montrée est celle lue avant. */}
      {item && existing.error && <ReadFailed what="la version à jour de cet élément" error={existing.error} onRetry={existing.reload} stale testId="item-non-relu" />}
      {auto.conflicts.length > 0 && writable && (
        <div className="banner banner-warning" data-testid="item-changed-elsewhere">
          <strong>{CHANGED_ELSEWHERE_TITLE}</strong> {CONFLICT_INTRO}
          <ul className="item-conflicts" data-testid="item-conflicts">
            {auto.conflicts.map((c) => (
              <li key={c.key}>
                <span>{conflictLine(c)}</span>{' '}
                {(['mine', 'theirs'] as const).map((keep) => (
                  <Button
                    key={keep}
                    size="sm"
                    aria-label={`${keep === 'mine' ? KEEP_MINE : TAKE_THEIRS} : ${c.label}`}
                    onClick={() => {
                      engine?.resolve(c.key, keep);
                      focusField(itemControlId(c.key));
                    }}
                  >
                    {keep === 'mine' ? KEEP_MINE : TAKE_THEIRS}
                  </Button>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {item && <DeletedItemBanner item={item} project={deletedProject} busy={restoring.busyId === item.id} barred={deletedProject?.status === 'active' && !hasItemRight(deletedProject, method.definition, item.typeKey, 'delete')} onRestore={() => void restoreHere()} />}
      {restoring.error && <ErrorBanner error={restoring.error} />}
      <DropZone className="editor" target={dropTarget}>
        <div className="editor-main">
          {item && <SheetJumps sheet={sheet} files={hasFiles} />}
          {/* D-373 : à la création, focus initial dans le titre (data-autofocus) ; une fiche existante s'ouvre sur son titre affiché (D-886, D-1314). Hors du formulaire, qu'il précède avec le statut : `form` l'y rattache. */}
          <div className={item ? 'item-title' : 'item-title is-new'} onInput={countStroke}>
            <div {...frame('title')}>
              <FormField label={type.titleLabel ?? 'Titre'} htmlFor="item-title" required error={issues.get('title')}>
                <ItemTitleField id="item-title" value={currentTitle} onChange={(v) => change('title', v)} disabled={!writable} onEnter={() => (engine ? void engine.flush() : (document.getElementById('item-form') as HTMLFormElement | null)?.requestSubmit())} />
              </FormField>
            </div>
          </div>
            {item && workflow && (
              <section className="item-status" aria-label="Statut">
                <div className="item-status-row">
                <p className="state-now" tabIndex={-1} ref={stateNow} data-testid="item-state-now">
                  <span className="sr-only">Statut actuel : </span>
                  <StateBadge workflow={workflow} state={item.state} />
                </p>
                {/* RCI-03 : boutons de statut non lus, dit (jamais une fiche sans bouton qui semble normale). */}
                {!item.deletedAt && !readOnly && transitions.error && (
                  <ReadFailed what="les changements de statut possibles" error={transitions.error} onRetry={transitions.reload} stale={!!transitions.data} testId="transitions-non-lues" />
                )}
                {!item.deletedAt && !readOnly && (
                  <div className="transitions">
                    {transitions.data?.map((t) => (
                      <div key={t.to} className="transition">
                        <Button
                          size="sm"
                          // Saisie pas encore enregistrée : elle peut remplir la condition ; le bouton l'enregistre puis vérifie.
                          disabled={busy || (!t.allowed && !dirty)}
                          onClick={() => void changeStatus(t)}
                          aria-describedby={t.allowed ? (t.reserved ? `reserved-${t.to}` : undefined) : `why-${t.to}`}
                        >
                          {statusButtonLabel(t.label, findState(workflow, t.to)?.label)}
                        </Button>
                        {!t.allowed && (
                          <ul id={`why-${t.to}`} className="reasons">
                            {t.reasons.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        )}
                        {t.allowed && t.reserved && (
                          <p id={`reserved-${t.to}`} className="transition-reserved">
                            {t.reserved} Le Journal le notera.
                          </p>
                        )}
                        {!t.allowed && t.derogable && (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void changeStatus(t, true)}>
                            {DEROGATE_BUTTON}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                </div>
                {pendingTransition && (
                  <ItemTransitionForm
                    key={`${pendingTransition.option.to}:${pendingTransition.derogation}`}
                    workflow={workflow}
                    type={type}
                    item={item}
                    option={pendingTransition.option}
                    derogation={pendingTransition.derogation}
                    busy={busy}
                    referenceOptions={referenceOptions}
                    onSubmit={(text, answers, derogation) => void doTransition(pendingTransition.option, { comment: text, fields: answers }, derogation)}
                    onCancel={() => setPendingTransition(null)}
                  />
                )}
                {findState(workflow, item.state) && <ItemStateAdvice item={item} state={findState(workflow, item.state)!} events={history.data} whole={(history.data?.length ?? ITEM_HISTORY_PAGE) < ITEM_HISTORY_PAGE} />}
                {findState(workflow, item.state)?.blocked && <ItemBlockedBox item={item} events={history.data} />}
              </section>
            )}
            {/* ERG-12 : encarts des modules juste après le statut (traitement d'un risque). */}
            {marks('status')}
            {item && type.traits.includes('meeting') && <HeldParticipants meetingId={item.id} projectId={projectId} />}
        <FileOwnerContext value={item ? { itemId: item.id } : null}>
        <form
          id="item-form"
          className="editor-form"
          noValidate={engine !== null}
          onSubmit={(e) => void submit(e)}
          onKeyDown={saveOnEnter}
          onInput={countStroke}
        >
          {/* Aide au bon endroit (UI-05) : risques et lignes budgétaires — probabilité, impact, prévu, engagé,
              réalisé. Le dialogue se superpose à la fiche ; la saisie en cours n'est ni perdue ni modifiée. */}
          {fieldsHelpApplies(type) && (
            <p className="fields-help-link">
              <button type="button" className="link-button" onClick={() => setFieldsHelpOpen(true)}>
                {FIELDS_HELP_TITLE}
              </button>
            </p>
          )}
          {/* D-386 (FUN-N28) : projet clôturé ou archivé, champs figés ; les gestes de lecture (aide, pièces, liens) restent actifs. */}
          <fieldset className="item-read-only-frame" disabled={!writable}>
          {(looseRules.length > 0 || ruleCheck.warnings.length > 0 || futureDecision || dayDoubts.length > 0) && (
            <div className="rule-panel" role="status" aria-live="polite">
              {looseRules.map((e) => (
                <div key={e.path} className="rule rule-error">
                  <strong>À corriger :</strong> {e.message}
                </div>
              ))}
              {ruleCheck.warnings.map((w) => (
                <div key={w.path} className="rule rule-warning">
                  <strong>À vérifier :</strong> {w.message}
                </div>
              ))}
              {futureDecision && (
                <div className="rule rule-warning" data-testid="future-decision">
                  <strong>À vérifier :</strong> {futureDecision}
                </div>
              )}
              {dayDoubts.map((text) => (
                <div key={text} className="rule rule-warning">
                  <strong>À vérifier :</strong> {text}
                </div>
              ))}
            </div>
          )}
          {/* NOV-10 point 3, ERG-03 (audit du 21/12) : responsable et échéance en tête (rôles de la méthode) ; puis les autres informations courtes. */}
          <div className="item-tiles" data-testid="item-lead-fields">
            {tileFields.map(renderField)}
            {method.definition.phases.length > 0 && (
              <div className="item-tile" {...frame('phase')}>
                <FormField label="Étape" htmlFor="item-phase" error={issues.get('phase')} hint={target.mode === 'create' ? 'Par défaut : l’étape en cours du projet.' : undefined}>
                <select
                  id="item-phase"
                  value={phaseEdit === undefined ? (item ? item.phase ?? '' : '') : phaseEdit ?? ''}
                  onChange={(e) => change('phase', e.target.value || null)}
                >
                  <option value="">{target.mode === 'create' ? '(étape en cours)' : '—'}</option>
                  {method.definition.phases.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
                </FormField>
              </div>
            )}
            {item && labelled && <ItemLabels item={item} state={itemLabels.state} onEdit={writable ? () => itemLabels.setOpen(true) : undefined} />}
          </div>
          {/* F1 (UX-R01) : la règle du jalon est dépliée à la demande. */}
          {method.definition.phases.length > 0 && (
            <MoreHelp label="Quel jalon compte l’élément ?" testId="item-phase-more">
              <p>{PHASE_FIELD_HINT}</p>
            </MoreHelp>
          )}
          <FormSections sections={restSections} hasError={(f) => issues.has(`fields.${f.key}`)} renderField={renderField} />
          {item && onAddField && !readOnly && (
            <p>
              <button type="button" className="link-button" onClick={() => onAddField(type.key, item.id)}>
                Ajouter un champ à cette fiche…
              </button>
            </p>
          )}
          </fieldset>
        </form>
        </FileOwnerContext>
        {item && (
          <div className="item-content">
            <ItemRollups item={item} type={type} projectId={projectId} />
            {(type.traits.includes('action') || checklistTemplateOf(method.definition, type.key)) && (
              <ChecklistPanel key={item.id} itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} readOnly={!!readOnly} template={checklistTemplateOf(method.definition, type.key)} convert={{ item, def: method.definition, items, onOpenItem }} />
            )}
            {/* Relecture du 21/12 : parent et sous-éléments restent visibles (une information, pas un geste rare). */}
            <WbsSection item={item} def={method.definition} projectId={projectId} items={items} onOpenItem={onOpenItem} />
            <ItemLinksSection key={`links:${item.id}`} item={item} def={method.definition} projectId={projectId} items={items} writable={writable} onOpenItem={onOpenItem} />
            <RelatedItemsSection key={`related:${item.id}`} item={item} def={method.definition} projectId={projectId} items={items} onOpenItem={onOpenItem} onShowDecisions={onShowDecisions} onUnlink={writable ? (links, other) => void unlink(links, other) : undefined} />
            {hasFiles && <CardFiles itemId={item.id} projectId={projectId} typeKey={item.typeKey} deleted={!!item.deletedAt} said={!!readOnly} />}
          </div>
        )}
        </div>
        {item && (
          <aside className="editor-side" aria-label="Commentaires et historique">
            <CardComments itemId={item.id} projectId={projectId} typeKey={item.typeKey} deleted={!!item.deletedAt} said={!!readOnly} />
            <ItemProgressSection key={`progress:${item.id}`} item={item} def={method.definition} items={items} readOnly={!!readOnly} />
            <ItemSchedulingSection key={`scheduling:${item.id}`} item={item} def={method.definition} items={items} readOnly={!!readOnly} />
            <ItemTimeSection key={`time:${item.id}`} item={item} def={method.definition} projectId={projectId} writable={writable} />
            {/* D-564 : la répétition se voit sans ouvrir « Plus d'options ». */}
            <StatusRepeatSection key={`status-repeat:${projectId}:${item.id}`} item={item} def={method.definition} projectId={projectId} readOnly={!!readOnly} />
            {/* Chantier IA-ANON : encarts des modules près de l'historique (champs remplis par l'assistant, « Annuler »). */}
            {marks(undefined)}
            <section data-sheet-part="history">
              <h3>Historique</h3>
              {history.error && <ReadFailed what="l’historique de l’élément" error={history.error} onRetry={history.reload} stale={!!history.data} testId="historique-non-lu" />}
              {/* ACC-N08 (lot G4) : liste qui défile, atteignable au clavier pour être lue en entier. */}
              <ItemHistoryList events={history.data ?? []} describe={(ev) => describeItemEvent(ev, type, method, type.key, itemsById)} actions={writable ? (ev) => <PastTextButtons ev={ev} type={type} sheet={sheetTexts} /> : undefined} />
            </section>
            <ItemDoneSection item={item} def={method.definition} projectId={projectId} />
            <ItemArchiveSection
              item={item}
              kanbanViewKey={kanbanView?.key ?? null}
              inKanban={kanbanView?.typeKeys.includes(item.typeKey) === true}
              projectId={projectId}
              copy={false}
              said={!!readOnly}
              // Archiver ferme la fiche : la question vient avant le geste.
              beforeArchive={leaveOthers}
              onArchived={() => {
                requestLeave(onClose, nothing, true);
                focusBoardFallback();
              }}
            />
            <section>
              <SectionFold filled={item.origin.kind !== 'manual'} heading={<h3>Provenance</h3>}>
              <p className="small">
                Créée par {item.createdBy} le {formatDateTime(item.createdAt)}
                {item.origin.kind === 'proposal' && (
                  <>
                    <br />
                    Issue d’une proposition ({PROPOSAL_SOURCE_LABELS[item.origin.sourceKind] ?? item.origin.sourceKind}
                    {(() => {
                      const origin = item.origin;
                      const source = origin.kind === 'proposal' && origin.sourceId ? items.find((i) => i.id === origin.sourceId) : undefined;
                      return source ? (
                        <>
                          {' '}
                          {onOpenItem ? (
                            <button type="button" className="link-button" onClick={() => onOpenItem(source.id)}>
                              {source.ref} « {source.title} »
                            </button>
                          ) : (
                            `${source.ref} « ${source.title} »`
                          )}
                        </>
                      ) : null;
                    })()}
                    ){' '}
                    {item.origin.policy
                      ? `appliquée par la politique « ${item.origin.policy} » (par ${item.origin.validatedBy})`
                      : `validée par ${item.origin.validatedBy}`}{' '}
                    le {formatDateTime(item.origin.validatedAt)}
                    {item.origin.modified && ' — modifiée avant validation'}
                  </>
                )}
                {(item.origin.kind === 'import' || item.origin.kind === 'connector') && <TakenFrom item={item} projectId={projectId} />}
              </p>
              <Badge title="Référence stable, identique dans toutes les vues">{item.ref}</Badge>
              </SectionFold>
            </section>
            {/* NOV-17, ERG-03 (audit du 21/12) : gestes rares sous un seul « Plus d'options », replié — copier, garder comme modèle,
                automatismes, répétition. En dernier dans la colonne. En consultation, il n'en reste que la répétition, si elle existe. */}
            {readOnly ? (
              <CardAutomations key={`${projectId}:${item.id}`} item={item} def={method.definition} projectId={projectId} assignments={itemLabels.state?.assignments ?? []} readOnly />
            ) : (
              <details className="item-more" data-testid="item-more">
                <summary>Plus d’options</summary>
                <CardReuse item={item} def={method.definition} projectId={projectId} items={items} dirty={dirty} onOpenItem={onOpenItem} />
                <CardAutomations key={`${projectId}:${item.id}`} item={item} def={method.definition} projectId={projectId} assignments={itemLabels.state?.assignments ?? []} />
              </details>
            )}
          </aside>
        )}
      </DropZone>
    </Modal>
    {item && writable && <ItemLabelsDialog item={item} projectId={projectId} teamRights={teamRights} labels={itemLabels} />}
    {estimating && writable && (
      <EstimateDialog
        abaci={estimating.abaci}
        unit={estimating.unit}
        value={typeof currentValues[estimating.field.key] === 'number' ? (currentValues[estimating.field.key] as number) : null}
        onClose={() => setEstimating(null)}
        onDone={({ load, detail }) => {
          const { field } = estimating;
          setEstimating(null);
          if (item) return void putLoad(`fields.${field.key}`, load, detail);
          change(`fields.${field.key}`, load, field);
          estimated.current = detail ? { field: field.key, load, detail } : null;
        }}
      />
    )}
    {fieldsHelpOpen && <FieldsHelpModal type={type} method={method.definition} onClose={() => setFieldsHelpOpen(false)} />}
    {removing !== null && item && (
      <ConfirmDialog request={{ title: 'Supprimer cet élément ?', message: removing, confirmLabel: 'Supprimer l’élément', cancelLabel: 'Garder l’élément' }} onConfirm={() => void remove()} onCancel={() => setRemoving(null)}>
        <TimerNotice scope={{ itemIds: [item.id] }} once="l’élément supprimé" />
        <RepeatNotice projectId={projectId} itemIds={[item.id]} />
        <BookingNotice projectId={projectId} itemIds={[item.id]} />
      </ConfirmDialog>
    )}
    {confirmExit && (
      <ConfirmClose
        // Seule une section attend : la phrase générale. L'état de la fiche ne parle que de ses champs (« Le reste est enregistré »).
        message={aboutFields ? exitMessage() : undefined}
        isLost={aboutFields && (!!readOnly || !!item?.deletedAt)}
        onContinue={() => {
          setConfirmExit(false);
          stayHere();
          // Une fois la fenêtre de sortie retirée : elle rend d'abord le curseur au bouton.
          if (engine) window.setTimeout(focusBlocked, 0);
        }}
        onDiscard={() => {
          setConfirmExit(false);
          engine?.abandon();
          goNow();
        }}
        onSave={
          canSaveAll
            ? () =>
                void saveAll().then((ok) => {
                  // Échec : la fenêtre de sortie se ferme, la fiche montre l'erreur.
                  setConfirmExit(false);
                  if (!ok) stayHere();
                  else if (!engine) goNow();
                  // Ce qui sait s'enregistrer vient de l'être.
                  else leaveSheet(() => sectionDrafts().some((g) => !g.save));
                })
            : undefined
        }
        busy={busy}
      />
    )}
    </div>
    </InSheet>
  );
}

/**
 * R3 (chantier U, constat 11 de l'audit) : participants saisis dans l'onglet « Tenue », **affichés** dans la fiche de la
 * réunion, sans écrire le champ « Participants » de la méthode (une seule source : la tenue). Lecture par
 * `meetings.get` ; rien n'est affiché si la réunion n'a pas de tenue ou si la lecture est refusée.
 */
function HeldParticipants({ meetingId, projectId }: { meetingId: string; projectId: string }) {
  // Appel seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const detail = useQuery(
    () => call('meetings.get', { meetingId }),
    [meetingId, projectId],
    (n) => n.some((x) => x.entityId === meetingId || x.entityKind.startsWith('meeting')),
  );
  const participants = detail.data?.participants ?? [];
  if (participants.length === 0) return null;
  return (
    <section data-testid="held-participants">
      <h3>Participants de la tenue</h3>
      <ul className="small plain-list">
        {participants.map((p) => (
          <li key={p.id}>
            {p.name}
            {p.role ? ` (${p.role})` : ''} — {ATTENDANCE_LABELS[p.attendance]}
          </li>
        ))}
      </ul>
      <p className="small muted">Saisis dans l’onglet « Tenue » de la réunion. Le champ « Participants » de la fiche n’est pas modifié.</p>
    </section>
  );
}

