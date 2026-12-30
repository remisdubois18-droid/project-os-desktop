/**
 * Qui a parlé (D-1073) : sépare les voix d'un enregistrement transcrit, sur ce poste, puis laisse la personne dire qui est
 * chaque voix, avec les participants de la réunion en suggestion. Chaque geste crée une nouvelle version du texte.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { TranscriptDetail } from '../../../core/contracts/api/recordings';
import { VOICES_MAX, VOICES_MIN } from '../../../core/providers/localStt';
import { hasTimings, heardNotPresent, speakersOf } from '../../../core/recordings/voices';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { useLockGuard } from '../../components/leave-guard';
import { Button, ErrorBanner } from '../../components/ui';
import { ATTENDANCE_LABELS } from '../../components/attendance';
import { useRunner } from '../../components/use-runner';
import { decodeAudioToWav } from './decodeAudio';
import { FailureBox } from './TranscribeStep';
import { failureOf, type FailureView } from './transcription-model';
import { MIXED_VOICES_SENTENCE, VOICES_SENTENCE } from './transcription-text';

/** Début d'un passage, pour reconnaître la personne : coupé à un mot entier. */
export function sampleOf(text: string, max = 90): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 40))}…`;
}

export function VoicesStep({ transcript: t, meetingId, hasSound, readOnly, onChanged }: { transcript: TranscriptDetail; meetingId: string; hasSound: boolean; readOnly: boolean; onChanged: () => void }) {
  const uid = useId();
  const toast = useToast();
  const speakers = speakersOf(t.segments);
  const state = useQuery(() => (speakers.length ? call('meetings.get', { meetingId }) : Promise.resolve(null)), [meetingId, speakers.length > 0]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [voices, setVoices] = useState('');
  const [stage, setStage] = useState<'idle' | 'sound' | 'voices' | 'saving'>('idle');
  const [cancelling, setCancelling] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<FailureView | null>(null);
  const cancelled = useRef(false);
  const attendance = useRunner({ once: true });
  useEffect(() => setNames({}), [t.id]);
  const changed = speakers.filter((s) => names[s.speaker] !== undefined && names[s.speaker]!.trim() !== s.speaker);
  useLockGuard(changed.length > 0, 'copy');
  const canSeparate = hasSound && hasTimings(t.segments);
  if (t.deletedAt || (!speakers.length && !canSeparate)) return null;
  const busy = stage !== 'idle';
  const absent = !readOnly && state.data?.editable.content ? heardNotPresent(speakers, state.data.participants) : [];

  const act = async (fn: () => Promise<string>) => {
    cancelled.current = false;
    setCancelling(false);
    setFailure(null);
    setNote(null);
    try {
      const said = await fn();
      // En notification : la nouvelle version du texte remplace ce cadre, parfois avant même la fin du geste.
      toast.success(said);
      onChanged();
    } catch (e) {
      const f = failureOf(e);
      if (f.kind === 'cancelled') setNote('Reconnaissance des voix annulée : le texte n’a pas changé.');
      else setFailure(f);
    } finally {
      setStage('idle');
    }
  };
  const separate = () =>
    act(async () => {
      setStage('sound');
      const audio = await call('recordings.audioData', { recordingId: t.recordingId });
      const decodedWav = await decodeAudioToWav(audio.data, audio.fileName);
      if (cancelled.current) throw Object.assign(new Error('annulé'), { code: 'CANCELLED' });
      setStage('voices');
      const r = await call('recordings.separateVoices', { transcriptId: t.id, decodedWav, ...(voices ? { voices: Number(voices) } : {}) });
      return `${plural(speakersOf(r.segments).length, 'voix reconnue', 'voix reconnues')}. Dites qui parle, puis enregistrez les noms.`;
    });
  const saveNames = () =>
    act(async () => {
      setStage('saving');
      const renamed = new Map(changed.map((s) => [s.speaker, names[s.speaker]!.trim() || null]));
      await call('recordings.correctTranscript', { transcriptId: t.id, segments: t.segments.map((s, index) => ({ index, text: s.text, speaker: s.speaker && renamed.has(s.speaker) ? renamed.get(s.speaker)! : s.speaker })) });
      return 'Noms enregistrés dans une nouvelle version du texte.';
    });
  const notePresent = async () => {
    const noted = await attendance.run(
      async () => {
        for (const p of absent) await call('meetings.updateParticipant', { id: p.id, attendance: 'present' });
        return absent.length;
      },
      (n) => plural(n, 'personne notée présente', 'personnes notées présentes'),
    );
    if (noted !== undefined || absent.length > 1) state.reload();
  };
  const cancel = () => {
    cancelled.current = true;
    setCancelling(true);
    if (stage === 'voices') void call('recordings.cancelTranscription', { recordingId: t.recordingId }).catch(() => undefined);
  };

  return (
    <fieldset className="recordings-box" data-voices>
      <legend>Qui a parlé</legend>
      {speakers.length > 0 && (
        <>
          <datalist id={`${uid}-p`}>
            {(state.data?.participants ?? []).map((p) => (
              <option key={p.name} value={p.name} />
            ))}
          </datalist>
          <ul className="recordings-voices">
            {speakers.map((s, i) => (
              <li key={s.speaker}>
                <label htmlFor={`${uid}-${i}`}>
                  <strong>{s.speaker}</strong> <span className="small muted">{plural(s.passages, 'passage', 'passages')}</span>
                </label>
                <input id={`${uid}-${i}`} list={`${uid}-p`} maxLength={200} disabled={busy || readOnly} value={names[s.speaker] ?? s.speaker} onFocus={(e) => e.target.select()} onChange={(e) => setNames({ ...names, [s.speaker]: e.target.value })} />
                <span className="small muted">« {sampleOf(s.sample)} »</span>
              </li>
            ))}
          </ul>
          {!readOnly && (
            <div className="recordings-actions">
              <Button variant="primary" size="sm" disabled={busy || changed.length === 0} onClick={() => void saveNames()}>
                Enregistrer les noms
              </Button>
              <span className="small muted">Le même nom donné à deux voix les réunit.</span>
            </div>
          )}
          <p className="small muted">{MIXED_VOICES_SENTENCE}</p>
          {absent.length > 0 && (
            <div className="recordings-actions" data-heard>
              <Button size="sm" disabled={attendance.busy} onClick={() => void notePresent()}>
                Noter « présent »
              </Button>
              <span className="small muted">Entendu dans ce son, pas noté présent : {absent.map((p) => (p.attendance === 'unknown' ? p.name : `${p.name} (${ATTENDANCE_LABELS[p.attendance].toLowerCase()})`)).join(', ')}.</span>
            </div>
          )}
          <ErrorBanner error={attendance.error} />
        </>
      )}
      {canSeparate && !readOnly && (
        <>
          <p className="small muted">{VOICES_SENTENCE}</p>
          <div className="recordings-actions">
            <label className="small">
              Personnes qui parlent{' '}
              <select value={voices} disabled={busy} onChange={(e) => setVoices(e.target.value)}>
                <option value="">Je ne sais pas</option>
                {Array.from({ length: VOICES_MAX - VOICES_MIN + 1 }, (_, i) => VOICES_MIN + i).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" disabled={busy || changed.length > 0} onClick={() => void separate()}>
              {speakers.length ? 'Reconnaître les voix de nouveau' : 'Reconnaître les voix'}
            </Button>
          </div>
        </>
      )}
      {(stage === 'sound' || stage === 'voices') && (
        <div className="recordings-actions" role="status" aria-live="polite">
          <span>{cancelling ? 'Annulation en cours…' : stage === 'sound' ? 'Préparation du son…' : 'Reconnaissance des voix en cours…'}</span>
          {!cancelling && (
            <Button size="sm" onClick={cancel}>
              Annuler
            </Button>
          )}
        </div>
      )}
      {note && (
        <p className="small" role="status">
          {note}
        </p>
      )}
      {failure && <FailureBox failure={failure} />}
    </fieldset>
  );
}
