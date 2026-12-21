/**
 * Onglet « Réunions » d'un projet : réunions à venir et passées, planification, réunion sélectionnée. Mandat D-288, L1-B2 :
 * « Planifier une réunion » propose aussi les réunions de départ de la méthode que le projet n'a pas encore (assistant fermé
 * sur un échec, ou réunion décochée), chacune dans son étape prévue, et ne la crée jamais deux fois.
 *
 * Mandat D-288, tranche seance-points (L2bis-A1) : ouvert par « Préparer la réunion de comité… » d'un point (paramètre
 * d'ouverture `{ reportId }`), l'onglet propose la prochaine réunion ouverte à venir (de comité d'abord, `proposedMeeting`), ou une nouvelle, puis préremplit son
 * dossier de séance par les règles de B-4 (`prefillFromReport`) et l'ouvre, son Dossier de séance positionné sur ce point. La personne
 * choisit la réunion et confirme : rien n'est créé sans son clic.
 *
 * Audit du 18/12/2026, chantier D4 (REG-09 et point ajouté sur la réunion tenue) : sans réunion demandée ni choisie, la partie droite
 * montre d'office la prochaine réunion ouverte à venir ; une réunion tenue passe dans « Passées » dès qu'elle est tenue, même le jour
 * même ; une réunion « À clore » ne répète plus la pastille de son état (« Planifiée »).
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { MeetingModality, MeetingSummary } from '../../../core/contracts/api/meetings';
import type { FieldValue } from '../../../core/contracts/entities';
import type { MethodDefinition, StarterItemDef } from '../../../core/contracts/method';
import { toIsoDate, formatDateFr } from '../../../core/domain/dates';
import { isEmpty } from '../../../core/domain/fields';
import { foldText } from '../../../core/domain/text';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { findStarterMeeting, isStarterMeeting, plannedStarterMeetings, starterFieldsToAsk, starterItems, starterRequest } from '../../../core/studio/starter-items';
import { call, toApiError } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { concernsProject, useRunner } from './common';
import { MeetingView } from './MeetingView';
import { takeRequestedMeeting } from '../../shell/menu/meeting-request';
import { plural } from '../../components/text';
import { projectWritable } from '../../../core/domain/project-writable';
import { AccessFields, accessLinkProblem, HoursFields, hoursProblem, hoursText, hoursToSend, PlatformLine, stationZone } from './BeforeSession';
import { INVITATION_MAX_BYTES, INVITATION_REFUSALS, invitationTimeSentence, MEETING_PLATFORM_LABELS, readInvitation, type MeetingInvitation } from '../../../core/meetings/invitation';
import { prefillFromReport, prefillSentence, requestSeanceReport } from './PreparationPanel';
import { RegisterTabs } from '../projects/RegisterTabs';
import { meetingToClose, PastMeetingClose } from './PastMeetingClose';
import { CreateButton } from '../../components/page-action';
import { projectPlannedEnd, rhythmLabel } from '../../../core/meetings/recurrence';
import { choiceOfInvitation, NO_REPEAT, RepeatFields, repeatOf, type RepeatChoice } from './Recurrence';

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

/** Réunions ouvertes à venir (aujourd'hui compris), les datées d'abord par date, puis celles sans date (ordre de la liste). */
export function openUpcoming(meetings: readonly MeetingSummary[], today: string): MeetingSummary[] {
  const open = meetings.filter((m) => stillOpen(m) && (m.date === null || m.date >= today));
  const dated = open.filter((m) => m.date !== null).sort((a, b) => a.date!.localeCompare(b.date!));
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
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id]);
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
  button: 'Importer une invitation de calendrier (.ics)…',
  hint: 'Invitation reçue d’un partenaire (Teams, Zoom, Meet ou autre) : titre, date, heure et lien sont repris ci-dessous, à vérifier avant de planifier. Rien n’est écrit chez le partenaire.',
} as const;

