/**
 * Rappel de bureau au lancement (P3a, RC-14/RC-15) : le moteur de rendu ne fournit que deux entiers bornés ; la phrase
 * est composée ici (nombres seulement, jamais un titre d'objet : écran verrouillé, partage d'écran) et la notification
 * émise par le processus principal, une fois par lancement. Aucune planification, aucun service.
 */
import { appendFileSync } from 'node:fs';
import type { DesktopReminderSkip } from '../core/contracts/api/shell';

/** Notification déjà créée : afficher, et réagir au clic. */
export interface ReminderNotification {
  show(): void;
  onClick(handler: () => void): void;
}

/** Partie de l'API `Notification` d'Electron utilisée : remplaçable dans les tests. */
export interface NotificationPort {
  isSupported(): boolean;
  create(options: { title: string; body: string }): ReminderNotification;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Phrase du rappel ; `null` si rien n'est à signaler. Seuls les deux nombres y entrent. */
export function reminderText(overdue: number, decisions: number): string | null {
  const parts = [
    ...(overdue > 0 ? [`${plural(overdue, 'élément en retard', 'éléments en retard')}`] : []),
    ...(decisions > 0 ? [`${plural(decisions, 'décision attendue', 'décisions attendues')}`] : []),
  ];
  return parts.length > 0 ? parts.join(', ') : null;
}

export interface DesktopRemindersDeps {
  port: NotificationPort;
  /** Réglage « Rappels de bureau » du poste, relu à chaque demande. */
  enabled: () => boolean;
  /** Clic sur la notification : fenêtre au premier plan. */
  focusWindow: () => void;
  title: string;
}

export class DesktopReminders {
  /** Garde par lancement : en mémoire du processus, donc ni rechargement de l'interface ni réouverture d'espace n'en émettent un second. */
  private done = false;

  constructor(private readonly deps: DesktopRemindersDeps) {}

  notify(overdue: number, decisions: number): { shown: boolean; reason?: DesktopReminderSkip } {
    if (this.done) return { shown: false, reason: 'already' };
    if (!this.deps.enabled()) return { shown: false, reason: 'disabled' };
    const body = reminderText(overdue, decisions);
    if (body === null) return { shown: false, reason: 'nothing' };
    if (!this.deps.port.isSupported()) return { shown: false, reason: 'unsupported' };
    const n = this.deps.port.create({ title: this.deps.title, body });
    n.onClick(this.deps.focusWindow);
    n.show();
    this.done = true;
    return { shown: true };
  }
}

/** Adapte la classe `Notification` d'Electron au port. */
export function electronNotificationPort(Notification: {
  isSupported(): boolean;
  new (options: { title: string; body: string }): { show(): void; on(event: 'click', listener: () => void): unknown };
}): NotificationPort {
  return {
    isSupported: () => Notification.isSupported(),
    create: (options) => {
      const n = new Notification(options);
      return { show: () => n.show(), onClick: (h) => void n.on('click', h) };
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
