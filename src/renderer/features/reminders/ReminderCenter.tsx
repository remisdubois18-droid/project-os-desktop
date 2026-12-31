/**
 * Centre de notifications (A4, UC-15) : bouton « Rappels » avec le nombre, panneau « Rappels du jour » (retards, jalons,
 * réunions, échéances proches, décisions) et réglages des rappels de ce poste. Il ne fait que lire : seuls les
 * réglages du poste s'écrivent (`shell.setReminderSettings`). Pas d'acquittement ni de report :
 * la liste du jour est recalculée à chaque lecture, au changement de données et à minuit.
 */
import { usePeopleChanged } from '../../components/people-context';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { codedRef } from '../../../core/domain/qualified-ref';
import { REMINDER_COUNT_MAX, REMINDER_HOUR_DEFAULT, type BoardLeadDays, type ReminderFrequency, type ReminderSettings } from '../../../core/contracts/api/shell';
import { computeBoardCardReminders, computeCaseReminders, type BoardCardReminders, type CaseReminders } from '../../../core/reminders/board-cards';
import type { Reminders } from '../../../core/reminders/compute';
import { call, onAppEvent, toApiError, type ApiError } from '../../api/client';
import { MenuIcon } from '../../components/icons';
import { useMovedRunsheets, useStepNotices } from './runsheet-notices';
import { startTaskHours, TaskHourNotices } from './task-hours';
import { stepHour, stepMeta, stepRoute, useRunsheetSteps } from '../../components/runsheet-steps';
import type { UpcomingStep } from '../../../core/runsheets/upcoming';
import { MeetingTime } from '../../components/MeetingTime';
import { BlockedTag } from '../../components/overdue';
import { Button, ErrorBanner } from '../../components/ui';
import { useNavigation, type Route } from '../../shell/navigation';
import { onRemindersAsked, takeRemindersAsked } from '../../shell/menu/reminders-request';
import { BoardCardsSection } from './BoardCardsSection';
import { BOARD_NOTIFICATION_LABEL, BOARD_NOTIFICATION_NOTE, BOARD_NOTIFICATION_ONLY_NOTE, LEAD_CHOICES, LEAD_LABEL, LEAD_LABELS, BOARD_SECTION_LABEL, boardBadgeName } from './board-cards-model';
import { cancelReminders, loadRemindersShared, localToday, type RemindersLoad } from './data';
import {
  NO_SKIPPED,
  REMINDERS_EMPTY,
  REMINDERS_EMPTY_MINE,
  OTHERS_TITLE,
  SETTINGS_NOTE,
  BACKGROUND_LABEL,
  BACKGROUND_NOTE,
  TASK_HOURS_LABEL,
  WORKDAYS_NOTE,
  SETTINGS_UNAVAILABLE,
  STATION_NOTE,
  buttonTotal,
  centerGroups,
  lineMeta,
  lineRoute,
  skippedMessages,
  totalBreakdown,
  totalKnown,
  visaMeta,
  type Skipped,
  type VisaToGive,
} from './reminders-model';
import './reminders.css';
import { cancelActivity, loadActivity, type ActivityLoad } from './activity-data';
import { activityBadgeCount, activityNoticesRelevant, arrivedForYou, withActivityName } from './activity-model';
import { ActivitySection } from './activity-section';
import { PersonalSection, useDueReminders } from './PersonalSection';
import { AutoStops, useAutoStops } from './AutoStops';
import { ConnectionChanges, useConnectionChanges } from './ConnectionChanges';
import { BookingClashes, useBookingClashes } from './BookingClashes';
import { MissedDeposits, useMissedDeposits } from './MissedDeposits';
import { SupplierChanges, useSupplierChanges } from './SupplierChanges';
import { WorkdaysNews } from './WorkdaysNews';
import { useWorkdaysNews } from '../../api/workcal';
import type { ReactNode } from 'react';
import { dayInWords } from '../../components/dates';
import { useLateUnit } from '../../components/late-days';

