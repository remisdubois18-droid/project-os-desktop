/**
 * Texte parlé d'une réunion (C1, UC-32) : enregistrement retenu, repères de point, correction à la main. Chaque
 * correction crée une nouvelle version du texte : l'original est gardé. Aucun texte ne quitte le poste.
 *
 * Mandat D-288, tranche r2-seance (RD-2c) : un repère posé par la séance (journal de la console) dit son origine et l'heure
 * du passage au point ; **Retirer le repère** le retire pour de bon (jamais reproposé). Un enregistrement importé n'a pas de
 * repère de séance, et la phrase le dit.
 *
 * Mandat D-288, tranche r2-source (RD-3c) : « Lire le passage » d'une proposition ouvre le texte à la page du passage, le
 * passage marqué et le focus posé dessus (`requestPassage`, demande d'un seul usage).
 */
import { useEffect, useRef, useState } from 'react';
import type { PassageRange } from '../../../core/meetings/proposal-source';
import type { AgendaPoint, MeetingDetail, MinutesSourceInfo } from '../../../core/contracts/api/meetings';
import { sessionMarkTimes } from '../../../core/meetings/session-log';
import { localClock } from '../../../core/recordings/collection-gaps';
import type { TranscriptionSegment } from '../../../core/providers/catalog';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { useLockGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { formatElapsed } from './SessionConsole';
import { useRunner } from '../../components/use-runner';

export const PASSAGES_PER_PAGE = 100;

/** Instant dans l'enregistrement, « 2:05 » ou « 1:02:05 ». */
export const markTime = (startMs: number): string => formatElapsed(Math.floor(startMs / 1000));

/** « 2 points sur 4 ont un repère », « (1 posé par la séance) » s'il y en a ; sans repère : la consigne complète. */
export function marksSummary(marked: number, total: number, bySession = 0): string {
  if (total === 0) return 'Cette réunion n’a pas de point à l’ordre du jour : tout le texte est repris en un seul bloc non classé.';
  if (marked === 0) return 'Aucun repère de point : le texte est repris en un seul bloc non classé. Indiquez où chaque point commence.';
  const session = bySession > 0 ? ` (${plural(bySession, 'posé par la séance', 'posés par la séance')})` : '';
  return `${marked} ${marked === 1 ? 'point sur' : 'points sur'} ${total} ${marked === 1 ? 'a' : 'ont'} un repère${session}.`;
}

export const IMPORTED_NO_SESSION_MARKS = 'Aucun repère de séance pour un enregistrement importé : posez les repères à la main.';

/** Repère affiché : point, instant, origine et, pour un repère de séance, l'heure qui l'a posé. */
export interface MarkLine {
  agendaId: string;
  label: string;
  startMs: number;
  origin: 'manual' | 'session';
  /** Heure de l'entrée du journal qui pose le repère ; `atStart` : point en cours au début de l'enregistrement. */
  session: { at: string; atStart: boolean } | null;
}

/** « posé par la séance (passage au point à 10:14) » ; repère manuel : rien. */
export function markOrigin(m: MarkLine): string {
  if (m.origin !== 'session') return '';
  if (!m.session) return 'posé par la séance';
  return m.session.atStart
    ? `posé par la séance (point en cours au début de l’enregistrement, ${localClock(m.session.at)})`
    : `posé par la séance (passage au point à ${localClock(m.session.at)})`;
}

/** Passages de la page demandée (numérotée depuis 0), avec leur rang dans le texte entier. */
export function pageOfPassages<T>(list: T[], page: number): { rank: number; passage: T }[] {
  return list.slice(page * PASSAGES_PER_PAGE, (page + 1) * PASSAGES_PER_PAGE).map((passage, i) => ({ rank: page * PASSAGES_PER_PAGE + i, passage }));
}

export const pagesOf = (count: number): number => Math.max(1, Math.ceil(count / PASSAGES_PER_PAGE));

/** Repères posés, dans l'ordre du jour, avec le titre du point et leur origine (règle du journal : `sessionMarkTimes`). */
export function marksList(agenda: AgendaPoint[], marks: MinutesSourceInfo['marks'], session?: MinutesSourceInfo['session']): MarkLine[] {
  const times = session?.capture ? sessionMarkTimes(session.entries, session.capture) : new Map<string, { at: string; atStart: boolean }>();
  return agenda.flatMap((p, i) => {
    const m = marks.find((x) => x.agendaId === p.id);
    if (!m) return [];
    const origin = m.origin === 'session' ? 'session' : 'manual';
    return [{ agendaId: p.id, label: `${i + 1}. ${p.title}`, startMs: m.startMs, origin, session: origin === 'session' ? (times.get(p.id) ?? null) : null }];
  });
}

/** Passage demandé par « Lire le passage » (onglet Propositions), pris une seule fois par le texte parlé de la réunion. */
const passageRequests = new Map<string, { recordingId: string; range: PassageRange }>();

/** Demande l'ouverture du texte parlé de la réunion au passage `range` de l'enregistrement `recordingId`. */
export function requestPassage(meetingId: string, recordingId: string, range: PassageRange): void {
  passageRequests.set(meetingId, { recordingId, range });
}

/** Demande de la réunion si elle vise cet enregistrement, sans la consommer (rendu, y compris rendu double de StrictMode). */
export function peekPassageRequest(meetingId: string, recordingId: string): PassageRange | null {
  const r = passageRequests.get(meetingId);
  return r && r.recordingId === recordingId ? r.range : null;
}

/** Oublie la demande de la réunion (après le montage du texte qui l'a lue). */
export function clearPassageRequest(meetingId: string): void {
  passageRequests.delete(meetingId);
}

/** Prend la demande de la réunion si elle vise cet enregistrement (sinon elle est oubliée). */
export function takePassageRequest(meetingId: string, recordingId: string): PassageRange | null {
  const r = peekPassageRequest(meetingId, recordingId);
  clearPassageRequest(meetingId);
  return r;
}

/** Page (numérotée depuis 0) qui montre le premier passage demandé. */
export const pageOfRank = (rank: number): number => Math.max(0, Math.floor(rank / PASSAGES_PER_PAGE));

export const CONSERVATION_NOTE = 'Le texte repris dans le compte rendu fait partie du compte rendu : la durée de conservation des transcriptions ne l’efface pas.';

function Passages({ detail, source, segments, transcriptId, onChanged }: { detail: MeetingDetail; source: MinutesSourceInfo; segments: TranscriptionSegment[]; transcriptId: string; onChanged: () => void }) {
  const { run, error, busy } = useRunner();
  const [focus] = useState(() => peekPassageRequest(detail.meeting.id, source.selectedRecordingId!));
  useEffect(() => clearPassageRequest(detail.meeting.id), [detail.meeting.id]);
  const [page, setPage] = useState(() => (focus ? pageOfRank(focus.first) : 0));
  const focusRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!focus || !focusRef.current) return;
    focusRef.current.scrollIntoView?.({ block: 'center' });
    focusRef.current.focus();
  }, [focus]);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [who, setWho] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [markFor, setMarkFor] = useState<number | null>(null);
  const meetingId = detail.meeting.id;
  const recordingId = source.selectedRecordingId!;
  const modified = new Set([...Object.keys(edits), ...Object.keys(who)]).size;
  const dirty = modified > 0;
  const knownSpeakers = [...new Set([...detail.participants.map((p) => p.name), ...segments.flatMap((s) => (s.speaker ? [s.speaker] : []))])];
  // Verrouillage de l'espace (FDP-04) : un passage corrigé puis refermé (« Terminer ») reste à enregistrer.
  useLockGuard(dirty, 'copy');
  const editable = detail.editable.content;
  const pages = pagesOf(segments.length);
  const mark = (agendaId: string, startMs: number | null) => run(() => call('meetings.setSpokenMark', { meetingId, agendaId, recordingId, startMs })).then((r) => r && (setMarkFor(null), onChanged()));
  const saveCorrection = () =>
    run(
      () => call('recordings.correctTranscript', { transcriptId, segments: segments.map((s, index) => ({ index, text: edits[index] ?? s.text, ...(who[index] === undefined ? {} : { speaker: who[index]!.trim() || null }) })) }),
      'Correction enregistrée : une nouvelle version du texte a été créée, l’original est gardé',
    ).then((r) => {
      if (r) {
        setEdits({});
        setWho({});
        setEditing(null);
        onChanged();
      }
    });
  return (
    <div className="meetings-spoken-passages">
      <ErrorBanner error={error} />
      <datalist id={`spoken-who-${transcriptId}`}>
        {knownSpeakers.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <ol className="meetings-spoken-list" start={page * PASSAGES_PER_PAGE + 1}>
        {pageOfPassages(segments, page).map(({ rank, passage }) => {
          const text = edits[rank] ?? passage.text;
          const fromSource = !!focus && rank >= focus.first && rank <= focus.last;
          return (
            <li
              key={rank}
              className={fromSource ? 'meetings-spoken-passage meetings-passage-source' : 'meetings-spoken-passage'}
              data-passage={rank}
              {...(fromSource ? { 'data-passage-source': true, tabIndex: -1, 'aria-label': `Passage ${rank + 1}, source de la proposition` } : {})}
              ref={fromSource && rank === focus.first ? focusRef : undefined}
            >
              <span className="meetings-spoken-time">{segments.length > 1 || passage.endMs > passage.startMs ? markTime(passage.startMs) : '—'}</span>
              {editing === rank ? (
                <span className="meetings-spoken-edit">
                  <input aria-label={`Qui parle au passage ${rank + 1}`} placeholder="Qui parle ?" list={`spoken-who-${transcriptId}`} maxLength={200} value={who[rank] ?? passage.speaker ?? ''} onChange={(e) => setWho({ ...who, [rank]: e.target.value })} />
                  <textarea aria-label={`Texte du passage ${rank + 1}`} rows={Math.min(8, Math.max(2, text.split('\n').length + 1))} value={text} onChange={(e) => setEdits({ ...edits, [rank]: e.target.value })} />
                </span>
              ) : (
                <span className={edits[rank] !== undefined ? 'meetings-spoken-text meetings-dirty' : 'meetings-spoken-text'}>
                  {(who[rank] ?? passage.speaker) && <strong data-speaker>{who[rank] ?? passage.speaker} : </strong>}
                  {text || '(passage vide)'}
                </span>
              )}
              {editable && (
                <span className="meetings-spoken-tools">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(editing === rank ? null : rank)}>
                    {editing === rank ? 'Terminer' : 'Corriger'}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy || detail.agenda.length === 0} onClick={() => setMarkFor(markFor === rank ? null : rank)}>
                    Un point commence ici
                  </Button>
                </span>
              )}
              {markFor === rank && (
                <span className="meetings-spoken-mark-choice" role="group" aria-label="Quel point commence ici ?">
                  {detail.agenda.map((p, i) => (
                    <Button key={p.id} size="sm" disabled={busy} onClick={() => void mark(p.id, passage.startMs)}>
                      {i + 1}. {p.title}
                    </Button>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {pages > 1 && (
        <p className="small">
          <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Passages précédents
          </Button>{' '}
          Page {page + 1} sur {pages}{' '}
          <Button size="sm" variant="ghost" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
            Passages suivants
          </Button>
        </p>
      )}
      {editable && (
        <p className="meetings-point-tools">
          <Button data-shortcut="save" disabled={busy || !dirty} onClick={() => void saveCorrection()}>
            Enregistrer la correction
          </Button>
          <span className="small muted">{dirty ? `${plural(modified, 'passage modifié', 'passages modifiés')}. ` : ''}Une correction crée une nouvelle version du texte ; l’original reste gardé.</span>
        </p>
      )}
    </div>
  );
}

export function SpokenText({ detail, source, onChanged }: { detail: MeetingDetail; source: MinutesSourceInfo; onChanged: () => void }) {
  const { run, error, busy } = useRunner();
  const selected = source.recordings.find((r) => r.recordingId === source.selectedRecordingId);
  const transcript = useQuery(() => (selected ? call('recordings.transcript', { id: selected.transcriptId }) : Promise.resolve(null)), [selected?.transcriptId ?? '']);
  if (!selected) return null;
  const marked = detail.agenda.filter((p) => source.marks.some((m) => m.agendaId === p.id)).length;
  const marks = marksList(detail.agenda, source.marks, source.session);
  const bySession = marks.filter((m) => m.origin === 'session').length;
  const choose = (recordingId: string) => run(() => call('meetings.setMinutesMode', { meetingId: detail.meeting.id, mode: source.chosenMode ?? 'transcription', recordingId, asDefault: source.isDefault })).then((r) => r && onChanged());
  return (
    <div className="meetings-spoken" data-spoken>
      <h4>Texte parlé</h4>
      <ErrorBanner error={error} />
      {source.recordings.length > 1 ? (
        <p className="small">
          Un seul enregistrement sert à un compte rendu.{' '}
          <label>
            Enregistrement retenu{' '}
            <select value={selected.recordingId} disabled={busy} onChange={(e) => void choose(e.target.value)}>
              {source.recordings.map((r) => (
                <option key={r.recordingId} value={r.recordingId}>
                  {r.fileName}
                </option>
              ))}
            </select>
          </label>
        </p>
      ) : (
        <p className="small">Enregistrement retenu : {selected.fileName}.</p>
      )}
      <p className="small">
        Texte de l’enregistrement : {selected.characters.toLocaleString('fr-FR')} caractères{selected.correctedFrom !== null ? ' (corrigé à la main)' : ''}.{' '}
        {selected.hasTimings ? '' : 'Ce texte ne porte aucun repère de temps : il ne peut pas être classé par point. '}
      </p>
      <p className="small" role="status" data-marks-summary>
        {marksSummary(marked, detail.agenda.length, bySession)}
      </p>
      {source.session && source.session.capture === null && (
        <p className="small muted" data-no-session-marks>
          {IMPORTED_NO_SESSION_MARKS}
        </p>
      )}
      {marks.length > 0 && (
        <ul className="small meetings-spoken-marks">
          {marks.map((m) => (
            <li key={m.agendaId} data-mark-origin={m.origin}>
              {`${m.label} — commence à ${markTime(m.startMs)}${m.origin === 'session' ? ` — ${markOrigin(m)}` : ''}`}{' '}
              {detail.editable.content && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => call('meetings.setSpokenMark', { meetingId: detail.meeting.id, agendaId: m.agendaId, recordingId: selected.recordingId, startMs: null })).then((r) => r && onChanged())}>
                  Retirer le repère
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {source.effect?.tooLong && (
        <p className="banner banner-error" role="alert">
          {source.effect.tooLong}
        </p>
      )}
      {transcript.loading && !transcript.data ? (
        <Spinner />
      ) : transcript.data ? (
        <Passages detail={detail} source={source} segments={transcript.data.segments} transcriptId={transcript.data.id} onChanged={onChanged} />
      ) : null}
      <p className="small muted">{CONSERVATION_NOTE}</p>
    </div>
  );
}
