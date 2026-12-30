/**
 * Étape « Transcrire » d'un enregistrement (C2, UC-31) : utilisée par le panneau « Transcription » de la réunion **et** par
 * la carte de la rubrique « Enregistrements » (un seul code, un seul vocabulaire).
 * - moteur du poste : un seul geste (phrase près du bouton, aucun aperçu ni case) ; le moteur se prépare au premier clic ;
 *   barre d'avancement, annulation confirmée dans la ligne ;
 * - service en ligne : aperçu des données envoyées et case d'accord, sans exception (R-31, D-27).
 * Le backend reste la vérité : l'écran se rattache à une transcription en cours au retour dans la réunion.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { LocalEngineState } from '../../../core/contracts/api/providers';
import type { RecordingSummary, SendPreview, TranscriptionProgress } from '../../../core/contracts/api/recordings';
import { VOICE_NOT_MASKED } from '../../../core/providers/anonymize-voice';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { ProcessingPlace } from '../../components/processing-place';
import { decodeAudioToWav } from './decodeAudio';
import { EngineStatusView, useOnModelInstalled } from './EngineStatus';
import { durationNote, engineView, failureOf, transcribeOnPoste, type CallFn, type DurationNote, type EngineView, type FailureView } from './transcription-model';
import { keptPartialSentence, progressView, type ProgressView } from './transcription-progress';
import { CANCEL_CONFIRM, DEFAULT_LANGUAGE, LANGUAGE_NOTE, LANGUAGES, LOCAL_SENTENCE, NOTHING_KEPT, ONLINE_CANNOT_CANCEL, onlineTooBig, PREPARING_ENGINE, PREPARING_SOUND, UNTIMED_NOTE } from './transcription-text';

/** Enregistrements dont le résultat vient d'être produit à l'écran : le focus lui est rendu à son affichage. */
const freshResults = new Set<string>();
export function takeFreshResult(recordingId: string): boolean {
  return freshResults.delete(recordingId);
}

export type Access = 'ok' | 'project_closed' | 'team_read' | 'meeting_cancelled';
export type Phase = 'idle' | 'engine' | 'sound' | 'running' | 'cancelled' | 'failed';

export interface Choice {
  id: string;
  label: string;
  embedded: boolean;
  /** Adresse du service en ligne : sa limite de taille en dépend. */
  baseUrl?: string | null;
}

export interface TranscribeViewProps {
  fileName: string;
  /** Taille du son : un service en ligne a une limite, dite avant l'envoi (G-reunions-5). */
  sizeBytes?: number;
  access: Access;
  /** Affiche la ligne d'état du moteur (la carte de la rubrique) ; le panneau la montre une fois en haut. */
  showEngine: boolean;
  engine: EngineView;
  choices: Choice[];
  /** Moteur ou connexions non lus : jamais « Aucun moteur activé ». */
  unread?: boolean;
  choiceId: string;
  language: string;
  duration: DurationNote;
  phase: Phase;
  progress: ProgressView | null;
  /** Annulation demandée, confirmation dans la ligne. */
  confirmCancel: boolean;
  cancelRequested: boolean;
  failure: FailureView | null;
  /** Mandat D-288, rd-4g : phrase de la partielle gardée par ce lancement (annulation ou échec) ; `null` ou absent : rien de gardé. */
  keptPartial?: string | null;
  /** Aperçu et case : service en ligne seulement. */
  online: { preview: SendPreview | null; checked: boolean } | null;
  busy: boolean;
  /** Le moteur du poste peut être lancé (installé, et préparable ou prêt). */
  localUsable: boolean;
  onChoice(id: string): void;
  onLanguage(code: string): void;
  onTranscribe(): void;
  onPreview(): void;
  onChecked(v: boolean): void;
  onAskCancel(): void;
  onConfirmCancel(): void;
  onKeepGoing(): void;
  /** Son non gardé après la transcription (RD-4d) : case décochée par défaut. */
  dropAudio?: boolean;
  onDropAudio?(v: boolean): void;
}

