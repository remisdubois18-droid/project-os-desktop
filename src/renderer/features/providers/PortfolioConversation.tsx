/**
 * Conversation avec l'assistant « Tous les projets » (US-049, D-354), dans la rubrique « Assistant IA ». Même conduite
 * que la conversation d'un projet (`AssistantConversation`) :
 *
 * - **aperçu une fois par conversation** : la première question montre exactement ce qui part (état des projets en
 *   cours, éléments à surveiller, éléments trouvés pour la question) et attend « Envoyer à … » ; les suivantes partent
 *   directement tant que la connexion et les données dites restent les mêmes ; chacune garde « Voir ce qui est parti » ;
 * - **réponse citée ou refusée** : une source vérifiée ouvre son projet ou son élément ; une réponse sans source vérifiée
 *   est refusée à l'écran (texte consultable sous un dépli) ;
 * - rien n'est modifié : cet assistant ne propose aucun changement. La réponse n'est pas officielle.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { AskPreview, AskResult, AskSourceRef, ProviderAnswer, ProviderConfig } from '../../../core/contracts/api/providers';
import { ASK_HISTORY_MAX, ASK_QUESTION_MAX } from '../../../core/providers/ask';
import { localFirst } from '../../../core/providers/local-first';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { AnswerView } from './AnswerView';
import { SentDetails, StopButton, usageChanged } from './conversation-parts';
import { dataClassesSummary } from './DataSettingsPanel';
import { PreviewView, failureText } from './ProjectAssistantPanel';
import { previewSignature } from './AssistantConversation';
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

interface Turn {
  key: number;
  question: string;
  /** `null` pour une réponse gardée, reprise. */
  preview: AskPreview | null;
  result: AskResult | null;
}

const history = (turns: readonly Turn[]) =>
  turns
    .filter((t) => t.result?.answer)
    .map((t) => ({ question: t.question, answer: t.result!.answer!.text }))
    .slice(-ASK_HISTORY_MAX);

export interface PortfolioConversationProps {
  /** Connexions activées dont l'accord couvre « Tous les projets » (au moins une). */
  connections: readonly ProviderConfig[];
  onOpenSource: (source: AskSourceRef) => void;
}

