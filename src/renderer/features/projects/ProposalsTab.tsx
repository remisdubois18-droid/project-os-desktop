/**
 * Onglet « Propositions » d'un projet (pré-câblage P3-6, D-08) : toutes les propositions du projet, validées par une
 * personne. Création : titre et valeurs proposés ; modification : avant et après pour le titre et chaque champ modifié
 * (et valeur actuelle si l'objet a changé depuis) ; transition : état de départ et état visé, note exigée si le
 * workflow demande un commentaire. Une proposition **périmée** (l'objet a changé depuis) ne s'accepte pas : elle se
 * rejette. Les propositions de création d'une réunion ou d'un assistant se valident dans leur écran (alertes propres) ; la réunion est
 * nommée et s'ouvre d'ici. Réunion à la corbeille : son écran ne s'ouvre plus, la proposition reste en attente (elle revient avec la
 * réunion) et peut être rejetée ici, avec un motif comme dans la réunion.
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
import { itemWritable, projectWritable } from '../../../core/domain/project-writable';
import { CONFIRM_REASON_LABELS, readAssistantHeader } from '../../../core/providers/assistants';
import { askProposalReason, isAskProposal } from '../../../core/providers/ask-proposals';

/**
 * Ce qu'il faut savoir du projet pour montrer et valider une proposition : l'onglet « Propositions » passe le contexte du
 * projet, la conversation avec l'assistant IA le projet, sa méthode et ses éléments (D-324).
 */
export type ProposalScope = Pick<ProjectContext, 'project' | 'method' | 'items'>;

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
  if (def?.type === 'reference' && typeof v === 'string' && v) {
    const ref = ctx.items.find((i) => i.id === v);
    return ref ? `${ref.ref} « ${ref.title} »` : linkedText(v, new Map());
  }
  return displayValue(def, v) || '(vide)';
}

