/**
 * Demandes venues de Windows (D-1105, D-1106) : lien d'une fiche et gestes de la barre des tâches. Elles arrivent par la ligne de commande, au
 * lancement ou par une seconde instance, et attendent que l'Espace de travail soit ouvert. Règles sans Electron ; `main.ts` les branche.
 */
import { gestureArg, launchRequestOf, LINK_SCHEME, type LaunchRequest } from '../core/ui/launch-request';

/** Demande faite Espace de travail fermé ou verrouillé : gardée ce temps-là, puis oubliée. */
export const LAUNCH_WAIT_MS = 5 * 60_000;

export interface LaunchDeps {
  workspaceOpen: () => boolean;
  showMainWindow: () => void;
  /** « Ajouter une tâche » ouvre la petite fenêtre (D-747), qui a sa propre attente. */
  addTask: () => void;
  /** Vrai si l'écran a reçu la demande. */
  tellHost: (request: LaunchRequest) => boolean;
  now?: () => number;
}

export class LaunchRequests {
  private waiting: { request: LaunchRequest; at: number } | null = null;
  private readonly now: () => number;
  constructor(private readonly deps: LaunchDeps) {
    this.now = deps.now ?? (() => Date.now());
  }

  /** Vrai si le lancement portait une demande ; sinon l'appelant montre simplement la fenêtre. */
  from(argv: readonly string[]): boolean {
    const request = launchRequestOf(argv);
    if (request === null) return false;
    this.waiting = null;
    if (request.kind === 'add') {
      this.deps.addTask();
      return true;
    }
    this.show(request);
    return true;
  }

  /** Demande déjà relue : venue de Windows, ou de la fenêtre « à côté » (D-1393). */
  show(request: LaunchRequest): void {
    this.deps.showMainWindow();
    if (!this.deps.workspaceOpen() || !this.deps.tellHost(request)) this.waiting = { request, at: this.now() };
  }

  /** L'écran de l'Espace de travail est affiché. */
  hostReady(): void {
    const w = this.waiting;
    this.waiting = null;
    if (w !== null && this.now() - w.at <= LAUNCH_WAIT_MS && this.deps.workspaceOpen()) this.deps.tellHost(w.request);
  }
}

/** Gestes proposés par un clic droit sur l'icône de la barre des tâches. */
export const taskbarTasks = (program: string) =>
  (
    [
      ['ajouter', 'Ajouter une tâche', 'Ouvre la petite fenêtre d’ajout'],
      ['journee', 'Ma journée', 'Ouvre « Mon travail »'],
      ['rechercher', 'Rechercher', 'Ouvre « Rechercher ou demander »'],
    ] as const
  ).map(([word, title, description]) => ({ program, arguments: gestureArg(word), title, description, iconPath: program, iconIndex: 0 }));

export interface SystemPort {
  setUserTasks(tasks: ReturnType<typeof taskbarTasks>): boolean;
  setAsDefaultProtocolClient(scheme: string, path: string, args: string[]): boolean;
}

/** Inscription auprès de Windows, pour ce compte et application installée seulement ; un refus ne gêne pas le démarrage. */
export function registerWithWindows(app: SystemPort, program: string): void {
  try {
    app.setUserTasks(taskbarTasks(program));
    // « -- » : ce qui suit n'est jamais lu comme une option de Chromium.
    app.setAsDefaultProtocolClient(LINK_SCHEME, program, ['--']);
  } catch (e) {
    console.error('[liens] inscription auprès de Windows impossible', e);
  }
}