export function PortfolioConversation({ connections, onOpenSource }: PortfolioConversationProps) {
  const uid = useId();
  const [configId, setConfigId] = useState('');
  // S8 (D-444) : question écrite dans « Rechercher ou demander », reprise dans le champ ; rien ne part sans « Envoyer ».
  const [question, setQuestion] = useState(() => (takeAssistantQuestion() ?? '').slice(0, ASK_QUESTION_MAX));
  // S8 (D-444) : question demandée pendant que la conversation est affichée ; recopiée, jamais envoyée toute seule.
  useEffect(() => onAssistantQuestion((q) => setQuestion(q.slice(0, ASK_QUESTION_MAX))), []);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState<{ question: string; preview: AskPreview } | null>(null);
  const [approved, setApproved] = useState<string | null>(null);
  const conversation = useRef(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const nextKey = useRef(1);
  const inFlight = useRef(false);
  const answerRef = useRef<HTMLDivElement>(null);
  const [focusAnswer, setFocusAnswer] = useState(0);
  useEffect(() => {
    if (focusAnswer > 0) answerRef.current?.focus();
  }, [focusAnswer]);
  const kept = useQuery(() => call('providers.answers', undefined), [], () => false);
  const dataClasses = useQuery(() => call('assistantSettings.dataClasses', undefined), [], () => false);
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const mine = (kept.data ?? []).filter((a) => a.assistant === PORTFOLIO_ASSISTANT);

  const guarded = async (fn: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const inputFor = (q: string) => ({
    configId: chosen!.id,
    assistant: PORTFOLIO_ASSISTANT,
    task: PORTFOLIO_TASK,
    question: q,
    ...(turns.length ? { history: history(turns) } : {}),
  });

  const send = async (q: string, preview: AskPreview) => {
    const key = nextKey.current++;
    const conv = conversation.current;
    const input = inputFor(q);
    setTurns((t) => [...t, { key, question: q, preview, result: null }]);
    setQuestion('');
    let result: AskResult;
    try {
      result = await call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    } catch (e) {
      if (conv === conversation.current) {
        setTurns((t) => t.filter((x) => x.key !== key));
        setQuestion(q);
      }
      throw e;
    } finally {
      kept.reload();
      usageChanged();
    }
    if (conv !== conversation.current) return;
    setTurns((t) => t.map((x) => (x.key === key ? { ...x, result } : x)));
    setApproved(previewSignature(preview));
    setFocusAnswer((n) => n + 1);
  };

  const ask = (q: string) =>
    guarded(async () => {
      const text = q.trim();
      if (!text || !chosen) return;
      const preview = await call('providers.askPreview', inputFor(text));
      dataClasses.reload();
      if (approved !== previewSignature(preview)) {
        setPending({ question: text, preview });
        return;
      }
      await send(text, preview);
    });

  const restart = () => {
    conversation.current += 1;
    setTurns([]);
    setPending(null);
    setApproved(null);
    setError(null);
  };
  /** Reprend une réponse gardée (D-582) : elle ouvre une nouvelle conversation, dont la première question remontre l'aperçu. */
  const resume = (a: ProviderAnswer) => {
    if (!a.answer || a.question === null) return;
    restart();
    const run = { id: a.runId, errorKind: null } as AskResult['run'];
    const result: AskResult = { run, answer: a.answer, error: null, warnings: a.warnings, proposals: [] };
    setTurns([{ key: nextKey.current++, question: a.question, preview: null, result }]);
    setFocusAnswer((n) => n + 1);
  };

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
            onChange={(e) => {
              setConfigId(e.target.value);
              restart();
            }}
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

      <div ref={answerRef} tabIndex={-1} aria-live="polite" aria-label="Conversation avec l’assistant" data-answer-region className="providers-answer-region assistant-turns">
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
        <div className="assistant-pending" data-pending-preview>
          <p className="small">
            <strong>Avant la première question de cette conversation</strong>, voici exactement ce qui part. Les questions suivantes de la même conversation partiront directement.
          </p>
          <PreviewView preview={pending.preview} />
          <div className="providers-actions">
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                guarded(async () => {
                  const p = pending;
                  setPending(null);
                  await send(p.question, p.preview);
                })
              }
            >
              {busy ? 'Envoi en cours…' : `Envoyer à ${pending.preview.config.label}`}
            </Button>
            <Button disabled={busy} onClick={() => setPending(null)}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        <>
          {turns.length === 0 && (
            <div className="providers-actions" aria-label="Questions proposées">
              {PORTFOLIO_STARTERS.map((s) => (
                <Button key={s.label} size="sm" disabled={busy || !chosen} onClick={() => void ask(s.question)}>
                  {s.label}
                </Button>
              ))}
            </div>
          )}
          <FormField label="Votre question" htmlFor={`${uid}-question`} hint="Ctrl + Entrée pour envoyer. La question et la réponse sont gardées sur ce poste.">
            <textarea
              id={`${uid}-question`}
              rows={3}
              maxLength={ASK_QUESTION_MAX}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void ask(question);
                }
              }}
            />
          </FormField>
          <div className="providers-actions">
            <Button variant="primary" disabled={busy || !chosen || !question.trim()} onClick={() => void ask(question)}>
              {busy ? 'Envoi en cours…' : 'Envoyer'}
            </Button>
          </div>
        </>
      )}
      <ErrorBanner error={error} />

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
                      <Button size="sm" onClick={() => setQuestion(a.question ?? '')}>
                        Reposer cette question
                      </Button>
                      {confirmDelete === a.id ? (
                        <>
                          <span className="small">Effacer la question et la réponse ? La trace de l’envoi reste, sans contenu.</span>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              void call('providers.deleteAnswer', { id: a.id }).then(
                                () => {
                                  setConfirmDelete(null);
                                  kept.reload();
                                },
                                (e: unknown) => setError(toApiError(e)),
                              )
                            }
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
