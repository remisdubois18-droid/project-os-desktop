/** Série d'une réunion (D-566) : répéter, passer d'une réunion à l'autre, reprendre un changement dans les suivantes, arrêter la série. */
import { useState } from 'react';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { nonWorkedDates, patternDate, repeatWords } from '../../../core/meetings/recurrence';
import { addDays } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { formatDate } from '../../components/dates';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { timerWarning } from '../projects/time/StopTimer';
import { DAYS_UNREAD } from '../projects/views/use-project-calendars';
import { numberedTitle, numberInTitle } from '../../../core/meetings/series-title';
import { NO_REPEAT, nonWorkedWords, RepeatFields, repeatToSend, rhythmOf, useWorkdays, withNumbers, type RepeatChoice, type Workdays } from './RepeatFields';
import './agenda.css';

function RepeatDialog({ detail, workdays, onClose }: { detail: MeetingDetail; workdays: Workdays; onClose: () => void }) {
  const [choice, setChoice] = useState<RepeatChoice>({ ...NO_REPEAT, rhythm: rhythmOf(detail.series) });
  const { run, error, busy } = useRunner();
  const date = detail.date ?? '';
  const repeat = repeatToSend(choice, date, detail.series?.origin, workdays.calendar);
  const submit = async () => {
    if (!repeat) return;
    if (await run(() => call('meetings.repeat', { meetingId: detail.meeting.id, repeat: withNumbers(repeat, choice, detail.meeting.title) }), (r) => plural(r.created, 'réunion créée', 'réunions créées'))) onClose();
  };
  return (
    <Modal
      title={detail.series ? 'Prolonger la série' : 'Répéter cette réunion'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !repeat} onClick={() => void submit()}>
            Créer les réunions
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p className="small">Chaque réunion reprend le titre, les heures, le lien, les participants et les points libres de celle-ci. Les notes ne sont pas reprises.</p>
      <RepeatFields idPrefix="meetings-repeat" title={detail.meeting.title} date={date} origin={detail.series?.origin ?? null} choice={choice} onChange={setChoice} optional={false} workdays={workdays} />
    </Modal>
  );
}

const PARTS = [
  { key: 'agenda', label: 'Ordre du jour', hint: 'les points qui manquent sont ajoutés, aucun n’est retiré' },
  { key: 'participants', label: 'Participants', hint: 'les personnes qui manquent sont ajoutées' },
  { key: 'hours', label: 'Horaire', hint: '' },
  { key: 'access', label: 'Modalité et lien d’accès', hint: '' },
  { key: 'title', label: 'Titre', hint: '' },
] as const;
type Part = (typeof PARTS)[number]['key'];

/** Dates des réunions suivantes une fois décalées, si l'une tombe un jour non travaillé ; « chaque jour de travail » les évite déjà. */
export function shiftedOffDays(detail: MeetingDetail, dates: readonly (string | null)[], days: number, workdays: Workdays): string {
  if (!days || detail.series?.unit === 'day') return '';
  const shifted = dates.filter((d): d is string => d !== null).map((d) => addDays(d, days));
  return nonWorkedWords(shifted, workdays.calendar).trim();
}

