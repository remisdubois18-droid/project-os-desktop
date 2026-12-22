/**
 * Panneau de l'assistant « Administration — configuration » (UC-41, tranche ap-T7 ; fiche `assistants-projet-admin`
 * v14.2, T7, §2.3, D2). Il répond sur la configuration des **méthodes publiées** de l'espace : aucun projet, aucun
 * compte, aucun rôle, aucun journal. Il n'existe que si une connexion activée est accordée à « Administration » (la
 * rubrique n'affiche rien sinon). Une question, l'**aperçu exact** de ce qui partira (versions publiées envoyées,
 * requête, mention fixe des textes de configuration envoyés tels quels, blocs de modules non reconnus « non
 * envoyés », classes de données, coûts saisis ou « inconnu »), puis l'envoi sur confirmation seulement. La réponse est
 * du texte brut (`AnswerView`) ; ses sources sont des **clés de méthode** (une réponse sans source vérifiée est
 * affichée comme telle). Les réponses gardées sont retrouvées par `providers.answers` et effaçables. Rien ici ne
 * modifie une méthode. Statut des fournisseurs : « testé sur serveur simulé », jamais « vérifié » ; réglages et clés
 * restent par poste (D-48).
 */
import { ProcessingPlace } from '../../components/processing-place';
import { useEffect, useId, useRef, useState } from 'react';
import type { AskPreview, AskResult, ProviderAnswer, ProviderConfig } from '../../../core/contracts/api/providers';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { consentAssistants } from '../../../core/providers/consent';
import { AnswerView } from './AnswerView';
import { PICK_ACCOUNT_TEXT, failureText } from './ProjectAssistantPanel';
import { plural } from '../../components/text';
import { localFirst } from '../../../core/providers/local-first';

export const ADMIN_ASSISTANT = 'administration' as const;
export const ADMIN_TASK = 'admin.question' as const;
export const ADMIN_DEVICE_LIMIT_TEXT =
  'Réglages et clés par poste : la connexion et sa clé ne sont enregistrées que sur ce poste, elles ne suivent pas le compte sur un autre poste. Fournisseur testé sur serveur simulé, sans essai sur un compte réel.';
export const ADMIN_SOURCES_NOTE = 'Ici, les sources citées sont des clés de méthode : chacune désigne une méthode publiée de l’espace.';
/** Ajoutée à l'aperçu si le serveur ne l'a pas déjà dite (les textes de configuration partent tels quels). */
export const ADMIN_RAW_TEXT_REMINDER = 'Les textes de configuration des méthodes partent tels que saisis : un texte peut nommer un projet.';

/** Connexions d'assistant activées et accordées à « Administration » ; aucune : le panneau n'est pas montré. */
export function adminConnections(configs: readonly ProviderConfig[]): ProviderConfig[] {
  return configs.filter((c) => c.enabled && c.capability !== 'transcription' && consentAssistants(c.consent).includes(ADMIN_ASSISTANT));
}

/** Réponses gardées de l'Administration seules (celles d'un projet se retrouvent dans l'onglet du projet). */
export function adminKeptAnswers(all: readonly ProviderAnswer[]): ProviderAnswer[] {
  return all.filter((a) => a.assistant === ADMIN_ASSISTANT);
}

/** Raison de ne pas montrer le formulaire (aucune requête n'est alors faite), sinon `null`. */
export function adminPanelBlock(s: { team: boolean; hasAccount: boolean }): string | null {
  return s.team && !s.hasAccount ? PICK_ACCOUNT_TEXT : null;
}

