/**
 * Rappel de bureau (P3a, RC-14/RC-15 ; A4) : le moteur de rendu ne fournit que cinq entiers bornés (ceux du centre de
 * notifications) ; la phrase est composée ici (nombres seulement, jamais un titre d'objet : écran verrouillé, partage
 * d'écran) et la notification émise par le processus principal : une fois par jour et par espace (défaut, à l'heure réglée :
 * l'écran attend cette heure) ou une fois par lancement, selon le réglage du poste. Aucun service du système : la fenêtre
 * cachée dans la zone de notification (mode arrière-plan, `background.ts`, EP-14) garde l'écran vivant application « fermée ».
 */
import { appendFileSync } from 'node:fs';
import { logTech } from '../backend/app/tech-log';
import type { DesktopReminderSkip, ReminderCounts, ReminderSettings } from '../core/contracts/api/shell';
import { plural } from '../core/domain/text';
import { remindersNow } from '../core/reminders/personal';
import { LATE_MAX, tasksNowText } from '../core/domain/day-notices';
import { stepsSoonText } from '../core/runsheets/upcoming';
import { LOCKED_REMINDER_TEXT, lockedReminderDue, lockedReminderSettled, type LockedReminderState } from './background';

export type { ReminderCounts, ReminderSettings };

/**
 * Identité de l'application donnée à Windows (`app.setAppUserModelId`), pour ses notifications et la barre des tâches. C'est celle que
 * l'installateur pose sur les raccourcis : la même valeur que `appId` d'`electron-builder.yml` (un essai compare les deux).
 */
export const WINDOWS_APP_ID = 'org.projectos.desktop';

/** Notification déjà créée : afficher, réagir au clic et au refus du système. */
export interface ReminderNotification {
  show(): void;
  onClick(handler: () => void): void;
  /** Windows dit son refus après `show()`, sans lever d'erreur. Absent : le système ne le dit pas. */
  onFailed?(handler: () => void): void;
}

/** Partie de l'API `Notification` d'Electron utilisée : remplaçable dans les tests. */
export interface NotificationPort {
  isSupported(): boolean;
  create(options: { title: string; body: string }): ReminderNotification;
}

/** Demande l'affichage. Faux si le système refuse tout de suite ; `refused` s'il refuse après la réponse. */
export function displayNotification(port: NotificationPort, options: { title: string; body: string }, clicked: () => void, refused: () => void): boolean {
  if (!port.isSupported()) return false;
  let answered = false;
  let failed = false;
  try {
    const n = port.create(options);
    n.onClick(clicked);
    n.onFailed?.(() => {
      failed = true;
      if (answered) refused();
    });
    n.show();
  } catch {
    return false;
  }
  answered = true;
  return !failed;
}

/** Phrase du rappel, dans l'ordre des groupes du centre ; `null` si rien n'est à signaler. Seuls les nombres y entrent. */
export function reminderText(c: ReminderCounts): string | null {
  const parts = [
    ...(c.overdue > 0 ? [plural(c.overdue, 'élément en retard', 'éléments en retard')] : []),
    ...(c.milestones > 0 ? [plural(c.milestones, 'jalon proche', 'jalons proches')] : []),
    ...(c.meetings > 0 ? [plural(c.meetings, 'réunion proche', 'réunions proches')] : []),
    ...(c.soon > 0 ? [plural(c.soon, 'échéance proche', 'échéances proches')] : []),
    ...(c.decisions > 0 ? [plural(c.decisions, 'décision attendue', 'décisions attendues')] : []),
    ...((c.modules ?? 0) > 0 ? [plural(c.modules ?? 0, 'échéance de module', 'échéances de modules')] : []),
    ...((c.bookings ?? 0) > 0 ? [plural(c.bookings ?? 0, 'réservation en conflit', 'réservations en conflit')] : []),
  ];
  return parts.length > 0 ? parts.join(', ') : null;
}

