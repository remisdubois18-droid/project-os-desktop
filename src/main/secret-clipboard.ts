/**
 * Copie d'un secret dans le presse-papiers du poste (demande P-8 du chantier P ; choix réversible de la coordination).
 * Le moteur de rendu n'a aucun accès au presse-papiers (politique de permissions de `main.ts`) : la copie passe par le
 * processus principal. Seule l'empreinte SHA-256 du secret copié est gardée en mémoire, jamais le secret lui-même. Le
 * presse-papiers est vidé après `clearAfterSeconds`, à la demande ou à la fermeture de l'application, **seulement s'il
 * contient encore ce secret** : un texte copié ensuite par la personne n'est jamais effacé.
 *
 * Constat SAP-13 (audit du 21/12/2026) : sous Windows, le secret est écrit **dans la même écriture** que trois marques
 * reconnues par le système (`ExcludeClipboardContentFromMonitorProcessing`, `CanIncludeInClipboardHistory` à 0,
 * `CanUploadToCloudClipboard` à 0) : il n'entre ni dans l'historique du presse-papiers (Windows + V) ni dans sa
 * synchronisation entre appareils. Si cette écriture échoue, le texte seul est copié (comportement d'avant).
 */
import { PosError } from '../core/contracts/errors';
import { sha256 } from '../backend/util/hash';

/** Partie du presse-papiers d'Electron utilisée (asynchrone depuis Electron 44) : remplaçable dans les tests. */
export interface ClipboardLike {
  readText(): Promise<string> | string;
  writeText(text: string): Promise<void> | void;
  clear(): void;
  /**
   * Sélection primaire (Linux, X11 : collage au clic du milieu) ; absente ailleurs. La copie d'Electron 44 l'écrit
   * aussi : elle est vidée de la même façon, seulement si elle contient encore le secret (MC17-P8-1).
   */
  selection?: Omit<ClipboardLike, 'selection' | 'write'> | undefined;
  /** Écriture de plusieurs formats en une fois (Electron 44, `clipboard.write`) : sert aux marques de Windows (SAP-13). */
  write?(items: unknown[]): Promise<void>;
}

/** Format brut de la plateforme, dans la forme d'Electron 44 (`electron application/osclipboard;format="…"`). */
const osFormat = (name: string): string => `electron application/osclipboard;format="${name}"`;

/**
 * Marques de Windows qui tiennent le secret hors de l'historique du presse-papiers et de sa synchronisation (formats
 * documentés par Microsoft, « Clipboard formats » : la présence du premier suffit ; les deux autres valent un DWORD à 0).
 */
export const WINDOWS_PRIVATE_FORMATS: readonly string[] = ['ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard'].map(osFormat);

/** Contenu d'une écriture du secret sous Windows : le texte et les trois marques (DWORD 0, petit-boutiste). */
export function windowsSecretRecord(text: string): Record<string, string | Blob> {
  const record: Record<string, string | Blob> = { 'text/plain': text };
  for (const format of WINDOWS_PRIVATE_FORMATS) record[format] = new Blob([new Uint8Array(4)]);
  return record;
}

/** Fabrique de l'entrée du presse-papiers d'Electron, chargée seulement sous Windows dans le processus principal. */
function electronClipboardItem(record: Record<string, string | Blob>): unknown {
  // Module d'Electron chargé à l'usage : les essais, sans Electron, injectent leur propre fabrique.
  const { ClipboardItem } = require('electron') as typeof import('electron');
  return new ClipboardItem(record);
}

export interface SecretClipboardOptions {
  /** Plateforme du poste (par défaut celle du processus). */
  platform?: NodeJS.Platform;
  /** Fabrique d'une entrée du presse-papiers (par défaut `ClipboardItem` d'Electron) ; remplaçable dans les essais. */
  makeItem?: (record: Record<string, string | Blob>) => unknown;
}

export interface TimerLike {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Délai d'effacement d'un secret copié, en secondes. */
export const SECRET_CLEAR_AFTER_SECONDS = 60;

/**
 * Longueur maximale d'un secret copié (SEC-A-7) : même borne que le contrat `shell.copySecret`, revérifiée ici
 * — la chaîne vient du moteur de rendu et n'est retenue que dans le presse-papiers (jamais gardée).
 */
export const SECRET_COPY_MAX_CHARS = 4096;


export class SecretClipboard {
  private owned: string | null = null;
  private timer: unknown = null;

