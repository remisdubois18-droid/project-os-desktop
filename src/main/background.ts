/**
 * Arrière-plan des rappels (EP-14, US-048 de l'audit du 2026-12-11) : pour que les rappels quotidiens arrivent application
 * « fermée », sans service ni tâche planifiée du système. Quand le réglage du poste `backgroundMode` est actif :
 *  - fermer la fenêtre principale la **cache** (rien n'est perdu, aucune question) : le processus et l'écran restent vivants,
 *    le déclencheur des rappels de l'écran continue de tourner ; l'icône de la zone de notification rouvre la fenêtre ou quitte ;
 *  - l'application est inscrite au **démarrage de la session Windows** avec l'argument `--background` : elle démarre fenêtre
 *    cachée, rouvre le dernier espace et notifie à l'heure réglée.
 * Réglage coupé : icône retirée, inscription au démarrage retirée, fermer la fenêtre quitte comme avant.
 * Aucune logique métier ici : les nombres des rappels restent calculés par l'écran (centre « Rappels »).
 */
import { appendFileSync } from 'node:fs';

/** Argument du lancement à l'ouverture de session : fenêtre cachée. */
export const BACKGROUND_ARG = '--background';
/** Nom de la valeur de la clé Run du compte (Windows) ; retirée par le désinstallateur (build/installer.nsh). */
export const LOGIN_ITEM_NAME = 'Project OS';

/** Lancement demandé fenêtre cachée (ouverture de session). */
export const startedInBackground = (argv: readonly string[]): boolean => argv.includes(BACKGROUND_ARG);

/** Inscription au démarrage de la session : remplaçable dans les essais. */
export interface LoginItemPort {
  set(openAtLogin: boolean): void;
}

/** Icône de la zone de notification déjà posée. */
export interface TrayHandle {
  destroy(): void;
}

/** Pose de l'icône : « Ouvrir » (clic sur l'icône ou menu) et « Quitter ». */
export type TrayFactory = (actions: { open: () => void; quit: () => void }) => TrayHandle;

export interface BackgroundModeDeps {
  /** Réglage du poste, relu à chaque décision. */
  enabled: () => boolean;
  loginItem: LoginItemPort;
  tray: TrayFactory;
  open: () => void;
  quit: () => void;
  /** Message « l'application reste dans la zone de notification », montré une seule fois par poste. */
  noticeShown: () => boolean;
  markNoticeShown: () => void;
  notice: () => void;
}

export class BackgroundMode {
  private tray: TrayHandle | null = null;
  private registered: boolean | null = null;

  constructor(private readonly deps: BackgroundModeDeps) {}

