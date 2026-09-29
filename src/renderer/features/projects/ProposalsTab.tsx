/**
 * Onglet « Propositions » d'un projet (pré-câblage P3-6, D-08) : toutes les propositions du projet, validées par une
 * personne. Création : titre et valeurs proposés ; modification : avant et après pour le titre et chaque champ modifié ;
 * transition : état de départ et état visé. Une proposition **périmée** (l'objet a changé depuis) ne s'accepte pas : elle
 * se rejette. Les propositions d'une réunion ou d'un assistant se valident dans leur écran (alertes propres).
 */
import { useState } from 'react';
import type { FieldValue, Proposal } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { PROPOSAL_SOURCE_LABELS } from './history-text';

/** Sources dont les propositions se valident dans un écran dédié (alertes de doublon, contexte de la source). */
const OWN_SCREEN: Record<string, string> = {
  meeting: 'À valider dans l’écran de la réunion.',
  ai: 'À valider dans l’onglet « Assistants ».',
};

function stateLabel(ctx: ProjectContext, typeKey: string, state: string | null | undefined): string {
  if (!state) return '—';
  return findWorkflow(ctx.method.definition, typeKey)?.states.find((s) => s.key === state)?.label ?? state;
}

function Details({ p, ctx }: { p: Proposal; ctx: ProjectContext }) {
  const type = findType(ctx.method.definition, p.targetTypeKey);
  const label = (key: string) => type?.fields.find((f) => f.key === key)?.label ?? key;
  const value = (key: string, v: FieldValue | undefined) => displayValue(type?.fields.find((f) => f.key === key), v) || '(vide)';
  const target = p.targetItemId ? ctx.items.find((i) => i.id === p.targetItemId) : undefined;
  if (p.kind === 'transition') {
    return (
      <p className="small" data-testid="proposal-transition">
        Changement d’état de {target ? `${target.ref} « ${target.title} »` : `« ${p.payload.title} »`} :{' '}
        <strong>{stateLabel(ctx, p.targetTypeKey, p.expected?.state)}</strong> → <strong>{stateLabel(ctx, p.targetTypeKey, p.toState)}</strong>
      </p>
    );
  }
  if (p.kind === 'update') {
    const rows: { key: string; name: string; before: string; after: string }[] = [];
    if (p.expected?.title !== undefined) rows.push({ key: 'title', name: 'Titre', before: p.expected.title, after: p.payload.title });
    for (const [k, after] of Object.entries(p.payload.fields)) rows.push({ key: k, name: label(k), before: value(k, p.expected?.fields?.[k]), after: value(k, after) });
    return (
      <>
        <p className="small">Modification de {target ? `${target.ref} « ${target.title} »` : `« ${p.payload.title} »`}</p>
        <table className="table" data-testid="proposal-changes">
          <thead>
            <tr>
              <th scope="col">Champ</th>
              <th scope="col">Avant</th>
              <th scope="col">Après</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.name}</td>
                <td>{r.before}</td>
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
              {label(k)} : {value(k, v)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ProposalRow({ p, ctx, onDone }: { p: Proposal; ctx: ProjectContext; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      onDone();
    } catch (e) {
      toast.error('Action impossible', [String((e as Error).message)]);
    } finally {
      setBusy(false);
    }
  };
  const own = OWN_SCREEN[p.sourceKind];
  const editable = ctx.project.status === 'active';
  return (
    <li className="cockpit-entry" data-testid="proposal" data-kind={p.kind}>
      <div>
        <strong>{p.payload.title}</strong>{' '}
        <Badge>{PROPOSAL_SOURCE_LABELS[p.sourceKind] ?? p.sourceKind}</Badge>{' '}
        {p.stale && (
          <Badge tone="warning" title="L’objet a changé depuis la proposition : elle ne peut plus être acceptée.">
            Périmée
          </Badge>
        )}
      </div>
      <Details p={p} ctx={ctx} />
      {p.sourceExcerpt && <p className="small muted">Extrait : « {p.sourceExcerpt} »</p>}
      <p className="small muted">
        Proposée par {p.createdBy} le {formatDateTime(p.createdAt)}
      </p>
      {p.status === 'pending' && own && <p className="small muted">{own}</p>}
      {p.status === 'pending' && !own && editable && (
        <div className="input-row">
          <input aria-label="Note de décision" placeholder="Note (facultative)" value={note} onChange={(e) => setNote(e.target.value)} />
          {!p.stale && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void act(() => call('proposals.accept', { id: p.id, ...(note.trim() ? { note: note.trim() } : {}) }), 'Proposition acceptée')}>
              Accepter
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => void act(() => call('proposals.reject', { id: p.id, ...(note.trim() ? { note: note.trim() } : {}) }), 'Proposition rejetée')}>
            Rejeter
          </Button>
        </div>
      )}
      {p.status !== 'pending' && (
        <p className="small muted">
          {p.status === 'accepted' ? 'Acceptée' : 'Rejetée'} par {p.decidedBy} le {p.decidedAt ? formatDateTime(p.decidedAt) : ''}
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
            <ProposalRow key={p.id} p={p} ctx={ctx} onDone={() => proposals.reload()} />
          ))}
        </ul>
      )}
      {decided.length > 0 && (
        <>
          <h2>Propositions traitées ({decided.length})</h2>
          <ul className="cockpit-list">
            {decided.map((p) => (
              <ProposalRow key={p.id} p={p} ctx={ctx} onDone={() => proposals.reload()} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
