/**
 * Fiche d'un objet (création ou modification) : champs configurés, statut et transitions
 * expliquées, provenance et historique. Même fiche quelle que soit la vue d'origine (UC-16).
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { FieldValue, HistoryEvent, Item, MethodVersionRecord, TransitionOption } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { applyFormulas } from '../../../core/domain/expressions';
import { displayValue } from '../../../core/domain/fields';
import { findState, findType, findWorkflow, formSections } from '../../../core/domain/method-model';
import { evaluateRules } from '../../../core/domain/rules';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { moduleSummary, PROPOSAL_SOURCE_LABELS } from './history-text';
import { FormSections } from './FormSections';
import { StateBadge } from './StateBadge';
import { ATTENDANCE_LABELS } from '../../components/attendance';
import { callIfAllowed, permissionFor, type Permission } from '../../components/permissions';
import { plural } from '../../components/text';

export type EditorTarget = { mode: 'create'; typeKey: string; preset?: { title?: string; fields?: Record<string, unknown> } } | { mode: 'edit'; itemId: string };


function describeEvent(ev: HistoryEvent, type: ObjectTypeDef | undefined, method: MethodVersionRecord, typeKey: string): string {
  const summary = moduleSummary(ev);
  if (summary) return summary;
  const wf = findWorkflow(method.definition, typeKey);
  const label = (field: string) => (field === 'title' ? 'Titre' : type?.fields.find((f) => `fields.${f.key}` === field)?.label ?? field);
  const value = (field: string, v: unknown) => {
    if (v === null || v === undefined || v === '') return '(vide)';
    if (field === 'state') return findState(wf, String(v))?.label ?? String(v);
    const def = type?.fields.find((f) => `fields.${f.key}` === field);
    return displayValue(def, v as FieldValue) || String(v);
  };
  switch (ev.action) {
    case 'created':
      return 'Création';
    case 'transitioned': {
      const c = ev.changes[0];
      const data = ev.data as { comment?: string; derogation?: { reason: string } } | null;
      if (data?.derogation) return `Statut : ${value('state', c?.before)} → ${value('state', c?.after)} — dérogation : « ${data.derogation.reason} »`;
      return `Statut : ${value('state', c?.before)} → ${value('state', c?.after)}${data?.comment ? ` — « ${data.comment} »` : ''}`;
    }
    case 'updated':
      return ev.changes.map((c) => `${label(c.field)} : ${value(c.field, c.before)} → ${value(c.field, c.after)}`).join(' ; ');
    case 'deleted':
      return 'Suppression';
    case 'restored':
      return 'Restauration';
    case 'migrated':
    case 'migration_reverted': {
      const d = ev.data as { fromVersion?: string; toVersion?: string } | null;
      const what = ev.changes.map((c) => `${label(c.field)} : ${value(c.field, c.before)} → ${value(c.field, c.after)}`).join(' ; ');
      return `${ev.action === 'migrated' ? `Migration ${d?.fromVersion ?? ''} → ${d?.toVersion ?? ''}` : 'Annulation de migration'}${what ? ` (${what})` : ''}`;
    }
    default:
      return ev.action;
  }
}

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
  // Historique de l'élément : lu seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const history = useQuery(() => (item ? callIfAllowed('history.list', { entityId: item.id, limit: 50 }, projectId) : Promise.resolve([] as HistoryEvent[])), [item?.id, item?.rev]);

  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const referenceOptions = (refType: string | undefined) =>
    items.filter((i) => i.typeKey === refType && i.id !== item?.id).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));

  if (!type) {
    return (
      <Modal title="Élément" onClose={onClose}>
        {existing.loading ? 'Chargement…' : <ErrorBanner error={existing.error ?? { message: 'Type inconnu dans la méthode du projet.' }} />}
      </Modal>
    );
  }

  // Saisie non enregistrée (R2) : les conditions d'un changement de statut sont évaluées par le noyau sur l'élément
  // enregistré ; un bouton de statut enregistre alors d'abord la saisie, puis vérifie à nouveau, sans fermer la fiche.
  const dirty = target.mode === 'edit' && (title !== null || values !== null || phase !== undefined);
  const saveFirst = saveBeforeTransition(dirty, updateRight);

  /** Enregistre la saisie ; rend l'élément enregistré, ou `null` (erreur affichée). La fiche reste ouverte. */
  const persist = async (): Promise<Item | null> => {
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
      return null;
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
    if (!window.confirm(`Supprimer ${item.ref} « ${item.title} » ? L’élément restera visible dans l’historique.${warning}`)) return;
    try {
      await call('items.delete', { id: item.id, rev: item.rev });
      toast.success(`Suppression enregistrée : ${item.ref}`);
      onClose();
    } catch (err) {
      setError(toApiError(err));
    }
  };

  const heading = target.mode === 'create' ? `${type.label} — création` : item ? `${item.ref} — ${item.title}` : type.label;

  return (
    <Modal
      title={heading}
      onClose={onClose}
      wide
      footer={
        <>
          {item && !item.deletedAt && (
            <Button variant="danger" onClick={() => void remove()} className="footer-left">
              Supprimer
            </Button>
          )}
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="item-form" disabled={busy || !currentTitle.trim() || (target.mode === 'edit' && !item)}>
            {target.mode === 'create' ? 'Créer' : 'Enregistrer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {item?.deletedAt && <div className="banner banner-warning">Cet élément a été supprimé le {formatDateTime(item.deletedAt)}.</div>}
      <div className="editor">
        <form id="item-form" className="editor-main" onSubmit={save}>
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
                  <FieldInput
                    def={f}
                    id={`item-f-${f.key}`}
                    value={currentValues[f.key]}
                    onChange={(v) => setValues({ ...currentValues, [f.key]: v })}
                    referenceOptions={referenceOptions(f.refType)}
                  />
                </FormField>
              </div>
            )}
          />
        </form>
        {item && (
          <aside className="editor-side" aria-label="Statut et historique">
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
                            Déroger…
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
                          ? `Justification de la dérogation (« ${pendingTransition.option.label} »)`
                          : `Commentaire pour « ${pendingTransition.option.label} »`
                      }
                      htmlFor="transition-comment"
                      required
                      hint={pendingTransition.derogation ? 'La dérogation et les conditions non remplies seront tracées dans l’historique.' : undefined}
                    >
                      <textarea id="transition-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
                    </FormField>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!comment.trim() || busy}
                      onClick={() => void doTransition(pendingTransition.option, comment.trim(), pendingTransition.derogation)}
                    >
                      {pendingTransition.derogation ? 'Déroger' : 'Confirmer'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setPendingTransition(null)}>
                      Annuler
                    </Button>
                  </div>
                )}
              </section>
            )}
            {type.traits.includes('meeting') && <HeldParticipants meetingId={item.id} projectId={projectId} />}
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
                    <span className="small">{describeEvent(ev, type, method, type.key)}</span>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        )}
      </div>
    </Modal>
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
