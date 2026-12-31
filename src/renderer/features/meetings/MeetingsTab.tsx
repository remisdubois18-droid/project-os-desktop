/**
 * Onglet « Réunions » d'un projet : réunions à venir et passées, planification, réunion sélectionnée. Mandat D-288, L1-B2 :
 * « Planifier une réunion » propose aussi les réunions de départ de la méthode que le projet n'a pas encore (assistant fermé
 * sur un échec, ou réunion décochée), chacune dans son étape prévue, et ne la crée jamais deux fois.
 *
 * Mandat D-288, tranche seance-points (L2bis-A1) : ouvert par « Préparer la réunion de comité… » d'un point (paramètre
 * d'ouverture `{ reportId }`), l'onglet propose la prochaine réunion ouverte à venir (de comité d'abord, `proposedMeeting`), ou une nouvelle, puis préremplit son
 * dossier de séance par les règles de B-4 (`prefillFromReport`) et l'ouvre, son Dossier de séance positionné sur ce point. La personne
 * choisit la réunion et confirme : rien n'est créé sans son clic.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { MeetingModality, MeetingSummary } from '../../../core/contracts/api/meetings';
import type { FieldValue } from '../../../core/contracts/entities';
import type { MethodDefinition, StarterItemDef } from '../../../core/contracts/method';
import { dayNumber, toIsoDate, formatDateFr } from '../../../core/domain/dates';
import { dayInWords, shortDay } from '../../components/dates';
import { isEmpty, TEXT_MAX } from '../../../core/domain/fields';
import { foldText } from '../../../core/domain/text';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { compareMeetingStart, meetingIsOver } from '../../../core/meetings/order';
import { meetingPlaceField } from '../../../core/meetings/place';
import { findStarterMeeting, isStarterMeeting, plannedStarterMeetings, starterFieldsToAsk, starterItems, starterRequest } from '../../../core/studio/starter-items';
import { atomicWhy, call } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { afterLeaveGuards } from '../../components/leave-guard';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import { meetingRoomGesture } from '../registry';
import type { PickedRoom, ProjectContext } from '../types';
import { seriesDates } from '../../../core/meetings/recurrence';
import { concernsProject, inviteToNew, setMeetingPlaces } from './common';
import { PeopleInput } from '../../components/PeopleInput';
import { usePeople } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { MeetingView } from './MeetingView';
import { useAskedOnce } from '../../components/asked-once';
import { peekPlanning, peekRequestedMeeting, takePlanning, takeRequestedMeeting, whileMeetingsShown } from '../../shell/menu/meeting-request';
import { plural } from '../../components/text';
import { projectWritable } from '../../../core/domain/project-writable';
import { AccessFields, accessLinkProblem, BEFORE_SESSION_TEXTS, HoursFields, hoursProblem, hoursText, hoursToSend, PlatformLine } from './BeforeSession';
import { INVITATION_MAX_BYTES, INVITATION_REFUSALS, invitationTimeSentence, MEETING_PLATFORM_LABELS, readInvitation, type MeetingInvitation } from '../../../core/meetings/invitation';
import { prefillFromReport, prefillSentence, requestSeanceReport } from './PreparationPanel';
import { RegisterTabs } from '../projects/RegisterTabs';
import { meetingToClose, PastMeetingClose } from './PastMeetingClose';
import { FollowUps } from './FollowUps';
import { NO_REPEAT, RepeatFields, repeatToSend, useWorkdays, withNumbers, type RepeatChoice } from './RepeatFields';
import { useRunner } from '../../components/use-runner';
import { PageActions } from '../../components/page-actions';
import './meetings-frise.css';

/* ------------------------------------------------------------------ Réunion de comité depuis un point (seance-points) */

/**
 * Type de réunion de comité de la configuration : le premier dont la clé ou le libellé dit « comité » (accents et casse ignorés).
 * Simple proposition par défaut dans la fenêtre : la personne choisit. `null` : aucun type de ce nom.
 */
export function committeeMeetingType(types: ReadonlyArray<{ key: string; label: string }>): string | null {
  return types.find((t) => foldText(t.key).includes('comit') || foldText(t.label).includes('comit'))?.key ?? null;
}

/** Réunion qui peut encore être préparée : ni terminée ni annulée (catégorie de son état de workflow). */
export const stillOpen = (m: Pick<MeetingSummary, 'category'>): boolean => m.category !== 'done' && m.category !== 'cancelled';

/**
 * Réunions ouvertes à venir (aujourd'hui compris), les datées d'abord par date et heure, puis celles sans date (ordre de la liste). Une
 * réunion du jour déjà finie n'est plus à venir, comme au tableau de bord.
 */
export function openUpcoming(meetings: readonly MeetingSummary[], today: string, now = new Date()): MeetingSummary[] {
  const over = (m: MeetingSummary) => m.date === today && today === toIsoDate(now) && meetingIsOver(m.date, m.hours, now);
  const open = meetings.filter((m) => stillOpen(m) && (m.date === null || m.date >= today) && !over(m));
  const dated = open.filter((m) => m.date !== null).sort(compareMeetingStart);
  return [...dated, ...open.filter((m) => m.date === null)];
}

/**
 * Prochaine réunion ouverte à venir du type de comité (datées d'abord, puis sans date) ; `null` sans type ou sans réunion.
 */
export function nextCommitteeMeeting(meetings: readonly MeetingSummary[], committeeKey: string | null, today: string): MeetingSummary | null {
  if (!committeeKey) return null;
  return openUpcoming(meetings, today).find((m) => m.meetingType === committeeKey) ?? null;
}

