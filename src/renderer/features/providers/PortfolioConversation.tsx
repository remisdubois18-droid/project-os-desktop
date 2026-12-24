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
import { useEffect, useId, useState } from 'react';
import type { AskSourceRef, ProviderConfig } from '../../../core/contracts/api/providers';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { AnswerView } from './AnswerView';
import { PendingPreview, QuestionForm, SentDetails, StopButton } from './conversation-parts';
import { eraseAnswer, useAskEnded, useConversation, writeDraft } from './conversation-store';
import { dataClassesSummary } from './DataSettingsPanel';
import { failureText } from './ProjectAssistantPanel';
import { onAssistantQuestion, takeAssistantQuestion } from '../../shell/menu/assistant-request';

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
  { label: 'Les décisions en attente', question: 'Quelles décisions restent à prendre dans mes projets ?' },
  { label: 'Préparer mon point hebdomadaire', question: 'Prépare mon point hebdomadaire : par projet, ce qui a avancé, ce qui bloque et ce que je dois décider.' },
];

export interface PortfolioConversationProps {
  /** Connexions activées dont l'accord couvre « Tous les projets » (au moins une). */
  connections: readonly ProviderConfig[];
  onOpenSource: (source: AskSourceRef) => void;
}

export function PortfolioConversation({ connections, onOpenSource }: PortfolioConversationProps) {
  const uid = useId();
  const { chosen, turns, pending, approvedBefore, busy, error, region, draft, setDraft, choose, ask, confirm, cancel, restart, resume, shows } = useConversation(PORTFOLIO_ASSISTANT, connections, (configId, question) => ({
    configId,
    assistant: PORTFOLIO_ASSISTANT,
    task: PORTFOLIO_TASK,
    question,
  }));
  // S8 (D-444) : question écrite dans « Rechercher ou demander », avant l'affichage ou pendant ; recopiée en entier, jamais envoyée toute seule.
  useEffect(() => {
    const asked = takeAssistantQuestion();
    if (asked !== null) writeDraft(PORTFOLIO_ASSISTANT, asked);
    return onAssistantQuestion((q) => writeDraft(PORTFOLIO_ASSISTANT, q));
  }, []);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<ApiError | null>(null);
  const kept = useQuery(() => call('providers.answers', undefined), [], () => false);
  useAskEnded(kept.reload);
  const dataClasses = useQuery(() => call('assistantSettings.dataClasses', undefined), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const mine = (kept.data ?? []).filter((a) => a.assistant === PORTFOLIO_ASSISTANT);

  const lastAnswered = [...turns].reverse().find((t) => t.result !== null);

  return (
    <section className="card assistant-conversation" aria-labelledby={`${uid}-title`} data-portfolio-assistant>
      <div className="assistant-conversation-head">
        <h2 id={`${uid}-title`}>Tous mes projets</h2>
        {(turns.length > 0 || pending) && (
          <Button size="sm" onClick={restart} disabled={busy}>
            Nouvelle conversation
          </Button>
        )}
      </div>
      <p className="muted small">
        Posez une question sur l’ensemble de vos projets en cours. L’assistant répond à partir de l’état de chaque projet et des éléments trouvés pour votre question dans tous les projets (y compris
        dans les comptes rendus, documents et pièces jointes), et cite ses sources. Il ne modifie rien.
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
                  knownItemIds={[]}
                  onOpenItem={() => undefined}
                  onOpenSource={onOpenSource}
                  refuseUnsourced
                  refusalText={PORTFOLIO_REFUSAL}
                />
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
              {PORTFOLIO_STARTERS.map((s) => (
                <Button key={s.label} size="sm" disabled={busy || !chosen} onClick={() => ask(s.question, PORTFOLIO_TASK)}>
                  {s.label}
                </Button>
              ))}
            </div>
          )}
          <QuestionForm id={`${uid}-question`} value={draft} onChange={setDraft} busy={busy} ready={!!chosen} onSend={() => ask(draft, PORTFOLIO_TASK)} />
        </>
      )}
      <ErrorBanner error={error ?? deleteError} />

      <details className="providers-details" data-kept-answers-block>
        <summary>Réponses gardées sur ce poste</summary>
        {kept.error && !kept.data ? (
          <p className="small providers-error">Les réponses gardées n’ont pas pu être lues.</p>
        ) : mine.length === 0 ? (
          <p className="muted small">Aucune réponse gardée.</p>
        ) : (
          <ul className="providers-proposals" data-kept-answers>
            {mine.map((a) => (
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
                    <AnswerView text={a.answer.text} sources={a.answer.sources} notices={a.answer.notices} warnings={a.warnings} knownItemIds={[]} onOpenItem={() => undefined} onOpenSource={onOpenSource} />
                    <div className="providers-actions">
                      <Button size="sm" disabled={busy} onClick={() => resume(a)}>
                        Reprendre la conversation
                      </Button>
                      <Button size="sm" onClick={() => setDraft(a.question ?? '')}>
                        Reposer cette question
                      </Button>
                      {confirmDelete === a.id ? (
                        <>
                          <span className="small">
                            Effacer la question et la réponse ? La trace de l’envoi reste, sans contenu.
                            {shows(a) && ' La conversation affichée, qui la montre, sera fermée.'}
                          </span>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busy && shows(a)}
                            onClick={() => {
                              setDeleteError(null);
                              void eraseAnswer(a).then(
                                () => {
                                  setConfirmDelete(null);
                                  kept.reload();
                                },
                                (e: unknown) => setDeleteError(toApiError(e)),
                              );
                            }}
                          >
                            Confirmer l’effacement
                          </Button>
                          <Button size="sm" onClick={() => setConfirmDelete(null)}>
                            Annuler
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" onClick={() => setConfirmDelete(a.id)}>
                          Effacer cette réponse
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
