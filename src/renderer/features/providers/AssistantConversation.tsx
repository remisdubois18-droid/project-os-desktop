/**
 * Conversation avec l'assistant IA d'un projet (chantier ASSISTANT-IA-CLAUDE, EP-15 de l'audit du 2026-12-11 ; s'appuie
 * sur le moteur de l'assistant « Projet », UC-41). Utilisée dans l'onglet « Assistant IA » d'un projet et dans la
 * rubrique « Assistant IA ».
 *
 * - **Conversation** : chaque question part avec les échanges précédents de la conversation (le serveur les borne et les
 *   neutralise) ; « Nouvelle conversation » repart de zéro.
 * - **Aperçu une fois par conversation** (choix du propriétaire, 2026-12-14) : la première question montre l'aperçu
 *   exact de ce qui part et attend « Envoyer à … » ; les suivantes partent directement, chacune avec « Voir ce qui est
 *   parti ». Le serveur exige toujours l'empreinte de l'aperçu : le corps envoyé est celui de l'aperçu.
 * - **Réponse citée ou refusée** : les sources vérifiées ouvrent la fiche ; une réponse sans source vérifiée est
 *   refusée à l'écran, son texte reste consultable sous un dépli (`AnswerView`, `refuseUnsourced`).
 * - **Changements proposés** (D-324) : l'assistant peut proposer de créer une action, une décision ou un risque, de
 *   changer un état ou une échéance. Chacun est une proposition du noyau, montrée sous la réponse avec « Accepter » et
 *   « Rejeter » (et dans l'onglet « Propositions ») ; rien n'est appliqué sans la personne.
 * - La réponse n'est pas officielle.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { AskPreview, AskResult, ProviderAnswer, ProviderConfig } from '../../../core/contracts/api/providers';
import type { Item, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import { ProposalRow } from '../projects/ProposalsTab';
import { ASK_HISTORY_MAX, ASK_QUESTION_MAX } from '../../../core/providers/ask';
import { localFirst } from '../../../core/providers/local-first';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { AnswerView } from './AnswerView';
import { SentDetails, StopButton, usageChanged } from './conversation-parts';
import { dataClassesSummary } from './DataSettingsPanel';
import { PreviewView, failureText } from './ProjectAssistantPanel';

type Task = 'project.question' | 'project.status';

/** Questions proposées pour démarrer (la première fait le point). */
export const STARTERS: readonly { label: string; question: string; task: Task }[] = [
  { label: 'Faire le point sur le projet', question: 'Fais le point sur le projet : avancement, retards, risques et décisions à prendre.', task: 'project.status' },
  { label: 'Actions en retard', question: 'Quelles actions sont en retard ou proches de leur échéance ?', task: 'project.question' },
  { label: 'Décisions en attente', question: 'Quelles décisions restent à prendre ?', task: 'project.question' },
  {
    label: 'Proposer les prochaines actions',
    question: 'Propose les actions à créer, et les états ou échéances à mettre à jour, pour faire avancer le projet.',
    task: 'project.question',
  },
  { label: 'Rédiger un compte rendu d’avancement', question: 'Rédige un court compte rendu d’avancement à envoyer : fait, en cours, retards, risques, décisions attendues.', task: 'project.status' },
  { label: 'Préparer la prochaine réunion', question: 'Prépare la prochaine réunion du projet : ordre du jour, points à trancher et questions à poser, du plus urgent au moins urgent.', task: 'project.question' },
  { label: 'Écrire un message de relance', question: 'Écris un message court et courtois pour relancer les actions en retard.', task: 'project.question' },
];

export interface Turn {
  key: number;
  question: string;
  task: Task;
  /** Aperçu de ce qui est parti ; `null` pour une réponse gardée, reprise. */
  preview: AskPreview | null;
  /** `null` tant que la réponse n'est pas revenue. */
  result: AskResult | null;
}

/** Échanges précédents joints à une demande : les réponses reçues, du plus ancien au plus récent, bornés en nombre. */
export function conversationHistory(turns: readonly Turn[]): { question: string; answer: string }[] {
  return turns
    .filter((t) => t.result?.answer)
    .map((t) => ({ question: t.question, answer: t.result!.answer!.text }))
    .slice(-ASK_HISTORY_MAX);
}