/**
 * Réunion proposée par défaut. Méthode **avec** un type « comité » : la prochaine réunion de comité ouverte à venir, sinon aucune
 * (« Nouvelle réunion », de type comité ; relance 2, R1 : jamais une réunion d'un autre type). Méthode **sans** type « comité »
 * (cas des méthodes intégrées) : la prochaine réunion ouverte à venir du type par défaut, puis toute réunion ouverte à venir
 * (relance 1, R1) — une seconde préparation retrouve ainsi la réunion déjà créée au lieu d'en créer une autre.
 */
export function proposedMeeting(meetings: readonly MeetingSummary[], committeeKey: string | null, defaultKey: string | null, today: string): MeetingSummary | null {
  if (committeeKey) return nextCommitteeMeeting(meetings, committeeKey, today);
  const open = openUpcoming(meetings, today);
  return (defaultKey ? open.find((m) => m.meetingType === defaultKey) : undefined) ?? open[0] ?? null;
}

const NEW_MEETING = '__nouvelle__';

function PrepareFromReportDialog({
  ctx,
  reportId,
  meetings,
  meetingsLoaded,
  meetingsFailed,
  onClose,
  onPrepared,
}: {
  ctx: ProjectContext;
  reportId: string;
  meetings: readonly MeetingSummary[];
  /** Liste des réunions lue : la proposition par défaut en dépend (aucun clic avant). */
  meetingsLoaded: boolean;
  /** Liste des réunions illisible : rien n'est proposé ni préparé (une seconde réunion pourrait être créée sans le savoir). */
  meetingsFailed: boolean;
  onClose: () => void;
  onPrepared: (meetingId: string) => void;
}) {
  const def = ctx.method.definition;
  const objectType = typesWithTrait(def, 'meeting')[0];
  const today = toIsoDate(new Date());
  const report = useQuery(() => call('report.get', { id: reportId }), [reportId]);
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id], exceptProjectContent);
  const types = config.data?.config.meetingTypes ?? [];
  const committee = committeeMeetingType(types);
  const upcoming = openUpcoming(meetings, today);
  const proposed = proposedMeeting(meetings, committee, types[0]?.key ?? null, today);
  const [choice, setChoice] = useState<string | null>(null);
  const chosen = choice ?? proposed?.item.id ?? NEW_MEETING;
  const [title, setTitle] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [meetingType, setMeetingType] = useState<string | null>(null);
  const typeKey = meetingType ?? committee ?? types[0]?.key ?? '';
  const pointDate = report.data ? formatDateFr(report.data.reportDate) : '';
  const titleValue = title ?? (pointDate ? `Comité — point du ${pointDate}` : '');
  // Réunion déjà créée par un essai précédent : un nouvel essai la reprend, jamais une seconde.
  const made = useRef<string | null>(null);
  const [madeRef, setMadeRef] = useState<string | null>(null);
  const { run, error, busy } = useRunner();
  const dateKey = objectType?.roles?.date;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = report.data;
    if (!r || !objectType) return;
    const result = await run(async () => {
      // Garde défensive (relance 1, m7) : un point d'un autre projet n'est jamais repris ici.
      if (r.projectId !== ctx.project.id) throw new Error('Ce point d’avancement n’appartient pas à ce projet : rien n’a été préparé.');
      let meetingId = chosen === NEW_MEETING ? made.current : chosen;
      if (!meetingId) {
        const scheduled = await call('meetings.schedule', {
          projectId: ctx.project.id,
          typeKey: objectType.key,
          title: titleValue,
          ...(dateKey && date ? { date } : {}),
          ...(typeKey && typeKey !== types[0]?.key ? { meetingType: typeKey } : {}),
        });
        meetingId = scheduled.meeting.id;
        made.current = meetingId;
        setMadeRef(scheduled.meeting.ref);
      }
      const detail = await call('meetings.get', { meetingId });
      const prefill = await prefillFromReport(meetingId, r, detail);
      requestSeanceReport(meetingId, r.id);
      return { meetingId, ref: detail.meeting.ref, prefill };
    }, (x) => `${x.ref} préparée depuis le point du ${pointDate} : ${prefillSentence(x.prefill)}`);
    if (result) onPrepared(result.meetingId);
  };

  return (
    <Modal
      title="Préparer la réunion de comité"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-prepare-from-report" disabled={busy || !meetingsLoaded || meetingsFailed || !report.data || !config.data || !objectType || (chosen === NEW_MEETING && !titleValue.trim())}>
            Préparer la réunion
          </Button>
        </>
      }
    >
      <ErrorBanner error={error ?? report.error} />
      {!objectType ? (
        <p className="small">La méthode du projet n’a pas de type de réunion.</p>
      ) : (
        <form id="meetings-prepare-from-report" onSubmit={submit} data-prepare-from-report>
          <p className="small">
            {pointDate ? `Depuis le point d’avancement du ${pointDate} : ` : ''}les décisions attendues du point sont ajoutées à l’ordre du jour, et les pièces du
            point sont jointes au dossier de séance, à leur version du point. Vous complétez ensuite le dossier à l’étape « Préparation ».
            {madeRef ? ` La réunion ${madeRef} a déjà été créée par l’essai précédent : elle est reprise telle quelle.` : ''}
          </p>
          <FormField label="Réunion" htmlFor="meetings-prepare-target" hint={
              meetingsFailed
                ? 'Les réunions du projet n’ont pas pu être lues : rien n’est proposé. Fermez cette fenêtre et rouvrez la rubrique « Réunions ».'
                : !meetingsLoaded
                  ? 'Lecture des réunions du projet…'
                  : proposed
                    ? undefined
                    : committee
                      ? 'Aucune réunion de comité ouverte à venir : une nouvelle réunion est proposée.'
                      : 'Aucune réunion ouverte à venir : une nouvelle réunion est proposée.'
            }>
            <select id="meetings-prepare-target" value={chosen} onChange={(e) => setChoice(e.target.value)}>
              {upcoming.map((m) => (
                <option key={m.item.id} value={m.item.id}>
                  {m.item.ref} {m.item.title} — {m.date ? formatDateFr(m.date) : 'sans date'} · {m.meetingTypeLabel}
                </option>
              ))}
              <option value={NEW_MEETING}>Nouvelle réunion</option>
            </select>
          </FormField>
          {chosen === NEW_MEETING && (
            <>
              <FormField label={objectType.titleLabel ?? 'Titre'} htmlFor="meetings-prepare-title" required>
                <input id="meetings-prepare-title" value={titleValue} disabled={!!madeRef} onChange={(e) => setTitle(e.target.value)} maxLength={500} required />
              </FormField>
              {dateKey && (
                <FormField label="Date de la réunion" htmlFor="meetings-prepare-date">
                  <input id="meetings-prepare-date" type="date" value={date} disabled={!!madeRef} onChange={(e) => setDate(e.target.value)} />
                </FormField>
              )}
              <FormField label="Type de réunion" htmlFor="meetings-prepare-type" hint="Détermine les sections du compte rendu.">
                <select id="meetings-prepare-type" value={typeKey} disabled={!!madeRef} onChange={(e) => setMeetingType(e.target.value)}>
                  {types.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </>
          )}
        </form>
      )}
    </Modal>
  );
}

