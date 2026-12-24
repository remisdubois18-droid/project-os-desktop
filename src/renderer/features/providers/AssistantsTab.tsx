/**
 * Onglet de projet « Assistants » (UC-41) : affiché seulement si un assistant est activé (ou si le projet a déjà des
 * envois). L'utilisateur saisit ou colle un compte rendu, voit **exactement** les données envoyées et leur
 * destination, confirme l'envoi ; l'assistant ne crée que des **propositions**, validées ou rejetées ici par un humain
 * (`proposals.accept` / `proposals.reject` du noyau, D-08). Rien n'est créé sans validation.
 */
import { ProcessingPlace } from '../../components/processing-place';
import { useId, useState } from 'react';
import type { ProposalAlert } from '../../../core/contracts/api/meetings';
import type { AssistantPreview, AssistantRunResult } from '../../../core/contracts/api/providers';
import type { Proposal } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { assistantsReads } from './reads';
import { Badge, Button, EmptyState, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import type { ProjectContext } from '../types';
import { proposalAlerts } from '../../../core/meetings/similarity';
import { AlertList } from '../projects/AlertList';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import { consentAssistants } from '../../../core/providers/consent';
import { AssistantConversation } from './AssistantConversation';
import { AssistantFillMarks } from './AssistantFillPanel';
import { plural } from '../../components/text';
import { localFirst } from '../../../core/providers/local-first';
import { CONFIRM_REASON_LABELS, readAssistantHeader } from '../../../core/providers/assistants';

/** Alertes de doublon et de contradiction du noyau (même fonction que l'écran de la réunion), sans rien écrire. */
export function assistantProposalAlerts(p: Proposal, ctx: ProjectContext, pending: Proposal[]): ProposalAlert[] {
  return proposalAlerts({
    method: ctx.method.definition,
    targetTypeKey: p.targetTypeKey,
    title: p.payload.title,
    items: ctx.items,
    pendingProposals: pending,
    selfProposalId: p.id,
  });
}

const MEETING_ACTIONS = 'meeting-actions';
const PROJECT_ASSISTANT = 'project';
const ASSISTANT_NAMES: Record<string, string> = { 'meeting-actions': 'Réunion — actions', project: 'Projet', administration: 'Administration', 'meeting-summary': 'Réunion — résumé', portfolio: 'Tous les projets' };

/** Connexions d'assistant activées dont l'accord nomme « Réunion — actions » (accord ancien sans liste compris). */
export function meetingActionsConnections(configs: readonly ProviderConfig[]): ProviderConfig[] {
  return configs.filter((c) => c.enabled && c.capability !== 'transcription' && consentAssistants(c.consent).includes(MEETING_ACTIONS));
}

/** Connexions d'assistant activées dont l'accord nomme l'assistant « Projet » : le panneau n'existe que s'il y en a une. */
export function projectAssistantConnections(configs: readonly ProviderConfig[]): ProviderConfig[] {
  return configs.filter((c) => c.enabled && c.capability !== 'transcription' && consentAssistants(c.consent).includes(PROJECT_ASSISTANT));
}

/**
 * Explique l'absence de connexion quand des connexions d'assistant sont activées mais aucune n'est accordée à
 * « Réunion — actions » (accord donné à « Projet » seul) : l'envoi serait refusé avant le réseau. Rien sinon.
 */
export function MeetingActionsConnections({ configs }: { configs: readonly ProviderConfig[] }) {
  const active = configs.filter((c) => c.enabled && c.capability !== 'transcription');
  if (active.length === 0 || meetingActionsConnections(configs).length > 0) return null;
  return (
    <EmptyState title="Aucune connexion accordée à cet assistant">
      Aucune connexion activée n’est accordée à « Réunion — actions » (accordée seulement à : {[...new Set(active.flatMap((c) => consentAssistants(c.consent)))].map((a) => ASSISTANT_NAMES[a] ?? a).join(', ')}). Dans la section « Services d’IA », désactivez la connexion puis activez-la en cochant « Réunion — actions ».
    </EmptyState>
  );
}

/**
 * « Valider » en un clic sans alerte ; avec alerte, il faut confirmer « J'ai vérifié : accepter » (comme la réunion). Mandat D-288,
 * r4-propositions : une proposition « à confirmer » (`toConfirm`, sa raison) demande toujours le second geste « Je confirme : accepter ».
 */
export function ValidationControls({
  alerts,
  toConfirm,
  confirming,
  busy,
  onValidate,
  onConfirm,
  onCancel,
  onReject,
}: {
  alerts: number;
  /** Raison « à confirmer » de la proposition (r4-propositions), absente si elle est ferme. */
  toConfirm?: string | null | undefined;
  confirming: boolean;
  busy: boolean;
  onValidate: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onReject: () => void;
}) {
  if (confirming) {
    return (
      <div className="providers-actions" role="group" aria-label="Confirmation de la validation">
        {toConfirm && <p className="small">Ce point n’a pas été arrêté en séance ({toConfirm}). Validez-le seulement si vous le confirmez.</p>}
        {alerts > 0 && (
          <p className="small">
            {alerts} {alerts > 1 ? 'alertes signalées' : 'alerte signalée'} ci-dessus. La validation créera l’élément officiel : confirmez que vous les avez vérifiées.
          </p>
        )}
        <Button size="sm" variant="primary" disabled={busy} onClick={onConfirm}>
          {toConfirm ? 'Je confirme : accepter' : 'J’ai vérifié : accepter'}
        </Button>
        <Button size="sm" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    );
  }
  return (
    <div className="providers-actions">
      <Button size="sm" variant="primary" disabled={busy} onClick={alerts > 0 || toConfirm ? onValidate : onConfirm}>
        Valider
      </Button>
      <Button size="sm" disabled={busy} onClick={onReject}>
        Rejeter
      </Button>
    </div>
  );
}

export function ProposalCard({ p, ctx, onDone, pending = [] }: { p: Proposal; ctx: ProjectContext; onDone: () => void; pending?: Proposal[] }) {
  const [error, setError] = useState<ApiError | null>(null);
  const [confirming, setConfirming] = useState(false);
  const alerts = assistantProposalAlerts(p, ctx, pending);
  const header = readAssistantHeader(p);
  const toConfirm = header?.confirm ? `${CONFIRM_REASON_LABELS[header.confirm]}${header.keptDate ? `, date retenue « ${header.keptDate} »` : ''}` : null;
  const type = ctx.method.definition.objectTypes.find((t) => t.key === p.targetTypeKey);
  const fields = Object.entries(p.payload.fields).filter(([, v]) => v !== null && v !== '');
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setError(toApiError(e));
    }
  };
  return (
    <li className="providers-proposal" data-proposal={p.payload.title}>
      <div>
        <strong>{p.payload.title}</strong> <Badge tone="warning">{toConfirm ? `À confirmer : ${toConfirm}` : 'À valider'}</Badge>
        <div className="small muted">
          {type?.label ?? p.targetTypeKey}
          {fields.map(([k, v]) => ` · ${type?.fields.find((f) => f.key === k)?.label ?? k} : ${Array.isArray(v) ? v.join(', ') : String(v)}`)}
        </div>
        {p.sourceExcerpt && <div className="small providers-excerpt">{p.sourceExcerpt}</div>}
      </div>
      <AlertList alerts={alerts} ctx={ctx} />
      <ErrorBanner error={error} />
      <ValidationControls
        alerts={alerts.length}
        toConfirm={toConfirm}
        confirming={confirming}
        busy={false}
        onValidate={() => setConfirming(true)}
        onConfirm={() =>
          act(() => {
            const note = [toConfirm ? `Confirmé après la séance (${toConfirm})` : null, alerts.length > 0 ? `Acceptée après vérification de ${plural(alerts.length, 'alerte', 'alertes')}` : null].filter(Boolean).join(' ; ');
            return call('proposals.accept', { id: p.id, ...(note ? { note } : {}) });
          })
        }
        onCancel={() => setConfirming(false)}
        onReject={() => act(() => call('proposals.reject', { id: p.id, note: 'Rejetée depuis l’onglet Assistants' }))}
      />
    </li>
  );
}