/** Résumé d'une invitation lue, dit dans le dialogue. */
export function invitationSummary(inv: MeetingInvitation): string {
  const when = [formatDateFr(inv.date), inv.time ? `à ${inv.time}${inv.fromUtc ? ' (heure du poste)' : inv.timeZone ? ` (fuseau ${inv.timeZone})` : ''}` : 'journée entière'].join(' ');
  const where = inv.platform ? `plateforme : ${MEETING_PLATFORM_LABELS[inv.platform]}` : 'aucun lien d’accès';
  // R2 (D-480) : une invitation qui se répète remplit « Se répète ».
  const end = inv.repeat?.end;
  const repeat = !inv.repeat || !end ? '' : ` ; se répète ${rhythmLabel(inv.repeat.rhythm, inv.date)}, ${end.kind === 'count' ? `${end.count} séances` : end.kind === 'until' ? `jusqu’au ${formatDateFr(end.until)}` : 'sans fin'}`;
  // R3 (D-481) : les heures d'une invitation qui se répète remplissent les champs d'heure de la série.
  const h = inv.repeat?.hours;
  const hoursTaken = h ? ` ; heures reprises dans « Heure de début » et « Heure de fin »${h.timeZone !== stationZone() ? ` (fuseau ${h.timeZone})` : ''}` : '';
  return `Invitation lue : « ${inv.title || 'sans titre'} », le ${when}${repeat}${hoursTaken} ; ${where}. Vérifiez puis cliquez sur « Planifier ».`;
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

function InvitationImport({ onRead, invitation, refusal }: { onRead: (file: File) => void; invitation: MeetingInvitation | null; refusal: string | null }) {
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

function ScheduleDialog({ ctx, meetings, onClose, onScheduled }: { ctx: ProjectContext; meetings: readonly MeetingSummary[]; onClose: () => void; onScheduled: (id: string) => void }) {
  const def = ctx.method.definition;
  const objectTypes = typesWithTrait(def, 'meeting');
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id]);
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
  /** R3 (D-481) : fuseau des heures reprises d'une invitation qui se répète (`null` : fuseau du poste). */
  const [hoursZone, setHoursZone] = useState<string | null>(null);
  const hoursRefusal = hoursProblem(startTime, endTime);
  const hours = hoursToSend(startTime, endTime, hoursZone ?? undefined);
  /** R1 (D-478) : réunion qui se répète (réunion libre datée seulement) ; refus dit sous le champ, rien n'est envoyé. */
  const [repeatChoice, setRepeatChoice] = useState<RepeatChoice>(NO_REPEAT);
  /** Mandat D-288, ti-invitation (TI-0) : invitation lue (titre, date, heure, lien, plateforme), ou refus dit. */
  const [invitation, setInvitation] = useState<MeetingInvitation | null>(null);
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
  const repeating = !starter && !!dateKey;
  const fromInvitation = invitation?.repeat ? { repeat: invitation.repeat, date: invitation.date } : null;
  const series = repeating ? repeatOf(repeatChoice, date, { invitation: fromInvitation }) : { problem: null };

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
  };

  const importInvitation = async (file: File) => {
    const r = await readInvitationFile(file);
    if (!r.ok) {
      // Rien n'est repris ; l'invitation lue avant (résumé, heure) est oubliée pour ne pas partir avec cette réunion.
      setInvitationRefusal(r.refusal);
      setInvitation(null);
      return;
    }
    const inv = r.invitation;
    setInvitationRefusal(null);
    setInvitation(inv);
    // Une invitation crée une réunion libre : la réunion prévue éventuellement choisie est quittée.
    chooseStarter('');
    setTitle(inv.title);
    setDate(inv.date);
    // R2 (D-480) : une invitation qui se répète remplit « Se répète » (rythme et fin) ; une invitation seule le remet à « Non ».
    setRepeatChoice(inv.repeat ? choiceOfInvitation(inv.repeat) : NO_REPEAT);
    // Sans lien permis, ni lien ni modalité d'une invitation précédente ne restent.
    setModality(inv.accessLink ? 'remote' : '');
    setAccessLink(inv.accessLink ?? '');
    // R3 (D-481) : une invitation qui se répète pose ses heures (début, fin, fuseau) dans les champs d'heure ; sinon ils sont vidés.
    const h = inv.repeat?.hours ?? null;
    setStartTime(h?.start ?? '');
    setEndTime(h?.end ?? '');
    setHoursZone(h && h.timeZone !== stationZone() ? h.timeZone : null);
  };
  // Heure d'une invitation d'une seule réunion reprise dans la description de la réunion, si le type en a une ; R3 (D-481) : celle
  // d'une invitation qui se répète va dans les champs d'heure (et pas dans la description).
  const descriptionKey = objectType?.roles?.description;
  const timeSentence = invitation && !invitation.repeat?.hours ? invitationTimeSentence(invitation) : null;
  const invitationFields = !starter && descriptionKey && timeSentence ? { fields: { [descriptionKey]: timeSentence } } : {};

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending.current || linkProblem || hoursRefusal || series.problem) return;
    if (!starter) {
      sending.current = true;
      const repeat = 'repeat' in series && series.repeat ? series.repeat : undefined;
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
            ...invitationFields,
            ...(repeat ? { repeat } : {}),
          }),
        (d) => (d.series ? `Réunion qui se répète planifiée : ${d.series.count} séances${d.series.endless ? ' pour commencer (jusqu’à la fermeture du projet)' : ''}, la première est ${d.meeting.ref}` : `Réunion planifiée : ${d.meeting.ref}`),
      );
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
          ? `« ${starter.title} » existe déjà (${d.ref}) : rien n’a été recréé${Object.keys(access).length ? ' ; modalité et lien non posés : changez-les dans « Avant la séance »' : ''}.`
          : `Réunion planifiée : ${d.ref}`,
    );
    sending.current = false;
    if (r) onScheduled(r.id);
  };

  return (
    <Modal
      title="Planifier une réunion"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-schedule" disabled={busy || !title.trim() || !!linkProblem || !!hoursRefusal || !!series.problem}>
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
      <InvitationImport onRead={(f) => void importInvitation(f)} invitation={invitation} refusal={invitationRefusal} />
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
        {!starter && hoursZone && (startTime || endTime) && (
          <p className="small muted" data-hours-zone>
            Heures de l’invitation, dans le fuseau {hoursZone} : elles restent celles de ce fuseau, même au changement d’heure.{' '}
            <Button size="sm" onClick={() => setHoursZone(null)}>
              Prendre l’heure de ce poste
            </Button>
          </p>
        )}
        {repeating && <RepeatFields value={repeatChoice} onChange={setRepeatChoice} first={date} plannedEnd={projectPlannedEnd(ctx.project)} invitation={fromInvitation} />}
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
    </Modal>
  );
}

