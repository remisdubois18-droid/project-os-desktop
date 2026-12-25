/**
 * Résumé rédigé par une IA (C1, UC-32, facultatif). Disponible seulement si une connexion d'assistant **activée** couvre
 * « Réunion — résumé » (accord par assistant) et qu'une transcription existe ; jamais imposé, rien ne part sans le geste
 * « Envoyer » après l'aperçu exact. Le résumé reçu est une proposition **non officielle** : il n'entre dans le compte
 * rendu que par « Reprendre dans le compte rendu », qui l'écrit dans la section réservée avec sa provenance ; sinon il
 * n'est pas gardé. Ce fichier n'importe pas `features/providers` (frontière d'isolement) : il passe par l'API.
 */
import { useState } from 'react';
import type { MeetingDetail, MinutesSourceInfo } from '../../../core/contracts/api/meetings';
import type { AskPreview, AskResult, ProviderConfig } from '../../../core/contracts/api/providers';
import { AI_SUMMARY_SECTION_KEY } from '../../../core/meetings/spoken';
import { consentCovers } from '../../../core/providers/consent';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { AnonymizedPreview } from '../../components/ai-preview/AnonymizedPreview';
import { ProcessingPlace } from '../../components/processing-place';
import { localFirst } from '../../../core/providers/local-first';
import { useRunner } from '../../components/use-runner';

export const SUMMARY_LABEL = 'Proposition rédigée par une IA — non officielle, à relire';
export const NOT_KEPT_NOTICE = 'Ce résumé n’est pas conservé tant que vous ne le reprenez pas.';
export const REACTIVATE_HINT = 'Pour une connexion déjà activée : dans « Services d’IA », choisissez « Modifier l’accord », puis cochez « Réunion — résumé » (l’accord est donné assistant par assistant).';

/** Connexions d'assistant activées dont l'accord couvre « Réunion — résumé ». */
export function summaryConnections(configs: readonly (Pick<ProviderConfig, 'id' | 'label' | 'capability' | 'enabled' | 'consent'> & { sendsOutside?: boolean })[]): { id: string; label: string; sendsOutside?: boolean }[] {
  // `sendsOutside` suit la connexion quand il est connu (IA-ANON, étape 2 : choix par défaut d'une connexion de ce poste).
  return configs
    .filter((c) => c.capability !== 'transcription' && c.enabled && consentCovers(c.consent, 'meeting-summary', 'meeting.summary'))
    .map((c) => ({ id: c.id, label: c.label, ...(c.sendsOutside === undefined ? {} : { sendsOutside: c.sendsOutside }) }));
}

/** Raison pour laquelle le résumé n'est pas disponible, `null` s'il l'est. */
export function aiUnavailableReason(a: { connections: number; hasTranscript: boolean }): string | null {
  if (a.connections === 0) return 'Aucun service d’IA n’est activé pour les résumés : c’est facultatif, voir « Services d’IA ».';
  if (!a.hasTranscript) return 'Aucune transcription de cette réunion sur ce poste : rien à résumer.';
  return null;
}

const day = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

/** Ligne de provenance écrite sous le résumé repris : assistant, modèle, destination, relecteur, date. */
export function provenanceLine(p: { model: string; destination: string; by: string; at: string }): string {
  return `${SUMMARY_LABEL}. Assistant : Réunion — résumé ; modèle : ${p.model} ; destination : ${p.destination} ; repris par ${p.by} le ${day(p.at)}.`;
}

/** Texte de la section réservée après la reprise : le résumé, puis sa provenance. */
export const summarySectionBody = (summary: string, provenance: string) => `${summary.trim()}\n\n${provenance}`;

/** Le brouillon a-t-il la section réservée (il faut l'avoir généré dans ce mode) ? */
export const hasSummarySection = (detail: Pick<MeetingDetail, 'minutesDraft'>) => !!detail.minutesDraft?.sections.some((s) => s.key === AI_SUMMARY_SECTION_KEY);

/** Connexions utilisables pour les résumés, lues par `providers.list` (vide si la lecture est refusée). */
export function useSummaryConnections() {
  const list = useQuery(() => call('providers.list', {}), [], exceptProjectContent);
  return { loading: list.loading && !list.data, connections: summaryConnections(list.data ?? []) };
}

