/**
 * Conversation avec l'assistant IA d'un projet (chantier ASSISTANT-IA-CLAUDE, EP-15 de l'audit du 2026-12-11 ; s'appuie
 * sur le moteur de l'assistant « Projet », UC-41). Utilisée dans l'onglet « Assistant IA » d'un projet et dans la
 * rubrique « Assistant IA ».
 *
 * - **Conversation** : chaque question part avec les échanges précédents de la conversation (le serveur les borne et les
 *   neutralise) ; « Nouvelle conversation » repart de zéro.
 * - **Aperçu une fois par conversation** (choix du propriétaire, 2026-12-14) : la première question montre l'aperçu
 *   exact de ce qui part et attend « Envoyer à … » ; les suivantes partent directement, chacune avec « Voir ce qui est
 *   parti », tant que la connexion et les données jointes restent les mêmes. Le serveur exige toujours l'empreinte de
 *   l'aperçu : le corps envoyé est celui de l'aperçu.
 * - **Gardée hors de l'écran** (`conversation-store.ts`) : quitter la rubrique et y revenir retrouve la conversation.
 * - **Réponse citée ou refusée** : les sources vérifiées ouvrent la fiche ; une réponse sans source vérifiée est
 *   refusée à l'écran, son texte reste consultable sous un dépli (`AnswerView`, `refuseUnsourced`).
 * - **Changements proposés** (D-324) : l'assistant peut proposer de créer une action, une décision ou un risque, de
 *   changer un statut ou une échéance. Chacun est une proposition du noyau, montrée sous la réponse avec « Accepter » et
 *   « Rejeter » (et dans l'onglet « Propositions ») ; rien n'est appliqué sans la personne.
 * - La réponse n'est pas officielle.
 */
