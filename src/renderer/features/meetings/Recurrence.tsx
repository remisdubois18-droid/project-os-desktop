/**
 * Réunions récurrentes (chantier R1 de l'audit du 18/12/2026, D-478 ; suite R2, D-480) : champs « Se répète » de « Planifier une
 * réunion », ligne de la série sur la page d'une séance, fenêtre « Gérer la série ». Chaque séance reste une réunion ordinaire,
 * modifiable une à une ; la série se modifie, change de rythme ou s'arrête d'un geste, ici. Un seul bouton bleu dans la fenêtre
 * (« Enregistrer », D-434) : la case de reprise, le changement de rythme et l'arrêt sont des gestes ordinaires.
 */
import { useState, type FormEvent } from 'react';
import './recurrence.css';
import type { MeetingDetail, MeetingHours, MeetingModality, MeetingRhythm, MeetingSeries, MeetingSeriesRef, MeetingSeriesRhythmPlan, MeetingSeriesSession } from '../../../core/contracts/api/meetings';
import { isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { endlessProblem, endlessUntil, MEETING_RHYTHMS, rhythmLabel, SERIES_DEFAULT_COUNT, SERIES_MAX_SESSIONS, SERIES_READ_LIMIT, seriesDates, seriesProblem, seriesSentence, trancheOf, untilFromCount, untilProblem, longDate } from '../../../core/meetings/recurrence';
import type { InvitationRepeat } from '../../../core/meetings/invitation-series';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import { useRunner } from './common';
import { AccessFields, accessLinkProblem, HoursFields, hoursProblem, hoursText, hoursToSend } from './BeforeSession';

/* ------------------------------------------------------------------ « Se répète » dans « Planifier une réunion » */

export type RepeatChoice = { rhythm: MeetingRhythm | ''; end: 'count' | 'until' | 'endless'; count: string; until: string; carryOver: boolean };
export const NO_REPEAT: RepeatChoice = { rhythm: '', end: 'count', count: String(SERIES_DEFAULT_COUNT), until: '', carryOver: false };

/** Ce qui part au service : rythme, une fin (date, ou sans fin), reprise, séances retirées ou déplacées par une invitation. */
export interface RepeatToSend {
  rhythm: MeetingRhythm;
  until?: string;
  endless?: true;
  carryOver?: true;
  skip?: string[];
  moves?: { date: string; to: string }[];
  /** R3 (D-481) : séances d'une invitation à d'autres heures que la série. */
  hours?: { date: string; hours: MeetingHours | null }[];
}

/** R3 (D-481) : libellé du choix « sans fin » de « Fin de la série ». */
export const ENDLESS_LABEL = 'Jusqu’à la fermeture du projet';

/**
 * R3 (D-481) : phrase d'une série « jusqu'à la fermeture du projet », sous l'aperçu et dans « Gérer la série ». `plannedEnd` : date de
 * fin prévue du projet (`null` : aucune, l'horizon reste trois mois).
 */
export function endlessHint(plannedEnd: string | null): string {
  const upTo = plannedEnd
    ? `Les séances sont créées jusqu’à la date de fin prévue du projet (${longDate(plannedEnd)}), et toujours au moins trois mois à l’avance.`
    : 'Le projet n’a pas de date de fin prévue : les séances sont créées trois mois à l’avance.';
  return `Se répète jusqu’à la fermeture du projet. ${upTo} Les suivantes se créent toutes seules à l’ouverture de l’application ou du projet, tant que le projet n’est pas clôturé ou archivé. « Gérer la série… » l’arrête d’un geste.`;
}

/**
 * Ce que la saisie donne : rien (réunion seule), une série à envoyer, ou un refus dit en clair. `today` : date du jour (aperçu d'une
 * série sans fin). `invitation` : répétition lue d'une invitation ; ses séances retirées ou déplacées partent avec la série tant que
 * le rythme et la première date sont ceux de l'invitation.
 */
export function repeatOf(
  choice: RepeatChoice,
  first: string,
  options: { today?: string; plannedEnd?: string | null; invitation?: { repeat: InvitationRepeat; date: string } | null } = {},
): { repeat?: RepeatToSend; dates?: string[]; exceptions?: { skip: number; moves: number }; problem: string | null } {
  if (!choice.rhythm) return { problem: null };
  if (!isIsoDate(first)) return { problem: 'Choisissez la date de la première séance.' };
  const count = Number(choice.count);
  if (choice.end === 'count' && (!Number.isInteger(count) || count < 2 || count > SERIES_MAX_SESSIONS)) return { problem: `Le nombre de séances va de 2 à ${SERIES_MAX_SESSIONS}.` };
  const endless = choice.end === 'endless';
  const today = options.today ?? toIsoDate(new Date());
  // R3 (D-481) : jusqu'à la date de fin prévue du projet (trois mois au moins), en une tranche d'au plus 60 séances (même calcul que
  // la partie locale).
  const endlessEnd = () => {
    const target = endlessUntil(first, choice.rhythm as MeetingRhythm, today, options.plannedEnd ?? null);
    return trancheOf(seriesDates(first, choice.rhythm as MeetingRhythm, target, SERIES_READ_LIMIT), target).until;
  };
  const until = endless ? endlessEnd() : choice.end === 'count' ? untilFromCount(first, choice.rhythm, count) : choice.until;
  const problem = endless ? endlessProblem(first, choice.rhythm, today) : seriesProblem(first, choice.rhythm, until);
  if (problem) return { problem };
  const dates = seriesDates(first, choice.rhythm, until);
  const repeat: RepeatToSend = { rhythm: choice.rhythm, ...(endless ? { endless: true as const } : { until }), ...(choice.carryOver ? { carryOver: true as const } : {}) };
  const inv = options.invitation;
  if (inv && inv.repeat.rhythm === choice.rhythm && inv.date === first) {
    // Fin choisie : seules les exceptions des séances prévues partent (une série sans fin va jusqu'à la dernière exception).
    const kept = (d: string) => endless || dates.includes(d);
    const skip = inv.repeat.skip.filter(kept);
    const moves = inv.repeat.moves.filter((m) => kept(m.date));
    // R3 (D-481) : séances de l'invitation à d'autres heures (dans la série choisie, hors séances retirées).
    const own = (inv.repeat.hours?.sessions ?? []).filter((h) => kept(h.date) && !skip.includes(h.date));
    if (skip.length) repeat.skip = skip;
    if (moves.length) repeat.moves = moves;
    if (own.length) repeat.hours = own;
    if (skip.length || moves.length || own.length) return { repeat, dates: dates.filter((d) => !skip.includes(d)), exceptions: { skip: skip.length, moves: moves.length }, problem: null };
  }
  return { repeat, dates, problem: null };
}

/** Choix de « Se répète » repris d'une invitation lue. */
export function choiceOfInvitation(r: InvitationRepeat): RepeatChoice {
  if (r.end.kind === 'count') return { ...NO_REPEAT, rhythm: r.rhythm, end: 'count', count: String(r.end.count) };
  if (r.end.kind === 'until') return { ...NO_REPEAT, rhythm: r.rhythm, end: 'until', until: r.end.until };
  return { ...NO_REPEAT, rhythm: r.rhythm, end: 'endless' };
}

/** Phrase d'aperçu sous les champs. */
export function repeatPreview(r: ReturnType<typeof repeatOf>, endless: boolean): string {
  if (r.problem) return r.problem;
  const dates = r.dates ?? [];
  const head = endless ? `Premières séances : ${seriesSentence(dates).replace(/^(\d+) séances, /, '$1, ').replace(/\.$/, '')}.` : seriesSentence(dates);
  const own = r.repeat?.hours?.length ?? 0;
  const parts = r.exceptions
    ? [r.exceptions.skip ? plural(r.exceptions.skip, 'séance retirée', 'séances retirées') : '', r.exceptions.moves ? plural(r.exceptions.moves, 'séance déplacée', 'séances déplacées') : '']
    : [];
  if (own) parts.push(plural(own, 'séance à d’autres heures', 'séances à d’autres heures'));
  const ex = parts.some(Boolean) ? ` Selon l’invitation : ${parts.filter(Boolean).join(', ')}.` : '';
  return `${head}${ex} Chaque séance est une réunion à part : vous pourrez en déplacer ou en retirer une seule.`;
}

export function RepeatFields({
  value,
  onChange,
  first,
  plannedEnd = null,
  invitation,
}: {
  value: RepeatChoice;
  onChange: (v: RepeatChoice) => void;
  first: string;
  /** R3 (D-481) : date de fin prévue du projet (`null` : aucune). */
  plannedEnd?: string | null;
  invitation?: { repeat: InvitationRepeat; date: string } | null;
}) {
  const r = repeatOf(value, first, { plannedEnd, invitation: invitation ?? null });
  const day = isIsoDate(first) ? first : toIsoDate(new Date());
  return (
    <div className="form-field" data-repeat-fields>
      <FormField label="Se répète" htmlFor="meetings-repeat" hint={value.rhythm ? undefined : 'Pour une réunion régulière (point d’équipe, comité de pilotage) : les séances sont créées d’un coup.'}>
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
            <label>
              <input type="radio" name="meetings-repeat-end" checked={value.end === 'endless'} onChange={() => onChange({ ...value, end: 'endless' })} data-repeat-endless /> {ENDLESS_LABEL}
            </label>
          </fieldset>
          <label className="meetings-repeat-carry">
            <input type="checkbox" checked={value.carryOver} onChange={(e) => onChange({ ...value, carryOver: e.target.checked })} data-repeat-carry /> Reprendre les participants et l’ordre du jour d’une séance à la suivante
          </label>
          <p className={r.problem ? 'small before-session-problem' : 'small'} role={r.problem ? 'alert' : 'status'} data-repeat-preview>
            {repeatPreview(r, value.end === 'endless')}
          </p>
          {value.end === 'endless' && !r.problem && (
            <p className="small muted" data-repeat-endless-hint>
              {endlessHint(plannedEnd)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ------------------------------------------------------------------ Ligne de la série sur la page d'une séance */

export function seriesLineText(ref: MeetingSeriesRef): string {
  const label = ref.rhythmLabel || rhythmLabel(ref.rhythm, ref.firstDate);
  if (ref.endless) return `${ref.position === null ? plural(ref.count, 'séance créée', 'séances créées') : `Séance ${ref.position}`} · ${label}, jusqu’à la fermeture du projet`;
  const place = ref.position === null ? `${plural(ref.count, 'séance', 'séances')}` : `Séance ${ref.position} sur ${ref.count}`;
  return `${place} · ${ref.stopped ? 'série arrêtée' : label}`;
}

export function SeriesLine({ detail, writable, onChanged }: { detail: MeetingDetail; writable: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = detail.series;
  if (!ref) return null;
  return (
    <div className="meetings-series-line small" data-meeting-series>
      <span>↻ {seriesLineText(ref)}</span>{' '}
      <Button size="sm" onClick={() => setOpen(true)} title="Voir toutes les séances, changer l’horaire, le rythme ou la fin de la série, ou l’arrêter">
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
export function outcomeSentence(o: { updated: number; added: number; removed: number; moved?: number }): string {
  const parts = [
    o.updated ? `${plural(o.updated, 'séance à venir modifiée', 'séances à venir modifiées')}` : '',
    o.moved ? `${plural(o.moved, 'séance déplacée', 'séances déplacées')}` : '',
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
          key={`${s.rhythm}:${s.anchorDate ?? ''}:${s.untilDate}:${s.endless ? 1 : 0}`}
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
  const anchor = s.anchorDate ?? s.firstDate;
  const [title, setTitle] = useState(s.title);
  const [start, setStart] = useState(s.hours?.start ?? '');
  const [end, setEnd] = useState(s.hours?.end ?? '');
  const [modality, setModality] = useState<MeetingModality | ''>(s.modality ?? '');
  const [link, setLink] = useState(s.accessLink ?? '');
  const [endless, setEndless] = useState(!!s.endless);
  const [until, setUntil] = useState(s.untilDate);
  const [carryOver, setCarryOver] = useState(!!s.carryOver);
  const [stopping, setStopping] = useState(false);
  const [rhythmOpen, setRhythmOpen] = useState(false);
  const { run, error, busy } = useRunner();
  const hoursRefusal = hoursProblem(start, end);
  const linkRefusal = accessLinkProblem(link);
  const untilChanged = !endless && (until !== s.untilDate || !!s.endless);
  const untilRefusal = untilChanged ? untilProblem(anchor, s.rhythm, until, anchor === s.firstDate ? 2 : 1, s.untilDate) : null;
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
          ...(endless && !s.endless ? { endless: true as const } : {}),
          ...(untilChanged ? { until } : {}),
          ...(carryOver !== !!s.carryOver ? { carryOver } : {}),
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
        {capitalize(s.rhythmLabel)}
        {s.endless ? ', jusqu’à la fermeture du projet' : ''}, {s.hours ? hoursText(s.hours) : 'journée entière'} — {seriesSentence(s.sessions.map((x) => x.date ?? '').filter(Boolean))}
        {s.endless && !s.projectClosed && ' Les séances suivantes se créent toutes seules à l’ouverture de l’application ou du projet.'}
        {s.carryOver && ' Participants et ordre du jour repris d’une séance à la suivante.'}
        {s.stoppedAt && <strong> Série arrêtée : elle ne crée plus de séance.</strong>}
        {s.endless && s.projectClosed && <strong data-series-project-closed> Projet clôturé ou archivé : la série s’est arrêtée, elle ne crée plus de séance.</strong>}
      </p>
      <SessionList sessions={s.sessions} seriesTitle={s.title} currentMeetingId={currentMeetingId} />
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
          <fieldset className="meetings-repeat-end">
            <legend>Fin de la série</legend>
            <label>
              <input type="radio" name="meetings-series-end" checked={!endless} onChange={() => setEndless(false)} /> Dernière séance le{' '}
              <input id="meetings-series-until" type="date" value={until} min={anchor} aria-label="Date de la dernière séance" disabled={endless} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <label>
              <input type="radio" name="meetings-series-end" checked={endless} onChange={() => setEndless(true)} data-series-endless /> {ENDLESS_LABEL}
            </label>
            {untilRefusal ? (
              <p className="small before-session-problem" role="alert">
                {untilRefusal}
              </p>
            ) : (
              <p className="small muted">{endless ? endlessHint(s.projectEnd ?? null) : 'Plus tard : des séances sont ajoutées. Plus tôt : les séances à venir en trop vont à la corbeille.'}</p>
            )}
          </fieldset>
          <label className="meetings-repeat-carry">
            <input type="checkbox" checked={carryOver} onChange={(e) => setCarryOver(e.target.checked)} data-series-carry /> Reprendre les participants et l’ordre du jour d’une séance à la suivante
          </label>
          {rhythmOpen && <RhythmChange series={s} today={today} onDone={() => { setRhythmOpen(false); onChanged(); }} onCancel={() => setRhythmOpen(false)} />}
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
            <Button onClick={() => setRhythmOpen(true)} disabled={busy || rhythmOpen} data-series-rhythm-open>
              Changer le rythme…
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

function SessionList({ sessions, seriesTitle, currentMeetingId }: { sessions: readonly MeetingSeriesSession[]; seriesTitle: string; currentMeetingId: string | null }) {
  return (
    <ul className="meetings-series-sessions" aria-label="Séances de la série">
      {sessions.map((x) => (
        <li key={x.meetingId} aria-current={x.meetingId === currentMeetingId ? 'true' : undefined}>
          <span className="ref">{x.ref}</span> {x.date ? longDate(x.date) : 'Sans date'}
          {x.hours && `, ${hoursText(x.hours)}`}
          {x.title !== seriesTitle && ` · « ${x.title} »`}
          {x.category && CATEGORY_WORDS[x.category] && ` · ${CATEGORY_WORDS[x.category]}`}
          {x.meetingId === currentMeetingId && ' · séance ouverte'}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ Changer le rythme (R2, D-480) */

/** Première date proposée pour le nouveau rythme : la prochaine séance ouverte à venir, sinon aujourd'hui. */
export function rhythmStartOf(s: Pick<MeetingSeries, 'sessions'>, today: string): string {
  return s.sessions.find((x) => (x.date ?? '') >= today && x.category !== 'done' && x.category !== 'cancelled')?.date ?? today;
}

/**
 * Ce qui va changer, en phrases simples (aperçu avant de valider). R3 (D-481) : chaque séance déplacée est dite, « déplacée du … au
 * … » ; une séance sans date possible ou deux séances le même jour sont dites, jamais perdues en silence.
 */
export function rhythmPlanLines(p: MeetingSeriesRhythmPlan): string[] {
  const refs = (list: readonly MeetingSeriesSession[]) => list.map((x) => `${x.ref}${x.date ? ` (${longDate(x.date)})` : ''}`).join(', ');
  return [
    `Nouveau rythme : ${p.rhythmLabel}, à partir du ${longDate(p.start)}.`,
    ...p.moved.map((m) => `${m.session.ref} : déplacée du ${longDate(m.from)} au ${longDate(m.to)}.`),
    p.kept.length ? `${plural(p.kept.length, 'séance reste', 'séances restent')} à sa date : ${refs(p.kept)}.` : '',
    p.moved.length || p.kept.length ? 'Les séances déplacées gardent tout ce qui y a été saisi : participants, ordre du jour, notes, pièces jointes et état.' : '',
    p.staying.length ? `${plural(p.staying.length, 'séance tenue, annulée ou sans date ne bouge pas', 'séances tenues, annulées ou sans date ne bougent pas')} : ${refs(p.staying)}.` : '',
    p.noDate.length
      ? `${plural(p.noDate.length, 'séance déjà préparée n’a plus de date au nouveau rythme ; elle garde la sienne', 'séances déjà préparées n’ont plus de date au nouveau rythme ; elles gardent la leur')} : ${refs(p.noDate)}. ${p.noDate.length > 1 ? 'Déplacez-les, retirez-les' : 'Déplacez-la, retirez-la'} ou repoussez la fin de la série.`
      : '',
    p.removed.length ? `${plural(p.removed.length, 'séance pas encore préparée n’a plus de date : elle va à la corbeille (vous pourrez la reprendre)', 'séances pas encore préparées n’ont plus de date : elles vont à la corbeille (vous pourrez les reprendre)')} : ${refs(p.removed)}.` : '',
    p.added.length ? `${plural(p.added.length, 'séance est créée', 'séances sont créées')} : ${p.added.map(longDate).join(', ')}.` : '',
    p.skipped.length ? `${plural(p.skipped.length, 'date n’est pas recréée', 'dates ne sont pas recréées')}, car la séance de ce jour a été retirée seule : ${p.skipped.map(longDate).join(', ')}.` : '',
    ...p.sameDay.map((d) => `Attention : le ${longDate(d.date)}, ${d.refs.length} séances tomberaient le même jour (${d.refs.join(', ')}). Rien n’est perdu ; déplacez-en une après coup si besoin.`),
    'Les séances passées ne changent pas.',
  ].filter(Boolean);
}

function RhythmChange({ series: s, today, onDone, onCancel }: { series: MeetingSeries; today: string; onDone: () => void; onCancel: () => void }) {
  const [rhythm, setRhythm] = useState<MeetingRhythm>(s.rhythm === 'weekly' ? 'biweekly' : s.rhythm);
  const [start, setStart] = useState(rhythmStartOf(s, today));
  const [plan, setPlan] = useState<MeetingSeriesRhythmPlan | null>(null);
  const { run, error, busy } = useRunner();
  const day = isIsoDate(start) ? start : today;
  const params = { seriesId: s.id, from: today, rhythm, start };
  const look = async () => {
    const r = await run(() => call('meetings.planSeriesRhythm', params));
    if (r) setPlan(r);
  };
  const confirm = async () => {
    const r = await run(() => call('meetings.changeSeriesRhythm', params), (x) => outcomeSentence(x.outcome).replace(/^Série enregistrée/, 'Nouveau rythme enregistré'));
    if (r) onDone();
  };
  return (
    <fieldset className="meetings-series-rhythm" data-series-rhythm>
      <legend>Changer le rythme</legend>
      <ErrorBanner error={error} />
      <div className="meetings-series-rhythm-fields">
        <FormField label="Nouveau rythme" htmlFor="meetings-series-rhythm">
          <select
            id="meetings-series-rhythm"
            value={rhythm}
            onChange={(e) => {
              setRhythm(e.target.value as MeetingRhythm);
              setPlan(null);
            }}
          >
            {MEETING_RHYTHMS.map((k) => (
              <option key={k} value={k}>
                {capitalize(rhythmLabel(k, day))}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="À partir du" htmlFor="meetings-series-rhythm-start" hint="Ce jour donne le jour des séances suivantes.">
          <input
            id="meetings-series-rhythm-start"
            type="date"
            value={start}
            min={today}
            onChange={(e) => {
              setStart(e.target.value);
              setPlan(null);
            }}
          />
        </FormField>
      </div>
      {plan && (
        <div className="small" role="status" data-series-rhythm-plan>
          {rhythmPlanLines(plan).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <div className="meetings-series-actions">
        <Button onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
        {plan ? (
          <Button onClick={() => void confirm()} disabled={busy} data-series-rhythm-confirm>
            Appliquer le nouveau rythme
          </Button>
        ) : (
          <Button onClick={() => void look()} disabled={busy || !isIsoDate(start)} data-series-rhythm-look>
            Voir ce qui change
          </Button>
        )}
      </div>
    </fieldset>
  );
}
