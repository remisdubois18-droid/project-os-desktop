/**
 * Onglet « Propositions » d'un projet (pré-câblage P3-6, D-08) : toutes les propositions du projet, validées par une
 * personne. Création : titre et valeurs proposés, champs obligatoires vides à remplir sur place ; modification : avant et après
 * pour le titre et chaque champ modifié (et valeur actuelle si elle a changé depuis) ; transition : statut de départ et statut
 * visé, note exigée si le workflow demande un commentaire. Une proposition **périmée** (ce qu'elle change a changé depuis, D-584)
 * ne s'accepte pas : elle se rejette. Les propositions de création d'une réunion ou de « Réunion — actions » se valident dans
 * leur écran (alertes propres) ; la réunion est nommée et s'ouvre d'ici. Réunion à la corbeille : son écran ne s'ouvre plus, la proposition
 * reste en attente (elle revient avec la réunion) et peut être rejetée ici, avec un motif comme dans la réunion.
 * Une proposition appliquée par une politique (RC-01, RC-04) est présentée comme telle, jamais comme une validation
 * humaine (revue P3-6).
 */
import { useState } from 'react';
import type { FieldValue, Item, Proposal } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { displayValue, isEmpty, linkedText } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDate } from '../../components/dates';
import { Badge, Button, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { requestMeeting } from '../../shell/menu/meeting-request';
import type { ProjectContext } from '../types';
import { PROPOSAL_SOURCE_LABELS } from './history-text';
import { proposalAlerts } from '../../../core/meetings/similarity';
import { itemReadOnlyReason, itemWritable, projectWritable } from '../../../core/domain/project-writable';
import { joinReasons, plural } from '../../../core/domain/text';
import { CONFIRM_REASON_LABELS, readAssistantHeader } from '../../../core/providers/assistants';
import { askProposalReason, isAskProposal, proposingApp } from '../../../core/providers/ask-proposals';
import { READER_LABELS } from '../../../core/providers/reading/tools';
import { citedPassage } from '../../../core/providers/proposal-excerpt';
import { AlertList } from './AlertList';
import { AssistantExcerpt, RequiredFields, useRequiredAnswers } from './proposal-parts';
import { publishStatusReached } from './status-repeat/status-events';
import { isLinkField, linkedIds } from '../../../core/domain/link-fields';
import './proposals.css';

/**
 * Ce qu'il faut savoir du projet pour montrer et valider une proposition : l'onglet « Propositions » passe le contexte du
 * projet, la conversation avec l'assistant IA le projet, sa méthode et ses éléments (D-324).
 */
export type ProposalScope = Pick<ProjectContext, 'project' | 'method' | 'items'> & Partial<Pick<ProjectContext, 'openItem'>>;

/** Sources dont les propositions de **création** se valident dans un écran dédié (alertes de doublon, contexte). */
const OWN_SCREEN: Record<string, string> = {
  meeting: 'À valider dans l’écran de la réunion.',
  ai: 'À valider dans la rubrique « Assistant IA ».',
};

function stateLabel(ctx: ProposalScope, typeKey: string, state: string | null | undefined): string {
  if (!state) return '—';
  return findWorkflow(ctx.method.definition, typeKey)?.states.find((s) => s.key === state)?.label ?? state;
}

function itemLabel(item: Item | undefined, fallback: string): string {
  return item ? `${item.ref} « ${item.title} »` : `« ${fallback} »`;
}

/** Valeur lisible : libellé d'option, date jj/mm/aaaa, objet référencé par sa référence et son titre. */
function fieldText(ctx: ProposalScope, def: FieldDef | undefined, v: FieldValue | undefined): string {
  if (def && isLinkField(def) && !isEmpty(v ?? null)) {
    return linkedIds(v)
      .map((id) => {
        const ref = ctx.items.find((i) => i.id === id);
        return ref ? `${ref.ref} « ${ref.title} »` : linkedText(id, new Map());
      })
      .join(', ');
  }
  return displayValue(def, v) || '(vide)';
}

/** Texte long (celui d'un courriel, D-1398) : son début, le reste à la demande. */
const LONG_VALUE = 300;
function Value({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (text.length <= LONG_VALUE) return <>{text}</>;
  return (
    <details className="proposal-long" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{open ? <span className="proposal-long-act">Replier le texte</span> : <>{text.slice(0, 160).trimEnd()}… <span className="proposal-long-act">Tout lire</span></>}</summary>
      <p>{text}</p>
    </details>
  );
}

function Details({ p, ctx, target }: { p: Proposal; ctx: ProposalScope; target: Item | undefined }) {
  const type = findType(ctx.method.definition, p.targetTypeKey);
  const def = (key: string) => type?.fields.find((f) => f.key === key);
  const label = (key: string) => def(key)?.label ?? key;
  if (p.kind === 'transition') {
    return (
      <p className="small" data-testid="proposal-transition">
        Changement de statut de {itemLabel(target, p.payload.title)} : <strong>{stateLabel(ctx, p.targetTypeKey, p.expected?.state)}</strong> →{' '}
        <strong>{stateLabel(ctx, p.targetTypeKey, p.toState)}</strong>
        {p.stale && target && <> (statut actuel : {stateLabel(ctx, p.targetTypeKey, target.state)})</>}
      </p>
    );
  }
  if (p.payload.link) {
    const other = ctx.items.find((i) => i.id === p.payload.link!.toId);
    return (
      <p className="small" data-testid="proposal-link">
        Lien à ajouter : {itemLabel(target, p.payload.title)} <strong>{p.payload.link.kind === 'depends_on' ? 'attend' : 'est relié à'}</strong> {other ? itemLabel(other, '') : 'un élément supprimé'}
      </p>
    );
  }
  if (p.kind === 'update') {
    // Proposition périmée : la valeur actuelle est montrée à côté de la valeur attendue (écart visible, ADR-N9).
    const showCurrent = p.stale && !!target;
    const rows: { key: string; name: string; before: string; current: string; after: string }[] = [];
    if (p.expected?.title !== undefined) rows.push({ key: 'title', name: 'Titre', before: p.expected.title, current: target?.title ?? '', after: p.payload.title });
    for (const [k, after] of Object.entries(p.payload.fields)) {
      rows.push({ key: k, name: label(k), before: fieldText(ctx, def(k), p.expected?.fields?.[k]), current: fieldText(ctx, def(k), target?.fields[k]), after: fieldText(ctx, def(k), after) });
    }
    return (
      <>
        <p className="small">Modification de {itemLabel(target, p.payload.title)}</p>
        <table aria-label="Changements proposés" className="table" data-testid="proposal-changes">
          <thead>
            <tr>
              <th scope="col">Champ</th>
              <th scope="col">Avant</th>
              {showCurrent && <th scope="col">Actuel</th>}
              <th scope="col">Après</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.name}</td>
                <td>{r.before}</td>
                {showCurrent && <td>{r.current}</td>}
                <td>{r.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  }
  const fields = Object.entries(p.payload.fields).filter(([, v]) => v !== null && v !== '');
  return (
    <>
      <p className="small">
        Création : {type?.label ?? p.targetTypeKey} « {p.payload.title} »
      </p>
      {fields.length > 0 && (
        <ul className="small">
          {fields.map(([k, v]) => (
            <li key={k}>
              {label(k)} : <Value text={fieldText(ctx, def(k), v)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Transition proposée telle que le workflow la voit maintenant (permise, note exigée, raisons d'un blocage). */
function useTransitionCheck(p: Proposal) {
  const pending = p.kind === 'transition' && p.status === 'pending' && !p.stale && !!p.targetItemId;
  const options = useQuery(() => (pending ? call('items.availableTransitions', { id: p.targetItemId! }) : Promise.resolve([])), [p.id, p.targetItemId, pending]);
  return pending ? options.data?.find((o) => o.to === p.toState) : undefined;
}

/** Réunion d'où vient la proposition. Absente des éléments du projet, elle est lue à part : elle est sans doute à la corbeille. */
function useSourceMeeting(p: Proposal, ctx: ProposalScope): Item | null {
  const id = p.sourceKind === 'meeting' ? p.sourceId : null;
  const listed = id ? ctx.items.find((i) => i.id === id) : undefined;
  const away = listed ? null : id;
  const read = useQuery(() => (away ? call('items.get', { id: away }) : Promise.resolve(null)), [away]);
  return listed ?? (away ? (read.data ?? null) : null);
}

export function openSourceMeeting(ctx: Pick<ProjectContext, 'project' | 'showTab'>, meetingId: string): void {
  requestMeeting(ctx.project.id, meetingId);
  ctx.showTab('meetings');
}

/** Vrai si l'élément a déjà tout ce que propose une proposition périmée : la personne l'a fait elle-même entre-temps. */
function alreadyDone(p: Proposal, target: Item | undefined): boolean {
  if (!target || target.deletedAt) return false;
  if (p.kind === 'transition') return target.state === p.toState;
  const same = (k: string) => JSON.stringify(target.fields[k] ?? null) === JSON.stringify(p.payload.fields[k] ?? null);
  return (p.expected?.title === undefined || target.title === p.payload.title) && Object.keys(p.payload.fields).every(same);
}

/**
 * Une proposition : détail, source, et pour une proposition en attente, note, « Accepter » et « Rejeter ». `onOpenMeeting` : absent hors
 * de la page du projet (conversation avec l'assistant). `pending` : propositions en attente du projet, pour signaler le doublon d'une
 * création proposée dans une conversation (les éléments du projet le sont toujours).
 */
export function ProposalRow({ p, ctx, onDone, onOpenMeeting, pending = [] }: { p: Proposal; ctx: ProposalScope; onDone: () => void; onOpenMeeting?: (meetingId: string) => void; pending?: Proposal[] }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const check = useTransitionCheck(p);
  const meeting = useSourceMeeting(p, ctx);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      onDone();
    } catch (e) {
      const lines = [String((e as Error).message)];
      if (e instanceof ApiError) lines.push(...e.issues.map((i) => i.message), ...e.reasons);
      toast.error('Action impossible', lines);
    } finally {
      setBusy(false);
    }
  };
  const accept = async () => {
    // Une note écrite par la personne passe devant ; un changement de statut n'en reçoit jamais une à sa place.
    const auto = [toConfirm ? `Confirmé après la séance (${toConfirm})` : null, alerts.length > 0 ? `Acceptée après vérification de ${plural(alerts.length, 'alerte', 'alertes')}` : null].filter(Boolean).join(' ; ');
    const said = note.trim() || auto;
    const { item } = await call('proposals.accept', { id: p.id, ...(said ? { note: said } : {}), ...(answers.fields ? { overrides: { fields: answers.fields } } : {}) });
    // Une action qui se répète avance d'où qu'on la termine (D-564).
    if (p.kind === 'transition') publishStatusReached({ projectId: item.projectId, itemId: item.id, state: item.state });
  };
  const target = p.targetItemId ? ctx.items.find((i) => i.id === p.targetItemId) : undefined;
  const heading = p.kind === 'create' ? p.payload.title : itemLabel(target, p.payload.title);
  // Une proposition née d'une conversation avec l'assistant IA se valide ici comme ailleurs (D-324).
  const fromConversation = isAskProposal(p);
  const app = proposingApp(p);
  const own = p.kind === 'create' && !fromConversation ? OWN_SCREEN[p.sourceKind] : undefined;
  // Mandat D-288, r4-propositions : une proposition d'assistant « à confirmer » ne s'accepte qu'après un second geste.
  const header = readAssistantHeader(p);
  const toConfirm = header?.confirm ? `${CONFIRM_REASON_LABELS[header.confirm]}${header.keptDate ? `, date retenue « ${header.keptDate} »` : ''}` : null;
  const [confirming, setConfirming] = useState(false);
  const meetingDay = meeting && meetingDate(ctx.method.definition, meeting);
  // Réunion à la corbeille : plus d'écran où valider ; seul le rejet reste possible, avec le droit et le motif demandés dans la réunion.
  const orphan = own !== undefined && !!meeting?.deletedAt;
  const editable = itemWritable(ctx.project, ctx.method.definition, p.targetTypeKey);
  // Déposée sur ce poste (D-1141) : la refuser n'écrit rien dans le projet, même clôturé.
  const mayAnswer = orphan ? projectWritable(ctx.project, 'reunions') : !own && (editable || p.onlyHere === true);
  const answers = useRequiredAnswers(p, ctx.method.definition);
  const alerts =
    p.kind === 'create' && p.status === 'pending' && fromConversation
      ? proposalAlerts({ method: ctx.method.definition, targetTypeKey: p.targetTypeKey, title: p.payload.title, items: ctx.items, pendingProposals: pending, selfProposalId: p.id })
      : [];
  const noteRequired = orphan || !!check?.commentRequired;
  const missing = (check?.ask ?? []).filter((a) => a.required && isEmpty(target?.fields[a.field]));
  const askedLabels = missing.map((a) => `« ${(target && findType(ctx.method.definition, target.typeKey)?.fields.find((f) => f.key === a.field)?.label) ?? a.field} »`);
  const blocked = check && !check.allowed ? check.reasons : missing.length ? [`Remplissez d’abord ${askedLabels.join(', ')} dans la fiche de l’élément.`] : [];
  return (
    <li className="cockpit-entry" data-testid="proposal" data-kind={p.kind} data-status={p.status}>
      <div>
        <strong>{heading}</strong> <Badge>{PROPOSAL_SOURCE_LABELS[p.sourceKind] ?? p.sourceKind}</Badge>{' '}
        {p.stale && <Badge tone="warning">{p.payload.link ? 'Lien impossible' : 'Périmée'}</Badge>}
      </div>
      {p.stale && p.status === 'pending' && (
        <p className="small" role="note">
          {p.payload.link
            ? 'Ces deux éléments sont déjà reliés, ce lien formerait une boucle, ou l’un des deux a été supprimé. La proposition ne peut pas être acceptée : rejetez-la.'
            : alreadyDone(p, target)
            ? 'Ce changement est déjà fait dans l’élément : vous pouvez rejeter la proposition.'
            : 'Ce que la proposition change a été modifié depuis, ou l’élément a été supprimé : elle ne peut plus être acceptée. Rejetez-la ; une nouvelle proposition peut être faite.'}
        </p>
      )}
      <Details p={p} ctx={ctx} target={target} />
      {p.sourceLabel && !app && <p className="small">Source : {p.sourceLabel}</p>}
      {meeting && (
        <p className="small" data-testid="proposal-meeting">
          Réunion : {meeting.ref} « {meeting.title} »{meetingDay && `, ${formatDate(meetingDay)}`}
          {meeting.deletedAt && ' (à la corbeille)'}{' '}
          {!meeting.deletedAt && onOpenMeeting && (
            <Button size="sm" aria-label={`Ouvrir la réunion ${meeting.ref} — ${heading}`} onClick={() => onOpenMeeting(meeting.id)}>
              Ouvrir la réunion
            </Button>
          )}
        </p>
      )}
      {fromConversation ? (
        <>
          {askProposalReason(p) && (
            <p className="small muted" data-testid="proposal-reason">
              Pourquoi, selon {app ? READER_LABELS[app] : 'l’assistant'} : {askProposalReason(p)}
            </p>
          )}
          <p className="small muted" role="note">
            {app ? `Proposé depuis l’application ${READER_LABELS[app]}.` : 'Proposé par l’assistant IA dans une conversation.'} Vérifiez avant de valider : rien n’est appliqué sans vous.
          </p>
        </>
      ) : (
        <>
          {p.sourceExcerpt && (
            <div className="small muted">
              {p.sourceKind !== 'ai' ? 'Extrait : ' : citedPassage(p.sourceExcerpt) ? '' : 'Justification de l’assistant : '}
              {p.sourceKind === 'ai' ? <AssistantExcerpt p={p} /> : p.sourceExcerpt}
            </div>
          )}
          {p.sourceKind === 'ai' && <p className="small muted" role="note">Vérifiez le passage dans sa source avant de valider. Une citation retrouvée ne prouve pas que l’action en découle ; les anciennes propositions peuvent contenir une citation non vérifiée.</p>}
        </>
      )}
      <p className="small muted">
        {p.onlyHere && app ? `Déposée par ${READER_LABELS[app]}` : `Proposée par ${p.createdBy}`} le {formatDateTime(p.createdAt)}
      </p>
      {p.status === 'pending' && !orphan && !editable && <p className="small muted" data-testid="proposal-read-only">{itemReadOnlyReason(ctx.project, ctx.method.definition, p.targetTypeKey)}</p>}
      {p.status === 'pending' && own && (orphan || editable) && (
        <p className="small muted">
          {orphan ? `Cette réunion est à la corbeille. Restaurez-la pour valider la proposition${mayAnswer ? ', ou rejetez la proposition ici, avec un motif' : ''}.` : own}
        </p>
      )}
      <AlertList alerts={alerts} ctx={ctx} />
      {blocked.length > 0 && (
        <p className="small" data-testid="proposal-blocked">
          Changement de statut actuellement bloqué : {joinReasons(blocked).replace(/\.?$/, '.')}{' '}
          {check?.derogable
            ? 'Une exception justifiée ne se fait pas par une proposition : rejetez-la, puis changez le statut depuis la fiche de l’élément.'
            : 'La proposition ne peut pas être acceptée tant que ces conditions ne sont pas remplies.'}
        </p>
      )}
      {p.status === 'pending' && !own && editable && <RequiredFields p={p} ctx={ctx} answers={answers} />}
      {p.status === 'pending' && mayAnswer && (
        <div className="input-row">
          <input
            aria-label={`${orphan ? 'Motif du rejet' : 'Note de décision'} — ${heading}`}
            placeholder={orphan ? 'Motif du rejet (obligatoire)' : noteRequired ? 'Note obligatoire (commentaire exigé par les statuts du type)' : 'Note (facultative)'}
            required={noteRequired}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {!p.stale && !orphan && editable && (
            <Button
              size="sm"
              variant="primary"
              aria-label={`Accepter la proposition — ${heading}`}
              disabled={busy || blocked.length > 0 || answers.incomplete || (noteRequired && !note.trim())}
              onClick={() => ((toConfirm || alerts.length > 0) && !confirming ? setConfirming(true) : void act(accept, 'Proposition acceptée'))}
            >
              {!confirming ? 'Accepter' : toConfirm ? 'Je confirme : accepter' : alerts.length > 0 ? 'J’ai vérifié : accepter' : 'Accepter'}
            </Button>
          )}
          {alerts.length > 0 && confirming && <span className="small">{plural(alerts.length, 'alerte signalée', 'alertes signalées')} ci-dessus : confirmez que vous les avez vérifiées.</span>}
          {toConfirm && confirming && <span className="small">Ce point n’a pas été arrêté en séance ({toConfirm}) : acceptez-le seulement si vous le confirmez.</span>}
          <Button
            size="sm"
            aria-label={`Rejeter la proposition — ${heading}`}
            disabled={busy || (orphan && !note.trim())}
            onClick={() => void act(() => call('proposals.reject', { id: p.id, ...(note.trim() ? { note: note.trim() } : {}) }), 'Proposition rejetée')}
          >
            Rejeter
          </Button>
        </div>
      )}
      {p.status !== 'pending' && (
        <p className="small muted">
          {p.decisionMode === 'policy'
            ? `Appliquée par la politique « ${p.decisionRef ?? ''} » (par ${p.decidedBy ?? ''})`
            : `${p.status === 'accepted' ? 'Acceptée' : 'Rejetée'} par ${p.decidedBy ?? ''}`}{' '}
          le {p.decidedAt ? formatDateTime(p.decidedAt) : ''}
          {p.decisionNote ? ` — « ${p.decisionNote} »` : ''}
        </p>
      )}
    </li>
  );
}

export function ProposalsTab({ ctx }: { ctx: ProjectContext }) {
  const proposals = useQuery(
    () => call('proposals.list', { projectId: ctx.project.id }),
    [ctx.project.id],
    (n) => n.some((x) => x.projectId === ctx.project.id),
  );
  if (proposals.error) return <ErrorBanner error={proposals.error} />;
  if (!proposals.data) return <Spinner />;
  const openMeeting = (meetingId: string) => openSourceMeeting(ctx, meetingId);
  const pending = proposals.data.filter((p) => p.status === 'pending');
  const decided = proposals.data.filter((p) => p.status !== 'pending').reverse();
  return (
    <section aria-label="Propositions du projet">
      <h2>Propositions à valider ({pending.length})</h2>
      {pending.length === 0 ? (
        <p className="muted">Aucune proposition en attente.</p>
      ) : (
        <ul className="cockpit-list">
          {pending.map((p) => (
            <ProposalRow key={p.id} p={p} ctx={ctx} pending={pending} onDone={() => proposals.reload()} onOpenMeeting={openMeeting} />
          ))}
        </ul>
      )}
      {decided.length > 0 && (
        <>
          <h2>Propositions traitées ({decided.length})</h2>
          <ul className="cockpit-list">
            {decided.map((p) => (
              <ProposalRow key={p.id} p={p} ctx={ctx} onDone={() => proposals.reload()} onOpenMeeting={openMeeting} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