import { useId, useState } from 'react';
import type { ProviderAnswer, ProviderConfig } from '../../../core/contracts/api/providers';
import type { Item, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import { ProposalRow } from '../projects/ProposalsTab';
import type { ProjectAskTask } from '../../../core/providers/ask';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { AnswerView } from './AnswerView';
import { PendingPreview, QuestionForm, SentDetails, StopButton } from './conversation-parts';
import { eraseAnswer, useAskEnded, useConversation, type Turn } from './conversation-store';
import { dataClassesSummary } from './DataSettingsPanel';
import { failureText } from './ProjectAssistantPanel';

/** Questions proposées pour démarrer (la première fait le point). */
export const STARTERS: readonly { label: string; question: string; task: ProjectAskTask }[] = [
  { label: 'Faire le point sur le projet', question: 'Fais le point sur le projet : avancement, retards, risques et décisions à prendre.', task: 'project.status' },
  { label: 'Actions en retard', question: 'Quelles actions sont en retard ou proches de leur échéance ?', task: 'project.question' },
  { label: 'Décisions en attente', question: 'Quelles décisions restent à prendre ?', task: 'project.question' },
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
  const uid = useId();
  const { chosen, turns, pending, approvedBefore, busy, error, region, draft, setDraft, choose, ask, confirm, cancel, restart, resume, shows } = useConversation(
    projectId,
    connections,
    (configId, question, task) => ({ configId, assistant: 'project', task: task as ProjectAskTask, projectId, perimeter: { typeKeys: typeKeys.slice(0, 50) }, question }),
  );
  // Réponses gardées sur ce poste (aucune notice de changement : relues à la fin de toute demande).
  const kept = useQuery(() => call('providers.answers', { projectId }), [projectId], () => false);
  useAskEnded(kept.reload);
  // Données que le réglage de l'espace laisse partir en plus du minimum.
  const dataClasses = useQuery(() => call('assistantSettings.dataClasses', undefined), [projectId], (n) => n.some((x) => x.entityKind === 'provider'));

  // Propositions de l'assistant, relues à chaque changement du projet : l'état d'une proposition (acceptée, rejetée,
  // périmée) suit ce qui a été fait ici ou ailleurs.
  const aiProposals = useQuery(
    () => call('proposals.list', { projectId, sourceKind: 'ai' }),
    [projectId],
    (n) => n.some((x) => x.projectId === projectId),
  );
  const proposalsOf = (t: Turn): Proposal[] => {
    const made = t.result?.proposals ?? [];
    return (t.proposalIds ?? made.map((p) => p.id)).flatMap((id) => aiProposals.data?.find((x) => x.id === id) ?? made.find((x) => x.id === id) ?? []);
  };
  const scope = { project, method, items };
  const knownItemIds = items.map((i) => i.id);
  const titles = new Map(items.map((i) => [i.id, i.title]));
  const titleOf = (id: string) => titles.get(id) ?? null;

  const lastAnswered = [...turns].reverse().find((t) => t.result !== null);

  return (
    <section className="card assistant-conversation" aria-labelledby={`${uid}-title`} data-project-assistant>
      <div className="assistant-conversation-head">
        <h2 id={`${uid}-title`}>Assistant IA</h2>
        {(turns.length > 0 || pending) && (
          <Button size="sm" onClick={restart} disabled={busy}>
            Nouvelle conversation
          </Button>
        )}
      </div>
      <p className="muted small">
        Posez vos questions sur ce projet : l’assistant répond à partir des éléments du projet et cite ses sources (actions, décisions, livrables, réunions…). Il peut aussi proposer des
        changements (créer une action ou une décision, changer un statut ou une échéance) : rien n’est appliqué sans votre accord.
      </p>
      {connections.length > 1 && (
        <FormField label="Connexion de l’assistant" htmlFor={`${uid}-config`}>
          <select
            id={`${uid}-config`}
            value={chosen?.id ?? ''}
            disabled={busy}
            onChange={(e) => choose(e.target.value)}
          >
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} — {c.model} ({c.destination})
              </option>
            ))}
          </select>
        </FormField>
      )}
      {chosen && (
        <p className="small muted" data-connection-line>
          {chosen.label}, modèle « {chosen.model} » · {chosen.sendsOutside ? `les données partent ${chosen.destination}, après masquage des noms de personnes` : 'les données restent sur ce poste'}.
        </p>
      )}

      {dataClasses.data && (
        <p className="small muted" data-data-classes>
          {dataClassesSummary(dataClasses.data)}
        </p>
      )}

      <div ref={region} tabIndex={-1} aria-live="polite" aria-label="Conversation avec l’assistant" data-answer-region className="providers-answer-region assistant-turns">
        {turns.map((t) => (
          <div key={t.key} className="assistant-turn" data-turn>
            <p className="assistant-question" data-turn-question>
              <strong>Vous :</strong> <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.question}</span>
            </p>
            {t.result === null ? (
              <div className="providers-actions">
                <span className="muted small">L’assistant réfléchit…</span>
                {t.preview && <StopButton configId={t.preview.config.id} />}
              </div>
            ) : t.result.answer ? (
              <div {...(t === lastAnswered ? { 'data-answer-current': '' } : {})}>
                <AnswerView
                  text={t.result.answer.text}
                  sources={t.result.answer.sources}
                  notices={t.result.answer.notices}
                  warnings={t.result.warnings}
                  knownItemIds={knownItemIds}
                  onOpenItem={onOpenItem}
                  titleOf={titleOf}
                  refuseUnsourced
                />
                {proposalsOf(t).length > 0 && (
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
                )}
              </div>
            ) : (
              <div className="banner banner-error" role="alert" data-answer-failed {...(t === lastAnswered ? { 'data-answer-current': '' } : {})}>
                <strong>Aucune réponse.</strong> {failureText(t.result.run.errorKind)} {t.result.run.errorKind === 'cancelled' ? '' : 'Vous pouvez réessayer.'}
              </div>
            )}
            <SentDetails preview={t.preview} />
          </div>
        ))}
      </div>

      {pending ? (
        <PendingPreview preview={pending.preview} changed={approvedBefore} busy={busy} onSend={confirm} onCancel={cancel} />
      ) : (
        <>
          {turns.length === 0 && (
            <div className="providers-actions" aria-label="Questions proposées">
              {STARTERS.map((s) => (
                <Button key={s.label} size="sm" disabled={busy || !chosen} onClick={() => ask(s.question, s.task)}>
                  {s.label}
                </Button>
              ))}
            </div>
          )}
          <QuestionForm id={`${uid}-question`} value={draft} onChange={setDraft} busy={busy} ready={!!chosen} onSend={() => ask(draft, 'project.question')} />
        </>
      )}
      <ErrorBanner error={error} />

      <details className="providers-details" data-kept-answers-block>
        <summary>Réponses gardées sur ce poste</summary>
        {kept.error && !kept.data ? (
          <p className="small providers-error">Les réponses gardées n’ont pas pu être lues.</p>
        ) : (
          <KeptAnswers answers={kept.data ?? []} reload={kept.reload} knownItemIds={knownItemIds} onOpenItem={onOpenItem} titleOf={titleOf} onAskAgain={setDraft} onResume={resume} shows={shows} busy={busy} />
        )}
      </details>
    </section>
  );
}