/**
 * D4 (point ajouté de l'audit du 18/12) : « Passées » réunit les réunions datées d'avant aujourd'hui et les réunions tenues (même datées
 * d'aujourd'hui ou plus tard), les plus récentes d'abord ; « À venir » garde les autres, dans l'ordre de la liste.
 */
export function splitMeetings<M extends Pick<MeetingSummary, 'date' | 'category'>>(meetings: readonly M[], today: string): { upcoming: M[]; past: M[] } {
  const isPast = (m: M) => (!!m.date && m.date < today) || m.category === 'done';
  const past = meetings
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => isPast(m))
    .sort((a, b) => (b.m.date ?? '').localeCompare(a.m.date ?? '') || b.i - a.i)
    .map(({ m }) => m);
  return { upcoming: meetings.filter((m) => !isPast(m)), past };
}

function MeetingRow({ m, ctx, selected, onSelect, toClose }: { m: MeetingSummary; ctx: ProjectContext; selected: boolean; onSelect: () => void; toClose?: { writable: boolean } }) {
  return (
    <li>
      <button type="button" className={`meetings-row ${selected ? 'selected' : ''}`} aria-current={selected ? 'true' : undefined} onClick={onSelect} data-item-ref={m.item.ref}>
        <span className="meetings-row-title">
          <span className="ref">{m.item.ref}</span> {m.item.title}
        </span>
        <span className="meetings-row-meta small">
          {m.date ? formatDateFr(m.date) : 'Sans date'}
          {m.hours && <span data-meeting-hours>{`, ${hoursText(m.hours)}`}</span>} · {m.meetingTypeLabel}
          {m.series && <span data-meeting-series-mark title="Séance d’une réunion qui se répète">{m.series.endless ? ` · ↻ ${m.series.position ?? '–'}` : ` · ↻ ${m.series.position ?? '–'}/${m.series.count}`}</span>}
          {m.pendingProposals > 0 && ` · ${plural(m.pendingProposals, 'proposition en attente', 'propositions en attente')}`}
          {m.minutesVersion !== null && ` · compte rendu v${m.minutesVersion}`}
        </span>
        {/* D4 (REG-09) : « À clore » dit déjà l'état ; la pastille « Planifiée » n'est pas répétée. */}
        {!toClose && <StateBadge workflow={findWorkflow(ctx.method.definition, m.item.typeKey)} state={m.item.state} />}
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

function MeetingsScreen({ ctx }: { ctx: ProjectContext }) {
  const list = useQuery(() => call('meetings.list', { projectId: ctx.project.id }), [ctx.project.id], concernsProject(ctx.project.id));
  // Réunion demandée par la rubrique « Réunions » (lot U5), une seule fois.
  const [selected, setSelected] = useState<string | null>(() => ctx.opening?.meetingId ?? takeRequestedMeeting(ctx.project.id));
  const [scheduling, setScheduling] = useState(false);
  // Tranche seance-points : point remis par « Préparer la réunion de comité… » (l'onglet est remonté à chaque ouverture).
  const [preparing, setPreparing] = useState<string | null>(ctx.opening?.reportId ?? null);
  // Remonte la réunion ouverte après une préparation : son dossier de séance relit le point remis.
  const [prepared, setPrepared] = useState(0);
  const today = toIsoDate(new Date());
  const meetings = list.data ?? [];
  const { upcoming, past } = splitMeetings(meetings, today);
  // D4 (REG-09) : sans réunion choisie, la prochaine réunion ouverte à venir est montrée d'office (rien n'est écrit). Elle devient le
  // choix courant : la clore ne fait pas passer la page à la réunion suivante.
  const fallback = openUpcoming(meetings, today)[0]?.item.id ?? null;
  useEffect(() => {
    if (selected === null && fallback !== null) setSelected(fallback);
  }, [selected, fallback]);
  const current = (meetings.find((m) => m.item.id === selected) ? selected : null) ?? fallback;
  const writable = projectWritable(ctx.project);
  // R2 (D-480) : à l'ouverture de l'espace des réunions, les séries sans fin sont complétées jusqu'à trois mois devant (par tranches).
  const [extendError, setExtendError] = useState<unknown>(null);
  const reloadList = list.reload;
  useEffect(() => {
    if (!writable) return;
    let gone = false;
    call('meetings.extendSeries', { projectId: ctx.project.id, from: toIsoDate(new Date()) }).then(
      (r) => {
        if (!gone && r.added > 0) reloadList();
      },
      (e: unknown) => {
        if (!gone) setExtendError(e);
      },
    );
    return () => {
      gone = true;
    };
  }, [ctx.project.id, writable, reloadList]);

  return (
    <div className="meetings">
      <div className="meetings-layout">
        <nav className="meetings-list" aria-label="Réunions du projet">
          {/* D1 (VIS-01) : bouton bleu « + Réunion » dans l'en-tête de la page, plus en pleine largeur de la colonne. */}
          {writable && <CreateButton thing="Réunion" title="Planifier une réunion" onClick={() => setScheduling(true)} />}
          <ErrorBanner error={list.error} />
          <ErrorBanner error={extendError ? toApiError(extendError) : null} />
          {list.loading && !list.data && <Spinner />}
          <h3>À venir</h3>
          {upcoming.length === 0 ? (
            <p className="muted small">Aucune réunion à venir.</p>
          ) : (
            <ul className="meetings-rows">
              {upcoming.map((m) => (
                <MeetingRow key={m.item.id} m={m} ctx={ctx} selected={m.item.id === current} onSelect={() => setSelected(m.item.id)} />
              ))}
            </ul>
          )}
          <h3>Passées</h3>
          {past.length === 0 ? (
            <p className="muted small">Aucune réunion passée.</p>
          ) : (
            <ul className="meetings-rows">
              {past.map((m) => (
                <MeetingRow
                  key={m.item.id}
                  m={m}
                  ctx={ctx}
                  selected={m.item.id === current}
                  onSelect={() => setSelected(m.item.id)}
                  {...(writable && meetingToClose(m, today) ? { toClose: { writable } } : {})}
                />
              ))}
            </ul>
          )}
        </nav>
        <section className="meetings-detail" aria-label="Réunion sélectionnée">
          {current ? (
            <MeetingView key={`${current}:${prepared}`} meetingId={current} ctx={ctx} />
          ) : (
            <EmptyState title={meetings.length ? 'Sélectionnez une réunion' : 'Aucune réunion pour l’instant'}>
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
            setSelected(id);
          }}
        />
      )}
    </div>
  );
}
