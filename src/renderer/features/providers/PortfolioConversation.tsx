/**
 * Conversation avec l'assistant « Tous les projets » (US-049, D-354), dans la rubrique « Assistant IA ». Même conduite
 * que la conversation d'un projet (`AssistantConversation`) :
 *
 * - **aperçu une fois par conversation** : la première question montre exactement ce qui part (état des projets en
 *   cours, éléments à surveiller, éléments trouvés pour la question) et attend « Envoyer à … » ; les suivantes partent
 *   directement tant que la connexion et les données jointes restent les mêmes ; chacune garde « Voir ce qui est parti » ;
 * - **gardée hors de l'écran** (`conversation-store.ts`) : ouvrir une source puis revenir retrouve la conversation ;
 * - **réponse citée ou refusée** : une source vérifiée ouvre son projet ou son élément ; une réponse sans source vérifiée
 *   est refusée à l'écran (texte consultable sous un dépli) ;
 * - rien n'est modifié : cet assistant ne propose aucun changement. La réponse n'est pas officielle.
 */
import type { AskSourceRef, ProviderConfig } from '../../../core/contracts/api/providers';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { AnswerView } from './AnswerView';
import { ConversationCard } from './ConversationCard';
import { useConversation } from './conversation-store';

export const PORTFOLIO_ASSISTANT = 'portfolio' as const;
export const PORTFOLIO_TASK = 'portfolio.question' as const;

/** Refus d'une réponse sans source vérifiée. */
export const PORTFOLIO_REFUSAL =
  'Je ne trouve aucun projet ni élément qui appuie une réponse : je préfère ne pas répondre. Reformulez la question avec les mots de vos projets, ou interrogez un projet en particulier.';

/** Questions proposées pour démarrer. */
export const PORTFOLIO_STARTERS: readonly { label: string; question: string }[] = [
  { label: 'Faire le point sur tous les projets', question: 'Fais le point sur mes projets en cours : avancement, retards, risques et décisions à prendre.' },
  { label: 'Ce qui est en retard', question: 'Qu’est-ce qui est en retard dans mes projets, et depuis quand ?' },
  { label: 'Les risques à surveiller', question: 'Quels risques faut-il surveiller en priorité dans mes projets ?' },
  { label: 'Les décisions à prendre', question: 'Quelles décisions restent à prendre dans mes projets ?' },
  { label: 'Préparer mon point hebdomadaire', question: 'Prépare mon point hebdomadaire : par projet, ce qui a avancé, ce qui bloque et ce que je dois décider.' },
];

export interface PortfolioConversationProps {
  /** Connexions activées dont l'accord couvre « Tous les projets » (au moins une). */
  connections: readonly ProviderConfig[];
  onOpenSource: (source: AskSourceRef) => void;
}

export function PortfolioConversation({ connections, onOpenSource }: PortfolioConversationProps) {
  const conversation = useConversation(PORTFOLIO_ASSISTANT, connections, (configId, question) => ({
    configId,
    assistant: PORTFOLIO_ASSISTANT,
    task: PORTFOLIO_TASK,
    question,
  }));
  const kept = useQuery(() => call('providers.answers', undefined), [], () => false);
  const mine = (kept.data ?? []).filter((a) => a.assistant === PORTFOLIO_ASSISTANT);

  return (
    <ConversationCard
      conversation={conversation}
      connections={connections}
      mark="portfolio"
      title="Tous mes projets"
      intro="Posez une question sur l’ensemble de vos projets en cours. L’assistant répond à partir de l’état de chaque projet et des éléments trouvés pour votre question dans tous les projets (y compris dans les comptes rendus, documents et pièces jointes), et cite ses sources. Il ne modifie rien."
      task={PORTFOLIO_TASK}
      starters={PORTFOLIO_STARTERS}
      answerView={(answer, warnings, isKept) => (
        <AnswerView
          text={answer.text}
          sources={answer.sources}
          notices={answer.notices}
          warnings={warnings}
          knownItemIds={[]}
          onOpenItem={() => undefined}
          onOpenSource={onOpenSource}
          {...(isKept ? {} : { refuseUnsourced: true, refusalText: PORTFOLIO_REFUSAL })}
        />
      )}
      kept={kept}
      answers={mine}
    />
  );
}
