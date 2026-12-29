/**
 * Conversation avec l'assistant IA d'un projet (chantier ASSISTANT-IA-CLAUDE, EP-15 de l'audit du 2026-12-11 ; s'appuie
 * sur le moteur de l'assistant « Projet », UC-41). Utilisée dans l'onglet « Assistant IA » d'un projet et dans la
 * rubrique « Assistant IA ».
 *
 * La conduite d'une conversation (aperçu une fois, garde hors de l'écran, réponses gardées) est celle de `ConversationCard`. Propre à cet écran :
 *
 * - **Réponse citée ou refusée** : les sources vérifiées ouvrent la fiche ; une réponse sans source vérifiée est
 *   refusée à l'écran, son texte reste consultable sous un dépli (`AnswerView`, `refuseUnsourced`).
 * - **Changements proposés** (D-324) : l'assistant peut proposer de créer une action, une décision ou un risque, de
 *   changer un statut ou une échéance. Chacun est une proposition du noyau, montrée sous la réponse avec « Accepter » et
 *   « Rejeter » (et dans l'onglet « Propositions ») ; rien n'est appliqué sans la personne.
 * - La réponse n'est pas officielle.
 */
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import type { Item, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import { ProposalRow } from '../projects/ProposalsTab';
import type { ProjectAskTask } from '../../../core/providers/ask';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { AnswerView } from './AnswerView';
import { ConversationCard } from './ConversationCard';
import { AI_RULES_TITLE } from './ProjectAiRulesCard';
import { useConversation, type Turn } from './conversation-store';

/** Questions proposées pour démarrer (la première fait le point). */
export const STARTERS: readonly { label: string; question: string; task: ProjectAskTask }[] = [
  { label: 'Faire le point sur le projet', question: 'Fais le point sur le projet : avancement, retards, risques et décisions à prendre.', task: 'project.status' },
  { label: 'Actions en retard', question: 'Quelles actions sont en retard ou proches de leur échéance ?', task: 'project.question' },
  { label: 'Décisions à prendre', question: 'Quelles décisions restent à prendre ?', task: 'project.question' },
  {
    label: 'Proposer les prochaines actions',
    question: 'Propose les actions à créer, et les statuts ou échéances à mettre à jour, pour faire avancer le projet.',
    task: 'project.question',
  },
  { label: 'Rédiger un compte rendu d’avancement', question: 'Rédige un court compte rendu d’avancement à envoyer : fait, en cours, retards, risques, décisions attendues.', task: 'project.status' },
  { label: 'Préparer la prochaine réunion', question: 'Prépare la prochaine réunion du projet : ordre du jour, points à trancher et questions à poser, du plus urgent au moins urgent.', task: 'project.question' },
  { label: 'Écrire un message de relance', question: 'Écris un message court et courtois pour relancer les actions en retard.', task: 'project.question' },
];

export interface AssistantConversationProps {
  projectId: string;
  /** Types d'objets de la méthode du projet (tous partent, dans la limite des bornes du serveur). */
  typeKeys: readonly string[];
  /** Objets du projet : identifiants ouvrables, titres montrés à côté des sources, éléments visés par une proposition. */
  items: Item[];
  /** Projet et méthode : montrer et valider les changements proposés (D-324). */
  project: Project;
  method: MethodVersionRecord;
  onOpenItem: (id: string) => void;
  /** Connexions activées dont l'accord couvre l'assistant Projet (au moins une). */
  connections: readonly ProviderConfig[];
}

export function AssistantConversation({ projectId, typeKeys, items, project, method, onOpenItem, connections }: AssistantConversationProps) {
  const conversation = useConversation(
    projectId,
    connections,
    (configId, question, task) => ({ configId, assistant: 'project', task: task as ProjectAskTask, projectId, perimeter: { typeKeys: typeKeys.slice(0, 50) }, question }),
  );
  // Réponses gardées sur ce poste (aucune notice de changement : relues à la fin de toute demande).
  const kept = useQuery(() => call('providers.answers', { projectId }), [projectId], () => false);
  // Propositions de l'assistant, relues à chaque changement du projet : l'état d'une proposition (acceptée, rejetée,
  // périmée) suit ce qui a été fait ici ou ailleurs.
  const aiProposals = useQuery(
    () => call('proposals.list', { projectId, sourceKind: 'ai' }),
    [projectId],
    (n) => n.some((x) => x.projectId === projectId),
  );
  const rules = useQuery(() => call('assistantSettings.projectRules', { projectId }), [projectId], (n) => n.some((x) => x.entityKind === 'provider'));
  const proposalsOf = (t: Turn): Proposal[] => {
    const made = t.result?.proposals ?? [];
    return (t.proposalIds ?? made.map((p) => p.id)).flatMap((id) => aiProposals.data?.find((x) => x.id === id) ?? made.find((x) => x.id === id) ?? []);
  };
  const scope = { project, method, items };
  const knownItemIds = items.map((i) => i.id);
  const titles = new Map(items.map((i) => [i.id, i.title]));
  const titleOf = (id: string) => titles.get(id) ?? null;

  return (
    <ConversationCard
      conversation={conversation}
      connections={connections}
      mark="project"
      title="Assistant IA"
      intro="Posez vos questions sur ce projet : l’assistant répond à partir des éléments du projet et cite ses sources (actions, décisions, livrables, réunions…). Il peut aussi proposer des changements (créer une action ou une décision, changer un statut ou une échéance) : rien n’est appliqué sans votre accord."
      task="project.question"
      starters={STARTERS}
      answerView={(answer, warnings, isKept) => (
        <AnswerView
          text={answer.text}
          sources={answer.sources}
          notices={answer.notices}
          warnings={warnings}
          knownItemIds={knownItemIds}
          onOpenItem={onOpenItem}
          titleOf={titleOf}
          refuseUnsourced={!isKept}
        />
      )}
      afterAnswer={(t) =>
        proposalsOf(t).length > 0 && (
          <section className="assistant-proposals" aria-label="Changements proposés par l’assistant" data-turn-proposals>
            <p className="small">
              <strong>Changements proposés</strong> : rien n’est appliqué sans vous. Acceptez ou rejetez chacun ; ils restent aussi dans la rubrique « Propositions ».
            </p>
            <ul className="cockpit-list">
              {proposalsOf(t).map((p) => (
                <ProposalRow key={p.id} p={p} ctx={scope} onDone={() => aiProposals.reload()} />
              ))}
            </ul>
          </section>
        )
      }
      note={
        rules.data?.onlineForbidden && conversation.chosen?.sendsOutside ? (
          <p className="banner banner-warning" role="status" data-online-forbidden>
            Ce projet est interdit aux IA en ligne : cette connexion ne recevra rien. Choisissez une IA installée sur ce poste, ou changez la règle dans la Fiche projet, « {AI_RULES_TITLE} ».
          </p>
        ) : null
      }
      kept={kept}
      answers={kept.data ?? []}
    />
  );
}
