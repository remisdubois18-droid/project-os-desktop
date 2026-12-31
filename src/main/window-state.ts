/**
 * Taille, position et état agrandi de la fenêtre principale gardés d'un lancement à l'autre (D-373, recette Windows du
 * 16/12/2026 : la fenêtre revenait toujours à 1280 × 840, non agrandie).
 *
 * - Fichier `window-state.json` des réglages du poste (dossier `userData`), écrit en entier puis renommé (jamais à moitié).
 * - Taille « normale » gardée même quand la fenêtre est agrandie (`getNormalBounds`) : la désagrandir rend la taille d'avant.
 * - Fichier absent, illisible ou hors bornes : taille par défaut, sans erreur. Position gardée seulement si la fenêtre reste
 *   assez visible sur un écran branché (écran secondaire débranché : fenêtre centrée par le système).
 * - Une taille sous le minimum n'est jamais écrite : elle serait refusée au lancement suivant ; la dernière taille connue reste.
 * - Plein écran non gardé (geste du moment, quitté par Échap).
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { windowBackground, type WindowBackground } from '../core/ui/window-background';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowState {
  bounds: Rect;
  maximized: boolean;
  /** Fond du dernier thème montré (D-649) ; absent : clair. */
  background?: WindowBackground;
}

export const WINDOW_STATE_FILE = 'window-state.json';
export const DEFAULT_SIZE = { width: 1280, height: 840 } as const;
export const MIN_SIZE = { width: 960, height: 600 } as const;
/** Part visible minimale de la barre de titre sur un écran pour garder la position (sinon la fenêtre serait perdue). */
const VISIBLE_MIN = { width: 120, height: 40 } as const;
const MAX_SIDE = 32_000;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= MAX_SIDE;

const bigEnough = (b: Pick<Rect, 'width' | 'height'>): boolean => b.width >= MIN_SIZE.width && b.height >= MIN_SIZE.height;

/** État lu d'un contenu JSON, ou `null` s'il n'est pas exploitable. */
export function parseWindowState(text: string): WindowState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { bounds?: Partial<Rect>; maximized?: unknown; background?: unknown };
  const b = r.bounds;
  if (!b || !isInt(b.x) || !isInt(b.y) || !isInt(b.width) || !isInt(b.height)) return null;
  if (!bigEnough({ width: b.width, height: b.height })) return null;
  const background = windowBackground(r.background);
  return { bounds: { x: b.x, y: b.y, width: b.width, height: b.height }, maximized: r.maximized === true, ...(background ? { background } : {}) };
}

/** Lecture du fichier des réglages du poste ; `null` si absent ou inexploitable. */
export function loadWindowState(settingsDir: string): WindowState | null {
  try {
    return parseWindowState(readFileSync(join(settingsDir, WINDOW_STATE_FILE), 'utf8'));
  } catch {
    return null;
  }
}

/** Écriture tout ou rien (fichier provisoire puis renommage) ; un échec n'empêche jamais de fermer. */
export function saveWindowState(settingsDir: string, state: WindowState): boolean {
  const file = join(settingsDir, WINDOW_STATE_FILE);
  const tmp = `${file}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
    renameSync(tmp, file);
    return true;
  } catch {
    return false;
  }
}

function overlap(a: Rect, b: Rect): { width: number; height: number } {
  return {
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)),
  };
}

/**
 * Options de la fenêtre à sa création : taille gardée (bornée à la plus grande zone de travail), position gardée seulement
 * si le haut de la fenêtre reste visible sur l'un des écrans `workAreas` ; sinon taille seule (le système la centre).
 */
export function initialBounds(state: WindowState | null, workAreas: readonly Rect[]): Partial<Rect> & { width: number; height: number } {
  if (!state) return { ...DEFAULT_SIZE };
  const maxW = Math.max(MIN_SIZE.width, ...workAreas.map((a) => a.width));
  const maxH = Math.max(MIN_SIZE.height, ...workAreas.map((a) => a.height));
  const width = Math.min(state.bounds.width, maxW);
  const height = Math.min(state.bounds.height, maxH);
  const titleBar: Rect = { x: state.bounds.x, y: state.bounds.y, width, height: Math.min(VISIBLE_MIN.height, height) };
  const visible = workAreas.some((a) => {
    const o = overlap(titleBar, a);
    return o.width >= VISIBLE_MIN.width && o.height >= Math.min(VISIBLE_MIN.height, titleBar.height);
  });
  return visible ? { x: state.bounds.x, y: state.bounds.y, width, height } : { width, height };
}

/** Fenêtre observée (sous-ensemble de `BrowserWindow`, pour les essais). */
export interface TrackedWindow {
  isDestroyed(): boolean;
  isVisible(): boolean;
  isMaximized(): boolean;
  isMinimized(): boolean;
  isFullScreen(): boolean;
  getNormalBounds(): Rect;
  on(event: 'resize' | 'move' | 'maximize' | 'unmaximize' | 'close', listener: () => void): unknown;
}

/**
 * Suit la fenêtre : état écrit après un redimensionnement ou un déplacement (regroupés sur `delayMs`), à l'agrandissement
 * et à la fermeture. Rend la fonction d'écriture immédiate (fin de session Windows, fermeture de l'application).
 */
export function trackWindowState(win: TrackedWindow, settingsDir: string, delayMs = 500, background?: () => WindowBackground | undefined, arranged?: () => Pick<WindowState, 'bounds' | 'maximized'> | null): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last: WindowState | null = null;
  const snapshot = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (win.isDestroyed()) return;
    // Cachée (lancement à l'ouverture de session, zone de notification), réduite ou en plein écran : l'état n'est pas relu
    // (une fenêtre jamais montrée se dit « non agrandie ») ; le dernier état connu reste, rien n'est écrit sans lui.
    if (!win.isVisible() || win.isMinimized() || win.isFullScreen()) {
      if (last) saveWindowState(settingsDir, last);
      return;
    }
    const shown = background?.();
    // Rangée à côté d'une autre fenêtre (D-1393) : la place d'avant est gardée, pas cette moitié d'écran.
    const place = arranged?.() ?? { bounds: win.getNormalBounds(), maximized: win.isMaximized() };
    const bounds = bigEnough(place.bounds) ? place.bounds : last?.bounds;
    if (!bounds) return;
    last = { bounds, maximized: place.maximized, ...(shown ? { background: shown } : {}) };
    saveWindowState(settingsDir, last);
  };
  const later = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(snapshot, delayMs);
  };
  win.on('resize', later);
  win.on('move', later);
  win.on('maximize', snapshot);
  win.on('unmaximize', snapshot);
  win.on('close', snapshot);
  return snapshot;
}
