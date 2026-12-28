/**
 * Ajouter une tâche depuis n'importe quel logiciel (D-747, D-748, UC-16) : le raccourci pris auprès du système, et le relais entre la petite
 * fenêtre et celle de l'application. Règles sans Electron (`quick-window-host.ts` le branche) ; aucune donnée n'est lue ni écrite ici.
 *
 * Espace de travail verrouillé, fermé ou en cours d'ouverture : la petite fenêtre ne s'ouvre pas. C'est Project OS qui vient au premier
 * plan, sur son mot de passe ; la petite fenêtre suit si l'Espace de travail s'ouvre dans les minutes qui viennent.
 */
import type { QuickAddShortcut } from '../core/contracts/api/shell';
import { PosError } from '../core/contracts/errors';
import { DEFAULT_QUICK_KEYS, parseFromQuickHost, parseFromQuickWindow, parseQuickKeys, quickKeysText, type ToQuickHost, type ToQuickWindow } from '../core/ui/quick-window';

/** `globalShortcut` d'Electron, réduit à ce qui sert. `register` rend faux quand un autre logiciel tient déjà ces touches. */
export interface ShortcutPort {
  register(keys: string, pressed: () => void): boolean;
  unregister(keys: string): void;
  setSuspended(suspended: boolean): void;
}

export interface QuickSettings {
  enabled: boolean;
  keys: string;
}

/** La petite fenêtre, créée au premier appel. */
export interface QuickWindowPort {
  /** Crée la fenêtre, cachée, si elle n'existe pas. */
  prepare(): void;
  show(): void;
  hide(): void;
  destroy(): void;
  send(message: ToQuickWindow): void;
}

export interface QuickWindowDeps {
  shortcuts: ShortcutPort;
  read: () => QuickSettings;
  write: (next: QuickSettings) => void;
  window: QuickWindowPort;
  workspaceOpen: () => boolean;
  /** Message à la fenêtre de l'application ; faux si elle ne peut pas le recevoir. */
  tellHost: (message: ToQuickHost) => boolean;
  showMainWindow: () => void;
  now?: () => number;
}

/** Petite fenêtre toujours pas montrée après ce délai (application ou page muette) : celle de l'application l'est. */
export const QUICK_CONTEXT_WAIT_MS = 3000;
/** Appui fait pendant que l'Espace de travail était fermé : gardé ce temps-là. */
export const QUICK_WISH_MS = 5 * 60_000;

/** Réglage gardé sur ce poste ; absent ou illisible : actif, avec les touches de départ. */
export function readQuickSettings(stored: { enabled?: boolean | undefined; keys?: string | undefined } | undefined): QuickSettings {
  return { enabled: stored?.enabled ?? true, keys: parseQuickKeys(stored?.keys) ?? DEFAULT_QUICK_KEYS };
}

export class QuickWindow {
  /** Touches tenues auprès du système ; `null` : aucune. */
  private taken: string | null = null;
  /** La page de la petite fenêtre est prête à recevoir. */
  private ready = false;
  private next: ToQuickWindow | null = null;
  private waiting: NodeJS.Timeout | null = null;
  private wishedAt: number | null = null;
  private readonly now: () => number;

  constructor(private readonly deps: QuickWindowDeps) {
    this.now = deps.now ?? (() => Date.now());
  }

  /** Prend ou rend le raccourci selon le réglage. Un raccourci refusé est redemandé à chaque lecture : l'autre logiciel a pu se fermer. */
  apply(): QuickAddShortcut {
    const { enabled, keys } = this.deps.read();
    if (this.taken !== null && (!enabled || this.taken !== keys)) this.release();
    if (enabled && this.taken === null && this.grab(keys)) this.taken = keys;
    return { enabled, keys, state: !enabled ? 'off' : this.taken === keys ? 'on' : 'taken' };
  }

