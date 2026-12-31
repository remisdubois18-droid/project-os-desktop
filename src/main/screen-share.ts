/**
 * Écran partagé entre la fenêtre principale et la fenêtre « à côté » (D-1393). La principale prend une moitié, puis retrouve la place et l'état
 * agrandi d'avant, sauf si la personne l'a déplacée. Réduite ou cachée à ce moment, elle les retrouve quand elle revient.
 */
import { BESIDE_MIN, sideBySide, stillAt } from '../core/ui/beside';
import { MIN_SIZE, type Rect, type WindowState } from './window-state';

/** Fenêtre principale (sous-ensemble de `BrowserWindow`, pour les essais). */
export interface SharedWindow {
  isVisible(): boolean;
  isMaximized(): boolean;
  isMinimized(): boolean;
  isFullScreen(): boolean;
  getBounds(): Rect;
  getNormalBounds(): Rect;
  setBounds(bounds: Rect): void;
  setMinimumSize(width: number, height: number): void;
  maximize(): void;
  unmaximize(): void;
  on(event: BackEvent, listener: () => void): unknown;
  removeListener(event: BackEvent, listener: () => void): unknown;
}
type BackEvent = 'show' | 'restore' | 'unmaximize';
export type Place = Pick<WindowState, 'bounds' | 'maximized'>;

export interface ScreenShare {
  /** Partage l'écran ; rend la place de la seconde fenêtre. `null` : trop étroit, rien ne bouge. */
  share(): Rect | null;
  /** Seconde fenêtre fermée : la principale reprend sa place. */
  giveBack(): void;
  /** Place à garder pour le prochain lancement, tant que celle à l'écran n'est pas la vraie. */
  kept(): Place | null;
}

export function createScreenShare(main: () => SharedWindow | null, workAreaOf: (bounds: Rect) => Rect): ScreenShare {
  let shared: { half: Rect; before: Place } | null = null;
  /** Place pas encore rendue : la fenêtre était réduite, cachée ou agrandie. */
  let owed: { place: Place; drop(): void } | null = null;
  const owe = (m: SharedWindow, place: Place, events: readonly BackEvent[], ready: () => boolean, give: () => void) => {
    const back = () => {
      if (!ready()) return;
      drop();
      give();
    };
    const drop = () => {
      for (const e of events) m.removeListener(e, back);
      owed = null;
    };
    for (const e of events) m.on(e, back);
    owed = { place, drop };
  };
  return {
    share() {
      const m = main();
      if (!m || m.isFullScreen()) return null;
      const halves = sideBySide(workAreaOf(m.getBounds()));
      if (!halves) return null;
      const before = owed?.place ?? { bounds: m.getNormalBounds(), maximized: m.isMaximized() };
      owed?.drop();
      shared = { half: halves.main, before };
      m.setMinimumSize(BESIDE_MIN.width, BESIDE_MIN.height);
      if (m.isMaximized()) m.unmaximize();
      m.setBounds(halves.main);
      return halves.beside;
    },
    giveBack() {
      const m = main();
      const was = shared;
      shared = null;
      if (!m || !was) return;
      m.setMinimumSize(MIN_SIZE.width, MIN_SIZE.height);
      if (!stillAt(m.getNormalBounds(), was.half)) return;
      const { bounds, maximized } = was.before;
      if (m.isMaximized()) return owe(m, { bounds, maximized: true }, ['unmaximize'], () => !m.isMaximized(), () => m.setBounds(bounds));
      const put = () => {
        m.setBounds(bounds);
        if (maximized) m.maximize();
      };
      // Agrandir une fenêtre réduite ou cachée la ferait revenir à l'écran.
      const seen = () => m.isVisible() && !m.isMinimized();
      if (seen()) put();
      else owe(m, was.before, ['show', 'restore'], seen, put);
    },
    kept() {
      if (!shared) return owed?.place ?? null;
      const m = main();
      const { half, before } = shared;
      if (!m || (!m.isMaximized() && stillAt(m.getNormalBounds(), half))) return before;
      return { bounds: before.bounds, maximized: m.isMaximized() };
    },
  };
}
