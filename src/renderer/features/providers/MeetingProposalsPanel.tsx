/**
 * Panneau « Propositions des assistants » dans l'écran de la réunion (mission 3, point 2 ; révision de D3-6 c) : les
 * propositions d'IA dont la source est la réunion (`sourceKind: 'ai'`, D2-6), acceptées ou rejetées ici par un humain
 * avec la même carte que l'onglet « Assistant IA » (D-08). Rien si la réunion n'en a pas.
 */
import { useQuery } from '../../api/hooks';
import { assistantsReads } from './reads';
import type { MeetingPanelContext } from '../types';
import { ProposalCard } from './AssistantsTab';

export function MeetingProposalsPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const proposals = useQuery(() => assistantsReads.proposals(projectId), [projectId], (n) => n.some((x) => x.entityKind === 'proposal' || x.entityKind === 'provider_run'));
  const allPending = (proposals.data ?? []).filter((p) => p.status === 'pending');
  const pending = allPending.filter((p) => p.sourceId === ctx.meetingId);
  if (!pending.length) return null;
  return (
    <section className="card" aria-label="Propositions des assistants pour cette réunion" data-meeting-proposals={ctx.meetingId}>
      <h3 className="providers-panel-title">Propositions des assistants à valider ({pending.length})</h3>
      <p className="small muted">Issues d’une transcription ou d’un compte rendu de cette réunion ; rien n’est créé sans votre validation.</p>
      <ul className="providers-proposals">
        {pending.map((p) => (
          <ProposalCard key={p.id} p={p} ctx={ctx.project} pending={allPending} from="l’écran de la réunion" onDone={() => proposals.reload()} />
        ))}
      </ul>
    </section>
  );
}