/** Vue pure : rendue sans effet ni appel (essais de rendu statique). */
export function TranscribeView(p: TranscribeViewProps) {
  const uid = useId();
  const choice = p.choices.find((c) => c.id === p.choiceId) ?? p.choices[0];
  const local = !choice || choice.embedded;
  const tooBig = local ? null : onlineTooBig(p.sizeBytes, choice?.baseUrl);
  const closed = p.access !== 'ok';
  const working = p.phase === 'engine' || p.phase === 'sound' || p.phase === 'running';
  const disabled = closed || p.busy || working;
  return (
    <div className="transcription-step" data-transcribe={p.fileName} data-phase={p.phase}>
      {p.access === 'project_closed' && (
        <p className="small muted" role="status" data-project-readonly>
          Projet clôturé : lecture seule.
        </p>
      )}
      {p.access === 'meeting_cancelled' && (
        <p className="small muted" role="status" data-meeting-cancelled>
          Réunion annulée : lecture seule.
        </p>
      )}
      {p.showEngine && <EngineStatusView view={p.engine} />}
      {p.choices.length === 0 ? (
        <p className="small muted">{p.unread ? 'Le moteur de transcription n’a pas pu être lu.' : 'Aucun moteur de transcription activé pour l’instant. La transcription reste facultative.'}</p>
      ) : (
        <>
          <div className="recordings-row">
            {p.choices.length > 1 && (
              <FormField label="Où transcrire ?" htmlFor={`${uid}-e`}>
                <select id={`${uid}-e`} value={choice?.id ?? ''} disabled={disabled} onChange={(e) => p.onChoice(e.target.value)}>
                  {p.choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label="Langue de l’enregistrement" htmlFor={`${uid}-l`} hint={LANGUAGE_NOTE}>
              <select id={`${uid}-l`} value={p.language} disabled={disabled} onChange={(e) => p.onLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          {p.onDropAudio && (
            <div className="transcription-drop-audio">
              <label className="recordings-check">
                <input type="checkbox" data-drop-audio="" checked={!!p.dropAudio} disabled={disabled} onChange={(e) => p.onDropAudio?.(e.target.checked)} /> Ne pas garder le son après la
                transcription
              </label>
              <p className="small muted">Le son est supprimé une fois le texte enregistré ; jamais si la transcription échoue ou est annulée.</p>
            </div>
          )}
          {p.duration.durationText && (
            <p className="small" data-duration={p.duration.level}>
              {p.duration.durationText}
              {p.duration.estimateText ? ` — ${p.duration.estimateText}` : ''}
            </p>
          )}
          {p.duration.warning && (
            <p className={p.duration.level === 'ok' ? 'small' : 'small transcription-warning'} role="status">
              {p.duration.warning}
            </p>
          )}
          {local ? (
            <>
              <p className="small">{LOCAL_SENTENCE}</p>
              {!working && (
                <Button variant="primary" disabled={disabled || !p.localUsable || p.duration.level === 'refused'} onClick={p.onTranscribe}>
                  Transcrire
                </Button>
              )}
            </>
          ) : (
            <>
              {tooBig && (
                <p className="small transcription-warning" role="status" data-online-too-big>
                  {tooBig}
                </p>
              )}
              <Button disabled={disabled || !!tooBig} onClick={p.onPreview}>
                Voir les données envoyées
              </Button>
              {p.online?.preview && (
                <div className="recordings-preview" aria-label="Données envoyées au service de transcription">
                  <p className="small">
                    Destination : <strong>{p.online.preview.config.destination}</strong> — {p.online.preview.config.label}
                  </p>
                  {/* V-14 (FDP-07) : lieu du traitement, comme dans les autres aperçus avant envoi. */}
                  <ProcessingPlace provider={p.online.preview.config.providerLabel} sendsOutside={p.online.preview.config.sendsOutside} destination={p.online.preview.config.destination} />
                  <ul className="small">
                    {p.online.preview.dataSent.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  {!p.online.preview.timed && (
                    <p className="small transcription-warning" data-untimed>
                      {UNTIMED_NOTE}
                    </p>
                  )}
                  {/* Chantier IA-ANON (relance 1) : la voix ne peut pas être masquée ; dit avant la case d'accord, pour tout envoi hors du poste. */}
                  {p.online.preview.config.sendsOutside !== false && (
                    <p className="small transcription-warning" role="note" data-voice-warning>
                      {VOICE_NOT_MASKED}
                    </p>
                  )}
                  <label className="recordings-check">
                    <input type="checkbox" checked={p.online.checked} disabled={disabled} onChange={(e) => p.onChecked(e.target.checked)} /> J’accepte l’envoi de cet audio à cette destination, pour cet envoi.
                  </label>
                  {!working && (
                    <Button variant="primary" disabled={disabled || !p.online.checked || !p.online.preview.recordingConsent.inForce} onClick={p.onTranscribe}>
                      Envoyer et transcrire
                    </Button>
                  )}
                  <p className="small muted">{ONLINE_CANNOT_CANCEL}</p>
                </div>
              )}
            </>
          )}
        </>
      )}
      {(p.phase === 'engine' || p.phase === 'sound') && (
        <p role="status" aria-live="polite" className="transcription-phase">
          {p.phase === 'engine' ? PREPARING_ENGINE : PREPARING_SOUND}…
        </p>
      )}
      {p.phase === 'running' && local && (
        <div className="transcription-progress" data-progress={p.progress?.percent ?? 0}>
          <p className="transcription-phase" role="status" aria-live="polite">
            {p.progress ? p.progress.phaseLabel : 'Préparation de la transcription'}
          </p>
          <progress aria-label="Avancement de la transcription" max={100} value={p.progress?.percent ?? 0} />
          <p className="small">
            {p.progress ? `${p.progress.percent} %` : '0 %'}
            {p.progress ? ` — ${p.progress.elapsed}` : ''}
            {p.progress?.remaining ? ` — ${p.progress.remaining}` : ''}
          </p>
        </div>
      )}
      {p.phase === 'running' && !local && (
        <p role="status" aria-live="polite" className="transcription-phase">
          Envoi et transcription en cours…
        </p>
      )}
      {working && local && !p.cancelRequested && (
        <div className="transcription-cancel">
          {p.confirmCancel ? (
            <div role="alertdialog" aria-label="Annuler la transcription" className="recordings-actions">
              <span>{CANCEL_CONFIRM.question}</span>
              <Button size="sm" variant="danger" onClick={p.onConfirmCancel}>
                {CANCEL_CONFIRM.yes}
              </Button>
              <Button size="sm" autoFocus onClick={p.onKeepGoing}>
                {CANCEL_CONFIRM.no}
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={p.onAskCancel}>
              Annuler la transcription
            </Button>
          )}
        </div>
      )}
      {p.cancelRequested && (
        <p role="status" aria-live="polite" className="transcription-phase">
          Annulation en cours…
        </p>
      )}
      {p.phase === 'cancelled' && (
        <p role="status" className="transcription-cancelled" {...(p.keptPartial ? { 'data-kept-partial': '' } : {})}>
          {p.keptPartial ? `Transcription annulée : ${p.keptPartial.charAt(0).toLowerCase()}${p.keptPartial.slice(1)}` : 'Transcription annulée : rien n’a été conservé. Vous pouvez recommencer quand vous voulez.'}
        </p>
      )}
      {/* « Rien n’a été conservé » : seulement si c'est vrai, donc sans passage gardé par ce lancement ni par un précédent (G-reunions-4). */}
      {p.phase === 'failed' && p.failure && <FailureBox failure={p.failure} nothingKept={p.failure.kind === 'timeout' && !p.failure.partialKept && !p.keptPartial} />}
      {p.phase === 'failed' && p.keptPartial && (
        <p role="status" className="small" data-kept-partial>
          {p.keptPartial}
        </p>
      )}
    </div>
  );
}

export function FailureBox({ failure, nothingKept }: { failure: FailureView; nothingKept?: boolean }) {
  return (
    <div className="banner banner-error transcription-failure" role="alert" data-failure={failure.kind}>
      <strong>{failure.message}</strong>
      {(nothingKept || failure.advice) && <div>{[nothingKept && NOTHING_KEPT, failure.advice].filter(Boolean).join(' ')}</div>}
      {failure.technical && (
        <details className="small">
          <summary>Détails techniques</summary>
          <p className="transcription-technical">{failure.technical}</p>
        </details>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------------------------- Conteneur */

export function TranscribeStep({
  rec,
  access,
  captureSeconds,
  showEngine,
  onChanged,
}: {
  rec: RecordingSummary;
  access: Access;
  /** Durée connue d'une capture du micro (secondes) ; `null` pour un fichier importé (connue après la préparation du son). */
  captureSeconds: number | null;
  showEngine: boolean;
  onChanged: () => void;
}) {
  const engineQ = useQuery(() => call('providers.localEngine', {}), [], exceptProjectContent);
  useOnModelInstalled(engineQ.reload);
  const configsQ = useQuery(() => call('providers.list', undefined), [], exceptProjectContent);
  const measuresQ = useQuery(() => call('recordings.measures', {}), []);
  const online = (configsQ.data ?? []).filter((c) => c.enabled && c.capability === 'transcription' && !c.embedded);
  // Lecture de l'état en échec : une connexion du moteur du poste déjà activée, visible dans la liste des fournisseurs, suffit
  // pour proposer la transcription sur ce poste ; sinon rien n'est supposé.
  const activeLocal = (configsQ.data ?? []).find((c) => c.enabled && c.capability === 'transcription' && c.embedded);
  const engineState: LocalEngineState | null = engineQ.data ?? (activeLocal ? { state: 'ready', detail: '', configId: activeLocal.id } : null);
  const installed = !!engineState && engineState.state !== 'not_installed';
  const choices: Choice[] = [...(installed ? [{ id: 'local', label: 'Sur ce poste', embedded: true }] : []), ...online.map((c) => ({ id: c.id, label: `${c.label} — ${c.destination}`, embedded: false, baseUrl: c.baseUrl }))];
  const [choiceId, setChoiceId] = useState('');
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<TranscriptionProgress | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [failure, setFailure] = useState<FailureView | null>(null);
  const [seconds, setSeconds] = useState<number | null>(captureSeconds);
  const [preview, setPreview] = useState<SendPreview | null>(null);
  const [checked, setChecked] = useState(false);
  const [dropAudio, setDropAudio] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const cancelFlag = useRef(false);
  const attached = useRef(false);
  // Mandat D-288, rd-4g : dernière version connue au lancement (la partielle gardée par ce lancement vient après).
  const versionBefore = useRef(rec.transcripts.reduce((m, t) => Math.max(m, t.version), 0));
  const markStart = () => (versionBefore.current = rec.transcripts.reduce((m, t) => Math.max(m, t.version), 0));
  const mounted = useRef(true);
  const choice = choices.find((c) => c.id === choiceId) ?? choices[0];
  const local = !choice || choice.embedded;
  const view = engineView(engineState ?? (engineQ.loading ? { state: 'to_prepare', detail: '', configId: null } : null));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Retour dans la réunion pendant une transcription : le backend est la vérité, l'écran s'y rattache.
  useEffect(() => {
    let alive = true;
    void call('recordings.transcriptionProgress', { recordingId: rec.id }).then(
      (p) => {
        if (!alive || !p) return;
        attached.current = true;
        setProgress(p);
        setPhase('running');
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [rec.id]);

  // Interrogation toutes les 500 ms tant qu'une transcription du poste tourne.
  useEffect(() => {
    if (phase !== 'running' || !local) return;
    const t = setInterval(() => {
      void call('recordings.transcriptionProgress', { recordingId: rec.id }).then(
        async (p) => {
          if (!mounted.current) return;
          setProgress(p);
          // Annulation demandée avant que le suivi n'existe : redemandée dès qu'il apparaît.
          if (p && cancelFlag.current && !p.cancelRequested) await call('recordings.cancelTranscription', { recordingId: rec.id }).catch(() => undefined);
          if (!p && attached.current) {
            // Transcription retrouvée au retour dans la réunion, maintenant terminée : annulée par la personne, ou fin normale.
            attached.current = false;
            const wasCancelled = cancelFlag.current;
            reset();
            setPhase(wasCancelled ? 'cancelled' : 'idle');
            // rd-4g : relire aussi après une annulation (une partielle a pu être gardée).
            onChanged();
          }
        },
        () => undefined,
      );
    }, 500);
    return () => clearInterval(t);
  }, [phase, local, rec.id]);

  const reset = () => {
    cancelFlag.current = false;
    setConfirmCancel(false);
    setCancelRequested(false);
    setProgress(null);
  };

  const runLocal = async () => {
    markStart();
    reset();
    setFailure(null);
    setError(null);
    setBusy(true);
    try {
      const engine = engineState ?? (await call('providers.localEngine'));
      const r = await transcribeOnPoste(
        {
          call: call as unknown as CallFn,
          decode: decodeAudioToWav,
          isCancelled: () => cancelFlag.current,
          setStage: (s) => mounted.current && setPhase(s),
          onDuration: (s) => mounted.current && setSeconds(s),
        },
        { recordingId: rec.id, language: language || null, engine, dropAudio },
      );
      if (!mounted.current) return;
      reset();
      if (r.kind === 'cancelled') {
        setPhase('cancelled');
        onChanged(); // rd-4g : la partielle gardée s'affiche sans attendre
      } else {
        fresh(rec.id);
        setPhase('idle');
        onChanged();
      }
    } catch (e) {
      if (!mounted.current) return;
      reset();
      setFailure(failureOf(e));
      setPhase('failed');
      onChanged(); // rd-4g : une partielle a pu être gardée avant la panne
    } finally {
      if (mounted.current) {
        setBusy(false);
        engineQ.reload();
      }
    }
  };

  const runOnline = async () => {
    // Service en ligne : jamais sans l'aperçu des données envoyées ni la case d'accord cochée (R-31, D-27).
    if (!choice || choice.embedded || !preview || !checked) return;
    setBusy(true);
    setFailure(null);
    setPhase('running');
    try {
      await call('recordings.transcribe', { recordingId: rec.id, configId: choice.id, ...(language ? { language } : {}), fingerprint: preview.fingerprint, consent: true, ...(dropAudio ? { dropAudio: true as const } : {}) });
      if (!mounted.current) return;
      setPreview(null);
      setChecked(false);
      fresh(rec.id);
      setPhase('idle');
      onChanged();
    } catch (e) {
      if (!mounted.current) return;
      const failed = failureOf(e);
      // Le service ne rend pas les heures : l'accord suivant porte sur un nouvel aperçu, qui le dit.
      if (failed.kind === 'untimed_only') {
        setPreview(null);
        setChecked(false);
      }
      setFailure(failed);
      setPhase('failed');
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const showPreview = async () => {
    if (!choice) return;
    setBusy(true);
    setError(null);
    setChecked(false);
    try {
      setPreview(await call('recordings.previewSend', { recordingId: rec.id, configId: choice.id, ...(language ? { language } : {}) }));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const confirmedCancel = async () => {
    cancelFlag.current = true;
    setCancelRequested(true);
    setConfirmCancel(false);
    await call('recordings.cancelTranscription', { recordingId: rec.id }).catch(() => undefined);
  };

  const duration = durationNote(seconds, measuresQ.data?.medianRatio ?? null);
  const pv = progress ? progressView(progress) : null;
  const fresh = (id: string) => freshResults.add(id);
  return (
    <>
      <ErrorBanner error={error} />
      <TranscribeView
        fileName={rec.fileName}
        sizeBytes={rec.size}
        access={access}
        showEngine={showEngine && !engineQ.loading}
        engine={view}
        choices={choices}
        unread={(engineQ.failed && !engineQ.data) || (configsQ.failed && !configsQ.data)}
        choiceId={choice?.id ?? ''}
        language={language}
        duration={duration}
        phase={phase}
        progress={pv}
        confirmCancel={confirmCancel}
        cancelRequested={cancelRequested}
        failure={failure}
        keptPartial={phase === 'cancelled' || phase === 'failed' ? keptPartialSentence(rec.transcripts, versionBefore.current) : null}
        online={local ? null : { preview, checked }}
        busy={busy}
        localUsable={!!engineState && engineState.state !== 'not_installed' && engineState.state !== 'model_missing'}
        onChoice={(id) => (setChoiceId(id), setPreview(null), setChecked(false))}
        onLanguage={(c) => (setLanguage(c), setPreview(null), setChecked(false))}
        onTranscribe={() => void (local ? runLocal() : runOnline())}
        onPreview={() => void showPreview()}
        onChecked={setChecked}
        onAskCancel={() => (phase === 'running' ? setConfirmCancel(true) : void ((cancelFlag.current = true), setCancelRequested(true)))}
        onConfirmCancel={() => void confirmedCancel()}
        onKeepGoing={() => setConfirmCancel(false)}
        dropAudio={dropAudio}
        onDropAudio={setDropAudio}
      />
    </>
  );
}
