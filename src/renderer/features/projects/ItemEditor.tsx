/**
 * Fiche d'un objet (création ou modification) : champs configurés, statut et transitions
 * expliquées, provenance et historique. Même fiche quelle que soit la vue d'origine (UC-16).
 */
import { revealCreated } from '../../components/reveal-created';
import { DELIVERABLE_LINK_KIND } from '../../../core/documents/deliverable-item';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { DEROGATE_BUTTON, DEROGATION_HINT, SUBMIT_COMMENT, SUBMIT_DEROGATION, commentLabel, derogationLabel } from './status-texts';
import type { FieldValue, HistoryEvent, Item, Link, MethodVersionRecord, MilestoneDecision, TransitionOption } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { resolveQualityConfig } from '../../../core/quality/config';
import { decisionPlace, FOLLOWED_KIND, followedFrom, RESERVES_DECISION_LABEL } from '../../../core/quality/reserve-follow';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { fieldHint } from '../../../core/domain/sample-options';
import { applyFormulas } from '../../../core/domain/expressions';
import { findState, findType, findWorkflow, formSections, MORE_DETAILS_LABEL, quickEntryLayout } from '../../../core/domain/method-model';
import { evaluateRules } from '../../../core/domain/rules';
import { failureCauseText } from '../../../core/connectors/failure-cause';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button, ConfirmClose, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { fieldsDiffer, focusField, issueTargetId, useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { describeItemEvent, PROPOSAL_SOURCE_LABELS } from './history-text';
import { CopyItemView } from './copy';
import './item-read-only.css';
import './item-sheet.css';
import { FormSections } from './FormSections';
import { StateBadge } from './StateBadge';
import { ATTENDANCE_LABELS } from '../../components/attendance';
import type { Permission } from '../../components/permissions';
import { plural } from '../../components/text';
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
import { ItemProgressSection } from './ItemProgressSection';
import { DescriptionField } from './DescriptionField';
import { DeletedItemBanner, useRestoreItem } from '../../components/restore-item';
import { askConfirm } from '../../components/confirm-dialog';
import { itemFieldMarks } from '../registry';
import { MoreHelp } from '../../components/MoreHelp';
import { MoreOptions, moreOptionsSummary, sideParts } from './item-more-options';
import { isEmptyProgress, progressOf } from '../../../core/domain/actual-progress';
import { OffDayNote } from './OffDayNote';

/* ------------------------------------------------------------------ Éléments reliés (tranche suites-libelles) */

/**
 * Section « Éléments reliés » de la fiche (mandat D-288, tranche suites-libelles, suite de ch-rd) : les éléments reliés par le lien
 * simple (`CHAIN_LINK_KIND`, `relates`) ou le lien livrable → document (`DELIVERABLE_LINK_KIND`, D-366), dans les deux sens, chacun avec un lien vers sa fiche ; puis, pour une réserve suivie (la fiche
 * elle-même ou un élément relié), la décision « Validé avec réserves » dont elle vient (règle unique `followedFrom`). Seuls les éléments
 * déjà lus par la fiche sont montrés (un élément relié hors de la vue du compte n'est jamais nommé). Rien n'est écrit.
 */
export const RELATED_TITLE = 'Éléments reliés';
/**
 * Ce que le champ « Étape » change pour les jalons (audit du 16/12/2026, FUN-N14, D-366) : le jalon de l'étape compte l'élément, et un
 * élément resté ouvert après le jalon de son étape est compté par le jalon de l'étape en cours (`isCarriedOver`).
 */
export const PHASE_FIELD_HINT = 'Le jalon de cette étape compte l’élément ; s’il reste ouvert une fois l’étape passée, le jalon de l’étape suivante le compte aussi.';
/** U1 (audit du 18/12/2026, PAR-01) : dit à la création qu'aucun responsable n'est choisi (la fiche reste enregistrable). */
export const NO_ASSIGNEE_HINT = 'Aucun responsable choisi pour l’instant.';
const emptyValue = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
/** Bouton qui déplie l'explication du champ « Étape » (audit du 18/12/2026 : l'ancien « Quel jalon compte l'élément ? » n'était pas compris). */
export const PHASE_HELP_TOGGLE = 'À quoi sert l’étape ?';
/** Règle d'enregistrement écrite sous le statut (GES-02, PAR-06) : le bouton « Enregistrer » ne paraît que pour une saisie en cours. */
export const SAVE_RULE = 'Un clic sur un statut l’enregistre aussitôt.';
export const RELATED_UNREAD = 'Les éléments reliés n’ont pas pu être lus. Rouvrez la fiche pour réessayer.';
export const RELATED_DECISION_HINT = 'onglet « Étapes et jalons », historique des décisions';
/** Décision de clôture : son historique est dans la fiche du projet. */
export const RELATED_CLOSURE_HINT = 'onglet « Fiche projet », clôture du projet';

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

/**
 * Provenance lisible d'un élément repris d'un outil (S35-a, mandat D-288 x-c-connecteurs) : « Repris de <outil> le <date> »,
 * la référence externe quand elle existe, le détail de la source et, pour une connexion, l'issue de sa dernière
 * synchronisation (lue seulement si le compte lit les connexions ; sinon rien de plus n'est dit).
 */
function TakenFrom({ item, projectId }: { item: Item; projectId: string }) {
  const origin = item.origin;
  const connectionId = origin.kind === 'connector' ? origin.connectionId : null;
  // Historique de la connexion seulement (aucune lecture du coffre, contrairement au résumé de la connexion).
  const syncs = useQuery(() => (connectionId ? call('connectors.syncs', { connectionId }).catch(() => null) : Promise.resolve(null)), [connectionId, projectId], (n) => n.some((x) => x.entityKind === 'connector_sync'));
  // Outil connecté remplacé (x-c-titre, D-310 Q9) : source active qui suit l'élément aujourd'hui, si ce n'est pas celle d'origine.
  const following = useQuery(
    () => (origin.kind === 'import' || origin.kind === 'connector' ? call('connectors.list', { projectId, followingItemId: item.id }).catch(() => null) : Promise.resolve(null)),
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

/** Éléments reliés et décisions d'origine des réserves concernées, par référence ; fonction pure. */
export function relatedOf(item: Item, links: readonly Link[], items: readonly Item[], def: MethodDefinition, decisions: readonly MilestoneDecision[]): { entries: RelatedEntry[]; decisions: RelatedDecision[] } {
  const ids = new Set<string>();
  for (const l of links) {
    if (l.kind !== CHAIN_LINK_KIND && l.kind !== DELIVERABLE_LINK_KIND) continue;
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
export function RelatedItemsView(p: { entries: RelatedEntry[]; decisions: RelatedDecision[]; failed: boolean; onOpen?: ((id: string) => void) | undefined; onShowDecisions?: ((closure: boolean) => void) | undefined }) {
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
export function RelatedItemsSection({ item, def, projectId, items, onOpenItem, onShowDecisions }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; onOpenItem?: ((id: string) => void) | undefined; onShowDecisions?: ((closure: boolean) => void) | undefined }) {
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
  return <RelatedItemsView entries={related.entries} decisions={related.decisions} failed={!!links.error} onOpen={onOpenItem} onShowDecisions={onShowDecisions} />;
}

export type EditorTarget = { mode: 'create'; typeKey: string; preset?: { title?: string; fields?: Record<string, unknown> } } | { mode: 'edit'; itemId: string };

/**
 * Bouton de statut avec une saisie non enregistrée (R2, MC69-U-4, MC71-UB-3, UB-4) : enregistrer d'abord, sauf si le
 * compte ne peut **certainement** pas enregistrer (`no`) ; droit inconnu (chargement, erreur) ou « selon l'élément »
 * (`partial`) : comportement ordinaire.
 */
/**
 * Pied de la fiche (audit du 18/12/2026, GES-02) : « Annuler » et « Enregistrer » (ou « Créer ») pour une création ou une saisie en cours ;
 * une fiche enregistrée n'offre que « Fermer », sans bouton bleu à côté de « Toutes les modifications sont enregistrées ». Un changement de
 * statut en cours (`busy`) ne fait pas paraître « Enregistrer » : seule une saisie le fait (`dirty` reste vrai pendant son enregistrement).
 */
export function footerSaves(mode: 'create' | 'edit', dirty: boolean): boolean {
  return mode === 'create' || dirty;
}

export function saveBeforeTransition(dirty: boolean, right: Permission | undefined): boolean {
  return dirty && right !== 'no';
}

/** Texte affiché au-dessus des boutons de statut pendant une saisie non enregistrée. */
export function dirtyTransitionHint(right: Permission | undefined): string {
  if (right === 'no') return 'Votre compte ne peut pas enregistrer ces modifications. Un bouton de statut change le statut de la version enregistrée, sans vos modifications.';
  if (right === 'partial') return 'Vos modifications ne sont pas encore enregistrées. Selon l’élément, votre compte peut ou non les enregistrer : un bouton de statut essaie de les enregistrer d’abord.';
  return 'Vos modifications ne sont pas encore enregistrées. Un bouton de statut les enregistre d’abord, puis vérifie à nouveau les conditions.';
}

export function ItemEditor({
  target,
  method,
  items,
  projectId,
  onClose,
  onSaved,
  onOpenItem,
  onShowDecisions,
  readOnly = null,
}: {
  target: EditorTarget;
  method: MethodVersionRecord;
  items: Item[];
  projectId: string;
  onClose: () => void;
  onSaved?: (item: Item) => void;
  /** Ouvre la fiche d'un autre objet du projet (ex. la réunion d'origine). */
  onOpenItem?: (id: string) => void;
  /** Ouvre l'historique des décisions (« Étapes et jalons », ou « Fiche projet » pour une clôture) ; absent : décision nommée, sans lien. */
  onShowDecisions?: (closure: boolean) => void;
  /**
   * Audit du 2026-12-16, FUN-N28 : phrase dite en tête quand le projet est en lecture (clôturé, archivé, copie rendue) ; la fiche s'ouvre
   * alors en consultation : champs et gestes d'écriture inactifs, ni « Enregistrer », ni « Supprimer », ni changement de statut.
   * La partie locale reste l'autorité (elle refuse toute écriture) ; l'écran ne fait plus croire le contraire.
   */
  readOnly?: string | null;
}) {
  const toast = useToast();
  const existing = useQuery(
    () => (target.mode === 'edit' ? call('items.get', { id: target.itemId }) : Promise.resolve(null)),
    [target.mode === 'edit' ? target.itemId : null],
    (n) => target.mode === 'edit' && n.some((x) => x.entityId === target.itemId),
  );
  const item = existing.data ?? null;
  const typeKey = target.mode === 'create' ? target.typeKey : item?.typeKey;
  const type = typeKey ? findType(method.definition, typeKey) : undefined;
  const workflow = typeKey ? findWorkflow(method.definition, typeKey) : undefined;

  const [title, setTitle] = useState<string | null>(null);
  const [phase, setPhase] = useState<string | null | undefined>(undefined);
  const [values, setValues] = useState<Record<string, FieldValue> | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingTransition, setPendingTransition] = useState<{ option: TransitionOption; derogation: boolean } | null>(null);
  const [comment, setComment] = useState('');
  /** « Plus de détails » (U1) : choix de la personne pendant la fiche ; `null` : pas encore touché. */
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);

  const initialValues = useMemo<Record<string, FieldValue>>(() => {
    if (item) return item.fields;
    const preset = target.mode === 'create' ? target.preset?.fields ?? {} : {};
    const defaults: Record<string, FieldValue> = {};
    for (const f of type?.fields ?? []) if (f.defaultValue !== undefined) defaults[f.key] = f.defaultValue as FieldValue;
    return { ...defaults, ...(preset as Record<string, FieldValue>) };
  }, [item, type, target]);
  // Dernières valeurs de départ (élément relu, préremplissage) : une saisie qui arrive après coup (personne ajoutée à la liste) ne
  // repart jamais d'une copie prise avant la relecture.
  const initialRef = useRef(initialValues);
  initialRef.current = initialValues;
  const currentTitle = title ?? item?.title ?? (target.mode === 'create' ? target.preset?.title ?? '' : '');
  // Aperçu immédiat des champs calculés et des contrôles (le backend reste l'autorité).
  const currentValues = useMemo(
    () => (type ? applyFormulas(type.fields, values ?? initialValues, currentTitle) : values ?? initialValues),
    [type, values, initialValues, currentTitle],
  );
  const ruleCheck = type ? evaluateRules(type, { title: currentTitle, state: item?.state ?? workflow?.initial ?? null, fields: currentValues }) : { errors: [], warnings: [] };

  const transitions = useQuery(
    () => (item && !item.deletedAt && workflow ? call('items.availableTransitions', { id: item.id }) : Promise.resolve([] as TransitionOption[])),
    [item?.id, item?.rev],
  );
  // V1 sans comptes ni droits (D-428) : enregistrer est toujours permis ; restaurer, sur la fiche d'un élément supprimé seulement (A5).
  const updateRight = 'yes' as Permission;
  const restoreRight: Permission | undefined = item?.deletedAt ? 'yes' : undefined;
  const deletedProject =
    useQuery(
      () => (item?.deletedAt ? call('projects.get', { id: projectId }).then((d) => d?.project ?? null) : Promise.resolve(null)),
      [projectId, item?.id, item?.deletedAt],
    ).data ?? null;
  const restoring = useRestoreItem(() => void window.setTimeout(() => document.getElementById('item-title')?.focus(), 150));
  // Le focus va au titre de la fiche une fois le bandeau et le bouton disparus (jamais sur un bouton qui n'existe plus).
  const restoreHere = async () => {
    if (!item) return;
    // Projet relu s'il ne l'est pas encore (clic avant la fin de la lecture, poste lent : le message disait « ce projet »,
    // recette du PC du 18/12) : le message nomme toujours le projet où l'élément revient.
    const project = deletedProject ?? (await call('projects.get', { id: projectId }).then((d) => d?.project ?? null, () => null));
    await restoring.restore(item, project);
  };
  // Historique de l'élément : lu seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const history = useQuery(() => (item ? call('history.list', { entityId: item.id, limit: 50 }) : Promise.resolve([] as HistoryEvent[])), [item?.id, item?.rev]);

  // Garde de sortie (UI-02) : diff effectif avec les valeurs initiales — création comme modification ; revenir aux
  // valeurs initiales n'est plus une modification, et un champ calculé seul n'en est jamais une.
  const dirty = useMemo(() => {
    const baseTitle = item ? item.title : target.mode === 'create' ? (target.preset?.title ?? '') : '';
    if (currentTitle !== baseTitle) return true;
    // Phase : un choix explicite compte seulement s'il diffère de la phase enregistrée (« — »/« phase en cours » = `null`).
    if (phase !== undefined && phase !== (item?.phase ?? null)) return true;
    return fieldsDiffer(type?.fields ?? [], initialValues, currentValues);
  }, [item, target, currentTitle, phase, type, initialValues, currentValues]);
  // Saisie non enregistrée (R2) : les conditions d'un changement de statut sont évaluées par le noyau sur l'élément
  // enregistré ; un bouton de statut enregistre alors d'abord la saisie, puis vérifie à nouveau, sans fermer la fiche.
  const saveFirst = saveBeforeTransition(dirty, updateRight);
  const inFlight = useRef(false);
  /** Statut affiché : reçoit le focus du clavier après un changement de statut (le bouton utilisé disparaît ; ACC-N04, D-380). */
  const stateNow = useRef<HTMLParagraphElement>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  // « Comprendre les champs » (UI-05) : dialogue ouvert par-dessus la fiche — la saisie n'est ni perdue ni modifiée.
  const [fieldsHelpOpen, setFieldsHelpOpen] = useState(false);
  /** « Enregistrer et fermer » proposé seulement si le formulaire est valide et le droit acquis (UI-02). */
  const canSave = type !== undefined && currentTitle.trim() !== '' && updateRight !== 'no' && (target.mode === 'create' || item !== null);
  /** Enregistre puis ferme ; l'appelant garde la fiche ouverte en cas d'échec. */
  const saveAndClose = async () => (await persist()) !== null;
  useDirtyGuard(dirty, canSave ? saveAndClose : undefined);
  /** Fermeture demandée : directe si aucun changement, sinon le dialogue de sortie. Jamais de sauvegarde automatique. */
  const requestClose = () => {
    if (!dirty) onClose();
    else setConfirmExit(true);
  };

  // Archiver (T4a) : la carte du tableau Kanban du projet, s'il y en a un.
  const kanbanView = method.definition.views.find((v) => v.kind === 'kanban');
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const referenceOptions = (refType: string | undefined) =>
    items.filter((i) => i.typeKey === refType && i.id !== item?.id).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));

  // Élément d'une copie partielle (`copy`, L5-3b) : fiche en lecture seule, avant toute lecture de la méthode
  // (le type peut être inconnu sur ce poste) et avant tout contrôle d'écriture ou de transition.
  if (item?.copy === true) {
    return <CopyItemView item={item} method={method} projectId={projectId} onClose={onClose} />;
  }

  if (!type) {
    return (
      <Modal title="Élément" onClose={onClose}>
        {existing.loading ? 'Chargement…' : <ErrorBanner error={existing.error ?? { message: 'Type inconnu dans la méthode du projet.' }} />}
      </Modal>
    );
  }

  /** Enregistre la saisie ; rend l'élément enregistré, ou `null` (erreur affichée). La fiche reste ouverte. */
  const persist = async (): Promise<Item | null> => {
    if (inFlight.current) return null; // double soumission empêchée (double clic, double validation)
    inFlight.current = true;
    setError(null);
    try {
      let saved: Item;
      if (target.mode === 'create') {
        const input = Object.fromEntries(Object.entries(currentValues).filter(([k]) => !type.fields.find((f) => f.key === k)?.formula));
        saved = await call('items.create', { projectId, typeKey: type.key, title: currentTitle, fields: input, ...(phase !== undefined ? { phase } : {}) });
        toast.success(`Création enregistrée : ${saved.ref}`);
        revealCreated(saved.ref);
      } else {
        if (!item) return null;
        const patch: Record<string, FieldValue> = {};
        for (const f of type.fields.filter((x) => !x.formula)) {
          const before = item.fields[f.key] ?? null;
          const after = currentValues[f.key] ?? null;
          if (JSON.stringify(before) !== JSON.stringify(after)) patch[f.key] = after;
        }
        saved = await call('items.update', { id: item.id, rev: item.rev, title: currentTitle, fields: patch, ...(phase !== undefined ? { phase } : {}) });
        toast.success(`Modifications enregistrées : ${saved.ref}`);
      }
      setTitle(null);
      setValues(null);
      setPhase(undefined);
      onSaved?.(saved);
      return saved;
    } catch (err) {
      const apiErr = toApiError(err);
      setError(apiErr);
      // U1 : une section « Plus de détails » repliée à la main se rouvre si l'erreur y est ; ouverte, elle le reste.
      setMoreOpen((open) => (open === false ? null : open));
      if (apiErr.code === 'CONFLICT') existing.reload();
      // Saisie conservée après l'échec ; focus sur le premier champ invalide une fois la section dépliée.
      requestAnimationFrame(() => focusField(issueTargetId(apiErr.issues[0]?.path, { title: 'item-title' }, 'item-f-')));
      return null;
    } finally {
      inFlight.current = false;
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentTitle.trim()) return;
    setBusy(true);
    try {
      if (await persist()) onClose();
    } finally {
      setBusy(false);
    }
  };

  const doTransition = async (opt: TransitionOption, withComment?: string, derogation = false, base: Item | null = item) => {
    if (!base) return;
    if ((opt.commentRequired || derogation) && withComment === undefined) {
      setPendingTransition({ option: opt, derogation });
      setComment('');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await call('items.transition', {
        id: base.id,
        rev: base.rev,
        to: opt.to,
        ...(withComment && !derogation ? { comment: withComment } : {}),
        ...(withComment && derogation ? { derogation: { reason: withComment } } : {}),
      });
      toast.success(`${r.ref} : ${findState(workflow, r.state)?.label ?? r.state}`);
      publishStatusReached({ projectId, itemId: r.id, state: r.state });
      setPendingTransition(null);
      window.setTimeout(() => stateNow.current?.focus(), 0);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  /** Bouton de statut avec une saisie non enregistrée : enregistrer, relire les conditions, puis changer le statut. */
  const saveThenTransition = async (opt: TransitionOption, derogation = false) => {
    if (!currentTitle.trim()) return;
    setBusy(true);
    let saved: Item | null = null;
    let fresh: TransitionOption | undefined;
    try {
      saved = await persist();
      if (!saved) return;
      fresh = (await call('items.availableTransitions', { id: saved.id })).find((o) => o.to === opt.to);
      transitions.reload();
    } catch (err) {
      setError(toApiError(err));
      return;
    } finally {
      setBusy(false);
    }
    if (!fresh) return;
    if (!fresh.allowed && !derogation) {
      toast.error(`« ${opt.label} » reste impossible`, fresh.reasons);
      return;
    }
    await doTransition(fresh, undefined, derogation, saved);
  };

  const remove = async () => {
    if (!item) return;
    // Dépendances entrantes (UC-21) : d'autres éléments, éventuellement d'autres projets, attendent celui-ci.
    const incoming = await call('links.list', { projectId, itemId: item.id, kind: 'depends_on', includeIncoming: true })
      .then((links) => links.filter((l) => l.toId === item.id).length)
      .catch(() => 0);
    const warning = (incoming > 0 ? `\n\nAttention : ${plural(incoming, 'élément en dépend', 'éléments en dépendent')} ; la dépendance sera signalée en conflit.` : '') + childrenWarning(items, item.id);
    if (!(await askConfirm({ title: 'Supprimer cet élément ?', message: `Supprimer ${item.ref} « ${item.title} » ? Vous pourrez le restaurer depuis la rubrique « Éléments supprimés » du projet.${warning}`, confirmLabel: 'Supprimer l’élément', cancelLabel: 'Garder l’élément' }))) return;
    try {
      await call('items.delete', { id: item.id, rev: item.rev });
      toast.success(`Suppression enregistrée : ${item.ref}`);
      onClose();
    } catch (err) {
      setError(toApiError(err));
    }
  };

  // U1 (audit du 18/12/2026, TRV-15, GES-08, PAR-12) : responsable, échéance, priorité et début sous le titre ; étape, description et
  // champs calculés sous « Plus de détails », replié à la création (déplié en modification si l'un d'eux est rempli, ou en erreur).
  const quick = quickEntryLayout(type);
  const assigneeKey = type.roles?.assignee;
  const moreShown =
    (moreOpen ?? (!!item && (quick?.more ?? []).some((f) => !f.formula && !emptyValue(item.fields[f.key])))) ||
    issues.has('phase') ||
    (quick?.more ?? []).some((f) => issues.has(`fields.${f.key}`));
  // PAR-01 : chaque saisie part de l'état à jour du formulaire, jamais d'une copie prise à un rendu antérieur : un responsable ajouté
  // à la liste pendant qu'on remplit l'échéance n'est plus effacé (ni l'échéance par le responsable).
  const setField = (key: string, v: FieldValue) => setValues((prev) => ({ ...(prev ?? initialRef.current), [key]: v }));
  const phaseBlock =
    method.definition.phases.length > 0 ? (
      <>
        {/* F1 (UX-R01) : la règle du jalon est dépliée à la demande. */}
        <FormField label="Étape" htmlFor="item-phase" hint={target.mode === 'create' ? 'Par défaut : l’étape en cours du projet.' : undefined}>
          <select id="item-phase" value={phase === undefined ? (item ? item.phase ?? '' : '') : phase ?? ''} onChange={(e) => setPhase(e.target.value || null)}>
            <option value="">{target.mode === 'create' ? '(étape en cours)' : '—'}</option>
            {method.definition.phases.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </FormField>
        {!type.traits.includes('meeting') && (
          <MoreHelp label={PHASE_HELP_TOGGLE} testId="item-phase-more">
            <p>{PHASE_FIELD_HINT}</p>
          </MoreHelp>
        )}
      </>
    ) : null;
  const renderField = (f: FieldDef) => (
    <div key={f.key} className={f.type === 'longtext' || f.type === 'multienum' ? 'span-2' : ''}>
      <FormField
        label={f.label}
        htmlFor={`item-f-${f.key}`}
        required={f.required}
        hint={target.mode === 'create' && f.key === assigneeKey && emptyValue(currentValues[f.key]) ? NO_ASSIGNEE_HINT : fieldHint(f)}
        error={issues.get(`fields.${f.key}`)}
      >
        {type.roles?.description === f.key && f.type === 'longtext' && !f.formula ? (
          <DescriptionField
            key={item?.id ?? 'new'}
            id={`item-f-${f.key}`}
            name={f.key}
            value={typeof currentValues[f.key] === 'string' ? (currentValues[f.key] as string) : ''}
            onChange={(v) => setField(f.key, v)}
            readOnly={!!item?.deletedAt}
          />
        ) : (
          <FieldInput def={f} id={`item-f-${f.key}`} value={currentValues[f.key]} onChange={(v) => setField(f.key, v)} referenceOptions={referenceOptions(f.refType)} />
        )}
      </FormField>
      {/* C1 (PIL-04) : début ou échéance posé un jour non travaillé de l'équipe, signalé sans bloquer. */}
      {f.type === 'date' && (type.roles?.due === f.key || type.roles?.start === f.key || type.roles?.date === f.key) && (
        <OffDayNote projectId={projectId} value={currentValues[f.key]} id={`item-f-${f.key}-off`} />
      )}
      {/* Chantier IA-ANON (relance 1) : marque d'un module à côté du champ (« rempli par l'assistant »). */}
      {item && itemFieldMarks().map((m) => m.renderField && <div key={m.key}>{m.renderField({ projectId, item, type, dirty, fieldKey: f.key })}</div>)}
    </div>
  );

  const childCount = item ? items.filter((i) => i.parentId === item.id && !i.deletedAt).length : 0;
  const parts = sideParts(type, method.definition, { breakdown: !!item?.parentId || childCount > 0, progress: !!item && !isEmptyProgress(progressOf(item)) });
  const heading = target.mode === 'create' ? `${type.label} — création` : item ? `${item.ref} — ${item.title}` : type.label;

  // Sortie protégée (UI-02) : croix, Échap, fond et « Annuler » passent par `requestClose` ; fermeture directe si
  // aucun changement, sinon le dialogue « Continuer / Abandonner / Enregistrer et fermer ». Jamais de sauvegarde
  // automatique en quittant.
  return (
    <>
    <Modal
      title={heading}
      onClose={requestClose}
      wide
      footer={
        <>
          {item && !item.deletedAt && !readOnly && (
            <Button variant="danger" onClick={() => void remove()} className="footer-left">
              Supprimer
            </Button>
          )}
          {readOnly ? (
            <Button onClick={onClose}>Fermer</Button>
          ) : (
            <>
              <span className="muted small footer-left" role="status" data-testid="item-save-state">
                {busy ? 'Enregistrement en cours…' : dirty ? 'Modifications non enregistrées' : target.mode === 'edit' && item ? 'Toutes les modifications sont enregistrées' : ''}
              </span>
              {/* Audit du 18/12/2026 (GES-02, PAR-06) : une fiche déjà enregistrée n'offre que « Fermer » ; « Annuler » et « Enregistrer »
                  paraissent dès qu'un champ change, jamais à côté de « Toutes les modifications sont enregistrées ». */}
              {footerSaves(target.mode, dirty) ? (
                <>
                  <Button onClick={requestClose}>Annuler</Button>
                  <Button variant="primary" type="submit" form="item-form" disabled={busy || !currentTitle.trim() || (target.mode === 'edit' && !item)}>
                    {target.mode === 'create' ? 'Créer' : 'Enregistrer'}
                  </Button>
                </>
              ) : (
                <Button onClick={requestClose} data-testid="item-close">
                  Fermer
                </Button>
              )}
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
      <ErrorBanner error={error} />
      {item && <DeletedItemBanner item={item} project={deletedProject} right={restoreRight} busy={restoring.busyId === item.id} onRestore={() => void restoreHere()} />}
      {restoring.error && <ErrorBanner error={restoring.error} />}
      <div className="editor">
        <form id="item-form" className="editor-main" onSubmit={save}>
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
          <fieldset className="item-read-only-frame" disabled={!!readOnly}>
          {(ruleCheck.errors.length > 0 || ruleCheck.warnings.length > 0) && (
            <div className="rule-panel" role="status" aria-live="polite">
              {ruleCheck.errors.map((e) => (
                <div key={e.path} className="rule rule-error">
                  <strong>À corriger :</strong> {e.message}
                </div>
              ))}
              {ruleCheck.warnings.map((w) => (
                <div key={w.path} className="rule rule-warning">
                  <strong>À vérifier :</strong> {w.message}
                </div>
              ))}
            </div>
          )}
          {/* D-373 : focus initial dans le titre (data-autofocus), même quand le lien d'aide des champs (risques, budget) le précède. */}
          <FormField label={type.titleLabel ?? 'Titre'} htmlFor="item-title" required error={issues.get('title')}>
            <input id="item-title" value={currentTitle} onChange={(e) => setTitle(e.target.value)} maxLength={500} required data-autofocus />
          </FormField>
          {quick ? (
            <>
              <div className="form-grid" data-testid="item-quick-fields">
                {quick.first.map(renderField)}
              </div>
              {(quick.more.length > 0 || phaseBlock) && (
                <details className="form-section" data-section="more-details" open={moreShown || undefined} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
                  <summary>{MORE_DETAILS_LABEL}</summary>
                  {phaseBlock}
                  <div className="form-grid">{quick.more.map(renderField)}</div>
                </details>
              )}
            </>
          ) : (
            <>
              {phaseBlock}
              <FormSections sections={formSections(type)} hasError={(f) => issues.has(`fields.${f.key}`)} renderField={renderField} />
            </>
          )}
          </fieldset>
        </form>
        {item && (
          <aside className="editor-side" aria-label="Statut et historique">
            {workflow && (
              <section>
                <h3>Statut</h3>
                <p className="state-now" tabIndex={-1} ref={stateNow} data-testid="item-state-now">
                  <span className="sr-only">Statut actuel : </span>
                  <StateBadge workflow={workflow} state={item.state} />
                </p>
                {!item.deletedAt && !readOnly && (
                  <p className="muted small" data-testid="item-save-rule">
                    {SAVE_RULE}
                  </p>
                )}
                {!item.deletedAt && !readOnly && dirty && (transitions.data?.length ?? 0) > 0 && (
                  <p className="muted small" data-testid="transition-dirty-hint">
                    {dirtyTransitionHint(updateRight)}
                  </p>
                )}
                {!item.deletedAt && !readOnly && (
                  <div className="transitions">
                    {/* VIS-11 (audit du 18/12/2026) : boutons de statut sur une ligne, raisons des passages refusés en dessous. */}
                    <div className="transitions-row" role="group" aria-label="Changer le statut">
                      {transitions.data?.map((t) => (
                        <Button
                          key={t.to}
                          size="sm"
                          disabled={busy || (!t.allowed && !saveFirst)}
                          onClick={() => void (saveFirst ? saveThenTransition(t) : doTransition(t))}
                          aria-describedby={t.allowed ? undefined : `why-${t.to}`}
                        >
                          {t.label}
                        </Button>
                      ))}
                    </div>
                    {transitions.data
                      ?.filter((t) => !t.allowed)
                      .map((t) => (
                        <div key={t.to} className="transition transition-refused" data-testid="transition-refused">
                          {/* Pendant une saisie non enregistrée, les raisons du noyau portent sur la version enregistrée (R2,
                              MC69-U-4) : elles restent affichées, avec cette mention, et sont relues après l'enregistrement. */}
                          <p className="small transition-refused-title">
                            {dirty ? `« ${t.label} », selon la version enregistrée :` : `« ${t.label} » n’est pas possible :`}
                          </p>
                          <ul id={`why-${t.to}`} className="reasons">
                            {t.reasons.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                          {t.derogable && (
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void (saveFirst ? saveThenTransition(t, true) : doTransition(t, undefined, true))}>
                              {DEROGATE_BUTTON}
                            </Button>
                          )}
                        </div>
                      ))}
                  </div>
                )}
                {pendingTransition && (
                  <div className="comment-box">
                    <FormField
                      label={
                        pendingTransition.derogation
                          ? derogationLabel(pendingTransition.option.label)
                          : commentLabel(pendingTransition.option.label)
                      }
                      htmlFor="transition-comment"
                      required
                      hint={pendingTransition.derogation ? DEROGATION_HINT : undefined}
                    >
                      <textarea id="transition-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
                    </FormField>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!comment.trim() || busy}
                      onClick={() => void doTransition(pendingTransition.option, comment.trim(), pendingTransition.derogation)}
                    >
                      {pendingTransition.derogation ? SUBMIT_DEROGATION : SUBMIT_COMMENT}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setPendingTransition(null)}>
                      Annuler
                    </Button>
                  </div>
                )}
              </section>
            )}
            {type.traits.includes('meeting') && <HeldParticipants meetingId={item.id} projectId={projectId} />}
            {/* GES-02 (audit du 18/12/2026) : l'usage de tous les jours en haut (statut, commentaires, pièces jointes, éléments reliés) ;
                le reste sous « Plus d'options », replié. Une réunion n'a ni découpage, ni avancement réel, ni modèle de carte. */}
            <CardComments secondary itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} />
            {!type.traits.includes('meeting') && !type.traits.includes('document') && <CardFiles itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} />}
            <RelatedItemsSection key={`related:${item.id}`} item={item} def={method.definition} projectId={projectId} items={items} onOpenItem={onOpenItem} onShowDecisions={onShowDecisions} />
            {/* Chantier IA-ANON : encarts des modules (champs remplis par l'assistant, « Annuler »). */}
            {item && type && itemFieldMarks().map((m) => <div key={m.key}>{m.render({ projectId, item, type, dirty })}</div>)}
            {/* `parts` : sections secondaires du type, gardées quand l'élément porte déjà des données (GES-02). */}
            <MoreOptions summary={moreOptionsSummary(parts, childCount)}>
              {parts.checklist && (
                <fieldset className="item-read-only-frame" disabled={!!readOnly}>
                  <ChecklistPanel key={item.id} itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} template={checklistTemplateOf(method.definition, type.key)} convert={{ item, def: method.definition, items, onOpenItem }} />
                </fieldset>
              )}
              {parts.breakdown && <WbsSection item={item} def={method.definition} projectId={projectId} items={items} onOpenItem={onOpenItem} />}
              <fieldset className="item-read-only-frame" disabled={!!readOnly}>
                {parts.progress && <ItemProgressSection key={`progress:${item.id}`} item={item} def={method.definition} items={items} />}
                <StatusRepeatSection key={`status-repeat:${projectId}:${item.id}`} item={item} def={method.definition} projectId={projectId} />
                <CardAutomations key={`${projectId}:${item.id}`} item={item} def={method.definition} projectId={projectId} />
                {parts.reuse && <CardReuse item={item} def={method.definition} projectId={projectId} items={items} dirty={dirty} onOpenItem={onOpenItem} />}
              </fieldset>
              <section>
                <h3>Provenance</h3>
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
                        ? `appliquée par la politique « ${item.origin.policy} » (compte ${item.origin.validatedBy})`
                        : `validée par ${item.origin.validatedBy}`}{' '}
                      le {formatDateTime(item.origin.validatedAt)}
                      {item.origin.modified && ' — modifiée avant validation'}
                    </>
                  )}
                  {(item.origin.kind === 'import' || item.origin.kind === 'connector') && <TakenFrom item={item} projectId={projectId} />}
                </p>
                <Badge title="Référence stable, identique dans toutes les vues">{item.ref}</Badge>
              </section>
              {/* UX-N08 (C5) : « Terminé » et « Archiver » en bas, après l'historique. */}
              <section>
                <h3>Historique</h3>
                {history.data === null && <p className="muted small">Votre compte ne lit pas l’historique de cet élément.</p>}
                {/* ACC-N08 (lot G4) : liste qui défile, atteignable au clavier pour être lue en entier. */}
                <ol className="history-list" tabIndex={0} aria-label="Historique">
                  {history.data?.map((ev) => (
                    <li key={ev.id}>
                      <span className="small muted">
                        {formatDateTime(ev.at)} · {ev.actorName}
                      </span>
                      <span className="small">{describeItemEvent(ev, type, method, type.key)}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <ItemDoneSection item={item} def={method.definition} projectId={projectId} />
              <ItemArchiveSection
                item={item}
                kanbanViewKey={kanbanView?.key ?? null}
                inKanban={kanbanView?.typeKeys.includes(item.typeKey) === true}
                projectId={projectId}
                copy={false}
                onArchived={() => {
                  requestClose();
                  focusBoardFallback();
                }}
              />
            </MoreOptions>
          </aside>
        )}
      </div>
    </Modal>
    {fieldsHelpOpen && <FieldsHelpModal type={type} method={method.definition} onClose={() => setFieldsHelpOpen(false)} />}
    {confirmExit && (
      <ConfirmClose
        onContinue={() => setConfirmExit(false)}
        onDiscard={() => {
          setConfirmExit(false);
          onClose();
        }}
        onSave={canSave ? () => void saveAndClose().then((ok) => ok && onClose()) : undefined}
        busy={busy}
      />
    )}
    </>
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
      <p className="small muted">Saisis dans l’onglet « Pendant la réunion ». Le champ « Participants » de la fiche n’est pas modifié.</p>
    </section>
  );
}