  constructor(
    private readonly clipboard: ClipboardLike,
    private readonly timers: TimerLike = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
    private readonly clearAfterSeconds = SECRET_CLEAR_AFTER_SECONDS,
    private readonly options: SecretClipboardOptions = {},
  ) {}

  /** Un secret copié n'a pas encore été effacé ni oublié (à vérifier avant de quitter l'application). */
  get holdsSecret(): boolean {
    return this.owned !== null;
  }

  /**
   * Copie le secret ; l'effacement automatique est programmé (un secret copié avant et remplacé par celui-ci est oublié).
   * Si l'écriture échoue, le secret copié avant reste suivi et son effacement programmé est gardé (MC19-P-5).
   */
  async copy(text: string): Promise<{ clearAfterSeconds: number }> {
    if (text.length < 1 || text.length > SECRET_COPY_MAX_CHARS) {
      throw new PosError('VALIDATION', `Le secret à copier fait 1 à ${SECRET_COPY_MAX_CHARS} caractères.`);
    }
    await this.write(text);
    this.cancelTimer();
    this.owned = sha256(text);
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      void this.clearIfOwned().catch(() => false);
    }, this.clearAfterSeconds * 1000);
    return { clearAfterSeconds: this.clearAfterSeconds };
  }

  /** Copie d'un texte ordinaire : jamais effacé. Un secret copié avant garde son suivi (il peut rester dans l'autre presse-papiers). */
  async copyPlain(text: string): Promise<void> {
    await this.clipboard.writeText(text);
  }

  /**
   * Vide le presse-papiers (et la sélection primaire sous Linux) s'il contient encore le dernier secret copié ;
   * `true` si un effacement a eu lieu. Chaque presse-papiers est vérifié à part : un texte copié ou sélectionné
   * ensuite par la personne n'est jamais effacé. Une lecture qui échoue n'empêche pas d'examiner l'autre
   * presse-papiers (MC18-COORD-2) ; la première erreur est ensuite rendue à l'appelant (aucun nouvel essai : le secret
   * est oublié).
   */
  async clearIfOwned(): Promise<boolean> {
    this.cancelTimer();
    const owned = this.owned;
    this.owned = null;
    if (owned === null) return false;
    let cleared = false;
    let failure: { error: unknown } | null = null;
    for (const board of [this.clipboard, this.clipboard.selection]) {
      if (!board) continue;
      try {
        if (sha256(await board.readText()) !== owned) continue;
        board.clear();
        cleared = true;
      } catch (error) {
        failure ??= { error };
      }
    }
    if (failure) throw failure.error;
    return cleared;
  }

  /** Écrit le secret ; sous Windows, avec les marques qui le tiennent hors de l'historique et de la synchronisation (SAP-13). */
  private async write(text: string): Promise<void> {
    if ((this.options.platform ?? process.platform) === 'win32' && this.clipboard.write) {
      try {
        await this.clipboard.write([(this.options.makeItem ?? electronClipboardItem)(windowsSecretRecord(text))]);
        return;
      } catch {
        /* écriture groupée refusée : le texte seul est copié, comme avant */
      }
    }
    await this.clipboard.writeText(text);
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }
}

/** Délai maximal d'attente du presse-papiers avant de quitter l'application (MC17-P8-2). */
export const QUIT_CLEAR_TIMEOUT_MS = 2000;

/**
 * À la fermeture de l'application (`will-quit`) : si un secret copié est peut-être encore dans le presse-papiers,
 * l'efface puis demande de nouveau à quitter, **au tour suivant** et au plus tard après `timeoutMs` (lecture qui ne
 * se termine pas, ou erreur) : l'arrêt n'est jamais perdu (MC17-P8-2). Rend `true` si l'appelant doit différer la
 * fermeture (`event.preventDefault()`) ; une seule fois par secret copié.
 */
export function deferQuitForSecret(
  secretClipboard: SecretClipboard,
  quit: () => void,
  timeoutMs = QUIT_CLEAR_TIMEOUT_MS,
  timers: TimerLike = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
  nextTurn: (fn: () => void) => void = (fn) => setImmediate(fn),
): boolean {
  if (!secretClipboard.holdsSecret) return false;
  let done = false;
  let timer: unknown = null;
  const finish = () => {
    if (done) return;
    done = true;
    if (timer !== null) timers.clearTimeout(timer);
    nextTurn(quit);
  };
  timer = timers.setTimeout(finish, timeoutMs);
  void secretClipboard
    .clearIfOwned()
    .catch(() => false)
    .then(finish);
  return true;
}
