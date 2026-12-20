/**
 * Réunions récurrentes (chantier R1 de l'audit du 18/12/2026, D-478) : champs « Se répète » de « Planifier une réunion », ligne de la
 * série sur la page d'une séance, fenêtre « Gérer la série ». Chaque séance reste une réunion ordinaire, modifiable une à une ; la
 * série se modifie ou s'arrête d'un geste, ici. Un seul bouton bleu dans la fenêtre (« Enregistrer », D-434).
 */
import { useState, type FormEvent } from 'react';
import './recurrence.css';
import type { MeetingDetail, MeetingModality, MeetingRhythm, MeetingSeries, MeetingSeriesRef } from '../../../core/contracts/api/meetings';
import { isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { MEETING_RHYTHMS, rhythmLabel, SERIES_DEFAULT_COUNT, SERIES_MAX_SESSIONS, seriesDates, seriesProblem, seriesSentence, untilFromCount, longDate } from '../../../core/meetings/recurrence';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import { useRunner } from './common';
import { AccessFields, accessLinkProblem, HoursFields, hoursProblem, hoursText, hoursToSend } from './BeforeSession';

/* ------------------------------------------------------------------ « Se répète » dans « Planifier une réunion » */

export type RepeatChoice = { rhythm: MeetingRhythm | ''; end: 'count' | 'until'; count: string; until: string };
export const NO_REPEAT: RepeatChoice = { rhythm: '', end: 'count', count: String(SERIES_DEFAULT_COUNT), until: '' };

/** Ce que la saisie donne : rien (réunion seule), une série à envoyer, ou un refus dit en clair. */
export function repeatOf(choice: RepeatChoice, first: string): { repeat?: { rhythm: MeetingRhythm; until: string }; dates?: string[]; problem: string | null } {
  if (!choice.rhythm) return { problem: null };
  if (!isIsoDate(first)) return { problem: 'Choisissez la date de la première séance.' };
  const count = Number(choice.count);
  if (choice.end === 'count' && (!Number.isInteger(count) || count < 2 || count > SERIES_MAX_SESSIONS)) return { problem: `Le nombre de séances va de 2 à ${SERIES_MAX_SESSIONS}.` };
  const until = choice.end === 'count' ? untilFromCount(first, choice.rhythm, count) : choice.until;
  const problem = seriesProblem(first, choice.rhythm, until);
  if (problem) return { problem };
  return { repeat: { rhythm: choice.rhythm, until }, dates: seriesDates(first, choice.rhythm, until), problem: null };
}

export function RepeatFields({ value, onChange, first }: { value: RepeatChoice; onChange: (v: RepeatChoice) => void; first: string }) {
  const r = repeatOf(value, first);
  const day = isIsoDate(first) ? first : toIsoDate(new Date());
  return (
    <div className="form-field" data-repeat-fields>
      <FormField label="Se répète" htmlFor="meetings-repeat" hint={value.rhythm ? undefined : 'Pour une réunion régulière (point d’équipe, comité de pilotage) : toutes les séances sont créées d’un coup.'}>
        <select id="meetings-repeat" value={value.rhythm} onChange={(e) => onChange({ ...value, rhythm: e.target.value as MeetingRhythm | '' })}>
          <option value="">Non, une seule réunion</option>
          {MEETING_RHYTHMS.map((k) => (
            <option key={k} value={k}>
              {capitalize(rhythmLabel(k, day))}
            </option>
          ))}
        </select>
      </FormField>
      {value.rhythm && (
        <>
          <fieldset className="meetings-repeat-end">
            <legend>Fin de la série</legend>
            <label>
              <input type="radio" name="meetings-repeat-end" checked={value.end === 'count'} onChange={() => onChange({ ...value, end: 'count' })} /> Après
              <input
                id="meetings-repeat-count"
                type="number"
                min={2}
                max={SERIES_MAX_SESSIONS}
                value={value.count}
                aria-label="Nombre de séances"
                disabled={value.end !== 'count'}
                onChange={(e) => onChange({ ...value, end: 'count', count: e.target.value })}
              />{' '}
              séances
            </label>
            <label>
              <input type="radio" name="meetings-repeat-end" checked={value.end === 'until'} onChange={() => onChange({ ...value, end: 'until' })} /> Dernière séance le{' '}
              <input id="meetings-repeat-until" type="date" value={value.until} aria-label="Date de la dernière séance" disabled={value.end !== 'until'} onChange={(e) => onChange({ ...value, end: 'until', until: e.target.value })} />
            </label>
          </fieldset>
          <p className={r.problem ? 'small before-session-problem' : 'small'} role={r.problem ? 'alert' : 'status'} data-repeat-preview>
            {r.problem ?? `${seriesSentence(r.dates ?? [])} Chaque séance est une réunion à part : vous pourrez en déplacer ou en retirer une seule.`}
          </p>
        </>
      )}
    </div>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ------------------------------------------------------------------ Ligne de la série sur la page d'une séance */

export function seriesLineText(ref: MeetingSeriesRef): string {
  const place = ref.position === null ? `${plural(ref.count, 'séance', 'séances')}` : `Séance ${ref.position} sur ${ref.count}`;
  return `${place} · ${ref.stopped ? 'série arrêtée' : rhythmLabel(ref.rhythm, ref.firstDate)}`;
}

export function SeriesLine({ detail, writable, onChanged }: { detail: MeetingDetail; writable: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = detail.series;
  if (!ref) return null;
  return (
    <div className="meetings-series-line small" data-meeting-series>
      <span>↻ {seriesLineText(ref)}</span>{' '}
      <Button size="sm" onClick={() => setOpen(true)} title="Voir toutes les séances, changer l’horaire ou la fin de la série, ou l’arrêter">
        {writable && !ref.stopped ? 'Gérer la série…' : 'Voir la série…'}
      </Button>
      {open && (
        <SeriesDialog
          seriesId={ref.id}
          currentMeetingId={detail.meeting.id}
          writable={writable}
          onClose={() => setOpen(false)}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Fenêtre « Gérer la série » */

const CATEGORY_WORDS: Record<string, string> = { done: 'tenue', cancelled: 'annulée', active: 'en cours' };

/** Phrase rendue après une modification de la série. */
export function outcomeSentence(o: { updated: number; added: number; removed: number }): string {
  const parts = [
    o.updated ? `${plural(o.updated, 'séance à venir modifiée', 'séances à venir modifiées')}` : '',
    o.added ? `${plural(o.added, 'séance ajoutée', 'séances ajoutées')}` : '',
    o.removed ? `${plural(o.removed, 'séance mise à la corbeille', 'séances mises à la corbeille')}` : '',
  ].filter(Boolean);
  return parts.length ? `Série enregistrée : ${parts.join(', ')}.` : 'Série enregistrée.';
}

function SeriesDialog({ seriesId, currentMeetingId, writable, onClose, onChanged }: { seriesId: string; currentMeetingId: string; writable: boolean; onClose: () => void; onChanged: () => void }) {
  const q = useQuery(() => call('meetings.series', { seriesId }), [seriesId]);
  const s = q.data;
  return (
    <Modal title={s ? `Série « ${s.title} »` : 'Série de réunions'} onClose={onClose} wide footer={!s || !writable || s.stoppedAt ? <Button onClick={onClose}>Fermer</Button> : undefined}>
      <ErrorBanner error={q.error} />
      {!s ? (
        <Spinner />
      ) : (
        <SeriesBody
          series={s}
          currentMeetingId={currentMeetingId}
          writable={writable && !s.stoppedAt}
          onClose={onClose}
          onChanged={() => {
            q.reload();
            onChanged();
          }}
        />
      )}
    </Modal>
  );
}

function SeriesBody({ series: s, currentMeetingId, writable, onClose, onChanged }: { series: MeetingSeries; currentMeetingId: string; writable: boolean; onClose: () => void; onChanged: () => void }) {
  const today = toIsoDate(new Date());
  const [title, setTitle] = useState(s.title);
  const [start, setStart] = useState(s.hours?.start ?? '');
  const [end, setEnd] = useState(s.hours?.end ?? '');
  const [modality, setModality] = useState<MeetingModality | ''>(s.modality ?? '');
  const [link, setLink] = useState(s.accessLink ?? '');
  const [until, setUntil] = useState(s.untilDate);
  const [stopping, setStopping] = useState(false);
  const { run, error, busy } = useRunner();
  const hoursRefusal = hoursProblem(start, end);
  const linkRefusal = accessLinkProblem(link);
  const untilRefusal = until === s.untilDate ? null : seriesProblem(s.firstDate, s.rhythm, until);
  const upcoming = s.sessions.filter((x) => (x.date ?? '') >= today && x.category !== 'done' && x.category !== 'cancelled');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (hoursRefusal || linkRefusal || untilRefusal || !title.trim()) return;
    const hours = hoursToSend(start, end);
    const r = await run(
      () =>
        call('meetings.updateSeries', {
          seriesId: s.id,
          from: today,
          ...(title.trim() !== s.title ? { title: title.trim() } : {}),
          ...(hours !== undefined ? { hours } : {}),
          modality: modality || null,
          accessLink: link.trim() || null,
          ...(until !== s.untilDate ? { until } : {}),
        }),
      (x) => outcomeSentence(x.outcome),
    );
    if (r) onChanged();
  };
  const stop = async () => {
    const r = await run(() => call('meetings.stopSeries', { seriesId: s.id, from: today }), (x) => (x.outcome.removed ? `Série arrêtée : ${plural(x.outcome.removed, 'séance à venir mise à la corbeille', 'séances à venir mises à la corbeille')}.` : 'Série arrêtée.'));
    if (r) {
      setStopping(false);
      onChanged();
    }
  };

  return (
    <div className="meetings-series" data-series-dialog>
      <ErrorBanner error={error} />
      <p>
        {capitalize(s.rhythmLabel)}, {s.hours ? hoursText(s.hours) : 'journée entière'} — {seriesSentence(s.sessions.map((x) => x.date ?? '').filter(Boolean))}
        {s.stoppedAt && <strong> Série arrêtée : elle ne crée plus de séance.</strong>}
      </p>
      <ul className="meetings-series-sessions" aria-label="Séances de la série">
        {s.sessions.map((x) => (
          <li key={x.meetingId} aria-current={x.meetingId === currentMeetingId ? 'true' : undefined}>
            <span className="ref">{x.ref}</span> {x.date ? longDate(x.date) : 'Sans date'}
            {x.hours && `, ${hoursText(x.hours)}`}
            {x.title !== s.title && ` · « ${x.title} »`}
            {x.category && CATEGORY_WORDS[x.category] && ` · ${CATEGORY_WORDS[x.category]}`}
            {x.meetingId === currentMeetingId && ' · séance ouverte'}
          </li>
        ))}
      </ul>
      <p className="small muted">Pour déplacer, annuler ou supprimer une seule séance, ouvrez-la : ses changements ne touchent pas les autres.</p>
      {writable && (
        <form id="meetings-series-form" onSubmit={save}>
          <h3>Changer la série</h3>
          <p className="small muted">
            S’applique aux {plural(upcoming.length, 'séance à venir', 'séances à venir')} ; une séance déjà changée seule garde son réglage.
          </p>
          <FormField label="Titre" htmlFor="meetings-series-title" required>
            <input id="meetings-series-title" value={title} maxLength={500} required onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <HoursFields idPrefix="meetings-series" start={start} end={end} onStart={setStart} onEnd={setEnd} problem={hoursRefusal} />
          <AccessFields idPrefix="meetings-series" modality={modality} link={link} onModality={setModality} onLink={setLink} problem={linkRefusal} />
          <FormField label="Dernière séance le" htmlFor="meetings-series-until" error={untilRefusal ?? undefined} hint="Plus tard : des séances sont ajoutées. Plus tôt : les séances à venir en trop vont à la corbeille.">
            <input id="meetings-series-until" type="date" value={until} min={s.firstDate} onChange={(e) => setUntil(e.target.value)} />
          </FormField>
          {stopping ? (
            <div className="banner banner-warning" role="alert" data-series-stop-confirm>
              Arrêter la série ? Les séances à venir après aujourd’hui non tenues ({plural(upcoming.filter((x) => (x.date ?? '') > today).length, 'séance', 'séances')}) vont à la corbeille, d’où vous pouvez les reprendre. Les
              séances passées et celles d’aujourd’hui restent.{' '}
              <Button onClick={() => void stop()} disabled={busy}>
                Oui, arrêter la série
              </Button>{' '}
              <Button onClick={() => setStopping(false)}>Non, la garder</Button>
            </div>
          ) : null}
          <div className="meetings-series-actions">
            <Button onClick={() => setStopping(true)} disabled={busy || stopping}>
              Arrêter la série…
            </Button>
            <Button onClick={onClose}>Fermer</Button>
            <Button variant="primary" type="submit" disabled={busy || !!hoursRefusal || !!linkRefusal || !!untilRefusal || !title.trim()}>
              Enregistrer
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