const VISIBLE_WORD = 'Rappels';
/** Suite du nom lu après le mot visible « Rappels » (D-336) ; un nom qui ne commencerait pas par lui est lu en entier, après. */
export function readNameRest(name: string): string {
  return name.startsWith(VISIBLE_WORD) ? name.slice(VISIBLE_WORD.length) : ` : ${name}`;
}

export interface SettingsView {
  /** Faux hors application de bureau (`shell.getReminderSettings` non pris en charge). */
  available: boolean;
  enabled: boolean;
  frequency: ReminderFrequency;
  /** Heure du rappel « Chaque jour » (EP-14). */
  hour: number;
  /** Arrière-plan : zone de notification et démarrage avec Windows (EP-14). */
  background: boolean;
  /** Prévenir à l'heure des tâches du plan (D-1566). */
  taskHours: boolean;
}

const UNAVAILABLE: SettingsView = { available: false, enabled: true, frequency: 'daily', hour: REMINDER_HOUR_DEFAULT, background: false, taskHours: false };
const viewOf = (s: ReminderSettings): SettingsView => ({ available: true, enabled: s.enabled, frequency: s.frequency, hour: s.hour, background: s.background, taskHours: s.taskHours });
/** Heures proposées pour le rappel quotidien. */
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** Groupes non vides, une ligne par rappel. `level` : titre des groupes, sous celui de la partie qui les contient. */
function ReminderGroups({ reminders, onOpen, level: Title = 'h3', others = false }: { reminders: Reminders; onOpen: (route: Route) => void; level?: 'h3' | 'h4'; others?: boolean }) {
  const lateUnit = useLateUnit();
  return (
    <>
      {centerGroups(reminders).map((g) => (
        <section key={g.key} className="reminders-group" aria-label={g.label} data-group={others ? undefined : g.key} data-other-group={others ? g.key : undefined}>
          <Title>
            {g.label} ({g.lines.length})
          </Title>
          <ul className="reminders-list">
            {g.lines.map((l) => (
              <li key={`${l.group}:${l.itemId ?? l.phaseKey}`}>
                <button type="button" className="reminders-line" data-reminder-ref={l.ref ?? undefined} onClick={() => onOpen(lineRoute(l))}>
                  <MeetingTime hours={l.hours} date={l.date} />
                  {l.ref && <span className="ref">{codedRef(l, l.ref)}</span>}
                  {l.title}
                  {l.blocked && <BlockedTag label="Bloqué" />}
                  <span className="reminders-meta">{lineMeta(l, lateUnit)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Panneau (présentation seule, rendu statique testé). */
export function ReminderPanel({
  reminders,
  today,
  settings,
  skipped,
  onOpen,
  onSettings,
  settingsError,
  onClose,
  settingsAsked = 0,
  onSettingsShown,
  board,
  cases,
  boardLead,
  onBoardLead,
  boardEnabled,
  onBoardEnabled,
  extra,
  personal,
  personalDue = 0,
  personalUnread = false,
  visas = [],
  steps = [],
  bookings,
  bookingClashes = 0,
  connections,
  connectionChanges = 0,
  suppliers,
  supplierChanges = 0,
  deposits,
  missedDeposits = 0,
  days,
  daysChanges = 0,
  others,
  everyone = false,
}: {
  reminders: Reminders;
  /** Rappels qui ne concernent pas la personne (UX-04, D-643) : à part, hors du nombre du bouton. */
  others?: Reminders;
  everyone?: boolean;
  today: string;
  settings: SettingsView;
  skipped: Skipped;
  onOpen: (route: Route) => void;
  onSettings: (patch: Partial<ReminderSettings>) => void;
  settingsError: ApiError | null;
  onClose?: () => void;
  /** Nombre de demandes « Régler » venues d'ailleurs (D-812) : à chacune, le panneau descend à ses réglages. */
  settingsAsked?: number;
  /** Réglages montrés : la demande est faite, rouvrir le panneau n'y redescend pas. */
  onSettingsShown?: () => void;
  /** Cartes du tableau (TL1B, D-69) : facultatives, le panneau se rend sans elles comme avant. */
  board?: BoardCardReminders;
  /** Cases en retard (T7, étape 11 bis) : lignes du groupe « Cartes du tableau », hors de ses nombres. */
  cases?: CaseReminders;
  boardLead?: BoardLeadDays;
  onBoardLead?: (lead: BoardLeadDays) => void;
  /** Notification des cartes du tableau (TL1B, étape 3) : la case n'existe que si le panneau sait l'écrire. */
  boardEnabled?: boolean;
  onBoardEnabled?: (enabled: boolean) => void;
  /** Emplacement facultatif (BAO-21, « Pour vous ») : rendu à une place fixe, après « Cartes du tableau », avant les réglages. */
  extra?: ReactNode;
  /** Rappels posés par la personne (D-602), avant tout le reste. */
  personal?: ReactNode;
  /** Ceux dont l'heure est venue : ils comptent dans le nombre du bouton. */
  personalDue?: number;
  /** Leur lecture a échoué : rien ne permet de dire « Rien à signaler ». */
  personalUnread?: boolean;
  /** Visas attendus de la personne (D-535) : comptés dans le nombre du bouton. */
  visas?: readonly VisaToGive[];
  /** Ses étapes de déroulé d'aujourd'hui et de demain (D-819) : comptées aussi. */
  steps?: readonly UpcomingStep[];
  /** Réservations en conflit de la personne (D-822), et leur nombre, compté dans celui du bouton. */
  bookings?: ReactNode;
  bookingClashes?: number;
  /** Agendas et outils surveillés qui ont changé (D-1023), et leur nombre, compté aussi. */
  connections?: ReactNode;
  connectionChanges?: number;
  /** Fiches de fournisseurs changées par d'autres (D-1207), et leur nombre, compté aussi. */
  suppliers?: ReactNode;
  supplierChanges?: number;
  /** Rapports qui n'ont pas pu être déposés tout seuls (D-1545), et leur nombre, compté aussi. */
  deposits?: ReactNode;
  missedDeposits?: number;
  /** Jours de travail de la personne changés par d'autres (D-1482), et leur nombre, compté aussi. */
  days?: ReactNode;
  daysChanges?: number;
}) {
  const boardTotal = (board?.total ?? 0) + (cases?.total ?? 0);
  const leadId = useId();
  const root = useRef<HTMLDivElement>(null);
  const boardTitle = useRef<HTMLHeadingElement>(null);
  const settingsBox = useRef<HTMLFieldSetElement>(null);
  const goToSettings = () => {
    settingsBox.current?.scrollIntoView({ block: 'start' });
    settingsBox.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (settingsAsked === 0) return;
    goToSettings();
    onSettingsShown?.();
  }, [settingsAsked, onSettingsShown]);
  const focusedCard = useRef<HTMLElement | null>(null);
  // Une carte ou un avis focalisé qui disparaît (cochée ailleurs, « J'ai vu », réglage changé) : le focus va au titre de la section, ou au panneau si
  // la section entière disparaît, jamais à `body`.
  useLayoutEffect(() => {
    const el = focusedCard.current;
    if (el && !el.isConnected) {
      focusedCard.current = null;
      ((el.closest('[data-notice]') ? null : boardTitle.current) ?? root.current)?.focus();
    }
  });
  const missing = skippedMessages(skipped);
  const breakdown = totalBreakdown(reminders, personalDue, visas.length, everyone, steps.length, bookingClashes, connectionChanges, supplierChanges, missedDeposits, daysChanges);
  const name = useId();
  const off = !settings.available;
  return (
    <div
      className="reminders-panel"
      data-testid="reminders-panel"
      ref={root}
      tabIndex={-1}
      onFocus={(e) => {
        const t = e.target as HTMLElement;
        focusedCard.current = t.closest('[data-board-ref], [data-notice]') ? t : null;
      }}
      onBlur={(e) => {
        if ((e.target as HTMLElement).isConnected) focusedCard.current = null;
      }}
    >
      <div className="reminders-head">
        <div>
          <h2>Rappels du jour</h2>
          <p className="muted small reminders-date">{dayInWords(today)}</p>
        </div>
        <div className="reminders-head-actions">
          <Button size="sm" variant="ghost" onClick={goToSettings}>
            Réglages
          </Button>
          {onClose && (
            <Button size="sm" onClick={onClose}>
              Fermer
            </Button>
          )}
        </div>
      </div>
      {personal}
      {missing.map((m) => (
        <div key={m} className="banner banner-info" role="status">
          {m}
        </div>
      ))}
      {!breakdown && !personalUnread && missing.length === 0 && boardTotal === 0 && <p role="status">{others && others.total > 0 ? REMINDERS_EMPTY_MINE : REMINDERS_EMPTY}</p>}
      {steps.length > 0 && (
        <section className="reminders-group" aria-label="Vos étapes de déroulé" data-testid="reminders-steps">
          <h3>Vos étapes de déroulé ({steps.length})</h3>
          <ul className="reminders-list">
            {steps.map((s) => (
              <li key={s.stepId}>
                <button type="button" className="reminders-line" onClick={() => onOpen(stepRoute(s))}>
                  <strong>{stepHour(s, today)}</strong> {s.title}
                  <span className="reminders-meta">{stepMeta(s, false)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {visas.length > 0 && (
        <section className="reminders-group" aria-label="Visas attendus de vous" data-testid="reminders-visas">
          <h3>Visas attendus de vous ({visas.length})</h3>
          <ul className="reminders-list">
            {visas.map((v) => (
              <li key={v.itemId}>
                <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'project', projectId: v.projectId, itemId: v.itemId })}>
                  <span className="ref">{codedRef(v, v.ref)}</span>
                  {v.title}
                  <span className="reminders-meta">{visaMeta(v, today)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {bookings}
      {days}
      {suppliers}
      {deposits}
      {connections}
      <ReminderGroups reminders={reminders} onOpen={onOpen} />
      {breakdown && (
        <p className="muted small" data-testid="reminders-breakdown">
          {breakdown}
        </p>
      )}
      {others && others.total > 0 && (
        <details className="reminders-others" data-testid="reminders-others">
          <summary>
            {OTHERS_TITLE} ({others.total})
          </summary>
          <ReminderGroups reminders={others} onOpen={onOpen} level="h4" others />
        </details>
      )}
      {board && boardTotal > 0 && <BoardCardsSection ref={boardTitle} board={board} cases={cases} onOpen={onOpen} />}
      {extra}
      <fieldset className="reminders-settings" data-testid="reminders-settings" ref={settingsBox} tabIndex={-1}>
        <legend>Réglages des rappels</legend>
        <label className="reminders-choice">
          <input type="checkbox" checked={settings.enabled} disabled={off} onChange={(e) => onSettings({ enabled: e.target.checked })} />
          Notification de bureau
        </label>
        <label className="reminders-choice">
          <input type="radio" name={name} checked={settings.frequency === 'daily'} disabled={off} onChange={() => onSettings({ frequency: 'daily' })} />
          Une fois par jour
        </label>
        <label className="reminders-choice">
          à
          <select aria-label="Heure du rappel quotidien" value={settings.hour} disabled={off || settings.frequency !== 'daily'} onChange={(e) => onSettings({ hour: Number(e.target.value) })}>
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
          </select>
        </label>
        <label className="reminders-choice">
          <input type="radio" name={name} checked={settings.frequency === 'launch'} disabled={off} onChange={() => onSettings({ frequency: 'launch' })} />
          À l’ouverture de l’Espace de travail
        </label>
        <label className="reminders-choice">
          <input type="checkbox" checked={settings.background} disabled={off} onChange={(e) => onSettings({ background: e.target.checked })} />
          {BACKGROUND_LABEL}
        </label>
        <label className="reminders-choice">
          <input type="checkbox" checked={settings.taskHours} disabled={off} onChange={(e) => onSettings({ taskHours: e.target.checked })} />
          {TASK_HOURS_LABEL}
        </label>
        {off && <p className="muted small reminders-note">{SETTINGS_UNAVAILABLE}</p>}
        <p className="muted small reminders-note">{settings.background && !off ? BACKGROUND_NOTE : SETTINGS_NOTE}</p>
        {/* Jours non lus : la phrase des lectures manquantes dit « jours du calendrier » ; jamais les deux phrases à la fois (D-163). */}
        {!skipped.workdaysUnread && <p className="muted small reminders-note" data-testid="reminders-workdays-note">{WORKDAYS_NOTE}</p>}
        <p className="muted small reminders-note">{STATION_NOTE}</p>
        <ErrorBanner error={settingsError} />
      </fieldset>
      {onBoardLead && boardLead !== undefined && (
        <fieldset className="reminders-settings" data-testid="reminders-board-settings">
          <legend>{BOARD_SECTION_LABEL}</legend>
          {onBoardEnabled && boardEnabled !== undefined && (
            <label className="reminders-choice">
              <input type="checkbox" checked={boardEnabled} disabled={off} onChange={(e) => onBoardEnabled(e.target.checked)} />
              {BOARD_NOTIFICATION_LABEL}
            </label>
          )}
          <div className="reminders-lead">
            <label htmlFor={leadId}>{LEAD_LABEL}</label>
            <select id={leadId} value={boardLead} disabled={off} onChange={(e) => onBoardLead(Number(e.target.value) as BoardLeadDays)}>
              {LEAD_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {LEAD_LABELS[n]}
                </option>
              ))}
            </select>
          </div>
          {onBoardEnabled && boardEnabled !== undefined && (
            <>
              <p className="muted small reminders-note">{BOARD_NOTIFICATION_NOTE}</p>
              <p className="muted small reminders-note">{BOARD_NOTIFICATION_ONLY_NOTE}</p>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}

const EMPTY_LOAD: RemindersLoad = {
  today: '',
  reminders: { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 }, total: 0 },
  others: { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 }, total: 0 },
  everyone: true,
  skipped: NO_SKIPPED,
  boardProjects: [],
  caseProjects: [],
  visas: [],
};
const DEFAULT_LEAD: BoardLeadDays = 3;

export function ReminderCenter() {
  const { navigate } = useNavigation();
  const [data, setData] = useState<RemindersLoad | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<SettingsView>(UNAVAILABLE);
  const [settingsError, setSettingsError] = useState<ApiError | null>(null);
  const [lead, setLead] = useState<BoardLeadDays>(DEFAULT_LEAD);
  const [boardEnabled, setBoardEnabled] = useState(true);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  // « Régler les rappels » choisi dans la recherche ou dans Paramètres (D-812).
  const [settingsAsked, setSettingsAsked] = useState(0);
  useEffect(() => {
    const show = () => {
      const asked = takeRemindersAsked();
      if (asked === null) return;
      setOpen(true);
      if (asked === 'settings') setSettingsAsked((n) => n + 1);
    };
    show();
    return onRemindersAsked(show);
  }, []);
  const dayRef = useRef('');
  // « Pour vous » (BAO-21) : chargement séparé des rappels (il ne les retarde pas), annulé à la sortie de l'espace.
  const [activity, setActivity] = useState<ActivityLoad | null>(null);
  const [activityError, setActivityError] = useState<ApiError | null>(null);
  const [activityBusy, setActivityBusy] = useState(false);
  const activityRead = useRef<() => void>(() => undefined);
  useEffect(() => {
    let live = true;
    let last: ActivityLoad | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = () => {
      loadActivity().then(
        (a) => {
          if (!live) return;
          setActivity(a);
          // Un collègue a mentionné ou confié (D-540) : le poste le dit si la personne regarde ailleurs ; le nombre du bouton suffit sinon.
          const arrived = arrivedForYou(last, a);
          last = a;
          if (arrived > 0 && !document.hasFocus()) call('shell.notifyForYou', { count: Math.min(REMINDER_COUNT_MAX, arrived) }).catch(() => undefined);
          setActivityError(null);
        },
        (e) => {
          if (!live || (e instanceof Error && e.name === 'SupersededLoadError')) return;
          setActivityError(toApiError(e));
        },
      );
    };
    activityRead.current = read;
    read();
    const off = onAppEvent('data.changed', (notices) => {
      if (!activityNoticesRelevant(notices)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(read, 400);
    });
    return () => {
      live = false;
      off();
      if (timer) clearTimeout(timer);
      cancelActivity();
    };
  }, []);
  const markSeen = () => {
    const seq = activity?.lastSeq;
    if (seq === null || seq === undefined || activityBusy) return;
    setActivityBusy(true);
    setActivityError(null);
    call('activity.markSeen', { seq }).then(
      (m) => {
        setActivity((a) => (a ? { ...a, mark: m.seq, markAvailable: true } : a));
        setActivityBusy(false);
      },
      (e) => {
        setActivityError(toApiError(e));
        setActivityBusy(false);
        activityRead.current();
      },
    );
  };

  // Fiche « moi » changée ou fusionnée (D-643) : ce qui concerne la personne change, sans aucun événement des projets.
  const reread = useRef<() => void>(() => undefined);
  usePeopleChanged(useRef(() => reread.current()).current);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = (fresh: boolean) => {
      loadRemindersShared(fresh).then(
        (d) => {
          if (!live) return;
          dayRef.current = d.today;
          setData(d);
          setError(null);
        },
        (e) => {
          // Chargement dépassé par un plus récent (ou espace quitté) : le suivant s'affiche, rien n'est dit.
          if (!live || (e instanceof Error && e.name === 'SupersededLoadError')) return;
          setError(toApiError(e));
        },
      );
    };
    read(false);
    reread.current = () => read(true);
    const off = onAppEvent('data.changed', () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => read(true), 400);
    });
    // Minuit, application ouverte : la date change, la liste est recalculée.
    const midnight = setInterval(() => {
      if (dayRef.current && localToday() !== dayRef.current) read(true);
    }, 30_000);
    return () => {
      live = false;
      reread.current = () => undefined;
      off();
      clearInterval(midnight);
      if (timer) clearTimeout(timer);
      cancelReminders();
    };
  }, []);

  // Choix changés à la suite (flèches du clavier) : seule la réponse au dernier geste s'affiche. Une réponse plus ancienne, ou une
  // relecture partie avant ce geste, ferait revenir le choix en arrière.
  const settingsTurn = useRef(0);
  const leadTurn = useRef(0);
  const enabledTurn = useRef(0);
  const ifLast = (turn: { current: number }, mine: number, show: () => void) => {
    if (turn.current === mine) show();
  };

  const readSettings = () => {
    const mine = settingsTurn.current;
    return call('shell.getReminderSettings').then(
      (s) => ifLast(settingsTurn, mine, () => setSettings(viewOf(s))),
      () => ifLast(settingsTurn, mine, () => setSettings(UNAVAILABLE)),
    );
  };
  // « Me prévenir » : réglage du poste, relu avec les autres ; non pris en charge (hors application de bureau) : 3 jours.
  const readLead = () => {
    const [lead, enabled] = [leadTurn.current, enabledTurn.current];
    return call('shell.getBoardReminderSettings').then(
      (s) => {
        ifLast(leadTurn, lead, () => setLead(s.leadDays));
        ifLast(enabledTurn, enabled, () => setBoardEnabled(s.enabled));
      },
      () => ifLast(leadTurn, lead, () => setLead(DEFAULT_LEAD)),
    );
  };
  useEffect(() => {
    void readSettings();
    void readLead();
  }, [open]);

  // Le changement s'applique tout de suite à l'écran ; la valeur écrite par le poste le confirme, une erreur est dite et le réglage relu.
  const change = (patch: Partial<ReminderSettings>) => {
    setSettingsError(null);
    const mine = ++settingsTurn.current;
    if (patch.taskHours) startTaskHours();
    setSettings((prev) => ({ ...prev, ...patch }));
    call('shell.setReminderSettings', patch).then(
      (s) => ifLast(settingsTurn, mine, () => setSettings(viewOf(s))),
      (e) => {
        setSettingsError(toApiError(e));
        void readSettings();
      },
    );
  };

  // Le délai s'applique aux cartes déjà chargées : rien n'est relu.
  const changeLead = (leadDays: BoardLeadDays) => {
    setSettingsError(null);
    const mine = ++leadTurn.current;
    setLead(leadDays);
    call('shell.setBoardReminderSettings', { leadDays }).then(
      (s) => ifLast(leadTurn, mine, () => setLead(s.leadDays)),
      (e) => {
        setSettingsError(toApiError(e));
        void readLead();
      },
    );
  };
  // La notification des cartes : le changement s'applique à l'écran, la valeur écrite par le poste le confirme.
  const changeBoardEnabled = (enabled: boolean) => {
    setSettingsError(null);
    const mine = ++enabledTurn.current;
    setBoardEnabled(enabled);
    call('shell.setBoardReminderSettings', { enabled }).then(
      (s) => ifLast(enabledTurn, mine, () => setBoardEnabled(s.enabled)),
      (e) => {
        setSettingsError(toApiError(e));
        void readLead();
      },
    );
  };

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const view = data ?? EMPTY_LOAD;
  // Rappels posés par la personne (D-602) : ceux dont l'heure est venue comptent dans le nombre du bouton.
  const personal = useDueReminders((route) => (route ? navigate(route) : setOpen(true)));
  const personalSection = <PersonalSection reminders={personal} onOpen={(route) => { setOpen(false); navigate(route); }} />;
  const clashes = useBookingClashes((route) => navigate(route));
  const clashCount = clashes.data?.length ?? 0;
  const changes = useConnectionChanges();
  const autoStops = useAutoStops();
  const changeCount = (changes.data?.length ?? 0) + autoStops.stopped.length + autoStops.unsure.length;
  const supplierNews = useSupplierChanges();
  const supplierCount = supplierNews.data?.changes.length ?? 0;
  const missed = useMissedDeposits();
  const daysNews = useWorkdaysNews();
  const daysCount = daysNews.data?.news.length ?? 0;
  const steps = useRunsheetSteps(2);
  useStepNotices(steps, (route) => navigate(route));
  useMovedRunsheets((route) => navigate(route));
  /** Réunions d'un jour : elles gardent leurs heures, même rangées dans le plan. */
  const meetingsOf = (day: string) => new Set(view.reminders.groups.filter((g) => g.key === 'meetings').flatMap((g) => g.lines.flatMap((l) => (l.date === day && l.itemId) || [])));
  const total = totalKnown([{ data: data ?? undefined, failed: error !== null }, personal.read]) ? buttonTotal(view.reminders, personal.due.length, view.visas.length, steps.mine.length, clashCount, changeCount, supplierCount, missed.length, daysCount) : null;
  // Le panneau et sa phrase attendent le même moment que le nombre.
  const shown = total === null ? null : data;
  const board = useMemo(() => computeBoardCardReminders(view.boardProjects, view.today, lead), [view.boardProjects, view.today, lead]);
  const cases = useMemo(() => computeCaseReminders(view.caseProjects, view.today), [view.caseProjects, view.today]);
  const boardAll = board.total + cases.total;
  const forYou = activityBadgeCount(activity);
  const activitySection = activity ? (
    <ActivitySection load={activity} busy={activityBusy} error={activityError} onMarkSeen={markSeen} onOpen={(route) => { setOpen(false); navigate(route); }} />
  ) : null;
  return (
    <div
      className="reminders"
      data-testid="reminder-center"
      onKeyDown={(e) => {
        // Une fenêtre ouverte depuis le panneau se ferme elle-même : le panneau reste.
        if (e.key === 'Escape' && open && !(e.target as Element).closest('[role="dialog"]')) {
          e.stopPropagation();
          close();
        }
      }}
    >
      {settings.taskHours && (data || error) && <TaskHourNotices meetings={meetingsOf} onOpen={(route) => navigate(route)} />}
      <button
        type="button"
        ref={button}
        className="btn btn-secondary btn-sm reminders-button"
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="reminders-button"
        onClick={() => setOpen((v) => !v)}
      >
        {/* D-336 (WCAG 2.5.3, RGAA 11.9) : le nom lu commence par le mot affiché « Rappels » ; la suite du nom est un texte
            réservé aux lecteurs d'écran (et non un `aria-label` qui remplaçait le mot visible), les compteurs restent masqués. */}
        <MenuIcon entryKey="partie:rappels" />
        <span className="reminders-word">{VISIBLE_WORD}</span>
        <span className="sr-only">{readNameRest(withActivityName(boardBadgeName(total, boardAll), forYou))}</span>
        {total !== null && (
          <span className="reminders-count" aria-hidden="true">
            {total}
          </span>
        )}
        {boardAll > 0 && (
          <span className="reminders-cards-count" aria-hidden="true">
            Cartes {boardAll}
          </span>
        )}
        {forYou > 0 && (
          <span className="reminders-cards-count reminders-activity-count" aria-hidden="true" data-testid="activity-count">
            Pour vous {forYou}
          </span>
        )}
      </button>
      {open && (
        <div id={panelId} role="region" aria-label="Rappels du jour">
          {error && <ErrorBanner error={error} />}
          {steps.failed && <p className="muted small" role="status">Vos étapes de déroulé n’ont pas pu être lues.</p>}
          {shown ? (
            <ReminderPanel
              reminders={shown.reminders}
              others={shown.others}
              everyone={shown.everyone}
              today={shown.today}
              settings={settings}
              skipped={shown.skipped}
              visas={shown.visas}
              steps={steps.mine}
              bookings={<BookingClashes read={clashes} onOpen={(route) => { setOpen(false); navigate(route); }} />}
              bookingClashes={clashCount}
              connections={
                <>
                  <AutoStops list={autoStops} onOpen={(route) => { setOpen(false); navigate(route); }} />
                  <ConnectionChanges read={changes} onOpen={(route) => { setOpen(false); navigate(route); }} />
                </>
              }
              connectionChanges={changeCount}
              suppliers={<SupplierChanges read={supplierNews} onOpen={(route) => { setOpen(false); navigate(route); }} />}
              supplierChanges={supplierCount}
              deposits={<MissedDeposits list={missed} onOpen={(route) => { setOpen(false); navigate(route); }} />}
              missedDeposits={missed.length}
              days={<WorkdaysNews read={daysNews} onOpen={(route) => { setOpen(false); navigate(route); }} />}
              daysChanges={daysCount}
              board={board}
              cases={cases}
              boardLead={lead}
              onBoardLead={changeLead}
              boardEnabled={boardEnabled}
              onBoardEnabled={changeBoardEnabled}
              settingsError={settingsError}
              onSettings={change}
              onClose={close}
              settingsAsked={settingsAsked}
              onSettingsShown={() => setSettingsAsked(0)}
              onOpen={(route) => {
                setOpen(false);
                navigate(route);
              }}
              extra={activitySection}
              personal={personalSection}
              personalDue={personal.due.length}
              personalUnread={personal.read.failed}
            />
          ) : (
            !error && <div className="reminders-panel">Chargement…</div>
          )}
          {!shown && personalSection}
          {!shown && activitySection}
          {!activity && activityError && <ErrorBanner error={activityError} />}
        </div>
      )}
    </div>
  );
}