  /** Les touches nouvelles sont essayées d'abord : refusées, les anciennes restent. */
  set(patch: { enabled?: boolean | undefined; keys?: string | undefined }): QuickAddShortcut {
    this.hold(false);
    const old = this.deps.read();
    const keys = patch.keys === undefined ? old.keys : parseQuickKeys(patch.keys);
    if (keys === null) throw new PosError('VALIDATION', 'Ce raccourci n’est pas permis.');
    const enabled = patch.enabled ?? old.enabled;
    if (patch.keys !== undefined && enabled && keys !== this.taken) {
      if (!this.grab(keys)) throw new PosError('CONFLICT', `${quickKeysText(keys)} est déjà pris par un autre logiciel ou par Windows. Votre raccourci n’a pas changé.`);
      this.release();
      this.taken = keys;
    }
    this.deps.write({ enabled, keys });
    if (!enabled) {
      // Cachée, pas détruite : une phrase commencée attend que le raccourci revienne.
      this.stopWaiting();
      this.next = null;
      this.deps.window.hide();
    }
    return this.apply();
  }

  /** Pendant que la personne choisit ses touches, le raccourci en place ne se déclenche pas. */
  hold(held: boolean): void {
    this.deps.shortcuts.setSuspended(held);
  }

  private grab(keys: string): boolean {
    try {
      return this.deps.shortcuts.register(keys, () => this.pressed());
    } catch {
      return false;
    }
  }

  private release(): void {
    if (this.taken !== null) this.deps.shortcuts.unregister(this.taken);
    this.taken = null;
  }

  /** Raccourci enfoncé, quel que soit le logiciel au premier plan. */
  pressed(): void {
    this.wishedAt = null;
    if (!this.deps.workspaceOpen() || !this.deps.tellHost({ kind: 'open' })) {
      this.wishedAt = this.now();
      this.deps.showMainWindow();
      return;
    }
    this.deps.window.prepare();
    this.stopWaiting();
    this.waiting = setTimeout(() => {
      this.waiting = null;
      this.next = null;
      this.deps.showMainWindow();
    }, QUICK_CONTEXT_WAIT_MS);
  }

  /** Message de la petite fenêtre. */
  fromWindow(raw: unknown): void {
    const m = parseFromQuickWindow(raw);
    if (!m) return;
    if (m.kind === 'close') return this.deps.window.hide();
    if (m.kind === 'ready') {
      this.ready = true;
      const next = this.next;
      this.next = null;
      if (next) this.toWindow(next);
      return;
    }
    const heard = this.deps.workspaceOpen() && this.deps.tellHost(m);
    if (!heard && m.kind === 'add') this.toWindow({ kind: 'done', done: { id: m.id, ok: false, why: 'Project OS n’est pas prêt : ouvrez sa fenêtre, puis recommencez.' } });
  }

  /** Message de la fenêtre de l'application ; un contexte que personne n'attend plus n'ouvre rien. */
  fromHost(raw: unknown): void {
    const m = parseFromQuickHost(raw);
    if (!m || !this.deps.workspaceOpen()) return;
    if (m.kind === 'done') return this.toWindow(m);
    if (this.waiting === null) return;
    this.toWindow({ kind: 'show', context: m.context });
  }

  /** L'écran de l'application est affiché : un appui fait pendant que l'Espace de travail était fermé est repris. */
  hostReady(): void {
    // Écran rechargé pendant le choix des touches : le raccourci n'y reste pas suspendu.
    this.hold(false);
    const wished = this.wishedAt;
    this.wishedAt = null;
    if (wished !== null && this.now() - wished <= QUICK_WISH_MS) this.pressed();
  }

  /** Espace de travail fermé, verrouillé ou changé, ou application fermée : la petite fenêtre et sa phrase disparaissent. */
  closed(): void {
    this.stopWaiting();
    this.ready = false;
    this.next = null;
    this.deps.window.destroy();
  }

  dispose(): void {
    this.closed();
    this.release();
  }

  private toWindow(message: ToQuickWindow): void {
    if (!this.ready) {
      this.next = message;
      return;
    }
    this.deps.window.send(message);
    // Un refus arrivé fenêtre cachée la remontre : la personne croirait sa tâche ajoutée.
    if (message.kind === 'done' && message.done.ok) return;
    if (message.kind === 'show') this.stopWaiting();
    this.deps.window.show();
  }

  private stopWaiting(): void {
    if (this.waiting) clearTimeout(this.waiting);
    this.waiting = null;
  }
}
