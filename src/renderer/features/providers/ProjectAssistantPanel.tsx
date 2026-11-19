/**
 * Panneau de l'assistant « Projet — questions et point » (UC-41, tranche ap-T5 ; fiche `assistants-projet-admin` v14.2,
 * T5, D3, D4, D5 b, REV-DR-9). Une question, l'**aperçu exact** de ce qui partira (éléments, requête, mention fixe,
 * classes de données, coûts saisis ou « inconnu », types « non lisibles en entier » nommés), puis l'envoi sur
 * confirmation seulement ; la réponse est du texte brut (`AnswerView`), les réponses gardées sont retrouvées par
 * `providers.answers` et effaçables. Un compte qui ne lit pas le projet en entier, ou qui n'a pas choisi son compte en
 * équipe, voit un message **à la place du formulaire** et aucune requête n'est faite. Rien ici ne modifie le projet.
 * Statut des fournisseurs : « testé sur serveur simulé », jamais « vérifié » ; réglages et clés restent par poste (D-48).
 * Tranche T15 : le panneau dit le réglage des données choisies par l'administrateur (minimum seul, ou textes longs,
 * personnes, montants en plus) ; l'aperçu liste ce qui a été retiré avant l'envoi.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { AskPreview, AskResult, ProviderConfig } from '../../../core/contracts/api/providers';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { callIfAllowed } from '../../components/permissions';
import type { ProjectContext } from '../types';
import { AnonymizedPreview } from './AnonymizedPreview';
import { AnswerView } from './AnswerView';
import { AssistantFillMarks } from './AssistantFillPanel';
import { localFirst } from '../../../core/providers/local-first';
import { plural } from '../../components/text';
import { dataClassesSummary } from './DataSettingsPanel';

export const PROJECT_WHOLE_TEXT = 'L’assistant Projet demande la lecture du projet entier.';
export const PICK_ACCOUNT_TEXT = 'Choisissez votre compte pour utiliser l’assistant.';
export const DEVICE_LIMIT_TEXT =
  'Réglages et clés par poste : la connexion et sa clé ne sont enregistrées que sur ce poste, elles ne suivent pas le compte sur un autre poste. Fournisseur testé sur serveur simulé, sans essai sur un compte réel.';

const TASKS = [
  { key: 'project.question', label: 'Question sur le projet' },
  { key: 'project.status', label: 'Point sur le projet' },
] as const;
type TaskKey = (typeof TASKS)[number]['key'];
const PERIMETER_MAX = 50;

/** Raison de ne pas montrer le formulaire (aucune requête n'est alors faite), sinon `null`. */
export function projectPanelBlock(s: { team: boolean; hasAccount: boolean; copy: boolean; readable: boolean }): string | null {
  if (s.team && !s.hasAccount) return PICK_ACCOUNT_TEXT;
  if (s.copy || !s.readable) return PROJECT_WHOLE_TEXT;
  return null;
}

const FAILURES: Record<string, string> = {
  auth: 'Le fournisseur a refusé l’accès : vérifiez la clé enregistrée sur ce poste.',
  rate_limit: 'Le fournisseur limite l’utilisation pour le moment : réessayez plus tard.',
  not_found: 'Le fournisseur ne trouve pas le point d’accès ou le modèle : vérifiez la connexion.',
  bad_request: 'La demande n’a pas pu aboutir : la connexion, l’accord ou vos droits ont changé pendant l’envoi.',
  server: 'Le fournisseur a rencontré une erreur : réessayez plus tard.',
  invalid_response: 'La réponse du fournisseur est vide ou n’a pas le format attendu.',
  network: 'Le fournisseur n’a pas pu être joint : vérifiez l’adresse et le réseau.',
  timeout: 'Le fournisseur n’a pas répondu à temps : réessayez plus tard.',
  too_large: 'La demande est trop volumineuse pour le fournisseur : réduisez le périmètre.',
  redirect: 'Le fournisseur a répondu par une redirection, non suivie : vérifiez l’adresse.',
};

