/**
 * Ajouter une tâche depuis n'importe quel logiciel (D-747, D-748, UC-16) : touches du raccourci et messages de la petite fenêtre.
 * La petite fenêtre n'a aucun droit d'appel. Elle envoie une phrase au processus principal, qui la remet à la fenêtre de l'application ; c'est
 * elle qui lit la phrase, crée la tâche et répond. Tout message est contrôlé ici, des deux côtés du relais.
 */

/** « T » pour tâche : sur un clavier français, Ctrl + Alt (la touche AltGr) avec T n'écrit aucun signe. */
export const DEFAULT_QUICK_KEYS = 'Ctrl+Alt+T';

const MODIFIERS = ['Ctrl', 'Alt', 'Shift'] as const;
const KEY = /^(?:[A-Z]|\d|F(?:[1-9]|1[0-2]))$/;

/** Forme unique d'un raccourci (« Ctrl+Alt+T »), ou `null` s'il n'est pas permis. */
export function parseQuickKeys(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const words = raw.split('+');
  const key = words.pop()!;
  const held = MODIFIERS.filter((m) => words.includes(m));
  if (held.length !== words.length || !KEY.test(key)) return null;
  return quickKeysProblem(held, key) === null ? [...held, key].join('+') : null;
}

/** Pourquoi ces touches ne conviennent pas ; `null` : elles conviennent. */
export function quickKeysProblem(held: readonly string[], key: string): string | null {
  // Une seule touche de commande prendrait un geste courant de tous les logiciels : Ctrl + C, Alt + F4…
  if (held.length < 2) return 'Gardez deux touches parmi Ctrl, Alt et Maj, puis appuyez sur une lettre, un chiffre ou une touche F1 à F12.';
  if (held.length === 2 && held.includes('Ctrl') && held.includes('Shift') && /^\d$/.test(key)) return 'Ctrl + Maj et un chiffre ouvrent déjà les volets d’un projet dans Project OS.';
  return null;
}

/** Touches écrites pour la personne : « Ctrl + Alt + T ». */
export const quickKeysText = (keys: string): string =>
  keys
    .split('+')
    .map((k) => (k === 'Shift' ? 'Maj' : k))
    .join(' + ');

export interface QuickKeyEvent {
  key: string;
  keyCode: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  getModifierState?(key: string): boolean;
}
export type QuickKeysRead = { kind: 'waiting' } | { kind: 'refused'; why: string } | { kind: 'keys'; keys: string };

/**
 * Touches enfoncées pendant le réglage. `keyCode` et non `code` : c'est la touche que Windows réserve, celle qui porte la lettre sur ce
 * clavier (AZERTY compris).
 */
export function readQuickKeys(e: QuickKeyEvent): QuickKeysRead {
  if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key)) return { kind: 'waiting' };
  if (e.metaKey) return { kind: 'refused', why: 'Les raccourcis avec la touche Windows sont réservés à Windows.' };
  const c = e.keyCode;
  const key = (c >= 48 && c <= 57) || (c >= 65 && c <= 90) ? String.fromCharCode(c) : c >= 112 && c <= 123 ? `F${c - 111}` : null;
  if (key === null) return { kind: 'refused', why: 'Terminez par une lettre, un chiffre ou une touche F1 à F12.' };
  // Windows peut ne plus signaler Ctrl ni Alt quand AltGr écrit un signe.
  const altGr = e.getModifierState?.('AltGraph') === true;
  const held = MODIFIERS.filter((m) => (m === 'Ctrl' ? e.ctrlKey || altGr : m === 'Alt' ? e.altKey || altGr : e.shiftKey));
  // Ctrl + Alt vaut AltGr : le prendre empêcherait d'écrire ce signe (€, @, #…) dans tous les logiciels.
  if (held.includes('Ctrl') && held.includes('Alt') && e.key === 'Dead') return { kind: 'refused', why: 'Sur votre clavier, ces touches écrivent un accent : choisissez-en d’autres.' };
  if (held.includes('Ctrl') && held.includes('Alt') && [...e.key].length === 1 && e.key.toUpperCase() !== key)
    return { kind: 'refused', why: `Sur votre clavier, ces touches écrivent « ${e.key} » : choisissez-en d’autres.` };
  const why = quickKeysProblem(held, key);
  return why === null ? { kind: 'keys', keys: [...held, key].join('+') } : { kind: 'refused', why };
}

/* ------------------------------------------------------------------ messages */

export const QUICK_TEXT_MAX = 500;
const REFUSED_MAX = 20;

