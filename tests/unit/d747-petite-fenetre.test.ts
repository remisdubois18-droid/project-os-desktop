/** D-747, D-748 : touches permises, messages contrôlés, et règles du raccourci (pris, coupé, changé, Espace de travail verrouillé). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_QUICK_KEYS, parseFromQuickHost, parseFromQuickWindow, parseQuickKeys, quickKeysText, readQuickKeys, settledShortcut, type QuickContextView, type ToQuickHost, type ToQuickWindow } from '../../src/core/ui/quick-window';
import { QUICK_CONTEXT_WAIT_MS, QUICK_WISH_MS, QuickWindow, readQuickSettings, type QuickSettings } from '../../src/main/quick-window';

describe('touches', () => {
  const press = (key: string, keyCode: number, held = '') => readQuickKeys({ key, keyCode, ctrlKey: held.includes('c'), altKey: held.includes('a'), shiftKey: held.includes('s'), metaKey: held.includes('w') });

  it('une forme unique, deux touches de commande au moins', () => {
    expect(parseQuickKeys(DEFAULT_QUICK_KEYS)).toBe(DEFAULT_QUICK_KEYS);
    expect(parseQuickKeys('Shift+Ctrl+F9')).toBe('Ctrl+Shift+F9');
    for (const bad of ['T', 'Ctrl+C', 'Alt+F4', 'Ctrl+Ctrl+T', 'Ctrl+Alt', 'Ctrl+Alt+Delete', 'Ctrl+Alt+F13', 'Super+Alt+T', 'Ctrl+Shift+3', '', null, 4]) expect(parseQuickKeys(bad), String(bad)).toBeNull();
    expect(quickKeysText('Ctrl+Shift+F9')).toBe('Ctrl + Maj + F9');
  });

  it('lit les touches enfoncées, et explique un refus', () => {
    expect(press('Control', 17, 'c')).toEqual({ kind: 'waiting' });
    expect(press('t', 84, 'ca')).toEqual({ kind: 'keys', keys: 'Ctrl+Alt+T' });
    expect(press('F9', 120, 'cs')).toEqual({ kind: 'keys', keys: 'Ctrl+Shift+F9' });
    expect(press(' ', 32, 'ca')).toMatchObject({ kind: 'refused' });
    expect(press('€', 69, 'ca')).toMatchObject({ kind: 'refused', why: expect.stringContaining('€') });
    expect(press('Dead', 50, 'ca')).toMatchObject({ kind: 'refused', why: expect.stringContaining('accent') });
    // Windows : AltGr qui écrit un signe, sans Ctrl ni Alt signalés.
    expect(readQuickKeys({ key: '€', keyCode: 69, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, getModifierState: (k) => k === 'AltGraph' })).toMatchObject({ why: expect.stringContaining('€') });
    expect(press('c', 67, 'c')).toMatchObject({ kind: 'refused' });
    expect(press('t', 84, 'caw')).toMatchObject({ kind: 'refused' });
    expect(press('Delete', 46, 'ca')).toMatchObject({ kind: 'refused' });
  });

  it('réglage absent ou illisible : actif, avec les touches de départ', () => {
    expect(readQuickSettings(undefined)).toEqual({ enabled: true, keys: DEFAULT_QUICK_KEYS });
    expect(readQuickSettings({ enabled: false, keys: 'Ctrl+C' })).toEqual({ enabled: false, keys: DEFAULT_QUICK_KEYS });
  });
});

const context: QuickContextView = { today: '2026-12-27', projects: [{ id: 'p1', name: 'Nouveau site', code: null }], people: ['Nadia Benali'], theme: 'light', textSize: null, draft: '' };

describe('messages', () => {
  it('ne garde que les champs connus, et ignore le reste', () => {
    expect(parseFromQuickWindow({ kind: 'add', id: 1, text: 'x', refused: [], method: 'projects.delete' })).toEqual({ kind: 'add', id: 1, text: 'x', refused: [] });
    for (const bad of [null, 'close', { kind: 'open' }, { kind: 'text' }, { kind: 'text', text: 'x'.repeat(501) }, { kind: 'add', id: -1, text: 'x', refused: [] }, { kind: 'add', id: 1, text: 'x', refused: [4] }]) expect(parseFromQuickWindow(bad)).toBeNull();
    expect(parseFromQuickHost({ kind: 'context', context: { ...context, secret: 1 } })).toEqual({ kind: 'context', context });
    expect(parseFromQuickHost({ kind: 'context', context: { ...context, projects: [{ id: 1 }] } })).toBeNull();
    expect(parseFromQuickHost({ kind: 'context', context: { ...context, today: '' } })).toBeNull();
    expect(parseFromQuickHost({ kind: 'done', done: { id: 1, ok: false, why: 'non' } })).toEqual({ kind: 'done', done: { id: 1, ok: false, why: 'non' } });
  });
});

describe('raccourci et petite fenêtre', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function setup(stored: Partial<QuickSettings> = {}) {
    const w = {
      settings: { enabled: true, keys: DEFAULT_QUICK_KEYS, ...stored } as QuickSettings,
      busy: new Set<string>(),
      held: new Map<string, () => void>(),
      suspended: false,
      open: true,
      hostThere: true,
      host: [] as ToQuickHost[],
      sent: [] as ToQuickWindow[],
      log: [] as string[],
    };
    const quick = new QuickWindow({
      shortcuts: {
        register: (keys, pressed) => (w.busy.has(keys) || w.held.has(keys) ? false : (w.held.set(keys, pressed), true)),
        unregister: (keys) => void w.held.delete(keys),
        setSuspended: (s) => void (w.suspended = s),
      },
      read: () => w.settings,
      write: (next) => void (w.settings = next),
      window: { prepare: () => void w.log.push('prepare'), show: () => void w.log.push('show'), hide: () => void w.log.push('hide'), destroy: () => void w.log.push('destroy'), send: (m) => void w.sent.push(m) },
      workspaceOpen: () => w.open,
      tellHost: (m) => w.hostThere && (w.host.push(m), true),
      showMainWindow: () => void w.log.push('main'),
      now: () => Date.now(),
    });
    return { w, quick };
  }

  it('appui : contexte demandé, puis la petite fenêtre se montre une fois sa page prête', () => {
    const { w, quick } = setup();
    expect(quick.apply()).toEqual({ enabled: true, keys: DEFAULT_QUICK_KEYS, state: 'on' });
    w.held.get(DEFAULT_QUICK_KEYS)!();
    expect(w.host).toEqual([{ kind: 'open' }]);
    quick.fromHost({ kind: 'context', context });
    expect(w.log).toEqual(['prepare']);
    quick.fromWindow({ kind: 'ready' });
    expect(w.sent).toEqual([{ kind: 'show', context }]);
    expect(w.log).toEqual(['prepare', 'show']);
    // Un contexte que personne n'attend n'ouvre rien.
    quick.fromHost({ kind: 'context', context });
    expect(w.sent).toHaveLength(1);
    vi.advanceTimersByTime(QUICK_CONTEXT_WAIT_MS * 2);
    expect(w.log).not.toContain('main');
  });

  it('sans réponse de l’application, sa fenêtre est montrée, et une réponse tardive n’ouvre rien', () => {
    const { w, quick } = setup();
    quick.pressed();
    vi.advanceTimersByTime(QUICK_CONTEXT_WAIT_MS);
    expect(w.log).toEqual(['prepare', 'main']);
    quick.fromWindow({ kind: 'ready' });
    quick.fromHost({ kind: 'context', context });
    expect(w.sent).toEqual([]);
  });

  it('page de la petite fenêtre muette : la fenêtre de Project OS est montrée quand même', () => {
    const { w, quick } = setup();
    quick.pressed();
    quick.fromHost({ kind: 'context', context });
    vi.advanceTimersByTime(QUICK_CONTEXT_WAIT_MS);
    expect(w.log).toEqual(['prepare', 'main']);
    quick.fromWindow({ kind: 'ready' });
    expect(w.sent).toEqual([]);
  });

  it('Espace de travail verrouillé : aucune petite fenêtre, Project OS au premier plan, appui repris après le mot de passe', () => {
    const { w, quick } = setup();
    w.open = false;
    quick.pressed();
    expect(w.log).toEqual(['main']);
    expect(w.host).toEqual([]);
    w.open = true;
    quick.hostReady();
    expect(w.host).toEqual([{ kind: 'open' }]);
    // Une seule fois, et pas longtemps après.
    quick.hostReady();
    expect(w.host).toHaveLength(1);
    w.open = false;
    quick.pressed();
    vi.advanceTimersByTime(QUICK_WISH_MS + 1);
    w.open = true;
    quick.hostReady();
    expect(w.host).toHaveLength(1);
  });

  it('verrouillage pendant la saisie : la petite fenêtre est détruite, et rien ne passe plus', () => {
    const { w, quick } = setup();
    quick.pressed();
    quick.fromHost({ kind: 'context', context });
    quick.fromWindow({ kind: 'ready' });
    quick.fromWindow({ kind: 'text', text: 'Appeler Paul' });
    expect(w.host.at(-1)).toEqual({ kind: 'text', text: 'Appeler Paul' });
    w.open = false;
    quick.closed();
    expect(w.log.at(-1)).toBe('destroy');
    const before = w.sent.length;
    quick.fromHost({ kind: 'context', context });
    quick.fromHost({ kind: 'done', done: { id: 1, ok: true, text: 'x', missed: [] } });
    expect(w.sent).toHaveLength(before);
  });

  it('ajout demandé quand l’application ne répond pas : un refus, jamais un silence', () => {
    const { w, quick } = setup();
    quick.fromWindow({ kind: 'ready' });
    w.hostThere = false;
    quick.fromWindow({ kind: 'add', id: 3, text: 'x', refused: [] });
    expect(w.sent).toEqual([{ kind: 'done', done: expect.objectContaining({ id: 3, ok: false }) }]);
  });

  it('refus arrivé fenêtre cachée : elle se remontre ; un ajout réussi ne la remontre pas', () => {
    const { w, quick } = setup();
    quick.fromWindow({ kind: 'ready' });
    quick.fromHost({ kind: 'done', done: { id: 1, ok: true, text: 'x', missed: [] } });
    expect(w.log).toEqual([]);
    quick.fromHost({ kind: 'done', done: { id: 2, ok: false, why: 'non' } });
    expect(w.log).toEqual(['show']);
  });

  it('déjà pris au démarrage : dit, puis repris quand l’autre logiciel a rendu les touches', () => {
    const { w, quick } = setup();
    w.busy.add(DEFAULT_QUICK_KEYS);
    expect(quick.apply().state).toBe('taken');
    w.busy.clear();
    expect(quick.apply().state).toBe('on');
  });

  it('changer : de nouvelles touches prises ailleurs sont refusées et l’ancien raccourci reste', () => {
    const { w, quick } = setup();
    quick.apply();
    w.busy.add('Ctrl+Alt+J');
    expect(() => quick.set({ keys: 'Ctrl+Alt+J' })).toThrow(/déjà pris/);
    expect([...w.held.keys()]).toEqual([DEFAULT_QUICK_KEYS]);
    expect(w.settings.keys).toBe(DEFAULT_QUICK_KEYS);
    expect(() => quick.set({ keys: 'Ctrl+C' })).toThrow(/pas permis/);
    expect(quick.set({ keys: 'Shift+Ctrl+K' })).toEqual({ enabled: true, keys: 'Ctrl+Shift+K', state: 'on' });
    expect([...w.held.keys()]).toEqual(['Ctrl+Shift+K']);
  });

  it('couper rend les touches, et rallumer les reprend ; le choix des touches suspend le raccourci', () => {
    const { w, quick } = setup();
    quick.apply();
    quick.hold(true);
    expect(w.suspended).toBe(true);
    expect(quick.set({ enabled: false }).state).toBe('off');
    expect([w.suspended, w.held.size]).toEqual([false, 0]);
    // La phrase commencée n'est pas perdue : la fenêtre est cachée, pas détruite.
    expect(w.log).toEqual(['hide']);
    quick.hold(true);
    quick.hostReady();
    expect(w.suspended).toBe(false);
    expect(quick.set({ enabled: true }).state).toBe('on');
    quick.dispose();
    expect(w.held.size).toBe(0);
  });
});

describe('touches trouvées prises au lancement', () => {
  const answers = (...states: string[]) => vi.fn(async () => ({ state: states.length > 1 ? states.shift()! : states[0]! }));

  it('Project OS relancé aussitôt fermé les reprend sans rien dire ; un vrai autre logiciel est annoncé', async () => {
    const freed = answers('taken', 'taken', 'on');
    expect(await settledShortcut(freed, [0, 0, 0])).toEqual({ state: 'on' });
    expect(freed).toHaveBeenCalledTimes(3);
    const held = answers('taken');
    expect(await settledShortcut(held, [0, 0, 0])).toEqual({ state: 'taken' });
    expect(held).toHaveBeenCalledTimes(4);
    const off = answers('off');
    expect(await settledShortcut(off, [0, 0, 0])).toEqual({ state: 'off' });
    expect(off).toHaveBeenCalledTimes(1);
  });
});