export interface DesktopRemindersDeps {
  port: NotificationPort;
  /** Réglages du poste (interrupteur, fréquence), relus à chaque demande. */
  read: () => ReminderSettings;
  write: (patch: Partial<ReminderSettings>) => ReminderSettings;
  /** Jour du poste (AAAA-MM-JJ, date locale) : injectable dans les essais. */
  today: () => string;
  /** Espace ouvert (`null` : aucun). */
  workspaceId: () => string | null;
  /** Dernier jour notifié pour cet espace, et son inscription. */
  lastDay: (workspaceId: string) => string | null;
  /** `null` : le jour noté est repris, la notification a été refusée. */
  setLastDay: (workspaceId: string, day: string | null) => void;
  /** Clic sur la notification : fenêtre au premier plan. */
  focusWindow: () => void;
  title: string;
}

export const PERSONAL_INVITE = 'Un rappel que vous avez demandé est arrivé. Ouvrez l’Espace de travail pour le voir.';
export const STEP_INVITE = 'Une étape de déroulé approche. Ouvrez l’Espace de travail pour la voir.';
export const TASK_INVITE = 'Une tâche de votre journée est prévue maintenant. Ouvrez l’Espace de travail pour la voir.';
/** Une invitation ou un rappel du jour refusé par le système est refait, une fois par minute, sans insister au-delà. */
export const INVITE_TRIES = 3;

/**
 * Rappel du jour refusé par le système, gardé pour le tour suivant de la minuterie : l'écran, lui, ne redemande que le lendemain. `key` : l'espace et le
 * jour de la demande ; un refus d'un autre jour ou d'un autre espace n'est pas refait.
 */
export class RefusedReminder<C> {
  private waiting: { key: string; counts: C } | null = null;
  private tries = { key: '', count: 0 };

  refused(key: string, counts: C): void {
    if (this.tries.key !== key) this.tries = { key, count: 0 };
    if (++this.tries.count < INVITE_TRIES) this.waiting = { key, counts };
  }

  /** Nombres à montrer de nouveau, rendus une seule fois. */
  take(key: string): C | null {
    const w = this.waiting;
    this.waiting = null;
    return w?.key === key ? w.counts : null;
  }
}

interface LockedNow {
  workspaceOpen: boolean;
  opening: boolean;
  now: Date;
}

export class DesktopReminders {
  private readonly refusedToday = new RefusedReminder<ReminderCounts>();
  /** Heures attendues Espace de travail verrouillé : rappel posé par la personne, étape de déroulé, tâche du plan. */
  private readonly personal = { at: null as string | null, tries: 0, body: PERSONAL_INVITE };
  private readonly step = { at: null as string | null, tries: 0, body: STEP_INVITE };
  private readonly task = { at: null as string | null, tries: 0, body: TASK_INVITE };
  /** Jour de la dernière invitation de 9 h (D-316), ou jour où elle n'a plus lieu d'être ; en mémoire du processus. */
  private lockedDay: string | null = null;
  private lockedTries = { day: '', count: 0 };
  /** Garde « au lancement » : en mémoire du processus, donc ni rechargement de l'interface ni réouverture d'espace n'en émettent un second. */
  private done = false;

  constructor(private readonly deps: DesktopRemindersDeps) {}

  getSettings(): ReminderSettings {
    return this.deps.read();
  }

  setSettings(patch: Partial<ReminderSettings>): ReminderSettings {
    // Éteint, il ne reste aucune heure attendue.
    if (patch.taskHours === false) this.expectTask(null);
    return this.deps.write(patch);
  }