/** Ce qui, dans un aperçu, a été accepté une fois pour la conversation : un changement redemande l'aperçu. */
export function previewSignature(p: AskPreview): string {
  const c = p.config;
  return JSON.stringify([c.id, c.destination, c.model, c.sendsOutside, p.dataKinds.map((k) => k.label)]);
}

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
  const [configId, setConfigId] = useState('');
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  // Aperçu en attente de la confirmation (première question de la conversation seulement).
  const [pending, setPending] = useState<{ question: string; task: Task; preview: AskPreview } | null>(null);
  // Ce que la personne a vu et accepté à la première question (connexion, destination, modèle, données) : tant que l'aperçu
  // d'une question suivante dit la même chose, elle part directement ; sinon l'aperçu est remontré.
  const [approved, setApproved] = useState<string | null>(null);
  // Numéro de la conversation : un envoi parti avant « Nouvelle conversation » ne touche pas la suivante.
  const conversation = useRef(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  // Un double clic ne part qu'une fois : la garde est posée avant tout rendu.
  const inFlight = useRef(false);
  const answerRef = useRef<HTMLDivElement>(null);
  const [focusAnswer, setFocusAnswer] = useState(0);
  useEffect(() => {
    if (focusAnswer > 0) answerRef.current?.focus();
  }, [focusAnswer]);
  // Réponses gardées sur ce poste (aucune notice de changement : relues après chaque envoi).
  const kept = useQuery(() => call('providers.answers', { projectId }), [projectId], () => false);
  // Données que le réglage de l'espace laisse partir en plus du minimum (relu à chaque aperçu).
  const dataClasses = useQuery(() => call('assistantSettings.dataClasses', undefined), [projectId], () => false);

  // Propositions de l'assistant, relues à chaque changement du projet : l'état d'une proposition (acceptée, rejetée,
  // périmée) suit ce qui a été fait ici ou ailleurs.
  const aiProposals = useQuery(
    () => call('proposals.list', { projectId, sourceKind: 'ai' }),
    [projectId],
    (n) => n.some((x) => x.projectId === projectId),
  );
  const freshProposal = (p: Proposal) => aiProposals.data?.find((x) => x.id === p.id) ?? p;
  const scope = { project, method, items };
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const knownItemIds = items.map((i) => i.id);
  const titles = new Map(items.map((i) => [i.id, i.title]));
  const titleOf = (id: string) => titles.get(id) ?? null;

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

  const inputFor = (q: string, task: Task) => ({
    configId: chosen!.id,
    assistant: 'project' as const,
    task,
    projectId,
    perimeter: { typeKeys: typeKeys.slice(0, 50) },
    question: q,
    ...(turns.length ? { history: conversationHistory(turns) } : {}),
  });

  /** Envoi d'une demande dont l'aperçu vient d'être fait (jamais sans aperçu : l'empreinte l'exige). */
  const send = async (q: string, task: Task, preview: AskPreview) => {
    const key = nextKey.current++;
    const conv = conversation.current;
    const input = inputFor(q, task);
    setTurns((t) => [...t, { key, question: q, task, preview, result: null }]);
    setQuestion('');
    let result: AskResult;
    try {
      result = await call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    } catch (e) {
      // Refus avant tout envoi (aperçu périmé, accord retiré…) : la question revient dans le champ, le tour disparaît.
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

  const ask = (q: string, task: Task) =>
    guarded(async () => {
      const text = q.trim();
      if (!text || !chosen) return;
      const preview = await call('providers.askPreview', inputFor(text, task));
      dataClasses.reload();
      if (approved !== previewSignature(preview)) {
        setPending({ question: text, task, preview });
        return;
      }
      await send(text, task, preview);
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
    setTurns([{ key: nextKey.current++, question: a.question, task: 'project.question', preview: null, result }]);
    setFocusAnswer((n) => n + 1);
  };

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
        changements (créer une action ou une décision, changer un état ou une échéance) : rien n’est appliqué sans votre accord.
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
                  knownItemIds={knownItemIds}
                  onOpenItem={onOpenItem}
                  titleOf={titleOf}
                  refuseUnsourced
                />
                {t.result.proposals.length > 0 && (
                  <section className="assistant-proposals" aria-label="Changements proposés par l’assistant" data-turn-proposals>
                    <p className="small">
                      <strong>Changements proposés</strong> : rien n’est appliqué sans vous. Acceptez ou rejetez chacun ; ils restent aussi dans la rubrique « Propositions ».
                    </p>
                    <ul className="cockpit-list">
                      {t.result.proposals.map((p) => (
                        <ProposalRow key={p.id} p={freshProposal(p)} ctx={scope} onDone={() => aiProposals.reload()} />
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
                  await send(p.question, p.task, p.preview);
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
              {STARTERS.map((s) => (
                <Button key={s.label} size="sm" disabled={busy || !chosen} onClick={() => void ask(s.question, s.task)}>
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
                  void ask(question, 'project.question');
                }
              }}
            />
          </FormField>
          <div className="providers-actions">
            <Button variant="primary" disabled={busy || !chosen || !question.trim()} onClick={() => void ask(question, 'project.question')}>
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
        ) : (
          <KeptAnswers projectId={projectId} answers={kept.data ?? []} reload={kept.reload} knownItemIds={knownItemIds} onOpenItem={onOpenItem} titleOf={titleOf} onAskAgain={(q) => setQuestion(q)} onResume={resume} busy={busy} />
        )}
      </details>
    </section>
  );
}

type KeptAnswer = ProviderAnswer;

function KeptAnswers({
  answers,
  reload,
  knownItemIds,
  onOpenItem,
  titleOf,
  onAskAgain,
  onResume,
  busy,
}: {
  projectId: string;
  answers: readonly KeptAnswer[];
  reload: () => void;
  knownItemIds: readonly string[];
  onOpenItem: (id: string) => void;
  titleOf: (id: string) => string | null;
  onAskAgain: (question: string) => void;
  onResume: (answer: KeptAnswer) => void;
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
                <span className="small">Effacer la question et la réponse ? La trace de l’envoi reste, sans contenu.</span>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    void call('providers.deleteAnswer', { id: a.id })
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