function FollowingDialog({ detail, next, workdays, onClose }: { detail: MeetingDetail; next: readonly { date: string | null }[]; workdays: Workdays; onClose: () => void }) {
  const [parts, setParts] = useState<ReadonlySet<Part>>(new Set(['agenda']));
  const [shift, setShift] = useState('');
  const [numbered, setNumbered] = useState(false);
  const renumbers = parts.has('title') && numberInTitle(detail.meeting.title) !== null;
  const { run, error, busy } = useRunner();
  const days = shift.trim() === '' ? 0 : Number(shift);
  const valid = Number.isInteger(days) && Math.abs(days) <= 60;
  const count = next.length;
  const offDays = valid ? shiftedOffDays(detail, next.map((m) => m.date), days, workdays) : '';
  const submit = async () => {
    const chosen = Object.fromEntries([...parts].map((k) => [k, true])) as Partial<Record<Part, true>>;
    if (await run(() => call('meetings.updateFollowing', { meetingId: detail.meeting.id, ...chosen, ...(renumbers && numbered ? { numbered: true as const } : {}), ...(days ? { shiftDays: days } : {}) }), (r) => plural(r.updated, 'réunion suivante mise à jour', 'réunions suivantes mises à jour'))) onClose();
  };
  return (
    <Modal
      title="Reprendre dans les réunions suivantes"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !valid || (parts.size === 0 && !days)} onClick={() => void submit()}>
            {count === 1 ? 'Mettre à jour la suivante' : `Mettre à jour les ${count} suivantes`}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <fieldset className="series-choices">
        <legend>À reprendre de cette réunion</legend>
        {PARTS.map((p) => (
          <label key={p.key} className="checkbox">
            <input
              type="checkbox"
              checked={parts.has(p.key)}
              onChange={(e) => {
                const next = new Set(parts);
                if (e.target.checked) next.add(p.key);
                else next.delete(p.key);
                setParts(next);
              }}
            />
            <span>
              {p.label}
              {p.hint && <span className="muted small"> : {p.hint}</span>}
            </span>
          </label>
        ))}
        {renumbers && (
          <label className="checkbox">
            <input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />
            <span>
              Numéroter à la suite<span className="muted small"> : la suivante devient « {numberedTitle(detail.meeting.title, 1)} »</span>
            </span>
          </label>
        )}
      </fieldset>
      <div className="form-field">
        <label htmlFor="meetings-shift">{detail.series?.unit === 'day' ? 'Décaler les dates (en jours de travail, facultatif)' : 'Décaler les dates (en jours, facultatif)'}</label>
        <input id="meetings-shift" type="number" min={-60} max={60} value={shift} onChange={(e) => setShift(e.target.value)} aria-invalid={valid ? undefined : true} aria-describedby={offDays ? 'meetings-shift-off' : undefined} />
        {offDays && (
          <p className="small muted" id="meetings-shift-off">
            Après ce décalage : {offDays.charAt(0).toLowerCase() + offDays.slice(1)}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Ce que fait « Arrêter la série » ; les cas gardés sont ceux de `removeFollowing` (service des réunions). */
export const stopSeriesWords = (next: number): string =>
  [
    `${plural(next, 'réunion suivante part à la corbeille, sauf si elle a déjà un contenu à garder', 'réunions suivantes partent à la corbeille, sauf celles qui ont déjà un contenu à garder')}.`,
    'Est gardée une réunion qui a des notes, même privées, une pièce jointe, une proposition, un enregistrement ou un compte rendu.',
    'Est aussi gardée celle dont un point est traité, reporté, incertain, repris d’une autre réunion ou lié à un élément du projet.',
  ].join('\n');

export function SeriesPanel({ detail, onOpen }: { detail: MeetingDetail; onOpen?: ((meetingId: string) => void) | undefined }) {
  const [dialog, setDialog] = useState<'repeat' | 'following' | null>(null);
  const { run, error, busy } = useRunner();
  const workdays = useWorkdays(detail.meeting.projectId);
  const series = detail.series ?? null;
  const editable = detail.editable.content;
  const at = series?.meetings.findIndex((m) => m.id === detail.meeting.id) ?? -1;
  const next = series?.meetings.slice(at + 1).filter((m) => m.category !== 'done' && m.category !== 'cancelled') ?? [];
  // Une réunion tenue ou annulée n'a plus rien à déplacer : seules celles à venir portent le repère.
  const off = new Set(workdays.calendar ? nonWorkedDates(series?.meetings.flatMap((m) => (m.date && m.category !== 'done' && m.category !== 'cancelled' ? [m.date] : [])) ?? [], workdays.calendar) : []);
  if (!series && (!editable || !detail.date)) return null;

  const stop = async () => {
    const ok = await askConfirm({
      title: 'Arrêter la série ?',
      message: `${stopSeriesWords(next.length)}${await timerWarning({ itemIds: next.map((m) => m.id) }, 'ces réunions supprimées')}`,
      confirmLabel: 'Mettre à la corbeille',
      cancelLabel: 'Garder la série',
    });
    if (!ok) return;
    void run(
      () => call('meetings.removeFollowing', { meetingId: detail.meeting.id }),
      (r) => `${plural(r.removed, 'réunion mise à la corbeille', 'réunions mises à la corbeille', 'Aucune réunion mise à la corbeille')}${r.kept ? ` ; ${plural(r.kept, 'réunion gardée, qui a déjà un contenu', 'réunions gardées, qui ont déjà un contenu')}` : ''}`,
    );
  };

  return (
    <details className="meetings-block meetings-fold" data-meeting-series={series ? series.meetings.length : 0}>
      <summary>
        <h3>Répétition</h3>{' '}
        <span className="muted small">
          {series ? `— ${detail.date ? repeatWords(patternDate(detail.date, series.origin, series.unit, workdays.calendar), series) : 'réunion d’une série'} : réunion ${at + 1} sur ${series.meetings.length}` : '— cette réunion ne se répète pas'}
        </span>
      </summary>
      <ErrorBanner error={error} />
      {series && (
        <ul className="series-list" aria-label="Réunions de la série">
          {series.meetings.map((m) => (
            <li key={m.id}>
              <Button size="sm" variant={m.id === detail.meeting.id ? 'secondary' : 'ghost'} disabled={!onOpen || m.id === detail.meeting.id} aria-current={m.id === detail.meeting.id ? 'true' : undefined} onClick={() => onOpen?.(m.id)} data-series-meeting={m.ref}>
                {m.date ? formatDate(m.date) : m.ref}
                {m.category === 'done' && ' (tenue)'}
                {m.category === 'cancelled' && ' (annulée)'}
                {m.date && off.has(m.date) && m.category !== 'done' && m.category !== 'cancelled' && ' (jour non travaillé)'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {series && workdays.failed && <p className="small muted">{DAYS_UNREAD}</p>}
      {editable && (
        <div className="series-actions">
          {next.length > 0 ? (
            <>
              <Button disabled={busy} onClick={() => setDialog('following')}>
                Reprendre dans les suivantes…
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => void stop()}>
                Arrêter la série…
              </Button>
            </>
          ) : (
            detail.date && <Button onClick={() => setDialog('repeat')}>{series ? 'Prolonger la série…' : 'Répéter cette réunion…'}</Button>
          )}
        </div>
      )}
      {dialog === 'repeat' && <RepeatDialog detail={detail} workdays={workdays} onClose={() => setDialog(null)} />}
      {dialog === 'following' && <FollowingDialog detail={detail} next={next} workdays={workdays} onClose={() => setDialog(null)} />}
    </details>
  );
}