  notify(counts: ReminderCounts): { shown: boolean; reason?: DesktopReminderSkip } {
    const settings = this.deps.read();
    if (!settings.enabled) return { shown: false, reason: 'disabled' };
    const workspace = this.deps.workspaceId();
    const day = this.deps.today();
    // « Au lancement » : une fois par processus. « Une fois par jour » : une fois par jour et par espace. Dans les deux cas
    // le jour est inscrit à l'émission : passer d'un mode à l'autre ne double pas une notification du même jour.
    if (settings.frequency === 'daily') {
      if (workspace === null) return { shown: false, reason: 'nothing' };
      if (this.deps.lastDay(workspace) === day) return { shown: false, reason: 'already' };
    } else if (this.done) {
      return { shown: false, reason: 'already' };
    }
    const body = reminderText(counts);
    if (body === null) return { shown: false, reason: 'nothing' };
    const before = workspace === null ? null : this.deps.lastDay(workspace);
    // Refus du système, tout de suite ou un peu après : rien ne reste inscrit, `retryRefused` refait l'essai.
    const key = this.dayKey();
    const shown = this.display(body, () => {
      this.done = false;
      if (workspace !== null) this.deps.setLastDay(workspace, before);
      this.refusedToday.refused(key, counts);
    });
    if (!shown) {
      this.refusedToday.refused(key, counts);
      return { shown: false, reason: 'unsupported' };
    }
    this.done = true;
    if (workspace !== null) this.deps.setLastDay(workspace, day);
    return { shown: true };
  }

  /** Minuterie du programme principal : refait le rappel du jour refusé par le système, `INVITE_TRIES` essais au plus par jour. */
  retryRefused(): boolean {
    const counts = this.refusedToday.take(this.dayKey());
    return counts !== null && this.notify(counts).shown;
  }

  private dayKey(): string {
    return `${this.deps.workspaceId()} ${this.deps.today()}`;
  }

  /** Rappels posés par la personne et arrivés à l'heure (D-602) : un nombre, jamais leur texte. Sans garde du jour : l'heure est choisie. */
  notifyPersonal(count: number): { shown: boolean; reason?: DesktopReminderSkip } {
    return this.show(remindersNow(count));
  }

  /** Mentions, éléments confiés et réponses arrivés d'un collègue (D-540) : un nombre, jamais qui ni quoi. */
  notifyForYou(count: number): { shown: boolean; reason?: DesktopReminderSkip } {
    return this.show(plural(count, 'nouveauté pour vous', 'nouveautés pour vous'));
  }

  /** Étapes de déroulé de la personne sur le point de commencer (D-832) : un nombre, jamais leur titre. */
  notifySteps(count: number): { shown: boolean; reason?: DesktopReminderSkip } {
    return this.show(stepsSoonText(count));
  }

  /** Tâches du plan dont l'heure est venue (D-1566) : un nombre, jamais leur titre. */
  notifyTasks(count: number): { shown: boolean; reason?: DesktopReminderSkip } {
    return this.show(tasksNowText(count));
  }

  /** Heure du prochain rappel posé, donnée par l'écran tant que l'Espace de travail est ouvert (D-602). En mémoire seulement. */
  expectPersonal(at: string | null): { at: string | null } {
    Object.assign(this.personal, { at, tries: 0 });
    return { at };
  }

  /** Heure où la prochaine étape de déroulé s'annoncera (D-832), comme `expectPersonal`. */
  expectStep(at: string | null): { at: string | null } {
    Object.assign(this.step, { at, tries: 0 });
    return { at };
  }

  /** Heure de la prochaine tâche du plan (D-1566), comme `expectPersonal`. */
  expectTask(at: string | null): { at: string | null } {
    Object.assign(this.task, { at, tries: 0 });
    return { at };
  }

  /**
   * L'heure est venue et l'Espace de travail est fermé (verrouillé) : une seule invitation, sans nombre ni titre. L'ouverture montrera le
   * rappel. Refusée par le système, elle est refaite au tour suivant (`INVITE_TRIES`) : c'est le seul signal.
   */
  invitePersonal(s: LockedNow): boolean {
    return this.inviteAt(this.personal, s);
  }

  /** De même pour une étape de déroulé qui approche (D-832). */
  inviteStep(s: LockedNow): boolean {
    return this.inviteAt(this.step, s);
  }

  /** De même pour une tâche du plan (D-1566). « Maintenant » serait faux après une longue veille : passée depuis une heure, elle est oubliée. */
  inviteTask(s: LockedNow): boolean {
    const { at } = this.task;
    if (at !== null && (!this.deps.read().taskHours || s.now.getTime() - Date.parse(at) >= LATE_MAX)) this.task.at = null;
    return this.inviteAt(this.task, s);
  }

