/** Schéma proposé par l'IA (D-721) : demandé et relu dans sa fenêtre, puis pris comme point de départ, dans un projet comme dans le Studio. */
import { useMemo, useState } from 'react';
import { diagramSvg, type AnyDiagramKind, type DiagramModel } from '../../../core/diagrams';
import { plural } from '../../../core/domain/text';
import { ProposalDialog } from '../../components/ai-propose/ProposalDialog';
import { PROPOSE_ENTRY, useHasAssistant, useProposal, type Proposal } from '../../components/ai-propose/use-proposal';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { useQuery } from '../../api/hooks';
import { DIAGRAM_KIND_LABELS } from './kinds';

const EXAMPLES = {
  mindmap: 'Par exemple : tout ce qu’il faut préparer pour une journée portes ouvertes, par thème.',
  procedure: 'Par exemple : le parcours d’une demande de matériel, de la demande à la livraison, avec l’accord du responsable au-dessus d’un certain montant.',
  orgchart: 'Par exemple : une équipe projet avec une direction, deux responsables et leurs équipes. Donnez les postes et qui dépend de qui.',
} as const;

export interface PickedDiagram {
  title: string;
  content: DiagramModel;
}

/** Le dessin, par le tracé du noyau : celui des exports. */
export function DiagramDrawing({ content, title }: { content: DiagramModel; title: string }) {
  const url = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagramSvg(content, { title }).svg)}`, [content, title]);
  return (
    <div className="ai-propose-drawing" tabIndex={0} role="region" aria-label="Dessin proposé">
      <img src={url} alt={`${DIAGRAM_KIND_LABELS[content.kind]} de ${plural(content.nodes.length, 'élément', 'éléments')} : ${content.nodes.slice(0, 40).map((n) => n.label).join(', ')}`} />
    </div>
  );
}

function ProposeDiagramDialog({ proposal, kind, projectId, onClose, onPick }: { proposal: Proposal<'diagram'>; kind: DiagramModel['kind']; projectId?: string | undefined; onClose: () => void; onPick: (d: PickedDiagram) => void }) {
  const told = proposal.result;
  // La disposition est chargée à la demande : elle n'alourdit pas l'ouverture des schémas.
  const placed = useQuery(async () => (told ? { told, content: (await import('../../components/diagram/layout')).layoutDiagram(told.content) } : null), [told], () => false);
  const content = placed.data && placed.data.told === told ? placed.data.content : null;
  const title = told?.title || DIAGRAM_KIND_LABELS[kind];
  return (
    <ProposalDialog
      title={`${DIAGRAM_KIND_LABELS[kind]} : décrire et laisser l’IA proposer`}
      proposal={proposal}
      label="Que doit montrer le schéma ?"
      example={EXAMPLES[kind]}
      subject={{ kind: 'diagram', diagram: kind, ...(projectId ? { projectId } : {}) }}
      result={
        <>
          <ErrorBanner error={placed.error} />
          <p><strong>{title}</strong></p>
          {content ? <DiagramDrawing content={content} title={title} /> : !placed.error && <Spinner label="Dessin…" />}
        </>
      }
      actions={<Button variant="primary" disabled={!content} onClick={() => content && onPick({ title: told?.title ?? '', content })}>Partir de ce schéma</Button>}
      onClose={onClose}
      closeLabel="Retour"
    />
  );
}

/**
 * Le point de départ « proposé par l'IA » d'une fenêtre de création : `dialog` la remplace le temps de la demande, `entry` y mène, `picked` dit ce
 * qui est pris. `entry` est absent sans service d'IA branché et pour un tableau blanc.
 */
export function useProposedDiagram(kind: AnyDiagramKind, projectId?: string, onPicked?: (d: PickedDiagram) => void) {
  const hasAssistant = useHasAssistant();
  const proposal = useProposal('diagram');
  const [isAsking, setIsAsking] = useState(false);
  const [diagram, setDiagram] = useState<PickedDiagram | null>(null);
  // Une autre sorte choisie ensuite : ce dessin ne vaut plus.
  const picked = diagram?.content.kind === kind ? diagram : null;
  const dialog =
    isAsking && kind !== 'whiteboard' ? (
      <ProposeDiagramDialog
        proposal={proposal}
        kind={kind}
        projectId={projectId}
        onClose={() => {
          // La description reste pour une autre fois ; une demande en cours s'arrête.
          proposal.leave();
          setIsAsking(false);
        }}
        onPick={(d) => {
          setDiagram(d);
          proposal.leave();
          setIsAsking(false);
          onPicked?.(d);
        }}
      />
    ) : null;
  const entry = hasAssistant && kind !== 'whiteboard' && !picked ? <Button size="sm" onClick={() => setIsAsking(true)}>{PROPOSE_ENTRY}</Button> : null;
  const summary = picked && (
    <div className="form-field" data-testid="diagram-proposed">
      <p>
        Schéma proposé par l’IA : {plural(picked.content.nodes.length, 'élément', 'éléments')}, à corriger dans l’éditeur.{' '}
        <Button size="sm" variant="ghost" onClick={() => setDiagram(null)}>Ne pas en partir</Button>
      </p>
    </div>
  );
  return { dialog, entry, summary, picked };
}