/** De la petite fenêtre au processus principal. */
export type FromQuickWindow =
  | { kind: 'ready' }
  | { kind: 'close' }
  /** Phrase en cours : mise à l'abri si l'Espace de travail se verrouille. */
  | { kind: 'text'; text: string }
  | { kind: 'add'; id: number; text: string; refused: string[] };

/** Ce qu'il faut pour montrer comment la phrase est comprise. */
export interface QuickContextView {
  today: string;
  projects: { id: string; name: string; code: string | null }[];
  people: string[];
  theme: 'light' | 'dark';
  textSize: string | null;
  /** Phrase en cours connue de l'application : rendue à une petite fenêtre refaite. */
  draft: string;
}
export type QuickDone = { id: number; ok: true; text: string; missed: string[] } | { id: number; ok: false; why: string };

/** De la fenêtre de l'application au processus principal. */
export type FromQuickHost = { kind: 'context'; context: QuickContextView } | { kind: 'done'; done: QuickDone };
/** Du processus principal à la fenêtre de l'application ; `open` demande un contexte frais. */
export type ToQuickHost = { kind: 'open' } | Extract<FromQuickWindow, { kind: 'text' | 'add' }>;
/** Du processus principal à la petite fenêtre. */
export type ToQuickWindow = { kind: 'show'; context: QuickContextView } | { kind: 'done'; done: QuickDone };

type Bag = Record<string, unknown>;
const bag = (raw: unknown): Bag | null => (typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Bag) : null);
const isText = (v: unknown, max = QUICK_TEXT_MAX): v is string => typeof v === 'string' && v.length <= max;
const isTexts = (v: unknown, count: number): v is string[] => Array.isArray(v) && v.length <= count && v.every((x) => isText(x));
const isId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** Message de la petite fenêtre, réduit aux champs connus ; `null` : ignoré. */
export function parseFromQuickWindow(raw: unknown): FromQuickWindow | null {
  const m = bag(raw);
  if (m?.kind === 'ready' || m?.kind === 'close') return { kind: m.kind };
  if (m?.kind === 'text' && isText(m.text)) return { kind: 'text', text: m.text };
  if (m?.kind === 'add' && isId(m.id) && isText(m.text) && isTexts(m.refused, REFUSED_MAX)) return { kind: 'add', id: m.id, text: m.text, refused: [...m.refused] };
  return null;
}

const NAMES_MAX = 20_000;
function parseContext(raw: unknown): QuickContextView | null {
  const c = bag(raw);
  if (!c || typeof c.today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(c.today) || !Array.isArray(c.projects) || c.projects.length > NAMES_MAX || !isTexts(c.people, NAMES_MAX)) return null;
  const projects = c.projects.map((x) => {
    const p = bag(x);
    return p && isText(p.id) && isText(p.name) && (p.code === null || isText(p.code)) ? { id: p.id, name: p.name, code: p.code as string | null } : null;
  });
  if (projects.some((p) => p === null)) return null;
  return { today: c.today, projects: projects as QuickContextView['projects'], people: [...c.people], theme: c.theme === 'dark' ? 'dark' : 'light', textSize: isText(c.textSize, 20) ? c.textSize : null, draft: isText(c.draft) ? c.draft : '' };
}

/** Message de la fenêtre de l'application, réduit aux champs connus ; `null` : ignoré. */
export function parseFromQuickHost(raw: unknown): FromQuickHost | null {
  const m = bag(raw);
  if (m?.kind === 'context') {
    const context = parseContext(m.context);
    return context && { kind: 'context', context };
  }
  const d = m?.kind === 'done' ? bag(m.done) : null;
  if (!d || !isId(d.id)) return null;
  if (d.ok === true && isText(d.text, 2000) && isTexts(d.missed, 10)) return { kind: 'done', done: { id: d.id, ok: true, text: d.text, missed: [...d.missed] } };
  if (d.ok === false && isText(d.why, 4000)) return { kind: 'done', done: { id: d.id, ok: false, why: d.why } };
  return null;
}

/** Attentes avant de croire les touches prises : Project OS relancé aussitôt fermé les trouve encore tenues par lui-même un instant. */
const RETRY_WAITS_MS = [1_000, 4_000, 10_000];

/** État du raccourci ; touches refusées, il est redemandé quelques fois, et chaque lecture essaie de les reprendre. */
export async function settledShortcut<T extends { state: string }>(read: () => Promise<T>, waits: readonly number[] = RETRY_WAITS_MS): Promise<T> {
  let now = await read();
  for (const ms of waits) {
    if (now.state !== 'taken') break;
    await new Promise((done) => setTimeout(done, ms));
    now = await read();
  }
  return now;
}