export function AssistantsTab({ ctx }: { ctx: ProjectContext }) {
  const uid = useId();
  const projectId = ctx.project.id;
  const configs = useQuery(() => assistantsReads.configs(), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const proposals = useQuery(() => assistantsReads.proposals(projectId), [projectId], (n) => n.some((x) => x.entityKind === 'proposal' || x.entityKind === 'provider_run'));
  // Doublons : comparés aux propositions en attente de toute origine (réunion comprise), pas seulement à celles de l'assistant.
  const allProposals = useQuery(() => assistantsReads.alertProposals(projectId), [projectId], (n) => n.some((x) => x.entityKind === 'proposal'));
  const runs = useQuery(() => assistantsReads.runs(projectId), [projectId], (n) => n.some((x) => x.entityKind === 'provider_run'));
  const enabled = meetingActionsConnections(configs.data ?? []);
  const projectConnections = projectAssistantConnections(configs.data ?? []);
  const actionTypes = ctx.method.definition.objectTypes.filter((t) => t.traits.includes('action'));
  // Réunion source (QA-04) : l'action validée est reliée à la réunion dont les notes ont été envoyées.
  const meetingTypes = ctx.method.definition.objectTypes.filter((t) => t.traits.includes('meeting')).map((t) => t.key);
  const meetings = useQuery(
    () => assistantsReads.meetings(projectId, meetingTypes),
    [projectId, meetingTypes.join(',')],
    (n) => n.some((x) => x.entityKind === 'item'),
  );
  const [sourceItemId, setSourceItemId] = useState('');
  const [configId, setConfigId] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<AssistantPreview | null>(null);
  const [result, setResult] = useState<AssistantRunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // IA du PC en priorité (IA-ANON, étape 2) : sans choix de la personne, une connexion de ce poste d'abord.
  const chosenConfig = configId || localFirst(enabled)?.id || '';
  const chosenType = typeKey || actionTypes[0]?.key || '';
  const input = { configId: chosenConfig, projectId, assistant: 'meeting-actions' as const, targetTypeKey: chosenType, text, ...(sourceItemId ? { sourceItemId } : {}) };
  const pending = (proposals.data ?? []).filter((p) => p.status === 'pending');
  const pendingAny = (allProposals.data ?? proposals.data ?? []).filter((p) => p.status === 'pending');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="providers-tab">
      {projectConnections.length > 0 && (
        <AssistantConversation
          projectId={projectId}
          typeKeys={ctx.method.definition.objectTypes.map((t) => t.key)}
          items={ctx.items}
          project={ctx.project}
          method={ctx.method}
          onOpenItem={(id) => ctx.openItem(id)}
          connections={projectConnections}
        />
      )}
      {/* Chantier IA-ANON (étape 3) : champs du projet remplis par l'assistant, avec « Annuler ». */}
      <AssistantFillMarks projectId={projectId} refOf={(id) => ctx.items.find((i) => i.id === id)?.ref ?? null} />
      <section className="card" aria-labelledby={`${uid}-title`}>
        <h2 id={`${uid}-title`}>Assistant « Réunion — actions »</h2>
        <p className="muted small">
          Facultatif : propose des actions à partir d’un compte rendu. Chaque action est une proposition à valider ou rejeter ; rien n’est créé sans vous.
        </p>
        {configs.error && !configs.data ? (
          <p className="small providers-error" data-unreadable="configs">
            Les connexions aux services d’IA n’ont pas pu être lues.
          </p>
        ) : enabled.length === 0 ? (
          (configs.data ?? []).some((c) => c.enabled && c.capability !== 'transcription') ? (
            <MeetingActionsConnections configs={configs.data ?? []} />
          ) : (
            <EmptyState title="Aucun assistant activé">Activez une connexion dans la section « Services d’IA » (données envoyées acceptées).</EmptyState>
          )
        ) : actionTypes.length === 0 ? (
          <EmptyState title="Aucun type d’action">La méthode de ce projet ne définit pas de type d’action.</EmptyState>
        ) : (
          <>
            <div className="providers-row">
              <FormField label="Assistant" htmlFor={`${uid}-config`}>
                <select
                  id={`${uid}-config`}
                  value={chosenConfig}
                  onChange={(e) => {
                    setConfigId(e.target.value);
                    setPreview(null);
                  }}
                >
                  {enabled.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} — {c.model} ({c.destination})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Type des propositions" htmlFor={`${uid}-type`}>
                <select
                  id={`${uid}-type`}
                  value={chosenType}
                  onChange={(e) => {
                    setTypeKey(e.target.value);
                    setPreview(null);
                  }}
                >
                  {actionTypes.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <FormField
              label="Réunion source (facultatif)"
              htmlFor={`${uid}-source`}
              hint="Les actions validées seront reliées à cette réunion. Ses notes générales remplissent le texte s’il est vide ; rien n’est envoyé avant votre confirmation."
            >
              <select
                id={`${uid}-source`}
                value={sourceItemId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceItemId(id);
                  setPreview(null);
                  if (id && !text.trim()) {
                    void run(async () => {
                      const d = await call('meetings.get', { meetingId: id });
                      setText((t) => (t.trim() ? t : d.generalNotes));
                    });
                  }
                }}
              >
                <option value="">Aucune</option>
                {(meetings.data ?? [])
                  .filter((m) => !m.deletedAt)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.ref} — {m.title}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="Compte rendu (texte envoyé)" htmlFor={`${uid}-text`} hint="Sont envoyés : ce texte, la date de la réunion choisie (sinon celle du jour) et des consignes fixes. Aucune autre donnée du projet.">
              <textarea
                id={`${uid}-text`}
                rows={6}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setPreview(null);
                }}
              />
            </FormField>
            <ErrorBanner error={error} />
            <Button disabled={busy || !text.trim()} onClick={() => run(async () => setPreview(await call('providers.preview', input)))}>
              Voir les données envoyées
            </Button>
            {preview && (
              <div className="providers-preview" aria-label="Données envoyées">
                <p>
                  Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».
                </p>
                <ProcessingPlace provider={preview.config.providerLabel} sendsOutside={preview.config.sendsOutside} destination={preview.config.destination} />
                <ul className="small">
                  {preview.dataSent.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                <p className="small muted">
                  {preview.request.method} {preview.request.url} · {preview.size} caractères{preview.requests.length > 1 ? ` en ${preview.requests.length} parties` : ''} · coûts et limites : {preview.costs}
                </p>
                <details>
                  <summary>Contenu exact de la requête</summary>
                  <pre className="providers-pre">{preview.request.body}</pre>
                </details>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const r = await call('providers.run', { ...input, fingerprint: preview.fingerprint });
                      setResult(r);
                      setPreview(null);
                      proposals.reload();
                      runs.reload();
                    })
                  }
                >
                  {busy ? 'Envoi en cours…' : `Envoyer à ${preview.config.label}`}
                </Button>
              </div>
            )}
            {result && (
              <div className={result.run.outcome === 'failed' ? 'banner banner-error' : 'banner banner-info'} role={result.run.outcome === 'failed' ? 'alert' : 'status'}>
                {result.run.outcome === 'failed' ? (
                  <>
                    <strong>Aucune proposition créée.</strong> {result.run.error} Vous pouvez réessayer.
                  </>
                ) : (
                  <>
                    <strong>{plural(result.proposals.length, 'proposition à valider', 'propositions à valider')}.</strong> Aucun élément n’a été créé.
                    {result.run.warnings.length > 0 && (
                      <ul className="small">
                        {result.run.warnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <section className="card" aria-labelledby={`${uid}-props`}>
        <h2 id={`${uid}-props`}>Propositions des assistants à valider{proposals.data ? ` (${pending.length})` : ''}</h2>
        {proposals.error && !proposals.data ? (
          <p className="small providers-error" data-unreadable="proposals">
            Les propositions de ce projet n’ont pas pu être lues.
          </p>
        ) : pending.length === 0 ? (
          <p className="muted small">Aucune proposition en attente.</p>
        ) : (
          <ul className="providers-proposals">
            {pending.map((p) => (
              <ProposalCard
                key={p.id}
                p={p}
                ctx={ctx}
                pending={pendingAny}
                onDone={() => {
                  proposals.reload();
                  allProposals.reload();
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby={`${uid}-runs`}>
        <h2 id={`${uid}-runs`}>Envois</h2>
        {runs.error && !runs.data ? (
          <p className="small providers-error" data-unreadable="runs">
            Les envois de ce projet n’ont pas pu être lus.
          </p>
        ) : (runs.data ?? []).length === 0 ? (
          <p className="muted small">Aucun envoi.</p>
        ) : (
          <table aria-label="Envois" className="table providers-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Assistant</th>
                <th>Destination</th>
                <th>Envoyé</th>
                <th>Résultat</th>
              </tr>
            </thead>
            <tbody>
              {(runs.data ?? []).map((r) => (
                <tr key={r.id}>
                  <td>
                    {formatDateTime(r.at)} · {r.by}
                  </td>
                  <td>
                    {r.configLabel} ({r.model})
                  </td>
                  <td>{r.destination}</td>
                  <td>{r.sentChars} caractères</td>
                  <td>{r.outcome === 'failed' ? <span className="providers-error">Échec : {r.error}</span> : plural(r.proposalIds.length, 'proposition', 'propositions')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
