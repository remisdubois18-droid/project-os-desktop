/**
 * Phases et jalons (UC-09, UC-20) : phase courante, livrables attendus, prérequis contrôlés avec explications,
 * décision humaine (validation, réserves, refus, dérogation motivée) et historique des décisions.
 */
import { useState } from 'react';
import type { CheckResult, MilestoneDecision, MilestoneDecisionKind, PhaseOverview } from '../../../core/contracts/entities';
import { findType } from '../../../core/domain/method-model';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { StateBadge } from './StateBadge';
import { findWorkflow } from '../../../core/domain/method-model';

export const DECISION_LABELS: Record<MilestoneDecisionKind, string> = {
  approved: 'Validé',
  approved_with_reserves: 'Validé avec réserves',
  rejected: 'Refusé',
  derogation: 'Passage par dérogation',
};

export function PhaseStepper({ overview }: { overview: PhaseOverview }) {
  return (
    <ol className="phase-stepper" aria-label="Phases du projet">
      {overview.phases.map((p, i) => (
        <li key={p.key} className={`phase-step phase-${p.status}`} aria-current={p.status === 'active' ? 'step' : undefined}>
          <span className="phase-index">{p.status === 'passed' ? '✓' : i + 1}</span>
          <span className="phase-label">{p.label}</span>
          <span className="sr-only">{p.status === 'passed' ? '(passée)' : p.status === 'active' ? '(en cours)' : '(à venir)'}</span>
        </li>
      ))}
    </ol>
  );
}