/** Aperçu exact de la demande : tout ce qui partira, avant la confirmation. */
export function AdminPreviewView({ preview }: { preview: AskPreview }) {
  return (
    <div className="providers-preview" aria-label="Données envoyées" data-ask-preview>
      <p>
        Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».{' '}
        {preview.config.sendsOutside ? 'Les données quittent ce poste.' : 'Les données restent sur ce poste.'}
      </p>
      <ProcessingPlace provider={preview.config.providerLabel} sendsOutside={preview.config.sendsOutside} destination={preview.config.destination} />
      <p className="small">Classes de données autorisées : {preview.dataKinds.map((k) => k.label).join(', ')}.</p>
      <div>
        <strong className="small">Versions publiées qui partent</strong>
        {preview.sent.length === 0 ? (
          <p className="small muted">Aucune version publiée ne part.</p>
        ) : (
          <ul className="small">
            {preview.sent.map((s) => (
              <li key={s.label}>
                {s.label} : {s.count}
              </li>
            ))}
          </ul>
        )}
      </div>
      {preview.notSent.length > 0 && (
        <div>
          <strong className="small">Ce qui ne part pas</strong>
          <ul className="small">
            {preview.notSent.map((n) => (
              <li key={`${n.label}-${n.reason}`} data-not-sent={n.reason}>
                {n.reason === 'unreadable' ? `${n.label} — non lisible avec vos droits : rien n’en est envoyé` : `${n.label} — ${plural(n.count, 'élément lisible', 'éléments lisibles')} au-delà de la limite de taille`}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="small muted">
        {preview.notices.map((n) => (
          <li key={n}>{n}</li>
        ))}
        {!preview.notices.some((n) => n.includes('tels que saisis')) && <li>{ADMIN_RAW_TEXT_REMINDER}</li>}
      </ul>
      <p className="small muted">
        {preview.request.method} {preview.request.url} · {preview.size} caractères · coûts et limites : {preview.costs || 'inconnu'}
      </p>
      <details className="providers-details">
        <summary>Contenu exact de la requête</summary>
        <pre className="providers-pre">{preview.request.body}</pre>
      </details>
    </div>
  );
}

interface Readiness {
  team: boolean;
  accountId: string | null;
}

/**
 * Lit le compte puis monte le panneau **sous la clé du compte** : au changement de compte ou d'espace, tout l'état du
 * panneau (réponse, aperçu, réponses gardées) repart de zéro, jamais un résultat de l'ancien compte (UI-10).
 */
export function AdminAssistantPanel({ connections }: { connections: readonly ProviderConfig[] }) {
  const readiness = useQuery<Readiness>(
    () => Promise.resolve({ team: false, accountId: null }),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (readiness.data === undefined) return <p className="muted small">Chargement de l’assistant Administration…</p>;
  return <AdminAssistantBody key={`${readiness.data.team ? 'equipe' : 'poste'}:${readiness.data.accountId ?? 'aucun'}`} connections={connections} readiness={readiness.data} />;
}

function AdminAssistantBody({ connections, readiness }: { connections: readonly ProviderConfig[]; readiness: Readiness }) {
  const uid = useId();
  // Aucune notice de changement n'accompagne l'écriture d'une réponse gardée (table propre au poste) : rechargée à la main.
  const kept = useQuery(() => call('providers.answers', undefined).catch(() => [] as ProviderAnswer[]), [], () => false);
  const [configId, setConfigId] = useState('');
  const [question, setQuestion] = useState('');
  const [preview, setPreview] = useState<AskPreview | null>(null);
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // Une demande à la fois : la garde est posée avant tout rendu (un double clic ne part qu'une fois).
  const inFlight = useRef(false);
  const answerRef = useRef<HTMLDivElement>(null);
  const [focusAnswer, setFocusAnswer] = useState(0);
  useEffect(() => {
    if (focusAnswer > 0) answerRef.current?.focus();
  }, [focusAnswer]);

  // IA du PC en priorité (IA-ANON, étape 2) : sans choix de la personne, une connexion de ce poste d'abord.
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const input = chosen ? { configId: chosen.id, assistant: ADMIN_ASSISTANT, task: ADMIN_TASK, question: question.trim() } : null;
  const noOpen = () => undefined;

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

  const block = adminPanelBlock({ team: readiness.team, hasAccount: readiness.accountId !== null });
  const mine = adminKeptAnswers(kept.data ?? []);
  const keptCurrent = result?.answer ? mine.find((a) => a.runId === result.run.id) : undefined;
  const others = mine.filter((a) => a.runId !== result?.run.id);

  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-admin-assistant>
      <h2 id={`${uid}-title`}>Assistant « Administration — configuration »</h2>
      <p className="muted small">
        Facultatif : répond à une question sur la configuration des méthodes publiées de l’espace, à partir des seules versions listées à l’aperçu. Ni comptes, ni rôles, ni journal. La réponse n’est pas officielle et ne modifie aucune méthode.
      </p>
      <p className="muted small" data-device-limit>
        {ADMIN_DEVICE_LIMIT_TEXT}
      </p>
      {block !== null ? (
        <EmptyState title="Assistant Administration indisponible pour ce compte">
          <span data-panel-block>{block}</span>
        </EmptyState>
      ) : (
        <>
          <FormField label="Connexion de l’assistant" htmlFor={`${uid}-config`}>
            <select
              id={`${uid}-config`}
              value={chosen?.id ?? ''}
              onChange={(e) => {
                setConfigId(e.target.value);
                setPreview(null);
              }}
            >
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} — {c.model} ({c.destination})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Votre question" htmlFor={`${uid}-question`} hint="Votre question est gardée sur ce poste avec la réponse, pour vous seul, et se retrouve dans les sauvegardes de ce poste. Rien n’est envoyé avant votre confirmation.">
            <textarea
              id={`${uid}-question`}
              rows={3}
              maxLength={4000}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                setPreview(null);
              }}
            />
          </FormField>
          <ErrorBanner error={error} />
          <div className="providers-actions">
            <Button
              disabled={busy || !input || !input.question}
              onClick={() =>
                guarded(async () => {
                  setResult(null);
                  setPreview(await call('providers.askPreview', input!));
                })
              }
            >
              Voir les données envoyées
            </Button>
          </div>
          {preview && (
            <>
              <AdminPreviewView preview={preview} />
              <Button
                variant="primary"
                disabled={busy}
                onClick={() =>
                  guarded(async () => {
                    const sent = preview;
                    // L'aperçu est consommé quoi qu'il arrive : un nouvel envoi exige un nouvel aperçu.
                    setPreview(null);
                    const r = await call('providers.ask', { ...input!, fingerprint: sent.fingerprint });
                    setResult(r);
                    kept.reload();
                    setFocusAnswer((n) => n + 1);
                  })
                }
              >
                {busy ? 'Envoi en cours…' : `Envoyer à ${preview.config.label}`}
              </Button>
            </>
          )}
        </>
      )}
      <div ref={answerRef} tabIndex={-1} aria-live="polite" aria-label="Réponse de l’assistant" data-answer-region className="providers-answer-region">
        {result &&
          (result.answer ? (
            <div data-answer-current>
              <AnswerView text={result.answer.text} sources={result.answer.sources} notices={result.answer.notices} warnings={result.warnings} knownItemIds={[]} onOpenItem={noOpen} />
              <p className="small muted">{ADMIN_SOURCES_NOTE}</p>
              {keptCurrent && (
                <DeleteControl
                  id={keptCurrent.id}
                  confirming={confirmDelete === keptCurrent.id}
                  onAsk={() => setConfirmDelete(keptCurrent.id)}
                  onCancel={() => setConfirmDelete(null)}
                  onConfirm={() =>
                    guarded(async () => {
                      await call('providers.deleteAnswer', { id: keptCurrent.id });
                      setConfirmDelete(null);
                      setResult(null);
                      kept.reload();
                    })
                  }
                  busy={busy}
                />
              )}
            </div>
          ) : (
            <div className="banner banner-error" role="alert" data-answer-failed>
              <strong>Aucune réponse.</strong> {failureText(result.run.errorKind)} Vous pouvez réessayer.
            </div>
          ))}
      </div>

      <h3 className="providers-panel-title">Réponses gardées pour vous sur ce poste</h3>
      {others.length === 0 ? (
        <p className="muted small">Aucune autre réponse gardée.</p>
      ) : (
        <ul className="providers-proposals" data-kept-answers>
          {others.map((a) => (
            <li key={a.id} className="providers-proposal" data-kept-answer={a.id}>
              <div className="small muted">{formatDateTime(a.at)} · Question sur la configuration</div>
              {a.masked || !a.answer ? (
                <p className="small" data-masked>
                  {a.maskedReason ?? 'Cette réponse n’est plus lisible avec vos droits actuels.'}
                </p>
              ) : (
                <>
                  <p className="small">
                    <strong>Question :</strong> <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.question}</span>
                  </p>
                  <AnswerView text={a.answer.text} sources={a.answer.sources} notices={a.answer.notices} warnings={a.warnings} knownItemIds={[]} onOpenItem={noOpen} />
                  <div className="providers-actions">
                    <Button
                      size="sm"
                      onClick={() => {
                        setQuestion(a.question ?? '');
                        setPreview(null);
                        setResult(null);
                      }}
                    >
                      Reposer cette question
                    </Button>
                  </div>
                </>
              )}
              <DeleteControl
                id={a.id}
                confirming={confirmDelete === a.id}
                onAsk={() => setConfirmDelete(a.id)}
                onCancel={() => setConfirmDelete(null)}
                onConfirm={() =>
                  guarded(async () => {
                    await call('providers.deleteAnswer', { id: a.id });
                    setConfirmDelete(null);
                    kept.reload();
                  })
                }
                busy={busy}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Effacement d'une réponse gardée : demande de confirmation avant d'effacer son contenu. */
function DeleteControl({ id, confirming, busy, onAsk, onCancel, onConfirm }: { id: string; confirming: boolean; busy: boolean; onAsk: () => void; onCancel: () => void; onConfirm: () => void }) {
  if (confirming) {
    return (
      <div className="providers-actions" role="group" aria-label="Confirmation de l’effacement" data-delete-confirm={id}>
        <span className="small">Effacer la question et la réponse ? La trace de l’envoi reste, sans contenu.</span>
        <Button size="sm" variant="danger" disabled={busy} onClick={onConfirm}>
          Confirmer l’effacement
        </Button>
        <Button size="sm" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    );
  }
  return (
    <div className="providers-actions">
      <Button size="sm" disabled={busy} onClick={onAsk}>
        Effacer cette réponse
      </Button>
    </div>
  );
}
