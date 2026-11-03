/**
 * Examen des propositions (UC-33, UC-34, UC-35) : accepter, modifier puis accepter, rejeter avec motif.
 * Rien n'entre au registre sans cette action humaine ; l'objet accepté garde sa provenance.
 */
import { useState, type FormEvent } from 'react';
import type { MeetingDetail, MeetingProposal } from '../../../core/contracts/api/meetings';
import type { FieldValue } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { AlertList } from '../projects/AlertList';
import { useRunner } from './common';
import { plural } from '../../components/text';
import { projectWritable } from '../../../core/domain/project-writable';

function AcceptDialog({ mp, ctx, onClose }: { mp: MeetingProposal; ctx: ProjectContext; onClose: () => void }) {
  const p = mp.proposal;
  const type = findType(ctx.method.definition, p.targetTypeKey);
  const [title, setTitle] = useState(p.payload.title);
  const [values, setValues] = useState<Record<string, FieldValue>>(p.payload.fields);
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(mp.alerts.length === 0);
  const { run, error, busy } = useRunner();
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fields: Record<string, FieldValue> = {};
    for (const f of type?.fields ?? []) {
      const before = p.payload.fields[f.key] ?? null;
      const after = values[f.key] ?? null;
      if (JSON.stringify(before) !== JSON.stringify(after)) fields[f.key] = after === '' ? null : after;
    }
    const r = await run(
      () =>
        call('meetings.acceptProposal', {
          id: p.id,
          overrides: { ...(title.trim() !== p.payload.title ? { title } : {}), fields },
          ...(note.trim() ? { note } : {}),
        }),
      (x) => `Proposition acceptée avec modifications : ${x.item.ref}`,
    );
    if (r) onClose();
  };

  return (
    <Modal
      title={`Modifier puis accepter — ${type?.label ?? p.targetTypeKey}`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-accept" disabled={busy || !title.trim() || !checked}>
            Accepter avec ces modifications
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <AlertList alerts={mp.alerts} ctx={ctx} />
      {mp.alerts.length > 0 && (
        <label className="checkbox">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          J’ai vérifié les alertes ci-dessus
        </label>
      )}
      <form id="meetings-accept" onSubmit={submit}>
        <FormField label={type?.titleLabel ?? 'Intitulé'} htmlFor="meetings-acc-title" required error={issues.get('title')}>
          <input id="meetings-acc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} />
        </FormField>
        <div className="form-grid">
          {(type?.fields ?? []).map((f) => (
            <div key={f.key} className={f.type === 'longtext' || f.type === 'multienum' ? 'span-2' : ''}>
              <FormField label={f.label} htmlFor={`meetings-acc-f-${f.key}`} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                <FieldInput
                  def={f}
                  id={`meetings-acc-f-${f.key}`}
                  value={values[f.key]}
                  onChange={(v) => setValues({ ...values, [f.key]: v })}
                  referenceOptions={ctx.items.filter((i) => i.typeKey === f.refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }))}
                />
              </FormField>
            </div>
          ))}
        </div>
        <FormField label="Note de validation (facultative)" htmlFor="meetings-acc-note">
          <input id="meetings-acc-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </FormField>
      </form>
    </Modal>
  );
}