function KeptAnswers({
  answers,
  reload,
  knownItemIds,
  onOpenItem,
  titleOf,
  onAskAgain,
  onResume,
  shows,
  busy,
}: {
  answers: readonly ProviderAnswer[];
  reload: () => void;
  knownItemIds: readonly string[];
  onOpenItem: (id: string) => void;
  titleOf: (id: string) => string | null;
  onAskAgain: (question: string) => void;
  onResume: (answer: ProviderAnswer) => void;
  /** La conversation affichée montre cette réponse : l'effacer la ferme. */
  shows: (answer: ProviderAnswer) => boolean;
  busy: boolean;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  if (answers.length === 0) return <p className="muted small">Aucune réponse gardée.</p>;
  return (
    <>
      <ErrorBanner error={error} />
      <ul className="providers-proposals" data-kept-answers>
        {answers.map((a) => (
          <li key={a.id} className="providers-proposal" data-kept-answer={a.id}>
            <div className="small muted">{formatDateTime(a.at)}</div>
            {a.masked || !a.answer ? (
              <p className="small" data-masked>
                {a.maskedReason ?? 'Cette réponse n’est plus lisible.'}
              </p>
            ) : (
              <>
                <p className="small">
                  <strong>Question :</strong> <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.question}</span>
                </p>
                <AnswerView text={a.answer.text} sources={a.answer.sources} notices={a.answer.notices} warnings={a.warnings} knownItemIds={knownItemIds} onOpenItem={onOpenItem} titleOf={titleOf} />
                <div className="providers-actions">
                  <Button size="sm" disabled={busy} onClick={() => onResume(a)}>
                    Reprendre la conversation
                  </Button>
                  <Button size="sm" onClick={() => onAskAgain(a.question ?? '')}>
                    Reposer cette question
                  </Button>
                </div>
              </>
            )}
            {confirm === a.id ? (
              <div className="providers-actions" role="group" aria-label="Confirmation de l’effacement" data-delete-confirm={a.id}>
                <span className="small">
                  Effacer la question et la réponse ? La trace de l’envoi reste, sans contenu.
                  {shows(a) && ' La conversation affichée, qui la montre, sera fermée.'}
                </span>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy && shows(a)}
                  onClick={() =>
                    void eraseAnswer(a)
                      .then(() => {
                        setConfirm(null);
                        reload();
                      })
                      .catch((e: unknown) => setError(toApiError(e)))
                  }
                >
                  Confirmer l’effacement
                </Button>
                <Button size="sm" onClick={() => setConfirm(null)}>
                  Annuler
                </Button>
              </div>
            ) : (
              <div className="providers-actions">
                <Button size="sm" onClick={() => setConfirm(a.id)}>
                  Effacer cette réponse
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