/** Ce qui partira pour un résumé, avant la confirmation. */
export function SummaryPreview({ preview }: { preview: AskPreview }) {
  return (
    <>
      <p className="small">
        Destination : {preview.config.destination} ({preview.config.model}).{' '}
        <strong>{preview.config.sendsOutside ? 'Ce texte quitte ce poste.' : 'Ce texte reste sur ce poste.'}</strong> Taille : {preview.size.toLocaleString('fr-FR')} caractères, en une seule demande.
      </p>
      {/* V-14 (FDP-07) : lieu du traitement, comme dans les autres aperçus avant envoi. */}
      <ProcessingPlace provider={preview.config.providerLabel} sendsOutside={preview.config.sendsOutside} destination={preview.config.destination} />
      {preview.notices.map((n) => (
        <p key={n} className="small muted">
          {n}
        </p>
      ))}
      <AnonymizedPreview preview={preview} />
      <details>
        <summary className="small">Contenu exact de la requête</summary>
        <pre className="meetings-pre meetings-ai-body">{preview.request.body}</pre>
      </details>
    </>
  );
}

export function MinutesAiSummary({ detail, source, connections, onChanged }: { detail: MeetingDetail; source: MinutesSourceInfo; connections: { id: string; label: string; sendsOutside?: boolean }[]; onChanged: () => void }) {
  const { run, error, busy } = useRunner();
  const [configId, setConfigId] = useState<string | null>(null);
  const [preview, setPreview] = useState<AskPreview | null>(null);
  const [result, setResult] = useState<AskResult | null>(null);
  const hasTranscript = source.recordings.length > 0;
  const why = aiUnavailableReason({ connections: connections.length, hasTranscript });
  const meetingId = detail.meeting.id;
  // IA du PC en priorité (IA-ANON, étape 2) : sans choix de la personne, une connexion de ce poste d'abord.
  const chosen = configId ?? localFirst(connections)?.id ?? '';
  const input = { configId: chosen, assistant: 'meeting-summary' as const, task: 'meeting.summary' as const, projectId: detail.meeting.projectId, meetingId };
  const draft = detail.minutesDraft;
  const canTake = !!draft && hasSummarySection(detail) && detail.editable.content;

  const take = async () => {
    if (!result?.answer || !preview || !draft) return;
    const actor = await call('profile.get', undefined);
    const body = summarySectionBody(result.answer.text, provenanceLine({ model: preview.config.model, destination: preview.config.destination, by: actor.name, at: new Date().toISOString() }));
    const saved = await run(() => call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: AI_SUMMARY_SECTION_KEY, body }] }), 'Résumé repris dans le compte rendu');
    if (saved) {
      setPreview(null);
      setResult(null);
      onChanged();
    }
  };

  return (
    <div className="meetings-ai" data-ai-summary>
      <h4>Résumé par une IA (facultatif)</h4>
      {why ? (
        <p className="small muted" role="status" data-ai-unavailable>
          {why} {connections.length > 0 ? '' : REACTIVATE_HINT}
        </p>
      ) : (
        <>
          <p className="small muted">Rien n’est envoyé sans votre geste. {NOT_KEPT_NOTICE}</p>
          <ErrorBanner error={error} />
          {connections.length > 1 && (
            <label className="small">
              Connexion{' '}
              <select value={chosen} disabled={busy} onChange={(e) => (setConfigId(e.target.value), setPreview(null), setResult(null))}>
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!preview && !result && (
            <Button disabled={busy} onClick={() => void run(() => call('providers.askPreview', input)).then((p) => p && setPreview(p))}>
              Voir ce qui serait envoyé
            </Button>
          )}
          {preview && !result && (
            <div className="meetings-ai-preview" data-ai-preview>
              <SummaryPreview preview={preview} />
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => call('providers.ask', { ...input, fingerprint: preview.fingerprint })).then((r) => r && (setResult(r), r.error && setPreview(null)))}
              >
                Envoyer
              </Button>{' '}
              <Button variant="ghost" disabled={busy} onClick={() => setPreview(null)}>
                Annuler
              </Button>
              {busy && <Spinner label="Envoi en cours…" />}
            </div>
          )}
          {result?.error && (
            <p className="banner banner-error" role="alert">
              {result.error}
            </p>
          )}
          {result?.answer && (
            <div className="meetings-ai-answer" data-ai-answer>
              <label className="small" htmlFor="meetings-ai-text">
                <strong>{SUMMARY_LABEL}</strong>
              </label>
              <textarea id="meetings-ai-text" readOnly rows={10} value={result.answer.text} />
              {!canTake && <p className="small muted">Pour reprendre ce résumé, générez d’abord le brouillon avec le choix « Un résumé rédigé par une IA » (section « Résumé proposé par une IA »).</p>}
              <Button variant="primary" disabled={busy || !canTake} onClick={() => void take()}>
                Reprendre dans le compte rendu
              </Button>{' '}
              <Button variant="ghost" disabled={busy} onClick={() => (setResult(null), setPreview(null))}>
                Ne pas le reprendre
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