function PendingCard({ mp, detail, ctx }: { mp: MeetingProposal; detail: MeetingDetail; ctx: ProjectContext }) {
  const p = mp.proposal;
  const def = ctx.method.definition;
  const type = findType(def, p.targetTypeKey);
  const point = detail.agenda.find((a) => a.id === mp.agendaId);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const { run, error, busy } = useRunner();
  const writable = projectWritable(ctx.project);
  const fields = (type?.fields ?? []).filter((f) => p.payload.fields[f.key] !== undefined && p.payload.fields[f.key] !== null);

  const reject = async (e: FormEvent) => {
    e.preventDefault();
    await run(() => call('meetings.rejectProposal', { id: p.id, reason }), 'Proposition rejetée');
  };

  return (
    <li className="meetings-proposal" data-proposal-title={p.payload.title}>
      <div className="meetings-proposal-head">
        <Badge tone="info">Proposition · {type?.label ?? p.targetTypeKey}</Badge>
        <strong>{p.payload.title}</strong>
      </div>
      {fields.length > 0 && (
        <dl className="meetings-fields small">
          {fields.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>{displayValue(f, p.payload.fields[f.key])}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="small muted">
        Proposition de {p.createdBy} le {formatDateTime(p.createdAt)}
        {point ? ` depuis le point « ${point.title} »` : ''}
      </div>
      {p.sourceExcerpt && (
        <blockquote className="meetings-excerpt">
          <span className="sr-only">Extrait source : </span>
          {p.sourceExcerpt}
        </blockquote>
      )}
      <AlertList alerts={mp.alerts} ctx={ctx} />
      <ErrorBanner error={error} />
      {writable && !rejecting && !confirming && (
        <div className="meetings-proposal-tools">
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => (mp.alerts.length > 0 ? setConfirming(true) : void run(() => call('meetings.acceptProposal', { id: p.id }), (r) => `Proposition acceptée : ${r.item.ref}`))}
          >
            Accepter
          </Button>
          <Button size="sm" disabled={busy} onClick={() => setEditing(true)}>
            Modifier puis accepter
          </Button>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => setRejecting(true)}>
            Rejeter
          </Button>
        </div>
      )}
      {confirming && (
        <div className="comment-box" role="group" aria-label="Confirmation de l’acceptation">
          <p className="small">
            {plural(mp.alerts.length, 'alerte signalée', 'alertes signalées')} ci-dessus. L’acceptation créera l’élément officiel : confirmez que vous les avez vérifiées.
          </p>
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => void run(() => call('meetings.acceptProposal', { id: p.id, note: `Acceptée après vérification de ${plural(mp.alerts.length, 'alerte', 'alertes')}` }), (r) => `Proposition acceptée : ${r.item.ref}`)}
          >
            J’ai vérifié : accepter
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            Annuler
          </Button>
        </div>
      )}
      {rejecting && (
        <form className="comment-box" onSubmit={reject}>
          <FormField label="Motif du rejet" htmlFor={`meetings-rej-${p.id}`} required>
            <textarea id={`meetings-rej-${p.id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
          </FormField>
          <Button size="sm" variant="danger" type="submit" disabled={busy || !reason.trim()}>
            Confirmer le rejet
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
            Annuler
          </Button>
        </form>
      )}
      {editing && <AcceptDialog mp={mp} ctx={ctx} onClose={() => setEditing(false)} />}
    </li>
  );
}

export function ReviewPanel({ detail, ctx }: { detail: MeetingDetail; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const pending = detail.proposals.filter((p) => p.proposal.status === 'pending');
  const processed = detail.proposals.filter((p) => p.proposal.status !== 'pending');
  return (
    <div className="meetings-review">
      <section className="meetings-block" aria-labelledby="meetings-pending-h">
        <h3 id="meetings-pending-h">Propositions en attente ({pending.length})</h3>
        {pending.length === 0 ? (
          <EmptyState title="Aucune proposition en attente">Les propositions se font depuis les notes, dans l’étape « Tenue ».</EmptyState>
        ) : (
          <ul className="meetings-proposals">
            {pending.map((mp) => (
              <PendingCard key={mp.proposal.id} mp={mp} detail={detail} ctx={ctx} />
            ))}
          </ul>
        )}
      </section>

      {processed.length > 0 && (
        <section className="meetings-block" aria-labelledby="meetings-processed-h">
          <h3 id="meetings-processed-h">Propositions examinées</h3>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Décision</th>
                <th scope="col">Proposition</th>
                <th scope="col">Examinée par</th>
                <th scope="col">Motif ou note</th>
              </tr>
            </thead>
            <tbody>
              {processed.map(({ proposal: p, resultItem }) => (
                <tr key={p.id} data-proposal-title={p.payload.title}>
                  <td>
                    {p.status === 'accepted' ? <Badge tone="success">Acceptée</Badge> : <Badge tone="warning">Rejetée</Badge>}
                    {resultItem && (
                      <>
                        {' '}
                        <button type="button" className="link-button" onClick={() => ctx.openItem(resultItem.id)}>
                          {resultItem.ref}
                        </button>
                      </>
                    )}
                  </td>
                  <td>
                    [{findType(def, p.targetTypeKey)?.label ?? p.targetTypeKey}] {p.payload.title}
                    {p.sourceExcerpt && <div className="small muted">Extrait source : « {p.sourceExcerpt} »</div>}
                  </td>
                  <td>
                    {p.decidedBy} {p.decidedAt ? `le ${formatDateTime(p.decidedAt)}` : ''}
                    {resultItem?.origin.kind === 'proposal' && resultItem.origin.modified && <div className="small">Modifiée avant validation</div>}
                  </td>
                  <td>{p.decisionNote ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="meetings-block" aria-labelledby="meetings-produced-h">
        <h3 id="meetings-produced-h">Éléments produits par cette réunion ({detail.produced.length})</h3>
        {/* UI-13 : les suites se retrouvent aussi dans « Travail » — même objet, même référence. */}
        <p className="small muted">
          Chaque proposition acceptée devient un élément du projet : on le retrouve dans les vues de la famille « Travail » (actions, décisions…).
        </p>
        {detail.produced.length === 0 ? (
          <p className="muted">Aucun élément accepté pour l’instant.</p>
        ) : (
          <ul className="meetings-produced">
            {detail.produced.map((i) => (
              <li key={i.id} data-item-ref={i.ref}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                  <span className="ref">{i.ref}</span> {i.title}
                </button>{' '}
                <span className="muted small">{findType(def, i.typeKey)?.label}</span> <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