/**
 * Planifie la réunion de départ `starter` dans le projet (L1-B2), au nom de la personne : les réunions du projet sont
 * **relues d'abord** ; une réunion de même identité (`findStarterMeeting`) est rendue telle quelle (`existed`), jamais
 * recréée — c'est ce qui rend sûr un nouvel essai après une réponse perdue. Sinon, un seul appel `meetings.schedule`,
 * construit par la règle de l'assistant (`starterRequest`) : étape prévue, type de réunion, date et valeurs demandées.
 * Une relecture impossible n'envoie rien (l'erreur est rendue).
 */
export async function scheduleStarterMeeting(args: {
  def: MethodDefinition;
  starter: StarterItemDef;
  projectId: string;
  asked: Record<string, unknown>;
  /** Mandat D-288, r3-avant : modalité et lien d'accès, posés dans la même planification (une transaction, un jugement du lien). */
  access?: { modality?: MeetingModality; accessLink?: string };
}): Promise<{ id: string; ref: string; existed: boolean }> {
  const found = findStarterMeeting(args.starter, await call('meetings.list', { projectId: args.projectId }));
  if (found) return { id: found.item.id, ref: found.item.ref, existed: true };
  const req = starterRequest(args.def, args.starter, args.projectId, args.asked);
  if (req.method !== 'meetings.schedule') throw new Error('Cet élément de départ n’est pas une réunion.');
  const made = await call('meetings.schedule', { ...(req.params as object), ...(args.access ?? {}) } as never);
  return { id: made.meeting.id, ref: made.meeting.ref, existed: false };
}

/** Libellé de l'étape prévue d'un élément de départ (absente : étape courante du projet ; `null` : hors étape). */
function plannedPhaseLabel(def: MethodDefinition, item: StarterItemDef): string {
  if (item.phase === null) return 'hors étape';
  if (item.phase === undefined) return 'étape courante du projet';
  return `étape « ${def.phases.find((p) => p.key === item.phase)?.label ?? item.phase} »`;
}

/* ------------------------------------------------------------------ Invitation d'un partenaire (mandat D-288, ti-invitation, TI-0) */

export const INVITATION_TEXTS = {
  button: 'Importer une invitation (.ics)…',
  hint: 'Invitation reçue d’un partenaire (Teams, Zoom, Meet ou autre) : titre, date, heures, lieu et lien qu’elle donne sont repris ci-dessus, à vérifier avant de planifier. Rien n’est écrit chez le partenaire.',
} as const;

/** Résumé d'une invitation lue, dit dans le dialogue. */
export function invitationSummary(inv: MeetingInvitation): string {
  const when = [formatDateFr(inv.date), inv.time ? `à ${inv.time}${inv.fromUtc ? ' (heure du poste)' : inv.timeZone ? ` (fuseau ${inv.timeZone})` : ''}` : 'journée entière'].join(' ');
  const where = inv.platform ? `plateforme : ${MEETING_PLATFORM_LABELS[inv.platform]}` : 'aucun lien d’accès';
  return `Invitation lue : « ${inv.title || 'sans titre'} », le ${when} ; ${where}. Vérifiez puis cliquez sur « Planifier ».`;
}

/** Les heures reprises dans les deux champs, ou ce qui manque ; `null` pour une journée entière. */
export function invitationHoursSentence(inv: MeetingInvitation): string | null {
  return inv.hours?.end ? `Horaire repris, à l’heure de ce poste : le ${formatDateFr(inv.hours.date)}, de ${inv.hours.start} à ${inv.hours.end}.` : inv.hoursNote;
}

/**
 * Lecture d'un fichier `.ics` choisi par la personne (fenêtre du système) : taille contrôlée avant lecture, puis règle pure
 * `readInvitation`. Refus : dit, rien n'est changé dans le dialogue.
 */