  private inviteAt(slot: { at: string | null; tries: number; body: string }, s: LockedNow): boolean {
    const { at } = slot;
    if (at === null || s.workspaceOpen || s.opening || Date.parse(at) > s.now.getTime()) return false;
    slot.at = null;
    return this.invite(slot.body, ++slot.tries, () => (slot.at ??= at));
  }

  /** La personne a eu son Espace de travail ouvert à l'heure du rappel ou après : pas d'invitation de 9 h ce jour-là. */
  settleLocked(day: string): void {
    this.lockedDay = day;
  }

  /** Invitation de 9 h, Espace de travail resté verrouillé (D-316) : une fois par jour, sans nombre ni titre. Refusée, elle est refaite aussi. */
  inviteLocked(s: Omit<LockedReminderState, 'lastDay'>): boolean {
    if (lockedReminderSettled(s)) this.settleLocked(s.today);
    if (!lockedReminderDue({ ...s, lastDay: this.lockedDay })) return false;
    this.lockedDay = s.today;
    if (this.lockedTries.day !== s.today) this.lockedTries = { day: s.today, count: 0 };
    return this.invite(LOCKED_REMINDER_TEXT, ++this.lockedTries.count, () => (this.lockedDay = null));
  }

  /** Espace de travail verrouillé : `again` redemande l'invitation refusée par le système, tout de suite ou après coup, tant qu'il reste un essai. */
  private invite(body: string, tries: number, again: () => void): boolean {
    const refused = (): void => {
      if (tries < INVITE_TRIES) again();
    };
    const { shown, reason } = this.show(body, refused);
    if (reason === 'unsupported') refused();
    return shown;
  }

  private show(body: string, refused: () => void = () => undefined): { shown: boolean; reason?: DesktopReminderSkip } {
    if (!this.deps.read().enabled) return { shown: false, reason: 'disabled' };
    return this.display(body, refused) ? { shown: true } : { shown: false, reason: 'unsupported' };
  }

  private display(body: string, refused: () => void): boolean {
    return displayNotification(this.deps.port, { title: this.deps.title, body }, this.deps.focusWindow, refused);
  }
}

/** Code du refus de Windows (HRESULT) lu dans le texte d'Electron, seule partie notée au journal technique ; rien s'il n'y en a pas. */
function refusalCode(error: string): { systemCode?: string } {
  const code = /0x[0-9a-f]{8}\b|-?\d{6,10}\b/i.exec(error)?.[0];
  return code === undefined ? {} : { systemCode: `HRESULT_${(Number(code) >>> 0).toString(16).toUpperCase().padStart(8, '0')}` };
}

/** Adapte la classe `Notification` d'Electron au port. Un refus d'affichage est toujours noté au journal technique, sans le texte montré. */
export function electronNotificationPort(Notification: {
  isSupported(): boolean;
  new (options: { title: string; body: string }): {
    show(): void;
    on(event: 'click', listener: () => void): unknown;
    on(event: 'failed', listener: (event: unknown, error: string) => void): unknown;
  };
}): NotificationPort {
  return {
    isSupported: () => Notification.isSupported(),
    create: (options) => {
      const n = new Notification(options);
      let refused = (): void => undefined;
      n.on('failed', (_event, error) => {
        logTech({ code: 'NOTIFICATION_REFUSED', ...refusalCode(String(error)) });
        refused();
      });
      return { show: () => n.show(), onClick: (h) => void n.on('click', h), onFailed: (h) => void (refused = h) };
    },
  };
}

/**
 * Double de développement (e2e, jamais honoré en empaqueté : même règle que les autres aiguillages SEC-A-1) : écrit une
 * ligne JSON par notification dans `file` au lieu de solliciter le système. `unsupported` simule un poste sans notification.
 */
export function recordingNotificationPort(file: string, opts: { unsupported?: boolean } = {}): NotificationPort {
  return {
    isSupported: () => !opts.unsupported,
    create: (options) => ({
      show: () => appendFileSync(file, `${JSON.stringify(options)}\n`),
      onClick: () => undefined,
    }),
  };
}