/** Texte fixe d'un échec d'envoi : jamais le message du fournisseur. */
export function failureText(kind: string | null): string {
  return (kind !== null ? FAILURES[kind] : undefined) ?? 'L’envoi a échoué. Rien n’a été gardé.';
}

/** Aperçu exact de la demande : tout ce qui partira, avant la confirmation. */
export function PreviewView({ preview }: { preview: AskPreview }) {
  return (
    <div className="providers-preview" aria-label="Données envoyées" data-ask-preview>
      <p>
        Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».{' '}
        {preview.config.sendsOutside ? 'Les données quittent ce poste.' : 'Les données restent sur ce poste.'}
      </p>
      <p className="small">Classes de données autorisées : {preview.dataKinds.map((k) => k.label).join(', ')}.</p>
      <div>
        <strong className="small">Éléments qui partent</strong>
        {preview.sent.length === 0 ? (
          <p className="small muted">Aucun élément du projet ne part.</p>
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
          <strong className="small">Éléments qui ne partent pas</strong>
          <ul className="small">
            {preview.notSent.map((n) => (
              <li key={`${n.label}-${n.reason}`} data-not-sent={n.reason}>
                {n.reason === 'unreadable' ? `${n.label} — non lisible en entier : rien n’en est envoyé` : `${n.label} — ${plural(n.count, 'élément lisible', 'éléments lisibles')} au-delà de la limite de taille`}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="small muted">
        {preview.notices.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <AnonymizedPreview preview={preview} />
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

/** Gabarit commun à un message qui remplace le formulaire. */
function PanelNotice({ title, children }: { title: string; children: string }) {
  return (
    <EmptyState title={title}>
      <span data-panel-block>{children}</span>
    </EmptyState>
  );
}

interface Readiness {
  team: boolean;
  accountId: string | null;
  readable: boolean;
}

/**
 * Lit le compte et le droit de lire le projet entier, puis monte le panneau **sous la clé du compte** : au changement de
 * compte ou d'espace, tout l'état du panneau (réponse, aperçu, réponses gardées) repart de zéro, jamais un résultat de
 * l'ancien compte (UI-10).
 */
export function ProjectAssistantPanel({ ctx, connections }: { ctx: ProjectContext; connections: readonly ProviderConfig[] }) {
  const projectId = ctx.project.id;
  const readiness = useQuery<Readiness>(
    async () => {
      const status = await call('access.status', undefined);
      // Lecture du projet entier : sans le droit, aucun appel (aucun refus inscrit) ; `null` = non lisible.
      const detail = status.team ? await callIfAllowed('projects.get', { id: projectId }, projectId) : true;
      return { team: status.team, accountId: status.currentAccount?.id ?? null, readable: detail !== null };
    },
    [projectId],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (readiness.data === undefined) return <p className="muted small">Chargement de l’assistant Projet…</p>;
  return <ProjectAssistantBody key={`${readiness.data.team ? 'equipe' : 'poste'}:${readiness.data.accountId ?? 'aucun'}`} ctx={ctx} connections={connections} readiness={readiness.data} />;
}

function ProjectAssistantBody({ ctx, connections, readiness }: { ctx: ProjectContext; connections: readonly ProviderConfig[]; readiness: Readiness }) {
  const uid = useId();
  const projectId = ctx.project.id;
  // Aucune notice de changement n'accompagne l'écriture d'une réponse gardée (table propre au poste) : rechargée à la main.
  const kept = useQuery(() => call('providers.answers', { projectId }).catch(() => []), [projectId], () => false);
  // Réglage des données envoyées (T15), lu seulement avec le droit ; relu à chaque aperçu (aucune notice de changement).
  const dataClasses = useQuery(() => callIfAllowed('assistantSettings.dataClasses', undefined), [projectId], () => false);
  const [configId, setConfigId] = useState('');
  const [task, setTask] = useState<TaskKey>('project.question');
  const [question, setQuestion] = useState('');
  const [preview, setPreview] = useState<AskPreview | null>(null);
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // Un double clic ne part qu'une fois : la garde est posée avant tout rendu.
  const inFlight = useRef(false);
  const answerRef = useRef<HTMLDivElement>(null);
  const [focusAnswer, setFocusAnswer] = useState(0);
  useEffect(() => {
    if (focusAnswer > 0) answerRef.current?.focus();
  }, [focusAnswer]);

  // IA du PC en priorité (IA-ANON, étape 2) : sans choix de la personne, une connexion de ce poste d'abord.
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const input = chosen
    ? {
        configId: chosen.id,
        assistant: 'project' as const,
        task,
        projectId,
        perimeter: { typeKeys: ctx.method.definition.objectTypes.slice(0, PERIMETER_MAX).map((t) => t.key) },
        question: question.trim(),
      }
    : null;
  const knownItemIds = ctx.items.map((i) => i.id);
  const open = (id: string) => ctx.openItem(id);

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

  const block = projectPanelBlock({ team: readiness.team, hasAccount: readiness.accountId !== null, copy: !!ctx.project.copy, readable: readiness.readable });
  const keptCurrent = result?.answer ? (kept.data ?? []).find((a) => a.runId === result.run.id) : undefined;
  const others = (kept.data ?? []).filter((a) => a.runId !== result?.run.id);

  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-project-assistant>
      <h2 id={`${uid}-title`}>Assistant « Projet — questions et point »</h2>
      <p className="muted small">
        Facultatif : répond à une question sur ce projet à partir des seuls éléments listés à l’aperçu. La réponse n’est pas officielle et ne modifie rien.
      </p>
      <p className="muted small" data-device-limit>
        {DEVICE_LIMIT_TEXT}
      </p>
      {dataClasses.data && (
        <p className="small" data-data-classes>
          {dataClassesSummary(dataClasses.data)} {dataClasses.data.stationOnly ? 'Ce réglage est celui de ce poste. ' : ''}L’aperçu de chaque demande montre ce qui part et ce qui est retiré.
        </p>
      )}
      {block !== null ? (
        <PanelNotice title="Assistant Projet indisponible pour ce compte">{block}</PanelNotice>
      ) : (
        <>
          <div className="providers-row">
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
            <FormField label="Demande" htmlFor={`${uid}-task`}>
              <select
                id={`${uid}-task`}
                value={task}
                onChange={(e) => {
                  setTask(e.target.value as TaskKey);
                  setPreview(null);
                }}
              >
                {TASKS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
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
                  dataClasses.reload();
                })
              }
            >
              Voir les données envoyées
            </Button>
          </div>
          {preview && (
            <>
              <PreviewView preview={preview} />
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
      {/* Chantier IA-ANON (étape 3) : champs du projet remplis par l'assistant, avec « Annuler ». */}
      <AssistantFillMarks projectId={projectId} refOf={(id) => ctx.items.find((i) => i.id === id)?.ref ?? null} />
      <div ref={answerRef} tabIndex={-1} aria-live="polite" aria-label="Réponse de l’assistant" data-answer-region className="providers-answer-region">
        {result &&
          (result.answer ? (
            <div data-answer-current>
              <AnswerView text={result.answer.text} sources={result.answer.sources} notices={result.answer.notices} warnings={result.warnings} knownItemIds={knownItemIds} onOpenItem={open} />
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
              <div className="small muted">
                {formatDateTime(a.at)} · {TASKS.find((t) => t.key === a.task)?.label ?? a.task}
              </div>
              {a.masked || !a.answer ? (
                <p className="small" data-masked>
                  {a.maskedReason ?? 'Cette réponse n’est plus lisible avec vos droits actuels.'}
                </p>
              ) : (
                <>
                  <p className="small">
                    <strong>Question :</strong> <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.question}</span>
                  </p>
                  <AnswerView text={a.answer.text} sources={a.answer.sources} notices={a.answer.notices} warnings={a.warnings} knownItemIds={knownItemIds} onOpenItem={open} />
                  <div className="providers-actions">
                    <Button
                      size="sm"
                      onClick={() => {
                        setQuestion(a.question ?? '');
                        setTask((TASKS.find((t) => t.key === a.task)?.key ?? 'project.question') as TaskKey);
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
