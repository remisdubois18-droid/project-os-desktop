/**
 * Conversation avec l'assistant IA, telle que la montrent l'assistant d'un projet (`AssistantConversation`) et celui de tous les projets
 * (`PortfolioConversation`) : une seule écriture (D-668). Chacun apporte ses mots, sa demande, ses questions proposées et sa façon de montrer
 * une réponse et ses sources.
 *
 * - **Aperçu une fois par conversation** (choix du propriétaire, 2026-12-14), ou à chaque question si le projet le demande (D-1011) : la première question montre l'aperçu exact de ce qui part et
 *   attend « Envoyer à … » ; les suivantes partent directement, chacune avec « Voir ce qui est parti », tant que la connexion et les données
 *   jointes restent les mêmes. Le serveur exige toujours l'empreinte de l'aperçu : le corps envoyé est celui de l'aperçu.
 * - **Gardée hors de l'écran** (`conversation-store.ts`) : quitter la rubrique et y revenir retrouve la conversation.
 * - **Réponses gardées** : relues à la fin de toute demande, reprises, reposées ou effacées.
 */
import { useId, useState, type ReactNode } from 'react';
import type { ProviderAnswer, ProviderConfig } from '../../../core/contracts/api/providers';
import type { AskTaskKey } from '../../../core/providers/ask';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { PendingPreview, QuestionForm, SentDetails, StopButton } from './conversation-parts';
import { eraseAnswer, useAskEnded, type Turn, type useConversation } from './conversation-store';
import { dataClassesSummary } from './DataSettingsPanel';
import { failureText } from './ProjectAssistantPanel';

/** Montre une réponse et ses sources. `kept` : réponse gardée relue, montrée même sans source vérifiée. */
export type AnswerViewer = (answer: NonNullable<ProviderAnswer['answer']>, warnings: ProviderAnswer['warnings'], kept: boolean) => ReactNode;

export interface ConversationCardProps {
  conversation: ReturnType<typeof useConversation>;
  connections: readonly ProviderConfig[];
  /** Repère de la carte (`data-project-assistant`, `data-portfolio-assistant`). */
  mark: 'project' | 'portfolio';
  title: string;
  intro: string;
  /** Demande d'une question libre, et d'une question proposée qui n'en nomme pas. */
  task: AskTaskKey;
  starters: readonly { label: string; question: string; task?: AskTaskKey }[];
  answerView: AnswerViewer;
  /** Sous une réponse de la conversation (changements proposés). */
  afterAnswer?: (turn: Turn) => ReactNode;
  kept: QueryState<ProviderAnswer[]>;
  /** Réponses gardées à montrer ici, parmi celles lues. */
  answers: readonly ProviderAnswer[];
  /** Dit sous la connexion choisie (projet interdit aux IA en ligne). */
  note?: ReactNode;
}

export function ConversationCard({ conversation, connections, mark, title, intro, task, starters, answerView, afterAnswer, kept, answers, note }: ConversationCardProps) {
  const uid = useId();
  const { chosen, turns, pending, changedSince, busy, error, region, draft, setDraft, choose, ask, confirm, cancel, restart, resume, shows } = conversation;
  // Aucune notice de changement ne dit une réponse gardée : relues à la fin de toute demande.
  useAskEnded(kept.reload);
  // Données que le réglage de l'espace laisse partir en plus du minimum.
  const dataClasses = useQuery(() => call('assistantSettings.dataClasses', undefined), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const lastAnswered = [...turns].reverse().find((t) => t.result !== null);

  return (
    <section className="card assistant-conversation" aria-labelledby={`${uid}-title`} {...{ [`data-${mark}-assistant`]: true }}>
      <div className="assistant-conversation-head">
        <h2 id={`${uid}-title`}>{title}</h2>
        {(turns.length > 0 || pending) && (
          <Button size="sm" onClick={restart} disabled={busy}>
            Nouvelle conversation
          </Button>
        )}
      </div>
      <p className="muted small">{intro}</p>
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

      {note}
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
                {answerView(t.result.answer, t.result.warnings, false)}
                {afterAnswer?.(t)}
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
        <PendingPreview preview={pending.preview} changed={changedSince} busy={busy} onSend={confirm} onCancel={cancel} />
      ) : (
        <>
          {turns.length === 0 && (
            <div className="providers-actions" aria-label="Questions proposées">
              {starters.map((s) => (
                <Button key={s.label} size="sm" disabled={busy || !chosen} onClick={() => ask(s.question, s.task ?? task)}>
                  {s.label}
                </Button>
              ))}
            </div>
          )}
          <QuestionForm id={`${uid}-question`} value={draft} onChange={setDraft} busy={busy} ready={!!chosen} onSend={() => ask(draft, task)} />
        </>
      )}
      <ErrorBanner error={error} />

      <details className="providers-details" data-kept-answers-block>
        <summary>Réponses gardées sur ce poste</summary>
        {kept.error && !kept.data ? (
          <p className="small providers-error">Les réponses gardées n’ont pas pu être lues.</p>
        ) : (
          <KeptAnswers answers={answers} reload={kept.reload} answerView={answerView} onAskAgain={setDraft} onResume={resume} shows={shows} busy={busy} />
        )}
      </details>
    </section>
  );
}

function KeptAnswers({
  answers,
  reload,
  answerView,
  onAskAgain,
  onResume,
  shows,
  busy,
}: {
  answers: readonly ProviderAnswer[];
  reload: () => void;
  answerView: AnswerViewer;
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
                {answerView(a.answer, a.warnings, true)}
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
                  onClick={() => {
                    setError(null);
                    void eraseAnswer(a).then(
                      () => {
                        setConfirm(null);
                        reload();
                      },
                      (e: unknown) => setError(toApiError(e)),
                    );
                  }}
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
