/**
 * Rappels des cartes du tableau, côté poste (TL1B, UC-15, UC-42 ; D-69) : réglages (la notification, activée ou coupée, et
 * l'avance « Me prévenir ») puis, à l'étape 3, la notification de bureau. Service **séparé** de `DesktopReminders` : ni sa garde,
 * ni son interrupteur, ni son texte, ni son contrat (`shell.notifyDesktop`) ne sont touchés. Aucun service d'arrière-plan.
 */
import { BOARD_LEAD_DAYS, type BoardReminderSettings } from '../core/contracts/api/shell';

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

export interface BoardDesktopRemindersDeps {
  /** Réglages du poste, relus à chaque demande. */
  read: () => BoardReminderSettings;
  write: (patch: Partial<BoardReminderSettings>) => BoardReminderSettings;
}

export class BoardDesktopReminders {
  constructor(private readonly deps: BoardDesktopRemindersDeps) {}

  getSettings(): BoardReminderSettings {
    return this.deps.read();
  }

  setSettings(patch: Partial<BoardReminderSettings>): BoardReminderSettings {
    return this.deps.write(patch);
  }
}