function Details({ p, ctx, target }: { p: Proposal; ctx: ProposalScope; target: Item | undefined }) {
  const type = findType(ctx.method.definition, p.targetTypeKey);
  const def = (key: string) => type?.fields.find((f) => f.key === key);
  const label = (key: string) => def(key)?.label ?? key;
  if (p.kind === 'transition') {
    return (
      <p className="small" data-testid="proposal-transition">
        Changement d’état de {itemLabel(target, p.payload.title)} : <strong>{stateLabel(ctx, p.targetTypeKey, p.expected?.state)}</strong> →{' '}
        <strong>{stateLabel(ctx, p.targetTypeKey, p.toState)}</strong>
        {p.stale && target && <> (état actuel : {stateLabel(ctx, p.targetTypeKey, target.state)})</>}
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
              {label(k)} : {fieldText(ctx, def(k), v)}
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

/**
 * Une proposition : détail, source, et pour une proposition en attente, note, « Accepter » et « Rejeter ». `onOpenMeeting` : absent hors
 * de la page du projet (conversation avec l'assistant).
 */
export function ProposalRow({ p, ctx, onDone, onOpenMeeting }: { p: Proposal; ctx: ProposalScope; onDone: () => void; onOpenMeeting?: (meetingId: string) => void }) {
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
  const target = p.targetItemId ? ctx.items.find((i) => i.id === p.targetItemId) : undefined;
  const heading = p.kind === 'create' ? p.payload.title : itemLabel(target, p.payload.title);
  // Une proposition née d'une conversation avec l'assistant IA se valide ici comme ailleurs (D-324).
  const fromConversation = isAskProposal(p);
  const own = p.kind === 'create' && !fromConversation ? OWN_SCREEN[p.sourceKind] : undefined;
  // Mandat D-288, r4-propositions : une proposition d'assistant « à confirmer » ne s'accepte qu'après un second geste.
  const header = readAssistantHeader(p);
  const toConfirm = header?.confirm ? `${CONFIRM_REASON_LABELS[header.confirm]}${header.keptDate ? `, date retenue « ${header.keptDate} »` : ''}` : null;
  const [confirming, setConfirming] = useState(false);
  const meetingDay = meeting && meetingDate(ctx.method.definition, meeting);
  // Réunion à la corbeille : plus d'écran où valider ; seul le rejet reste possible, avec le droit et le motif demandés dans la réunion.
  const orphan = own !== undefined && !!meeting?.deletedAt;
  const mayAnswer = orphan ? projectWritable(ctx.project, 'reunions') : !own && itemWritable(ctx.project, ctx.method.definition, p.targetTypeKey);
  const noteRequired = orphan || !!check?.commentRequired;
  const missing = (check?.ask ?? []).filter((a) => a.required && isEmpty(target?.fields[a.field]));
  const askedLabels = missing.map((a) => `« ${(target && findType(ctx.method.definition, target.typeKey)?.fields.find((f) => f.key === a.field)?.label) ?? a.field} »`);
  const blocked = check && !check.allowed ? check.reasons : missing.length ? [`Remplissez d’abord ${askedLabels.join(', ')} dans la fiche de l’élément.`] : [];
  return (
    <li className="cockpit-entry" data-testid="proposal" data-kind={p.kind} data-status={p.status}>
      <div>
        <strong>{heading}</strong> <Badge>{PROPOSAL_SOURCE_LABELS[p.sourceKind] ?? p.sourceKind}</Badge>{' '}
        {p.stale && <Badge tone="warning">Périmée</Badge>}
      </div>
      {p.stale && p.status === 'pending' && (
        <p className="small" role="note">
          L’élément a changé depuis la proposition : elle ne peut plus être acceptée. Rejetez-la ; une nouvelle proposition peut être faite.
        </p>
      )}
      <Details p={p} ctx={ctx} target={target} />
      {p.sourceLabel && <p className="small">Source : {p.sourceLabel}</p>}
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
              Pourquoi, selon l’assistant : {askProposalReason(p)}
            </p>
          )}
          <p className="small muted" role="note">
            Proposé par l’assistant IA dans une conversation. Vérifiez avant de valider : rien n’est appliqué sans vous.
          </p>
        </>
      ) : (
        <>
          {p.sourceExcerpt && <p className="small muted">{p.sourceKind === 'ai' ? 'Justification de l’assistant : ' : 'Extrait : '}{p.sourceExcerpt}</p>}
          {p.sourceKind === 'ai' && <p className="small muted" role="note">Vérifiez le passage dans sa source avant de valider. Une citation retrouvée ne prouve pas que l’action en découle ; les anciennes propositions peuvent contenir une citation non vérifiée.</p>}
        </>
      )}
      <p className="small muted">
        Proposée par {p.createdBy} le {formatDateTime(p.createdAt)}
      </p>
      {p.status === 'pending' && own && (
        <p className="small muted">
          {orphan ? `Cette réunion est à la corbeille. Restaurez-la pour valider la proposition${mayAnswer ? ', ou rejetez la proposition ici, avec un motif' : ''}.` : own}
        </p>
      )}
      {blocked.length > 0 && (
        <p className="small" data-testid="proposal-blocked">
          Changement d’état actuellement bloqué : {blocked.join(' ; ')}.{' '}
          {check?.derogable
            ? 'Une exception justifiée ne se fait pas par une proposition : rejetez-la, puis changez l’état depuis la fiche de l’élément.'
            : 'La proposition ne peut pas être acceptée tant que ces conditions ne sont pas remplies.'}
        </p>
      )}
      {p.status === 'pending' && mayAnswer && (
        <div className="input-row">
          <input
            aria-label={`${orphan ? 'Motif du rejet' : 'Note de décision'} — ${heading}`}
            placeholder={orphan ? 'Motif du rejet (obligatoire)' : noteRequired ? 'Note obligatoire (commentaire exigé par les statuts du type)' : 'Note (facultative)'}
            required={noteRequired}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {!p.stale && !orphan && (
            <Button
              size="sm"
              variant="primary"
              aria-label={`Accepter la proposition — ${heading}`}
              disabled={busy || blocked.length > 0 || (noteRequired && !note.trim())}
              onClick={() =>
                toConfirm && !confirming
                  ? setConfirming(true)
                  : void act(() => call('proposals.accept', { id: p.id, ...(note.trim() || toConfirm ? { note: note.trim() || `Confirmé après la séance (${toConfirm})` } : {}) }), 'Proposition acceptée')
              }
            >
              {toConfirm && confirming ? 'Je confirme : accepter' : 'Accepter'}
            </Button>
          )}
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
            <ProposalRow key={p.id} p={p} ctx={ctx} onDone={() => proposals.reload()} onOpenMeeting={openMeeting} />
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