  /** Aligne l'icône et l'inscription au démarrage sur le réglage (au lancement, puis à chaque changement du réglage). */
  apply(): void {
    const on = this.deps.enabled();
    if (on && !this.tray) {
      try {
        this.tray = this.deps.tray({ open: this.deps.open, quit: this.deps.quit });
      } catch {
        // Zone de notification indisponible : sans icône, la fenêtre n'est jamais cachée (on ne pourrait plus la rouvrir ni quitter).
        this.tray = null;
      }
    }
    if (!on && this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
    if (this.registered !== on) {
      try {
        this.deps.loginItem.set(on);
        this.registered = on;
      } catch {
        // Inscription refusée par le système : l'icône et la fenêtre cachée fonctionnent quand même ; un prochain réglage réessaie.
      }
    }
  }

  /**
   * Fermeture de la fenêtre demandée par la croix, Alt+F4 ou la barre des tâches : cacher plutôt que fermer ? Seulement si le
   * réglage est actif **et** l'icône posée (sans elle, une fenêtre cachée ne se rouvrirait que par une relance).
   */
  hidesOnClose(quitRequested: boolean): boolean {
    return !quitRequested && this.deps.enabled() && this.tray !== null;
  }

  /** Fenêtre cachée par la croix : message une seule fois par poste. */
  hidden(): void {
    if (this.deps.noticeShown()) return;
    this.deps.markNoticeShown();
    try {
      this.deps.notice();
    } catch {
      // Système sans notification : rien de plus.
    }
  }

  dispose(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}

/** Une ligne de la clé Run, telle qu'Electron la rend sous Windows : seulement celles qui ouvrent l'exécutable en cours. */
interface RunEntry {
  name: string;
  scope: string;
}

/**
 * Inscription réelle (Windows seulement : ailleurs, sans effet). `openAtLogin`, rendu par Electron, n'est pas lu (D-1450) : il cherche
 * une valeur au nom de l'AppUserModelID, alors que la nôtre s'appelle « Project OS », et répondait donc toujours « non inscrite ».
 */
export function electronLoginItem(
  app: {
    setLoginItemSettings(s: { openAtLogin: boolean; args?: string[]; name?: string }): void;
    getLoginItemSettings(): { launchItems: readonly RunEntry[] };
  },
  platform: NodeJS.Platform,
): LoginItemPort {
  return {
    set: (openAtLogin) => {
      if (platform !== 'win32') return;
      // Refus : toujours retirée, sans rien lire. Sans effet si elle n'y est pas ; retirée aussi si elle ouvre un ancien emplacement.
      // Acceptée et déjà inscrite pour ce programme : rien n'est réécrit. Une entrée désactivée par la personne dans Windows
      // (Paramètres, « Démarrage », ou Gestionnaire des tâches) reste désactivée : la réécrire l'approuverait de nouveau.
      if (openAtLogin && app.getLoginItemSettings().launchItems.some((e) => e.name === LOGIN_ITEM_NAME && e.scope === 'user')) return;
      app.setLoginItemSettings({ openAtLogin, args: [BACKGROUND_ARG], name: LOGIN_ITEM_NAME });
    },
  };
}

/**
 * Double de développement (e2e, jamais honoré en empaqueté : même règle que les autres aiguillages SEC-A-1) : écrit une ligne JSON
 * par inscription dans `file` au lieu de toucher au registre du poste.
 */
export function recordingLoginItem(file: string): LoginItemPort {
  return { set: (openAtLogin) => appendFileSync(file, `${JSON.stringify({ openAtLogin, args: [BACKGROUND_ARG] })}\n`) };
}

/** Icône 16 et 32 pixels (carré bleu de l'interface, lettre P), dessinée pour le projet : aucune ressource tierce. */
export const TRAY_ICON_16 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACG0lEQVR4nH2TwW+MURTFf+d+b+brmBYbiYRYKIkUi9qISCSETRPpqv4AbMTCDosSoUnDjggr/ggSNqWJriSS2lRClLQlsVGddMbMdL7vXYuZ1oThLt+759x77j1XjI0lQ3bihlm45B7LeBQgeocjc8lqMWZ338WXN8J+Hb+epP3jebMKHaRMf8KI7u1vj3KPAyHtH9/fOB41dObBmmQJHiVJWXQazdY6DgFJYpTS0Ma7g7sjc/eYB8kK7c5EljtbyilHDu4EnNjJXa7U+bD4HUkUQoKDwCWZBXAHJInmWos9+7bz+Nrpv8S/ml3k8r0pKrUGIUnaneBufw4sy50YnZXVBhduP+PinecsfKtwbHgX50aHqdVbmDYgCr1GbSZaWc7U6098XFrmwOA2zo8eYnDHVhIzHN/I/YtgnTstBk4e3s2pw4OMHN1LIRjzX1fIY0SoM+JeBB2GzeWUh1dGNt5n3i7y6Mks5VJhfaW9CWLnr1JtcPX+C6r1jEq1zvuFri38j8CBGJ1mK2dmdonKzyZ9xYS+YpcPuiLw2y8AJCbMRH+pwOZyERcEE3n0Dd3d9UJbtePupMXA/JcfnL31lFaWU2u0wOmAe4UU3GNLssRjVDBptdZk+s1nJFHqK6BeZ9VlZRNMJmnZkOQdCQPllP5NxX+eJJKStGyCSZvz6ZtZszohC6vIooPH2HZjr9rIoiysZs3qxJxP3/wFjEX4zFfvQhMAAAAASUVORK5CYII=';
export const TRAY_ICON_32 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAD9UlEQVR4nL2XTWicVRSGn3Pu92VmMmkSq9Ui0oUVxeLChSWlG4sg1hbRRRPapYLUTivoorgcQpfduKgJUsGVGqYulIJWij87CS1WjExBUgtt0P5g89dkOp2597iYmdiJzjdpZvCFu5i5957z3nPOfc/9BBDyeWF0NDxz4OQew94hhCGEDZgBCJ3BEAFjEdVJQd7/9bM3vyKfV0ZHTRguOE6N+G37PxxzLj4ERvAV6s67BxHUxYDgfWW8OHEwx3DBCcC2kQ/G4szgoWppPtQXa3e912EWAKLMgFZKc+PFwuGcbNt/Yrdz2a9D9U4VcHQe8rY0AK9ROvJ+6WWV4I5iwcDkf3BOzYcJFkyCOxoZNhRCRUBcwg6cS86KAWZWH205uBAqGDYUiWo2aYcA1WDMLi4n2AMVIXJKOhURO8WHNizMENVshJnRIvQiQqXqeXhjlrdHtre05YMxt1hi+uosv0zf4NZCiYFsitAuFGYWtXJePxgVH9g02Etu33PJxuq4cm2ek19c4NNvpuhN9WAkkmh/3RopqFQDVf/PWA0zI5ixZfMAx97axbsHdrBYKuM0ua6jdgQaJCKnyD22Pv/uIn/cXCRyyqMPbWD3zq2keyJ8CIBwZGQ73567zNSlG/SmY0KLmlgTgXthBiLw8emf+XFqhv7eFKVylVeff5Kx9/bgVOoFKLw49DjnL/5JNtMDLVKxbsUb7EuxabCXjQMZNj+Y5YefrjA9M4uIrFyqLY8M1FKQUIxdk9z1qth9p6CBudtlbs4tU77rKZWrvLbrKbY+9gBmtlIrV67P19IhQqsU3DeBhvHXX3mWl3ZsrRdhH7t3PkHkFB8CUl90dvJ3Uj2uLjX/jXVHYN8LTzf9blxDp7Wsniic48Jv1xjIphJVcd0EVkNEEGpC9NGXF/jkzBQbMsnOOyLQ0IE4cngfmF28w/TMLaamb/DXfIn+bCox9OsmsFoH+np7CMGamtFgX/uTr5tAAw0dyGZqBO5tx2t13hEBH2ylL7SS2a4SCKH+uDWaekKnWBMBFcG5Zq/apsvdD4GWDxIzoydyXL2+wBvHTjfNXZqZJRVHa6r0BFjU1D1Wz1I76VLpLt+fv9w0l0nFqLbcujaISGQhLLV7F6oK/dlU03+Nyu/AORbCkgoyqRobmE9a74M1jc6+m8yrxibIpJr644gKiNGqZXUXBmKIiqk/rsWJI2d8ZXk8SvdHdSX594Ova64tYGZRuj/yleXx4sSRM8pwwRULh3OV8u1xjdOqcUq7etEbEEHjlGqc1kr59nixcDjHcMEpp0YC+bwWJw7mLPi9IfizGAtI11JiiBjGQgj+rAW/tzhxMEc+r5waCX8DymnmCLaurEkAAAAASUVORK5CYII=';

/** Texte de l'invitation : aucun nombre, aucun titre (l'espace n'est pas lisible tant qu'il n'est pas déverrouillé). */
export const LOCKED_REMINDER_TEXT = 'Ouvrez Project OS et saisissez le mot de passe de l’Espace de travail pour voir vos rappels du jour.';

export interface LockedReminderState {
  /** Mode arrière-plan actif. */
  background: boolean;
  /** Notification de bureau active et fréquence « Chaque jour ». */
  enabled: boolean;
  daily: boolean;
  hour: number;
  /** Un dernier espace existe, mais aucun n'est ouvert (verrouillé, mot de passe non saisi) ni en cours d'ouverture. */
  lastWorkspace: boolean;
  workspaceOpen: boolean;
  opening: boolean;
  /** Heure et jour locaux. */
  nowHour: number;
  today: string;
  /** Jour de la dernière invitation (en mémoire du processus). */
  lastDay: string | null;
}

/**
 * Espace ouvert à l'heure du rappel ou après : la personne est déjà là aujourd'hui. Si l'espace se verrouille ensuite tout seul
 * (FDP-04, D-465), l'invitation du jour ne part pas ; elle reviendra le lendemain.
 */
export function lockedReminderSettled(s: Pick<LockedReminderState, 'workspaceOpen' | 'nowHour' | 'hour'>): boolean {
  return s.workspaceOpen && s.nowHour >= s.hour;
}

/**
 * Invitation de 9 h (D-316, décision du propriétaire du 2026-12-14 : mot de passe demandé à chaque ouverture) : l'espace n'a pas
 * été déverrouillé à l'heure du rappel, l'écran ne peut rien compter ; le processus principal émet une seule invitation par jour.
 */
export function lockedReminderDue(s: LockedReminderState): boolean {
  return s.background && s.enabled && s.daily && s.lastWorkspace && !s.workspaceOpen && !s.opening && s.nowHour >= s.hour && s.lastDay !== s.today;
}
