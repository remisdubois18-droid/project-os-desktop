/**
 * Bloc replié « Mesure (facultatif) » du panneau « Transcription » (C2, UC-31) : garde, **sur ce poste seulement**, la durée
 * et les erreurs de chaque transcription (jamais le texte, ni le son, ni le nom d'un fichier). Désactivé par défaut ; rien
 * n'est envoyé : « Copier le résumé » passe par le presse-papiers du processus principal (`communications.copy`).
 */
import { useEffect, useState } from 'react';
import type { MeasureOutcome, TranscriptionMeasure, TranscriptionMeasures } from '../../../core/contracts/api/recordings';
import { ratioText, summaryText } from '../../../core/recordings/transcription-measure';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { Button, ErrorBanner } from '../../components/ui';
import { formatElapsed } from './transcription-progress';
import { failureText } from './transcription-text';

export const MEASURE_SENTENCE = 'Garde, sur ce poste seulement, la durée et les erreurs de chaque transcription : jamais le texte, ni le son, ni le nom d’un fichier. Rien n’est envoyé.';

const OUTCOMES: Record<MeasureOutcome, string> = {
  ok: 'Réussie',
  vide: 'Aucune parole reconnue',
  annulée: 'Annulée',
  échec: 'Échec',
  délai: 'Arrêtée : trop longue',
  'trop long': 'Enregistrement trop long',
};

const seconds = (s: number | null) => (s === null ? '—' : formatElapsed(s));

/** Nombre de lignes montrées (les plus récentes d'abord) ; le résumé copié les porte toutes. */
export const MEASURE_SHOWN = 10;

export interface MeasureViewProps {
  measures: TranscriptionMeasures;
  /** Le compte peut régler la mesure (droit d'administration). */
  canSet: boolean;
  busy: boolean;
  copied: string | null;
  error: ApiError | null;
  onToggle(enabled: boolean): void;
  onCopy(): void;
  onClear(): void;
}

export function MeasureView(p: MeasureViewProps) {
  const rows: TranscriptionMeasure[] = [...p.measures.rows].reverse().slice(0, MEASURE_SHOWN);
  return (
    <details className="transcription-measure" data-measure={p.measures.enabled ? 'on' : 'off'}>
      <summary>Mesure (facultatif)</summary>
      <div className="transcription-measure-body">
        <p className="small">{MEASURE_SENTENCE}</p>
        <ErrorBanner error={p.error} />
        <label className="recordings-check">
          <input type="checkbox" checked={p.measures.enabled} disabled={!p.canSet || p.busy} onChange={(e) => p.onToggle(e.target.checked)} /> Mesurer les prochaines transcriptions
        </label>
        {!p.canSet && <p className="small muted">Demandez à un responsable pour activer la mesure.</p>}
        {rows.length === 0 ? (
          <p className="small muted">Aucune mesure pour l’instant.</p>
        ) : (
          <>
            <table className="transcription-measure-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Où</th>
                  <th scope="col">Son</th>
                  <th scope="col">Durée totale</th>
                  <th scope="col">Vitesse</th>
                  <th scope="col">Résultat</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.at}-${i}`}>
                    <td>{r.at.replace('T', ' ')}</td>
                    <td>{r.engine === 'poste' ? 'Sur ce poste' : 'Service en ligne'}</td>
                    <td>{seconds(r.audioSeconds)}</td>
                    <td>{seconds(r.totalSeconds)}</td>
                    <td>{ratioText(r.ratio)}</td>
                    <td title={r.errorKind ? failureText(r.errorKind).message : undefined}>{OUTCOMES[r.outcome]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small muted">
              {p.measures.medianRatio === null ? 'Pas encore assez de transcriptions réussies pour estimer la durée d’après ce poste.' : `Vitesse médiane : ${ratioText(p.measures.medianRatio)}. Elle sert à estimer la durée avant de lancer.`}
            </p>
          </>
        )}
        <div className="recordings-actions">
          <Button size="sm" disabled={p.measures.rows.length === 0} onClick={p.onCopy}>
            Copier le résumé
          </Button>
          <Button size="sm" disabled={!p.canSet || p.busy || p.measures.rows.length === 0} onClick={p.onClear}>
            Effacer les mesures
          </Button>
          {p.copied && (
            <span className="small" role="status">
              {p.copied}
            </span>
          )}
        </div>
      </div>
    </details>
  );
}

export function MeasurePanel({ projectId }: { projectId: string }) {
  const q = useQuery(() => callIfAllowed('recordings.measures', {}), [], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const canSet = useQuery(async () => (await permissionFor('recordings.setMeasure')) === 'yes', []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // Résultat du dernier réglage, montré aussitôt (la case ne doit pas rebasculer en attendant la relecture) ; remplacé par la relecture.
  const [latest, setLatest] = useState<TranscriptionMeasures | null>(null);
  useEffect(() => setLatest(null), [q.data]);
  if (!q.data) return null; // compte sans droit de lecture : rien n'est montré, rien n'est demandé de plus
  const act = async (fn: () => Promise<TranscriptionMeasures | void>) => {
    setBusy(true);
    setError(null);
    setCopied(null);
    try {
      const r = await fn();
      if (r) setLatest(r);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      q.reload();
    }
  };
  return (
    <MeasureView
      measures={latest ?? q.data}
      canSet={!!canSet.data}
      busy={busy}
      copied={copied}
      error={error}
      onToggle={(enabled) => void act(() => call('recordings.setMeasure', { enabled }))}
      onClear={() => void act(() => call('recordings.setMeasure', { clear: true }))}
      onCopy={() =>
        void act(async () => {
          const r = await callIfAllowed('communications.copy', { projectId, text: summaryText(q.data!) }, projectId).catch(() => null);
          setCopied(r ? 'Résumé copié : relisez-le avant de l’envoyer, il ne contient que des nombres.' : 'La copie n’est pas disponible ici.');
        })
      }
    />
  );
}
