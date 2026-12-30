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
import { JOINED_RECORDINGS_MAX, type AgendaPoint, type MeetingDetail, type MinutesSourceInfo } from '../../../core/contracts/api/meetings';
import { sessionMarkTimes } from '../../../core/meetings/session-log';
import { localClock } from '../../../core/recordings/collection-gaps';
import type { TranscriptionSegment } from '../../../core/providers/catalog';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { appendToNote } from '../../../core/meetings/note-text';
import { searchFold } from '../../../core/domain/search-text';
import { formatElapsed } from './SessionConsole';
import { useRunner } from '../../components/use-runner';
import { clearPassageRequest, passageRequestOf, peekPassageRequest, requestPassage, takePassageRequest } from '../../shell/menu/meeting-request';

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

export { clearPassageRequest, peekPassageRequest, requestPassage, takePassageRequest };

/** Page (numérotée depuis 0) qui montre le premier passage demandé. */
export const pageOfRank = (rank: number): number => Math.max(0, Math.floor(rank / PASSAGES_PER_PAGE));

export const CONSERVATION_NOTE = 'Le texte repris dans le compte rendu fait partie du compte rendu : la durée de conservation des transcriptions ne l’efface pas.';

/** Ce que l'on cherche dans le texte (D-1074) : tous les mots, sans accents ni casse, et la personne choisie (`''` : tout le monde). */
export function foundPassages(segments: readonly TranscriptionSegment[], query: string, speaker: string): { rank: number; passage: TranscriptionSegment }[] {
  const words = searchFold(query).split(/\s+/).filter(Boolean);
  return segments
    .map((passage, rank) => ({ rank, passage }))
    .filter(({ passage }) => (!speaker || passage.speaker === speaker) && (words.length === 0 || (() => {
      const said = searchFold(`${passage.speaker ?? ''} ${passage.text}`);
      return words.every((w) => said.includes(w));
    })()));
}

/** Passage recopié dans les notes : « Camille (12:05) : … », sur une ligne. */
export function quoteOf(p: TranscriptionSegment, timed: boolean): string {
  const said = p.text.replace(/\s+/g, ' ').trim();
  const from = [p.speaker, timed ? (p.speaker ? `(${markTime(p.startMs)})` : `À ${markTime(p.startMs)}`) : ''].filter(Boolean).join(' ');
  return from ? `${from} : ${said}` : said;
}

