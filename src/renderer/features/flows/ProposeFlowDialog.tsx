/** Automatisme décrit en une phrase (D-1014) : l'IA le propose, la personne le relit ici, puis le règle et l'essaie dans la fenêtre ordinaire. */
import type { MethodDefinition } from '../../../core/contracts/method';
import { flowText } from '../../../core/domain/method-flows';
import { ProposalDialog } from '../../components/ai-propose/ProposalDialog';
import { useProposal } from '../../components/ai-propose/use-proposal';
import { Button } from '../../components/ui';
import type { FlowDraft } from './FlowEditor';

export function ProposeFlowDialog({ projectId, def, onClose, onPick }: { projectId: string; def: MethodDefinition; onClose: () => void; onPick: (d: FlowDraft, warnings: readonly string[]) => void }) {
  const proposal = useProposal('flow');
  const told = proposal.result;
  return (
    <ProposalDialog
      title="Décrire un automatisme et laisser l’IA proposer"
      proposal={proposal}
      label="Que doit faire l’automatisme ?"
      example="Par exemple : quand une action urgente dépasse son échéance, me prévenir et écrire un commentaire. Dites ce qui le lance, dans quel cas, et ce qui doit se passer."
      subject={{ kind: 'flow', projectId }}
      result={
        told && (
          <>
            {told.name && <p><strong>{told.name}</strong></p>}
            {told.isReady ? <p data-testid="flow-proposed">{flowText(told.spec, def)}</p> : <p>Il reste un choix à faire : la fenêtre suivante le montre.</p>}
          </>
        )
      }
      actions={<Button variant="primary" disabled={!told} onClick={() => told && onPick({ name: told.name, spec: told.spec }, told.warnings)}>Régler et essayer…</Button>}
      onClose={onClose}
    />
  );
}
