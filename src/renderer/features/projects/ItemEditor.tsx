/**
 * Fiche d'un objet (création ou modification) : champs configurés, statut et transitions
 * expliquées, provenance et historique. Même fiche quelle que soit la vue d'origine (UC-16).
 */
import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, HistoryEvent, Item, MethodVersionRecord, TransitionOption } from '../../../core/contracts/entities';
import { applyFormulas } from '../../../core/domain/expressions';
import { findState, findType, findWorkflow, formSections } from '../../../core/domain/method-model';
import { evaluateRules } from '../../../core/domain/rules';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button, ConfirmClose, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { fieldsDiffer, focusField, issueTargetId, useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { describeItemEvent, PROPOSAL_SOURCE_LABELS } from './history-text';
import { CopyItemView } from './copy';
import { FormSections } from './FormSections';
import { StateBadge } from './StateBadge';
import { ATTENDANCE_LABELS } from '../../components/attendance';
import { callIfAllowed, permissionFor, type Permission } from '../../components/permissions';
import { plural } from '../../components/text';
import { FIELDS_HELP_TITLE, FieldsHelpModal, fieldsHelpApplies } from './fields-help';
import { CHECKLIST_MAX_ENTRIES, CHECKLIST_TEXT_MAX, type Checklist } from '../../../core/contracts/api/checklists';
import { CardComments } from './CardComments';
import { CardFiles } from './CardFiles';
import { ItemDoneSection } from './views/KanbanDoneBox';
import { ItemArchiveSection, focusBoardFallback } from './views/KanbanArchivePanel';
import { CardReuse } from './CardReuse';
import { DescriptionField } from './DescriptionField';
import { DeletedItemBanner, useRestoreItem } from '../../components/restore-item';

export type EditorTarget = { mode: 'create'; typeKey: string; preset?: { title?: string; fields?: Record<string, unknown> } } | { mode: 'edit'; itemId: string };

/**
 * Bouton de statut avec une saisie non enregistrée (R2, MC69-U-4, MC71-UB-3, UB-4) : enregistrer d'abord, sauf si le
 * compte ne peut **certainement** pas enregistrer (`no`) ; droit inconnu (chargement, erreur) ou « selon l'élément »
 * (`partial`) : comportement ordinaire.
 */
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
}: {
  target: EditorTarget;
  method: MethodVersionRecord;
  items: Item[];
  projectId: string;
  onClose: () => void;
  onSaved?: (item: Item) => void;
  /** Ouvre la fiche d'un autre objet du projet (ex. la réunion d'origine). */
  onOpenItem?: (id: string) => void;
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

  const initialValues = useMemo<Record<string, FieldValue>>(() => {
    if (item) return item.fields;
    const preset = target.mode === 'create' ? target.preset?.fields ?? {} : {};
    const defaults: Record<string, FieldValue> = {};
    for (const f of type?.fields ?? []) if (f.defaultValue !== undefined) defaults[f.key] = f.defaultValue as FieldValue;
    return { ...defaults, ...(preset as Record<string, FieldValue>) };
  }, [item, type, target]);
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
  // Droit d'enregistrer, lu sans trace (MC69-U-4) : un compte qui peut changer le statut sans pouvoir modifier
  // (préréglage « Valideur ») change le statut de la version enregistrée, sans tentative d'enregistrement refusée.
  // Droit inconnu (chargement, erreur) ou « selon l'élément » : comportement ordinaire, enregistrer d'abord (MC71-UB-3, UB-4).
  const updateRight = useQuery(
    () => (target.mode === 'edit' ? permissionFor('items.update', projectId) : Promise.resolve<Permission>('yes')),
    [projectId, target.mode],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  ).data;
  // Restaurer l'élément (A5, Demande 7), sur la fiche d'un élément supprimé seulement : droit et projet lus sans trace.
  const restoreRight = useQuery(
    () => (item?.deletedAt ? permissionFor('items.restore', projectId) : Promise.resolve<Permission | undefined>(undefined)),
    [projectId, item?.id, item?.deletedAt],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  ).data;
  const deletedProject =
    useQuery(
      () => (item?.deletedAt ? callIfAllowed('projects.get', { id: projectId }, projectId).then((d) => d?.project ?? null) : Promise.resolve(null)),
      [projectId, item?.id, item?.deletedAt],
    ).data ?? null;
  const restoring = useRestoreItem(() => void window.setTimeout(() => document.getElementById('item-title')?.focus(), 150));
  // Le focus va au titre de la fiche une fois le bandeau et le bouton disparus (jamais sur un bouton qui n'existe plus).
  const restoreHere = async () => {
    if (item) await restoring.restore(item, deletedProject);
  };
  // Historique de l'élément : lu seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const history = useQuery(() => (item ? callIfAllowed('history.list', { entityId: item.id, limit: 50 }, projectId) : Promise.resolve([] as HistoryEvent[])), [item?.id, item?.rev]);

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
      setPendingTransition(null);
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
    const warning = incoming > 0 ? `\n\nAttention : ${plural(incoming, 'élément en dépend', 'éléments en dépendent')} ; la dépendance sera signalée en conflit.` : '';
    if (!window.confirm(`Supprimer ${item.ref} « ${item.title} » ? Vous pourrez le restaurer depuis l’onglet « Éléments supprimés » du projet.${warning}`)) return;
    try {
      await call('items.delete', { id: item.id, rev: item.rev });
      toast.success(`Suppression enregistrée : ${item.ref}`);
      onClose();
    } catch (err) {
      setError(toApiError(err));
    }
  };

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
          {item && !item.deletedAt && (
            <Button variant="danger" onClick={() => void remove()} className="footer-left">
              Supprimer
            </Button>
          )}
          <span className="muted small footer-left" role="status" data-testid="item-save-state">
            {busy ? 'Enregistrement en cours…' : dirty ? 'Modifications non enregistrées' : target.mode === 'edit' && item ? 'Toutes les modifications sont enregistrées' : ''}
          </span>
          <Button onClick={requestClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="item-form" disabled={busy || !currentTitle.trim() || (target.mode === 'edit' && !item)}>
            {target.mode === 'create' ? 'Créer' : 'Enregistrer'}
          </Button>
        </>
      }
    >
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
          <FormField label={type.titleLabel ?? 'Titre'} htmlFor="item-title" required error={issues.get('title')}>
            <input id="item-title" value={currentTitle} onChange={(e) => setTitle(e.target.value)} maxLength={500} required />
          </FormField>
          {method.definition.phases.length > 0 && (
            <FormField label="Phase" htmlFor="item-phase" hint={target.mode === 'create' ? 'Par défaut : la phase en cours du projet.' : undefined}>
              <select
                id="item-phase"
                value={phase === undefined ? (item ? item.phase ?? '' : '') : phase ?? ''}
                onChange={(e) => setPhase(e.target.value || null)}
              >
                <option value="">{target.mode === 'create' ? '(phase en cours)' : '—'}</option>
                {method.definition.phases.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <FormSections
            sections={formSections(type)}
            hasError={(f) => issues.has(`fields.${f.key}`)}
            renderField={(f) => (
              <div key={f.key} className={f.type === 'longtext' || f.type === 'multienum' ? 'span-2' : ''}>
                <FormField label={f.label} htmlFor={`item-f-${f.key}`} required={f.required} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                  {type.roles?.description === f.key && f.type === 'longtext' && !f.formula ? (
                    <DescriptionField
                      key={item?.id ?? 'new'}
                      id={`item-f-${f.key}`}
                      name={f.key}
                      value={typeof currentValues[f.key] === 'string' ? (currentValues[f.key] as string) : ''}
                      onChange={(v) => setValues({ ...currentValues, [f.key]: v })}
                      readOnly={!!item?.deletedAt}
                    />
                  ) : (
                    <FieldInput
                      def={f}
                      id={`item-f-${f.key}`}
                      value={currentValues[f.key]}
                      onChange={(v) => setValues({ ...currentValues, [f.key]: v })}
                      referenceOptions={referenceOptions(f.refType)}
                    />
                  )}
                </FormField>
              </div>
            )}
          />
        </form>
        {item && (
          <aside className="editor-side" aria-label="Statut et historique">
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
            {workflow && (
              <section>
                <h3>Statut</h3>
                <StateBadge workflow={workflow} state={item.state} />
                {!item.deletedAt && dirty && (transitions.data?.length ?? 0) > 0 && (
                  <p className="muted small" data-testid="transition-dirty-hint">
                    {dirtyTransitionHint(updateRight)}
                  </p>
                )}
                {!item.deletedAt && (
                  <div className="transitions">
                    {transitions.data?.map((t) => (
                      <div key={t.to} className="transition">
                        <Button
                          size="sm"
                          disabled={busy || (!t.allowed && !saveFirst)}
                          onClick={() => void (saveFirst ? saveThenTransition(t) : doTransition(t))}
                          aria-describedby={t.allowed ? undefined : `why-${t.to}`}
                        >
                          {t.label}
                        </Button>
                        {/* Pendant une saisie non enregistrée, les raisons du noyau portent sur la version enregistrée (R2,
                            MC69-U-4) : elles restent affichées, avec cette mention, et sont relues après l'enregistrement. */}
                        {!t.allowed && dirty && <p className="small muted reasons-note">Selon la version enregistrée :</p>}
                        {!t.allowed && (
                          <ul id={`why-${t.to}`} className="reasons">
                            {t.reasons.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        )}
                        {!t.allowed && t.derogable && (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void (saveFirst ? saveThenTransition(t, true) : doTransition(t, undefined, true))}>
                            Exception justifiée…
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
                          ? `Motif de l’exception justifiée (« ${pendingTransition.option.label} »)`
                          : `Commentaire pour « ${pendingTransition.option.label} »`
                      }
                      htmlFor="transition-comment"
                      required
                      hint={pendingTransition.derogation ? 'L’exception justifiée et les conditions non remplies seront tracées dans l’historique.' : undefined}
                    >
                      <textarea id="transition-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
                    </FormField>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!comment.trim() || busy}
                      onClick={() => void doTransition(pendingTransition.option, comment.trim(), pendingTransition.derogation)}
                    >
                      {pendingTransition.derogation ? 'Passer avec une exception justifiée' : 'Confirmer'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setPendingTransition(null)}>
                      Annuler
                    </Button>
                  </div>
                )}
              </section>
            )}
            {type.traits.includes('meeting') && <HeldParticipants meetingId={item.id} projectId={projectId} />}
            {type.traits.includes('action') && <ChecklistBlock itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} />}
            <CardReuse item={item} def={method.definition} projectId={projectId} items={items} dirty={dirty} onOpenItem={onOpenItem} />
            <CardComments itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} />
            {!type.traits.includes('meeting') && !type.traits.includes('document') && <CardFiles itemId={item.id} projectId={projectId} deleted={!!item.deletedAt} />}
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
                {item.origin.kind === 'import' && (
                  <>
                    <br />
                    Importée depuis {item.origin.sourceLabel}
                  </>
                )}
                {item.origin.kind === 'connector' && (
                  <>
                    <br />
                    Issue d’une synchronisation de connecteur : {item.origin.sourceLabel}
                  </>
                )}
              </p>
              <Badge title="Référence stable, identique dans toutes les vues">{item.ref}</Badge>
            </section>
            <section>
              <h3>Historique</h3>
              {history.data === null && <p className="muted small">Votre compte ne lit pas l’historique de cet élément.</p>}
              <ol className="history-list">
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
    () => callIfAllowed('meetings.get', { meetingId }, projectId),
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

/* ------------------------------------------------------------------ Liste à cocher libre d'une action (P3b, UC-31, RC-15) */
/*
 * Bloc « Liste à cocher » (cases libres, compteur « 2/5 ») : lecture et écritures par `checklist.*`, aucune règle de
 * clôture n'en dépend. Placé ici parce qu'un module d'interface ne peut pas importer un autre module d'interface
 * (`scripts/check-boundaries.mjs`) et que la fiche est le seul point d'accroche.
 */
/** Texte du compteur : « 2/5 », ou « Aucune case » pour une liste vide. */
export function checklistCounter(c: { done: number; total: number }): string {
  return c.total === 0 ? 'Aucune case' : `${c.done}/${c.total}`;
}

function Entry({
  entry,
  index,
  last,
  editable,
  busy,
  run,
}: {
  entry: Checklist['entries'][number];
  index: number;
  last: boolean;
  editable: boolean;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(entry.text);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('checklist.rename', { id: entry.id, text: value }))) setEditing(false);
  };
  return (
    <li data-checklist-entry={entry.text} className="checklist-entry">
      <input
        type="checkbox"
        checked={entry.done}
        disabled={!editable || busy}
        onChange={(e) => void run(() => call('checklist.toggle', { id: entry.id, done: e.target.checked }))}
        aria-label={`Case « ${entry.text} »`}
      />
      {editing ? (
        <form className="input-row" onSubmit={save}>
          <label className="sr-only" htmlFor={`checklist-rename-${entry.id}`}>
            Texte de la case
          </label>
          <input id={`checklist-rename-${entry.id}`} value={value} onChange={(e) => setValue(e.target.value)} maxLength={CHECKLIST_TEXT_MAX} />
          <Button size="sm" variant="primary" type="submit" disabled={busy || !value.trim()}>
            Enregistrer
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setValue(entry.text); setEditing(false); }}>
            Annuler
          </Button>
        </form>
      ) : (
        <>
          <span style={entry.done ? { textDecoration: 'line-through' } : undefined}>{entry.text}</span>
          {entry.done && entry.doneBy && <span className="small muted"> — {entry.doneBy}</span>}
          {editable && (
            <span className="checklist-tools">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(true)} aria-label={`Renommer la case « ${entry.text} »`}>
                Renommer
              </Button>
              <Button size="sm" disabled={busy || index === 0} onClick={() => void run(() => call('checklist.move', { id: entry.id, direction: 'up' }))} aria-label={`Monter la case « ${entry.text} »`}>
                ↑
              </Button>
              <Button size="sm" disabled={busy || last} onClick={() => void run(() => call('checklist.move', { id: entry.id, direction: 'down' }))} aria-label={`Descendre la case « ${entry.text} »`}>
                ↓
              </Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => void run(() => call('checklist.remove', { id: entry.id }))} aria-label={`Retirer la case « ${entry.text} »`}>
                Retirer
              </Button>
            </span>
          )}
        </>
      )}
    </li>
  );
}

