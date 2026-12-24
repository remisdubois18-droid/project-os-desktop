/**
 * Rappels des cartes du tableau, côté poste (TL1B, UC-15, UC-42 ; D-69) : réglages (la notification, activée ou coupée, et
 * l'avance « Me prévenir ») puis, à l'étape 3, la notification de bureau. Service **séparé** de `DesktopReminders` : ni sa garde,
 * ni son interrupteur, ni son texte, ni son contrat (`shell.notifyDesktop`) ne sont touchés. Aucun service d'arrière-plan.
 */
import { BOARD_LEAD_DAYS, type BoardReminderSettings, type DesktopReminderSkip } from '../core/contracts/api/shell';
import { plural } from '../core/domain/text';
import { displayNotification, RefusedReminder, type NotificationPort } from './desktop-reminders';

export type { BoardReminderSettings };

/** Partie des réglages du poste (`settings.json`) lue et écrite ici. */
interface SettingsFields {
  desktopReminders: boolean;
  boardReminders?: boolean | undefined;
  boardLeadDays?: number | undefined;
}

/** Magasin de réglages du poste (`AppSettingsStore`), réduit à ce qui sert ici. */
export interface BoardSettingsStore {
  get(): SettingsFields;
  update(fn: (draft: SettingsFields) => void): SettingsFields;
}

const normalizeLead = (v: unknown): BoardReminderSettings['leadDays'] => ((BOARD_LEAD_DAYS as readonly unknown[]).includes(v) ? (v as BoardReminderSettings['leadDays']) : 3);

/** Réglages effectifs : « boardReminders » absent suit la notification de bureau ; « Me prévenir » absent ou illisible vaut 3. */
export function readBoardSettings(store: Pick<BoardSettingsStore, 'get'>): BoardReminderSettings {
  const s = store.get();
  return { enabled: s.boardReminders ?? s.desktopReminders, leadDays: normalizeLead(s.boardLeadDays) };
}

/** N'écrit que les champs reçus : « Me prévenir » seul ne fige pas la notification, et inversement. */
export function writeBoardSettings(store: BoardSettingsStore, patch: Partial<BoardReminderSettings>): BoardReminderSettings {
  store.update((draft) => {
    if (patch.enabled !== undefined) draft.boardReminders = patch.enabled;
    if (patch.leadDays !== undefined) draft.boardLeadDays = patch.leadDays;
  });
  return readBoardSettings(store);
}

/** Les deux nombres de la notification (ceux du centre pour le délai « Me prévenir » du poste). */
export interface BoardCardCounts {
  overdue: number;
  soon: number;
}

/** Phrase de la notification ; `null` si rien n'est à signaler. Seuls les nombres y entrent : jamais un titre de carte (écran verrouillé, partage d'écran). */
export function boardReminderText(c: BoardCardCounts): string | null {
  const parts = [
    ...(c.overdue > 0 ? [plural(c.overdue, 'carte en retard', 'cartes en retard')] : []),
    ...(c.soon > 0 ? [plural(c.soon, 'carte à échéance proche', 'cartes à échéance proche')] : []),
  ];
  return parts.length > 0 ? parts.join(', ') : null;
}

export interface BoardDesktopRemindersDeps {
  /** Réglages du poste, relus à chaque demande. */
  read: () => BoardReminderSettings;
  write: (patch: Partial<BoardReminderSettings>) => BoardReminderSettings;
  /** Port de notification partagé avec `DesktopReminders` (le même double d'essai en développement), jamais sa garde. */
  port: NotificationPort;
  /** Jour du poste (AAAA-MM-JJ, date locale) : injectable dans les essais. */
  today: () => string;
  /** Espace ouvert (`null` : aucun). */
  workspaceId: () => string | null;
  /** Dernier jour notifié pour cet espace, et son inscription (`boardReminderDays`, propre à cette notification). */
  lastDay: (workspaceId: string) => string | null;
  /** `null` : le jour noté est repris, la notification a été refusée. */
  setLastDay: (workspaceId: string, day: string | null) => void;
  /** Clic sur la notification : fenêtre au premier plan. */
  focusWindow: () => void;
  title: string;
}

export class BoardDesktopReminders {
  private readonly refusedToday = new RefusedReminder<BoardCardCounts>();

  constructor(private readonly deps: BoardDesktopRemindersDeps) {}

  /**
   * Une fois par jour et par espace, au premier tour de la journée (lancement ou passage de minuit application ouverte). Le jour
   * n'est inscrit qu'à l'émission : un interrupteur coupé, un refus du système ou un jour sans rien à signaler n'épuisent rien.
   * Ni la garde ni l'interrupteur de la notification existante n'interviennent.
   */
  notify(counts: BoardCardCounts): { shown: boolean; reason?: DesktopReminderSkip } {
    if (!this.deps.read().enabled) return { shown: false, reason: 'disabled' };
    const workspace = this.deps.workspaceId();
    if (workspace === null) return { shown: false, reason: 'nothing' };
    const day = this.deps.today();
    if (this.deps.lastDay(workspace) === day) return { shown: false, reason: 'already' };
    const body = boardReminderText(counts);
    if (body === null) return { shown: false, reason: 'nothing' };
    const before = this.deps.lastDay(workspace);
    // Refus du système, tout de suite ou un peu après : rien ne reste inscrit, `retryRefused` refait l'essai.
    const key = this.dayKey();
    const shown = displayNotification(this.deps.port, { title: this.deps.title, body }, this.deps.focusWindow, () => {
      this.deps.setLastDay(workspace, before);
      this.refusedToday.refused(key, counts);
    });
    if (!shown) {
      this.refusedToday.refused(key, counts);
      return { shown: false, reason: 'unsupported' };
    }
    this.deps.setLastDay(workspace, day);
    return { shown: true };
  }

  /** Minuterie du programme principal : refait la notification du jour refusée par le système, trois essais au plus par jour. */
  retryRefused(): boolean {
    const counts = this.refusedToday.take(this.dayKey());
    return counts !== null && this.notify(counts).shown;
  }

  private dayKey(): string {
    return `${this.deps.workspaceId()} ${this.deps.today()}`;
  }

  getSettings(): BoardReminderSettings {
    return this.deps.read();
  }

  setSettings(patch: Partial<BoardReminderSettings>): BoardReminderSettings {
    return this.deps.write(patch);
  }
}