function Passages({ detail, recordingId, kept, segments, transcriptId, onChanged }: { detail: MeetingDetail; recordingId: string; /** Enregistrement retenu pour le compte rendu : ses repères de point se posent. */ kept: boolean; segments: TranscriptionSegment[]; transcriptId: string; onChanged: () => void }) {
  const { run, error, busy } = useRunner();
  const [focus] = useState(() => peekPassageRequest(detail.meeting.id, recordingId));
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
  const modified = new Set([...Object.keys(edits), ...Object.keys(who)]).size;
  const dirty = modified > 0;
  const knownSpeakers = [...new Set([...detail.participants.map((p) => p.name), ...segments.flatMap((s) => (s.speaker ? [s.speaker] : []))])];
  // Un passage corrigé puis refermé (« Terminer ») reste à enregistrer : quitter l'écran, ou ouvrir un autre passage, pose la question.
  useDirtyGuard(dirty, undefined, 'copy');
  const editable = detail.editable.content;
  const [query, setQuery] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [quoting, setQuoting] = useState<number | null>(null);
  const speakers = [...new Set(segments.flatMap((s) => (s.speaker ? [s.speaker] : [])))];
  const found = foundPassages(segments, query, speakers.includes(speaker) ? speaker : '');
  const searching = found.length < segments.length || query.trim() !== '';
  const pages = pagesOf(found.length);
  const timed = (p: TranscriptionSegment) => segments.length > 1 || p.endMs > p.startMs;
  /** Le passage s'ajoute à la fin des notes du point, ou des notes générales. */
  const quote = (point: AgendaPoint | null, p: TranscriptionSegment) =>
    run<unknown>(
      () => (point ? call('meetings.updateAgendaPoint', { id: point.id, notes: appendToNote(point.notes, quoteOf(p, timed(p))), notesBefore: point.notes }) : call('meetings.updateNotes', { meetingId, generalNotes: appendToNote(detail.generalNotes, quoteOf(p, timed(p))), before: detail.generalNotes })),
      point ? `Passage ajouté aux notes du point « ${point.title} »` : 'Passage ajouté aux notes générales',
    ).then((r) => r && (setQuoting(null), onChanged()));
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
      {segments.length > 1 && (
        <div className="meetings-spoken-search" role="search">
          <label>
            Rechercher dans ce texte{' '}
            <input type="search" maxLength={200} value={query} onChange={(e) => (setQuery(e.target.value), setPage(0))} />
          </label>
          {speakers.length > 0 && (
            <label>
              Qui parle{' '}
              <select value={speakers.includes(speaker) ? speaker : ''} onChange={(e) => (setSpeaker(e.target.value), setPage(0))}>
                <option value="">Tout le monde</option>
                {speakers.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span className="small muted" role="status">
            {searching ? plural(found.length, 'passage trouvé', 'passages trouvés', 'Aucun passage trouvé') : ''}
          </span>
        </div>
      )}
      <ol className="meetings-spoken-list">
        {pageOfPassages(found, page).map(({ passage: { rank, passage } }) => {
          const text = edits[rank] ?? passage.text;
          const fromSource = !!focus && rank >= focus.first && rank <= focus.last;
          return (
            <li
              key={rank}
              value={rank + 1}
              className={fromSource ? 'meetings-spoken-passage meetings-passage-source' : 'meetings-spoken-passage'}
              data-passage={rank}
              {...(fromSource ? { 'data-passage-source': true, tabIndex: -1, 'aria-label': `Passage ${rank + 1}, celui que vous avez demandé` } : {})}
              ref={fromSource && rank === focus.first ? focusRef : undefined}
            >
              <span className="meetings-spoken-time">{timed(passage) ? markTime(passage.startMs) : '—'}</span>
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
                  <Button size="sm" variant="ghost" disabled={busy || !passage.text.trim()} onClick={() => (setMarkFor(null), setQuoting(quoting === rank ? null : rank))}>
                    Ajouter aux notes
                  </Button>
                  {kept && (
                    <Button size="sm" variant="ghost" disabled={busy || detail.agenda.length === 0} onClick={() => (setQuoting(null), setMarkFor(markFor === rank ? null : rank))}>
                      Un point commence ici
                    </Button>
                  )}
                </span>
              )}
              {quoting === rank && (
                <span className="meetings-spoken-mark-choice" role="group" aria-label="Ajouter ce passage aux notes de quel point ?">
                  {detail.agenda.map((p, i) => (
                    <Button key={p.id} size="sm" disabled={busy} onClick={() => void quote(p, passage)}>
                      {i + 1}. {p.title}
                    </Button>
                  ))}
                  <Button size="sm" disabled={busy} onClick={() => void quote(null, passage)}>
                    Notes générales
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

/** Enregistrements réunis (D-1409) : leurs textes se suivent dans le compte rendu, dans l'ordre de cette liste. */
export function JoinedRecordings({ source, joined, busy, onJoin }: { source: MinutesSourceInfo; joined: string[]; busy: boolean; onJoin: (ids: string[], keep?: string) => void }) {
  // Celui qui reste si l'on n'en garde qu'un : l'affiché, s'il est de la liste.
  const only = joined.includes(source.selectedRecordingId ?? '') ? source.selectedRecordingId! : joined[0]!;
  const nameOf = (id: string) => source.recordings.find((r) => r.recordingId === id)?.fileName ?? '';
  const others = source.recordings.filter((r) => !joined.includes(r.recordingId));
  return (
    <div className="small" role="group" aria-label="Enregistrements réunis" data-joined-recordings>
      <p>Les textes de ces enregistrements se suivent dans le compte rendu :</p>
      <ol>
        {joined.map((id, i) => (
          <li key={id}>
            {nameOf(id)}{' '}
            {i > 0 && (
              <Button size="sm" variant="ghost" disabled={busy} aria-label={`Placer « ${nameOf(id)} » avant`} onClick={() => onJoin([...joined.slice(0, i - 1), id, joined[i - 1]!, ...joined.slice(i + 1)])}>
                Placer avant
              </Button>
            )}
            {joined.length > 2 && (
              <Button size="sm" variant="ghost" disabled={busy} aria-label={`Ne pas reprendre « ${nameOf(id)} »`} onClick={() => onJoin(joined.filter((x) => x !== id))}>
                Ne pas reprendre
              </Button>
            )}
          </li>
        ))}
      </ol>
      <p>
        {others.map((r) => (
          <Button key={r.recordingId} size="sm" variant="ghost" disabled={busy || joined.length >= JOINED_RECORDINGS_MAX} onClick={() => onJoin([...joined, r.recordingId])}>
            Reprendre aussi « {r.fileName} »
          </Button>
        ))}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onJoin([], only)}>
          Ne garder que « {nameOf(only)} »
        </Button>
      </p>
    </div>
  );
}

export function SpokenText({ detail, source, onChanged }: { detail: MeetingDetail; source: MinutesSourceInfo; onChanged: () => void }) {
  const { run, error, busy } = useRunner();
  const chosen = source.recordings.find((r) => r.recordingId === source.selectedRecordingId);
  // Passage demandé dans un autre enregistrement de la réunion (D-1074) : il se lit ici, sans changer celui du compte rendu.
  const [otherId, setOtherId] = useState(() => passageRequestOf(detail.meeting.id));
  const selected = source.recordings.find((r) => r.recordingId === otherId) ?? chosen;
  const transcript = useQuery(() => (selected ? call('recordings.transcript', { id: selected.transcriptId }) : Promise.resolve(null)), [selected?.transcriptId ?? '']);
  if (!selected) return null;
  const kept = selected === chosen;
  const marked = detail.agenda.filter((p) => source.marks.some((m) => m.agendaId === p.id)).length;
  const marks = marksList(detail.agenda, source.marks, source.session);
  const bySession = marks.filter((m) => m.origin === 'session').length;
  const choose = (recordingId: string) => run(() => call('meetings.setMinutesMode', { meetingId: detail.meeting.id, mode: source.chosenMode ?? 'transcription', recordingId, asDefault: source.isDefault })).then((r) => r && (setOtherId(null), onChanged()));
  const joined = source.joinedRecordingIds ?? null;
  const join = (ids: string[], keep?: string) => run(() => call('meetings.setMinutesMode', { meetingId: detail.meeting.id, mode: source.chosenMode ?? 'transcription', joined: ids, ...(keep ? { recordingId: keep } : {}), asDefault: source.isDefault })).then((r) => r && onChanged());
  return (
    <div className="meetings-spoken" data-spoken>
      <h4>Texte parlé</h4>
      <ErrorBanner error={error} />
      {!kept && (
        <p className="small" role="note">
          Vous lisez {selected.fileName}, {joined?.includes(selected.recordingId) ? 'l’un des enregistrements réunis' : 'qui n’est pas repris dans le compte rendu'}.{' '}
          <Button size="sm" onClick={() => setOtherId(null)}>
            Revenir à {chosen?.fileName ?? 'l’enregistrement retenu'}
          </Button>
        </p>
      )}
      {kept && source.recordings.length > 1 ? (
        <p className="small">
          {!joined && 'Un seul enregistrement sert au compte rendu. '}
          <label>
            {joined ? 'Enregistrement affiché' : 'Enregistrement retenu'}{' '}
            <select value={selected.recordingId} disabled={busy} onChange={(e) => void choose(e.target.value)}>
              {source.recordings.map((r) => (
                <option key={r.recordingId} value={r.recordingId}>
                  {r.fileName}
                </option>
              ))}
            </select>
          </label>{' '}
          {!joined && detail.editable.content && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void join(source.recordings.map((r) => r.recordingId).slice(0, JOINED_RECORDINGS_MAX))}>
              Réunir les enregistrements
            </Button>
          )}
        </p>
      ) : kept ? (
        <p className="small">Enregistrement retenu : {selected.fileName}.</p>
      ) : null}
      {joined && <JoinedRecordings source={source} joined={joined} busy={busy || !detail.editable.content} onJoin={(ids, keep) => void join(ids, keep)} />}
      <p className="small">
        Texte de l’enregistrement{joined ? ' affiché' : ''} : {selected.characters.toLocaleString('fr-FR')} caractères{selected.correctedFrom !== null ? ' (corrigé à la main)' : ''}.{' '}
        {selected.hasTimings ? '' : 'Ce texte ne porte aucun repère de temps : il ne peut pas être classé par point. '}
      </p>
      {kept && (
        <>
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
        </>
      )}
      {source.effect?.tooLong && (
        <p className="banner banner-error" role="alert">
          {source.effect.tooLong}
        </p>
      )}
      {transcript.loading && !transcript.data ? (
        <Spinner />
      ) : transcript.data ? (
        <Passages key={selected.recordingId} detail={detail} recordingId={selected.recordingId} kept={kept} segments={transcript.data.segments} transcriptId={transcript.data.id} onChanged={onChanged} />
      ) : null}
      <p className="small muted">{CONSERVATION_NOTE}</p>
    </div>
  );
}