function ChecklistBlock({ itemId, projectId, deleted }: { itemId: string; projectId: string; deleted: boolean }) {
  const list = useQuery(
    () => call('checklist.list', { itemId }),
    [itemId],
    (n) => n.some((x) => x.entityId === itemId || x.projectId === projectId),
  );
  // Droit d'écriture : un compte qui ne peut certainement pas écrire ne voit pas les commandes (le refus reste dit par le serveur sinon).
  const right = useQuery(() => permissionFor('checklist.add', projectId), [projectId]);
  const [text, setText] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const editable = !deleted && right.data !== 'no';

  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      list.reload();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('checklist.add', { itemId, text }))) setText('');
  };

  const data = list.data;
  return (
    <section data-testid="checklist-block" aria-labelledby={`checklist-h-${itemId}`}>
      <h3 id={`checklist-h-${itemId}`}>
        Liste à cocher{' '}
        {data && (
          <span className="small muted" data-testid="checklist-counter">
            {checklistCounter(data)}
          </span>
        )}
      </h3>
      <ErrorBanner error={list.error ?? error} />
      {data && data.entries.length === 0 && <p className="small muted">Aucune case. Une liste libre aide à suivre les étapes de l’action ; elle ne bloque aucun changement d’état.</p>}
      {data && data.entries.length > 0 && (
        <ul className="plain-list">
          {data.entries.map((entry, i) => (
            <Entry key={entry.id} entry={entry} index={i} last={i === data.entries.length - 1} editable={editable} busy={busy} run={run} />
          ))}
        </ul>
      )}
      {deleted && <p className="small muted">Action supprimée : sa liste est en lecture seule.</p>}
      {editable && (!data || data.total < CHECKLIST_MAX_ENTRIES) && (
        <form className="input-row" onSubmit={add}>
          <label className="sr-only" htmlFor={`checklist-new-${itemId}`}>
            Nouvelle case
          </label>
          <input id={`checklist-new-${itemId}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={CHECKLIST_TEXT_MAX} placeholder="Nouvelle case…" />
          <Button size="sm" type="submit" disabled={busy || !text.trim()}>
            Ajouter
          </Button>
        </form>
      )}
    </section>
  );
}
