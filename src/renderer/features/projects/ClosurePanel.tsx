/** Clôture, archivage et réouverture du projet (UC-22). */
import { useState } from 'react';
import type { MilestoneDecisionKind, Project } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { CheckList, DECISION_LABELS, DecisionDialog, DecisionHistory } from './PhasesTab';
import { NoRightNote, usePilotRights } from '../../components/pilot-rights';

export function ClosurePanel({ ctx, project }: { ctx: ProjectContext; project: Project }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === project.id);
  const overview = useQuery(() => call('projects.closureOverview', { id: project.id }), [project.id], concerns);
  const [closing, setClosing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  // Boutons absents quand le refus est certain (PIL-B, D-UC08-3) ; aucun bouton tant que les droits ne sont pas lus.
  const can = usePilotRights(project);
  const o = overview.data;
  if (!o) return null;
  const kinds: MilestoneDecisionKind[] = o.canClose ? ['approved', 'approved_with_reserves'] : o.derogable ? ['derogation'] : [];

  const act = async (fn: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await fn();
      toast.success(message);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  return (
    <section className="card closure-panel" aria-labelledby="closure-title">
      <h2 id="closure-title">
        Clôture du projet{' '}
        {project.status !== 'active' && <Badge tone="warning">{project.status === 'closed' ? 'Clôturé' : 'Archivé'}</Badge>}
      </h2>
      <ErrorBanner error={error} />
      {project.status === 'active' && (
        <>
          {!o.phasesComplete && <p className="small">Toutes les phases doivent d’abord avoir passé leur jalon (onglet « Phases et jalons »).</p>}
          <CheckList checks={o.checks} ctx={ctx} />
          {can?.('projects.close') && (
            <p>
              <Button variant="primary" disabled={kinds.length === 0} onClick={() => setClosing(true)}>
                Clôturer le projet…
              </Button>
              {kinds.length === 0 && <span className="small muted"> Clôture impossible tant que les prérequis ne sont pas remplis.</span>}
            </p>
          )}
          {can && !can('projects.close') && <NoRightNote>Vous pouvez consulter les contrôles de clôture ; vous n’avez pas le droit de clôturer le projet.</NoRightNote>}
        </>
      )}
      {project.status === 'closed' && can && (can('projects.reopen') || can('projects.archive')) && (
        <p className="closure-actions">
          {can('projects.reopen') && <Button onClick={() => setReopening(true)}>Rouvrir le projet…</Button>}
          {can('projects.archive') && (
            <Button onClick={() => void act(() => call('projects.archive', { id: project.id, rev: project.rev }), 'Projet archivé')}>Archiver</Button>
          )}
        </p>
      )}
      {project.status === 'closed' && can && !(can('projects.reopen') && can('projects.archive')) && (
        <NoRightNote>
          {!can('projects.reopen') && !can('projects.archive')
            ? 'Vous n’avez pas le droit de rouvrir ni d’archiver le projet.'
            : !can('projects.reopen')
              ? 'Vous n’avez pas le droit de rouvrir le projet.'
              : 'Vous n’avez pas le droit d’archiver le projet.'}
        </NoRightNote>
      )}
      {project.status === 'archived' && can?.('projects.unarchive') && (
        <p>
          <Button onClick={() => void act(() => call('projects.unarchive', { id: project.id, rev: project.rev }), 'Projet sorti des archives')}>Sortir des archives</Button>
        </p>
      )}
      {project.status === 'archived' && can && !can('projects.unarchive') && <NoRightNote>Vous n’avez pas le droit de sortir le projet des archives.</NoRightNote>}
      <h3>Décisions de clôture</h3>
      <DecisionHistory decisions={o.decisions} label={() => 'clôture'} />
      {closing && (
        <DecisionDialog
          title="Clôturer le projet"
          kinds={kinds}
          commentLabel="Bilan de clôture"
          commentAlwaysRequired
          onClose={() => setClosing(false)}
          onSubmit={async (kind, comment, reserves) => {
            if (kind === 'rejected') return;
            await call('projects.close', { id: project.id, rev: project.rev, kind, comment, ...(reserves ? { reserves } : {}) });
            toast.success(`Projet clôturé (${DECISION_LABELS[kind].toLowerCase()})`);
          }}
        />
      )}
      {reopening && (
        <Modal
          title="Rouvrir le projet"
          onClose={() => setReopening(false)}
          footer={
            <>
              <Button onClick={() => setReopening(false)}>Annuler</Button>
              <Button
                variant="primary"
                disabled={!reason.trim()}
                onClick={() =>
                  void act(async () => {
                    await call('projects.reopen', { id: project.id, rev: project.rev, reason: reason.trim() });
                    setReopening(false);
                  }, 'Projet rouvert')
                }
              >
                Rouvrir
              </Button>
            </>
          }
        >
          <FormField label="Motif de la réouverture" htmlFor="reopen-reason" required>
            <textarea id="reopen-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        </Modal>
      )}
    </section>
  );
}