export function CheckList({ checks, ctx }: { checks: CheckResult[]; ctx: ProjectContext }) {
  if (checks.length === 0) return <p className="muted small">Aucun prérequis défini : la décision est laissée à l’appréciation du décideur.</p>;
  return (
    <ul className="check-list">
      {checks.map((c, i) => (
        <li key={i} className={c.ok ? 'check-ok' : 'check-ko'}>
          <span className="check-icon" aria-hidden="true">{c.ok ? '✓' : '✗'}</span>
          <div>
            <strong>{c.message}</strong> <span className="small muted">{c.ok ? 'Rempli' : 'Non rempli'} — {c.detail}</span>
            {c.failing.length > 0 && (
              <ul className="check-failing">
                {c.failing.map((f) => (
                  <li key={f.id}>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(f.id)}>
                      <span className="ref">{f.ref}</span> {f.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function DecisionHistory({ decisions, label }: { decisions: MilestoneDecision[]; label: (d: MilestoneDecision) => string }) {
  if (decisions.length === 0) return <p className="muted small">Aucune décision enregistrée.</p>;
  return (
    <ul className="decision-history">
      {decisions.map((d) => (
        <li key={d.id}>
          <Badge tone={d.kind === 'rejected' ? 'warning' : d.kind === 'derogation' ? 'warning' : 'success'}>{DECISION_LABELS[d.kind]}</Badge> {label(d)} —{' '}
          {d.decidedBy}, {formatDateTime(d.decidedAt)}
          {d.comment && <div className="small">Motif / commentaire : « {d.comment} »</div>}
          {d.reserves && <div className="small">Réserves : « {d.reserves} »</div>}
          {d.checks.some((c) => !c.ok) && (
            <div className="small muted">Prérequis non remplis au moment de la décision : {d.checks.filter((c) => !c.ok).map((c) => c.message).join(' ; ')}</div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DecisionDialog({
  title,
  kinds,
  onSubmit,
  onClose,
  commentLabel,
  commentAlwaysRequired,
}: {
  title: string;
  kinds: MilestoneDecisionKind[];
  onSubmit: (kind: MilestoneDecisionKind, comment: string, reserves: string) => Promise<void>;
  onClose: () => void;
  commentLabel?: string;
  commentAlwaysRequired?: boolean;
}) {
  const [kind, setKind] = useState<MilestoneDecisionKind>(kinds[0]!);
  const [comment, setComment] = useState('');
  const [reserves, setReserves] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const commentRequired = commentAlwaysRequired || kind === 'rejected' || kind === 'derogation';
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(kind, comment.trim(), reserves.trim());
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={busy || (commentRequired && !comment.trim()) || (kind === 'approved_with_reserves' && !reserves.trim())}
            onClick={() => void submit()}
          >
            Enregistrer la décision
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <fieldset className="decision-kinds">
        <legend>Décision</legend>
        {kinds.map((k) => (
          <label key={k} className="checkbox">
            <input type="radio" name="decision-kind" checked={kind === k} onChange={() => setKind(k)} />
            {DECISION_LABELS[k]}
          </label>
        ))}
      </fieldset>
      {kind === 'approved_with_reserves' && (
        <FormField label="Réserves" htmlFor="decision-reserves" required>
          <textarea id="decision-reserves" rows={2} value={reserves} onChange={(e) => setReserves(e.target.value)} />
        </FormField>
      )}
      <FormField
        label={commentLabel ?? (kind === 'derogation' ? 'Motif de la dérogation' : kind === 'rejected' ? 'Motif du refus' : 'Commentaire')}
        htmlFor="decision-comment"
        required={commentRequired}
        hint="Enregistré avec votre nom et la date ; la décision ne pourra plus être modifiée."
      >
        <textarea id="decision-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </FormField>
    </Modal>
  );
}

export function PhasesTab({ ctx }: { ctx: ProjectContext }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  const overview = useQuery(() => call('phases.overview', { projectId: ctx.project.id }), [ctx.project.id], concerns);
  const [deciding, setDeciding] = useState(false);
  const def = ctx.method.definition;
  const o = overview.data;
  if (!o) return overview.error ? <ErrorBanner error={overview.error} /> : <Spinner />;
  const phaseDef = def.phases.find((p) => p.key === o.current);
  const deliverables = phaseDef ? ctx.items.filter((i) => i.phase === phaseDef.key && (phaseDef.deliverableTypes ?? []).includes(i.typeKey)) : [];
  const kinds: MilestoneDecisionKind[] = [...(o.canApprove ? (['approved', 'approved_with_reserves'] as const) : []), 'rejected', ...(o.derogable && !o.canApprove ? (['derogation'] as const) : [])];
  const labelOf = (key: string | null) => def.phases.find((p) => p.key === key)?.label ?? key ?? '';

  return (
    <div className="phases-tab">
      {!phaseDef ? (
        <EmptyState title="Toutes les phases sont passées">Le projet peut être clôturé depuis la fiche projet.</EmptyState>
      ) : (
        <section className="card" aria-labelledby="current-phase-title">
          <h2 id="current-phase-title">Phase en cours : {phaseDef.label}</h2>
          {phaseDef.description && <p className="muted">{phaseDef.description}</p>}
          {(phaseDef.deliverableTypes ?? []).length > 0 && (
            <>
              <h3>Éléments attendus dans la phase</h3>
              {deliverables.length === 0 ? (
                <p className="muted small">
                  Aucun élément ({(phaseDef.deliverableTypes ?? []).map((k) => findType(def, k)?.pluralLabel ?? k).join(', ')}) rattaché à cette phase pour l’instant.
                </p>
              ) : (
                <ul className="cockpit-list">
                  {deliverables.map((i) => (
                    <li key={i.id} className="cockpit-entry">
                      <span>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                          <span className="ref">{i.ref}</span> {i.title}
                        </button>{' '}
                        <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <h3>Jalon : {o.milestoneLabel}</h3>
          <CheckList checks={o.checks} ctx={ctx} />
          {ctx.project.status === 'active' && (
            <p>
              <Button variant="primary" onClick={() => setDeciding(true)}>
                Décider le jalon…
              </Button>
              {!o.canApprove && <span className="small muted"> {o.derogable ? 'Validation impossible sans dérogation motivée.' : 'Validation impossible tant que les prérequis ne sont pas remplis.'}</span>}
            </p>
          )}
        </section>
      )}
      <section className="card">
        <h2>Décisions de jalon</h2>
        <DecisionHistory decisions={o.decisions} label={(d) => `jalon « ${labelOf(d.phaseKey)} »`} />
      </section>
      {deciding && phaseDef && (
        <DecisionDialog
          title={`Jalon « ${o.milestoneLabel} »`}
          kinds={kinds}
          onClose={() => setDeciding(false)}
          onSubmit={async (kind, comment, reserves) => {
            await call('phases.decide', {
              projectId: ctx.project.id,
              rev: ctx.project.rev,
              phaseKey: phaseDef.key,
              kind,
              ...(comment ? { comment } : {}),
              ...(reserves ? { reserves } : {}),
            });
            toast.success(`Décision enregistrée : ${DECISION_LABELS[kind]}`);
          }}
        />
      )}
    </div>
  );
}