export async function readInvitationFile(file: Pick<File, 'size' | 'text'>): Promise<ReturnType<typeof readInvitation>> {
  if (file.size > INVITATION_MAX_BYTES) return { ok: false, refusal: INVITATION_REFUSALS.tooLarge };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, refusal: INVITATION_REFUSALS.notCalendar };
  }
  return readInvitation(text, file.size);
}

/** `lostPlace` : lieu de l'invitation que cette réunion ne reprend pas, et pourquoi. */
function InvitationImport({ onRead, invitation, refusal, lostPlace }: { onRead: (file: File) => void; invitation: MeetingInvitation | null; refusal: string | null; lostPlace: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="meetings-invitation" data-invitation>
      <Button size="sm" onClick={() => input.current?.click()} data-invitation-import>
        {INVITATION_TEXTS.button}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".ics,text/calendar"
        hidden
        aria-label="Fichier d’invitation (.ics)"
        data-invitation-file
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onRead(file);
        }}
      />
      <p className="small muted">{INVITATION_TEXTS.hint}</p>
      {refusal && (
        <p className="small before-session-problem" role="alert" data-invitation-refusal>
          {refusal}
        </p>
      )}
      {invitation && (
        <div role="status" data-invitation-summary>
          <p className="small">{invitationSummary(invitation)}</p>
          {invitationHoursSentence(invitation) && (
            <p className="small" data-invitation-hours>
              {invitationHoursSentence(invitation)}
            </p>
          )}
          {lostPlace && (
            <p className="small" data-invitation-place>
              {lostPlace}
            </p>
          )}
          {invitation.problems.map((p) => (
            <p key={p} className="small muted">
              {p}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Réunion prévue déjà créée ailleurs ; `access` : une modalité ou un lien étaient donnés, que cette réunion n'a pas reçus. */
export const starterExistsWords = (title: string, ref: string, access: boolean, people = false): string =>
  `« ${title} » existe déjà (${ref}) : rien n’a été recréé.${access ? ` Modalité et lien non posés : changez-les dans son bloc « ${BEFORE_SESSION_TEXTS.title} ».` : ''}${people ? ' Participants non ajoutés : ajoutez-les dans la réunion.' : ''}`;

function ScheduleDialog({ ctx, meetings, onClose, onScheduled }: { ctx: ProjectContext; meetings: readonly MeetingSummary[]; onClose: () => void; onScheduled: (id: string) => void }) {
  const def = ctx.method.definition;
  const objectTypes = typesWithTrait(def, 'meeting');
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id], exceptProjectContent);
  const [typeKey, setTypeKey] = useState(objectTypes[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [meetingType, setMeetingType] = useState('');
  /** Réunion de départ choisie (L1-B2) : titre, type et étape viennent de la méthode, non modifiables ici. */
  const [starterKey, setStarterKey] = useState('');
  const [asked, setAsked] = useState<Record<string, FieldValue>>({});
  /** Mandat D-288, r3-avant (RD-1a) : modalité et lien d'accès, facultatifs (lien jugé par la règle unique avant l'envoi). */
  const [modality, setModality] = useState<MeetingModality | ''>('');
  const [accessLink, setAccessLink] = useState('');
  const linkProblem = accessLinkProblem(accessLink);
  const access = { ...(modality ? { modality } : {}), ...(accessLink.trim() ? { accessLink: accessLink.trim() } : {}) };
  /** Mandat D-288, heures (L2bis-A4) : heures de début et de fin, facultatives ; une fin avant le début est refusée, dite. */
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const hoursRefusal = hoursProblem(startTime, endTime);
  const hours = hoursToSend(startTime, endTime);
  /** UX-07 (D-642) : participants choisis dès la planification, inscrits à toute la série. */
  const [invited, setInvited] = useState<string[]>([]);
  const people = usePeople();
  const toast = useToast();
  // La réunion existe déjà : un refus ici est dit, sans laisser croire qu'il faut la planifier de nouveau.
  const invite = (meetingIds: readonly string[]) =>
    inviteToNew(meetingIds, invited).catch((e: unknown) => {
      toast.error(`Réunion planifiée, sans ses participants : ${atomicWhy(e)}. Ajoutez-les dans la réunion.`);
    });
  /** D-566 : répétition, facultative ; toute la série est créée d'un coup. */
  const [repetition, setRepetition] = useState<RepeatChoice>(NO_REPEAT);
  const workdays = useWorkdays(ctx.project.id);
  const repeat = repeatToSend(repetition, date, null, workdays.calendar);
  /** D-1070 : salle réservée avec la réunion, à toutes les dates de la série. */
  const roomGesture = meetingRoomGesture();
  const offersRoom = roomGesture !== null && roomGesture.offered(def);
  const [room, setRoom] = useState<PickedRoom | null>(null);
  /** Mandat D-288, ti-invitation (TI-0) : invitation lue (titre, date, heure, lien, plateforme), ou refus dit. */
  const [invitation, setInvitation] = useState<MeetingInvitation | null>(null);
  const [place, setPlace] = useState('');
  const [invitationRefusal, setInvitationRefusal] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<string>>(new Set());
  /** Envoi en cours, lu sans attendre le rendu suivant : un second clic dans le même instant ne relance rien. */
  const sending = useRef(false);
  const { run, error, busy } = useRunner();
  const starter = starterKey ? starterItems(def).find((i) => i.key === starterKey && isStarterMeeting(def, i)) : undefined;
  // Proposées : réunions de départ encore absentes du projet ; la réunion choisie reste affichée si elle vient d'apparaître.
  const planned = plannedStarterMeetings(def, meetings);
  const options = starter && !planned.some((i) => i.key === starter.key) ? [...planned, starter] : planned;
  const objectType = objectTypes.find((t) => t.key === (starter?.typeKey ?? typeKey));
  const dateKey = objectType?.roles?.date;
  const toAsk = starter ? starterFieldsToAsk(def, starter).filter((f) => f.key !== dateKey) : [];
  const types = config.data?.config.meetingTypes ?? [];

  const chooseStarter = (key: string) => {
    const item = planned.find((i) => i.key === key);
    setStarterKey(item ? key : '');
    setAsked({});
    setMissing(new Set());
    if (!item) {
      // Retour à une réunion libre : rien de la réunion prévue n'est gardé (titre, type d'élément, type de réunion).
      if (starter) {
        setTitle('');
        setTypeKey(objectTypes[0]?.key ?? '');
        setMeetingType('');
      }
      return;
    }
    setTypeKey(item.typeKey);
    setTitle(item.title);
    setMeetingType(item.meetingType ?? '');
    // Une réunion prévue n'a pas de champs d'heure : une heure restée dans un champ caché bloquerait « Planifier » sans le dire.
    setStartTime('');
    setEndTime('');
  };

  const importInvitation = async (file: File) => {
    const r = await readInvitationFile(file);
    if (!r.ok) {
      // Rien n'est repris ni changé dans les champs ; le résumé de l'invitation lue avant, et l'heure qu'il garderait dans la
      // description, sont oubliés.
      setInvitationRefusal(r.refusal);
      setInvitation(null);
      return;
    }
    // Un type sans date n'a pas de champs d'heure à l'écran : l'heure reste alors dans la description.
    const dated = !!(starter ? objectTypes[0] : objectType)?.roles?.date;
    const inv = dated ? r.invitation : { ...r.invitation, hours: null, hoursNote: null };
    setInvitationRefusal(null);
    setInvitation(inv);
    // Une invitation crée une réunion libre : la réunion prévue éventuellement choisie est quittée.
    chooseStarter('');
    setTitle(inv.title);
    setDate(inv.hours?.date ?? inv.date);
    setStartTime(inv.hours?.start ?? '');
    setEndTime(inv.hours?.end ?? '');
    // Sans lien permis, ni lien ni modalité d'une invitation précédente ne restent.
    setModality(inv.accessLink ? (inv.place ? 'hybrid' : 'remote') : '');
    setAccessLink(inv.accessLink ?? '');
    setPlace(inv.place ?? '');
  };
  // Heure de l'invitation gardée dans la description, si le type en a une, seulement quand les deux champs d'heure ne la portent pas.
  const descriptionKey = objectType?.roles?.description;
  const timeSentence = invitation && !hours ? invitationTimeSentence(invitation) : null;
  // Le lieu de l'invitation va dans le champ « Lieu » du type choisi (D-1502) ; sans ce champ, l'écran le dit.
  const placeKey = meetingPlaceField(objectType);
  const mayPlace = !starter && placeKey !== null && !objectType?.fields.find((f) => f.key === placeKey)?.formula;
  const fromInvitation = {
    ...(!starter && descriptionKey && timeSentence ? { [descriptionKey]: timeSentence } : {}),
    ...(invitation?.place && mayPlace && place.trim() ? { [placeKey]: place.trim() } : {}),
  };

  // La réunion existe déjà : une salle manquée se dit, et se reprend dans la réunion.
  const bookRoom = async (created: readonly { id: string; date: string | null }[], picked: PickedRoom) => {
    const { booked, problem } = await roomGesture!.book({ projectId: ctx.project.id, room: picked, meetings: created.flatMap((m) => (m.date ? [{ id: m.id, date: m.date }] : [])), hours: hours ?? null });
    if (problem) toast.error(`${created.length === 1 ? 'Réunion planifiée, sans sa salle' : booked.length ? 'Réunions planifiées, certaines sans salle' : 'Réunions planifiées, sans salle'} : ${problem} Réservez une salle dans la réunion, sous « ${BEFORE_SESSION_TEXTS.title} ».`);
    const placed = await setMeetingPlaces(objectType, booked, picked).catch(() => false);
    if (!placed) toast.error('La salle est réservée, mais le champ « Lieu » n’a pas pu être rempli : complétez-le dans la réunion.');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending.current || linkProblem || hoursRefusal || (!starter && repeat === undefined)) return;
    if (!starter) {
      sending.current = true;
      const r = await run(
        () =>
          call('meetings.schedule', {
            projectId: ctx.project.id,
            typeKey,
            title,
            ...(objectType?.roles?.date && date ? { date } : {}),
            ...(meetingType ? { meetingType } : {}),
            ...access,
            ...(hours ? { hours } : {}),
            ...(repeat ? { repeat: withNumbers(repeat, repetition, title) } : {}),
            ...(Object.keys(fromInvitation).length > 0 ? { fields: fromInvitation } : {}),
          }),
        (d) => (d.series ? `${plural(d.series.meetings.length, 'réunion planifiée', 'réunions planifiées')}, à partir de ${d.meeting.ref}` : `Réunion planifiée : ${d.meeting.ref}`),
      );
      if (r) await invite(r.series ? r.series.meetings.map((m) => m.id) : [r.meeting.id]);
      if (r && room && offersRoom && date) await bookRoom(r.series ? r.series.meetings : [{ id: r.meeting.id, date }], room);
      sending.current = false;
      if (r) onScheduled(r.meeting.id);
      return;
    }
    // Valeurs obligatoires demandées (personne…) : contrôlées avant tout envoi, comme dans l'assistant.
    const empty = new Set(toAsk.filter((f) => isEmpty((asked[f.key] ?? null) as never)).map((f) => f.key));
    setMissing(empty);
    if (empty.size > 0) return;
    sending.current = true;
    const r = await run(
      () => scheduleStarterMeeting({ def, starter, projectId: ctx.project.id, asked: { ...asked, ...(dateKey && date ? { [dateKey]: date } : {}) }, access }),
      (d) =>
        d.existed
          ? starterExistsWords(starter.title, d.ref, Object.keys(access).length > 0, invited.length > 0)
          : `Réunion planifiée : ${d.ref}`,
    );
    if (r && !r.existed) await invite([r.id]);
    sending.current = false;
    if (r) onScheduled(r.id);
  };

  return (
    <Modal
      title="Planifier une réunion"
      onClose={onClose}
      footer={
        <>
          {linkProblem && (
            <span className="small" role="status">
              Lien de la réunion à corriger avant de planifier.
            </span>
          )}
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-schedule" disabled={busy || !title.trim() || !!linkProblem || !!hoursRefusal || (!starter && repeat === undefined)}>
            Planifier
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {config.data && config.data.issues.length > 0 && (
        <div className="banner banner-warning" role="status">
          La configuration des réunions de la méthode est invalide : la configuration par défaut est utilisée.
        </div>
      )}
      <form id="meetings-schedule" onSubmit={submit}>
        {options.length > 0 && (
          <FormField
            label="Réunion prévue par la méthode"
            htmlFor="meetings-starter"
            hint={starter ? undefined : 'Une réunion prévue est créée dans son étape, une seule fois. Sinon, la réunion est rattachée à l’étape courante du projet.'}
          >
            <select id="meetings-starter" value={starterKey} onChange={(e) => chooseStarter(e.target.value)}>
              <option value="">Aucune : nouvelle réunion</option>
              {options.map((i) => (
                <option key={i.key} value={i.key}>
                  {i.title} — {plannedPhaseLabel(def, i)}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {starter && (
          <p className="small" data-testid="meetings-starter-phase">
            Réunion prévue par la méthode : elle sera créée {starter.phase === null ? 'hors étape' : `dans l’${plannedPhaseLabel(def, starter)}`}, avec le titre et le type de réunion prévus.
          </p>
        )}
        {objectTypes.length > 1 && (
          <FormField label="Type d’élément" htmlFor="meetings-object-type">
            <select id="meetings-object-type" value={typeKey} disabled={!!starter} onChange={(e) => setTypeKey(e.target.value)}>
              {objectTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label={objectType?.titleLabel ?? 'Titre'} htmlFor="meetings-title" required>
          <input id="meetings-title" value={title} readOnly={!!starter} onChange={(e) => setTitle(e.target.value)} maxLength={500} required />
        </FormField>
        {objectType?.roles?.date && (
          <FormField label="Date de la réunion" htmlFor="meetings-date" required={!!objectType.fields.find((f) => f.key === objectType.roles?.date)?.required}>
            <input id="meetings-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        )}
        {!starter && objectType?.roles?.date && <HoursFields idPrefix="meetings-schedule" start={startTime} end={endTime} onStart={setStartTime} onEnd={setEndTime} problem={hoursRefusal} />}
        {invitation?.place && mayPlace && (
          <FormField label="Lieu" htmlFor="meetings-schedule-place">
            <input id="meetings-schedule-place" value={place} maxLength={TEXT_MAX} onChange={(e) => setPlace(e.target.value)} />
          </FormField>
        )}
        {!starter && offersRoom && objectType?.roles?.date && (
          <roomGesture.Choice id="meetings-schedule-room" dates={repeat ? seriesDates(date, repeat, null, workdays.calendar) : [date]} hours={hours ?? null} value={room} onChange={setRoom} disabled={busy} />
        )}
        <FormField label="Participants" htmlFor="meetings-schedule-people" hint="Facultatif. Un invité extérieur s’ajoute ensuite, dans la réunion.">
          <PeopleInput id="meetings-schedule-people" label="Participants" labelledBy={undefined} describedBy={undefined} invalid={undefined} disabled={busy} required={false} value={invited} onChange={setInvited} choices={people} />
        </FormField>
        {!starter && objectType?.roles?.date && <RepeatFields idPrefix="meetings-schedule" title={title} date={date} choice={repetition} onChange={setRepetition} workdays={workdays} />}
        <FormField label="Type de réunion" htmlFor="meetings-meeting-type" hint="Détermine les sections du compte rendu.">
          <select id="meetings-meeting-type" value={types[0]?.key === meetingType ? '' : meetingType} disabled={!!starter} onChange={(e) => setMeetingType(e.target.value)}>
            {types.map((t, i) => (
              <option key={t.key} value={i === 0 ? '' : t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        <AccessFields idPrefix="meetings-schedule" modality={modality} link={accessLink} onModality={setModality} onLink={setAccessLink} problem={linkProblem} />
        {!linkProblem && accessLink.trim() && <PlatformLine link={accessLink} />}
        {toAsk.map((f) => (
          <FormField key={f.key} label={f.label} htmlFor={`meetings-ask-${f.key}`} required error={missing.has(f.key) ? 'Obligatoire.' : undefined}>
            <FieldInput def={f} id={`meetings-ask-${f.key}`} value={asked[f.key]} aria-invalid={missing.has(f.key) ? true : undefined} onChange={(v) => setAsked({ ...asked, [f.key]: v })} />
          </FormField>
        ))}
      </form>
      {/* UX-07 (D-642) : l'objet d'abord ; reprendre une invitation reçue est l'exception. */}
      <InvitationImport onRead={(f) => void importInvitation(f)} invitation={invitation} refusal={invitationRefusal} lostPlace={mayPlace || !invitation?.place ? null : `Lieu non repris : « ${invitation.place} ». ${starter ? 'Une réunion prévue par la méthode garde le sien : écrivez-le dans sa fiche.' : 'Cette réunion n’a pas de champ « Lieu ».'}`} />
    </Modal>
  );
}

/** « Aujourd’hui », « Demain », « Dans 5 jours » ; `null` pour une date passée (D-517). */
export function meetingDelay(date: string, today: string): string | null {
  const days = dayNumber(date) - dayNumber(today);
  if (days < 0) return null;
  return days === 0 ? 'Aujourd’hui' : days === 1 ? 'Demain' : `Dans ${plural(days, 'jour', 'jours')}`;
}

/** Case du jour devant une réunion : un repère pour l'œil, la date entière est lue dans la ligne. L'année paraît si ce n'est pas la nôtre. */
function DayTile({ date, today }: { date: string | null; today: string }) {
  const [day, month] = date ? shortDay(date).split(' ') : [];
  return (
    <span className={date === today ? 'meetings-day is-today' : 'meetings-day'} aria-hidden="true">
      <strong>{day ?? '?'}</strong>
      <span>{month ?? 'date'}</span>
      {date && date.slice(0, 4) !== today.slice(0, 4) && <span>{date.slice(0, 4)}</span>}
    </span>
  );
}

/** Zone de droite tant qu'aucune réunion n'est ouverte : la prochaine réunion datée, et le geste pour l'ouvrir (D-517). */
function NextMeeting({ m, today, onOpen }: { m: MeetingSummary; today: string; onOpen: () => void }) {
  const date = m.date!;
  return (
    <div className="meetings-next" data-testid="next-meeting">
      <h3>Prochaine réunion</h3>
      <p className="meetings-next-when">{meetingDelay(date, today)}</p>
      <p className="meetings-next-title">{m.item.title}</p>
      <p className="muted">
        {dayInWords(date)}
        {m.hours && `, ${hoursText(m.hours, date)}`}
      </p>
      <Button variant="secondary" onClick={onOpen}>
        Ouvrir cette réunion
      </Button>
    </div>
  );
}

export function MeetingRow({ m, ctx, selected, onSelect, today, toClose }: { m: MeetingSummary; ctx: ProjectContext; selected: boolean; onSelect: () => void; today: string; toClose?: { writable: boolean } }) {
  const delay = m.date ? meetingDelay(m.date, today) : null;
  return (
    <li>
      <button type="button" className={`meetings-row ${selected ? 'selected' : ''}`} aria-current={selected ? 'true' : undefined} onClick={onSelect} data-item-ref={m.item.ref}>
        <DayTile date={m.date} today={today} />
        <span className="meetings-row-title">
          <span className="ref">{m.item.ref}</span> {m.item.title}
        </span>
        <span className="meetings-row-meta small">
          {m.date ? <span className="sr-only">{formatDateFr(m.date)}</span> : 'Sans date'}
          {delay && <strong className="meetings-row-delay">{delay}</strong>}
          {m.hours && (
            <span data-meeting-hours>
              {/* Réunion passée : rien ne se voit avant l'heure, la virgule ne sert qu'à la lecture à voix haute (la date y est dite). */}
              <span className={m.date && !delay ? 'sr-only' : undefined}>, </span>
              {hoursText(m.hours, m.date)}
            </span>
          )}
          <span className={m.date && !m.hours && !delay ? 'sr-only' : undefined}> · </span>
          {m.meetingTypeLabel}
          {m.pendingProposals > 0 && ` · ${plural(m.pendingProposals, 'proposition en attente', 'propositions en attente')}`}
          {m.seriesId && ' · se répète'}
          {m.minutesVersion !== null && ` · compte rendu v${m.minutesVersion}`}
        </span>
        <StateBadge workflow={findWorkflow(ctx.method.definition, m.item.typeKey)} state={m.item.state} />
      </button>
      {toClose && <PastMeetingClose m={m} ctx={ctx} writable={toClose.writable} />}
    </li>
  );
}

/** Rubrique « Réunions » du projet ; D-363 : la vue liste des réunions de la méthode (« Registre des réunions ») y est un onglet. */
export function MeetingsTab({ ctx }: { ctx: ProjectContext }) {
  return (
    <RegisterTabs ctx={ctx} holder="meetings" mainLabel="Suivi des réunions" label="Réunions du projet">
      <MeetingsScreen ctx={ctx} />
    </RegisterTabs>
  );
}

/** Une seule colonne (fenêtre étroite) : amène le détail à l'écran et y met la main. Côte à côte, rien ne bouge. */
export function showBelow(list: Pick<HTMLElement, 'getBoundingClientRect'> | null, detail: Pick<HTMLElement, 'getBoundingClientRect' | 'focus' | 'scrollIntoView'> | null): void {
  if (!list || !detail || detail.getBoundingClientRect().top < list.getBoundingClientRect().bottom) return;
  detail.focus({ preventScroll: true });
  detail.scrollIntoView({ block: 'start' });
}

function MeetingsScreen({ ctx }: { ctx: ProjectContext }) {
  const list = useQuery(() => call('meetings.list', { projectId: ctx.project.id }), [ctx.project.id], concernsProject(ctx.project.id));
  // Réunion demandée par la rubrique « Réunions » (lot U5), une seule fois.
  const requested = useAskedOnce(() => peekRequestedMeeting(ctx.project.id), () => takeRequestedMeeting(ctx.project.id));
  const [selected, setSelected] = useState<string | null>(requested);
  const askedPlanning = useAskedOnce(() => peekPlanning(ctx.project.id), () => takePlanning(ctx.project.id));
  const [scheduling, setScheduling] = useState(askedPlanning === true);
  /** Zone de droite tant qu'aucune réunion n'est ouverte : les suites de toutes les réunions (D-566), sur demande. */
  const [followUps, setFollowUps] = useState(false);
  // Tranche seance-points : point remis par « Préparer la réunion de comité… » (l'onglet est remonté à chaque ouverture).
  const [preparing, setPreparing] = useState<string | null>(ctx.opening?.reportId ?? null);
  // Remonte la réunion ouverte après une préparation : son dossier de séance relit le point remis.
  const [prepared, setPrepared] = useState(0);
  // Demandée alors que cet onglet est déjà affiché (recherche générale) : la réunion se rouvre, au passage demandé s'il y en a un.
  useEffect(
    () =>
      whileMeetingsShown(() => {
        const asked = takeRequestedMeeting(ctx.project.id);
        if (asked === null) return;
        afterLeaveGuards(() => {
          setSelected(asked);
          setPrepared((n) => n + 1);
        });
      }),
    [ctx.project.id],
  );
  const today = toIsoDate(new Date());
  const meetings = list.data ?? [];
  const upcoming = meetings.filter((m) => !m.date || m.date >= today);
  const past = meetings.filter((m) => m.date && m.date < today).reverse();
  const next = openUpcoming(meetings, today).find((m) => m.date !== null) ?? null;
  const current = meetings.find((m) => m.item.id === selected) ? selected : null;
  const writable = projectWritable(ctx.project, 'reunions');
  const listZone = useRef<HTMLElement>(null);
  const detailZone = useRef<HTMLElement>(null);
  /** La zone de droite vient de changer par un geste : fenêtre étroite, elle est sous toute la liste et l'écran y mène. */
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown) showBelow(listZone.current, detailZone.current);
  }, [shown]);
  /** Ouvre une autre réunion, ou aucune : une saisie en cours dans celle qui est ouverte ne part pas sans question. */
  const show = (id: string | null, after?: () => void): void => {
    // Déjà ouverte : rien à montrer de plus.
    if (id !== null && id === current) return after?.();
    afterLeaveGuards(() => {
      setSelected(id);
      setShown((n) => n + 1);
      after?.();
    });
  };

  return (
    <div className="meetings">
      <div className="meetings-layout">
        <nav ref={listZone} className="meetings-list" aria-label="Réunions du projet">
          {writable && (
            <PageActions>
              <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setScheduling(true)}>
                Planifier une réunion
              </Button>
            </PageActions>
          )}
          {meetings.length > 0 && (
            <Button
              className="meetings-followups-btn"
              aria-pressed={followUps && !current}
              onClick={() => show(null, () => setFollowUps(!followUps || !!current))}
            >
              Suites des réunions
            </Button>
          )}
          <ErrorBanner error={list.error} />
          {list.loading && !list.data && <Spinner />}
          <h3>À venir</h3>
          {!list.data ? null : upcoming.length === 0 ? (
            <p className="muted small">Aucune réunion à venir.</p>
          ) : (
            <ul className="meetings-rows">
              {upcoming.map((m) => (
                <MeetingRow key={m.item.id} m={m} ctx={ctx} today={today} selected={m.item.id === current} onSelect={() => show(m.item.id)} />
              ))}
            </ul>
          )}
          <h3>Passées</h3>
          {!list.data ? null : past.length === 0 ? (
            <p className="muted small">Aucune réunion passée.</p>
          ) : (
            <ul className="meetings-rows">
              {past.map((m) => (
                <MeetingRow
                  key={m.item.id}
                  m={m}
                  ctx={ctx}
                  today={today}
                  selected={m.item.id === current}
                  onSelect={() => show(m.item.id)}
                  {...(writable && meetingToClose(m, today) ? { toClose: { writable } } : {})}
                />
              ))}
            </ul>
          )}
        </nav>
        <section ref={detailZone} tabIndex={-1} className="meetings-detail" aria-label="Réunion sélectionnée">
          {current ? (
            <MeetingView key={`${current}:${prepared}`} meetingId={current} ctx={ctx} onOpenMeeting={show} />
          ) : followUps ? (
            <FollowUps ctx={ctx} today={today} onOpenMeeting={show} />
          ) : next ? (
            <NextMeeting m={next} today={today} onOpen={() => show(next.item.id)} />
          ) : (
            <EmptyState title={meetings.length || !list.data ? 'Sélectionnez une réunion' : 'Aucune réunion pour l’instant'}>
              Planifiez une réunion pour préparer son ordre du jour à partir des actions et décisions du projet, prendre des notes et
              rédiger le compte rendu.
            </EmptyState>
          )}
        </section>
      </div>
      {preparing && (
        <PrepareFromReportDialog
          ctx={ctx}
          reportId={preparing}
          meetings={meetings}
          meetingsLoaded={list.data !== undefined}
          meetingsFailed={list.data === undefined && list.error !== null}
          onClose={() => setPreparing(null)}
          onPrepared={(id) => {
            setPreparing(null);
            setSelected(id);
            setPrepared((n) => n + 1);
            list.reload();
          }}
        />
      )}
      {scheduling && (
        <ScheduleDialog
          ctx={ctx}
          meetings={meetings}
          onClose={() => setScheduling(false)}
          onScheduled={(id) => {
            setScheduling(false);
            show(id);
          }}
        />
      )}
    </div>
  );
}
