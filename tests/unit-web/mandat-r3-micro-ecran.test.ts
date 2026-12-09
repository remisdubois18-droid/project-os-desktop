/**
 * Mandat D-288, tranche r3-micro (RD-1b ; D-304) — écran du test du micro, sans navigateur :
 * - vue statique : « Rien n’est enregistré », voyant, barre de niveau avec son état écrit (jamais la couleur seule),
 *   compte à rebours, **Arrêter le test**, refus dits, indisponibilité dite ; aucun « (s) » ;
 * - contrôleur avec de faux périphériques : départ, niveau, échéance, arrêt, refus du système, refus du service,
 *   démontage ; le micro est rendu à chaque fin (pistes arrêtées, analyseur fermé, garde désarmée) ; une seule annonce au
 *   début et une à la fin ;
 * - intégration au panneau Transcription : étape « Source du son », indisponible pendant une capture.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MicrophoneTestState } from '../../src/core/contracts/api/recordings';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
const queue: { results: unknown[]; index: number } = { results: [], index: 0 };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: queue.results[queue.index++], error: null, loading: false, reload: () => undefined }),
}));

const { MicrophoneTestView, MIC_TEST_IDLE, MIC_TEST_TEXTS, createMicrophoneTest, microphoneRefusal, createMicTestStore, microphoneTestStore } = await import('../../src/renderer/features/recordings/MicrophoneTest');
const { MeetingRecordingPanel } = await import('../../src/renderer/features/recordings/MeetingRecordingPanel');
const { TranscriptionPanel } = await import('../../src/renderer/features/recordings/TranscriptionPanel');
type View = Parameters<typeof MicrophoneTestView>[0]['view'];

const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/\s+/g, ' ');
const noop = () => undefined;
const render = (view: View, disabledReason: string | null = null) => renderToStaticMarkup(h(MicrophoneTestView, { view, disabledReason, onStart: noop, onStop: noop }));

beforeEach(() => {
  queue.results = [];
  queue.index = 0;
});

describe('r3-micro — vue du test du micro', () => {
  it('au repos : bouton « Tester le micro », « Rien n’est enregistré », 30 secondes au plus, sans accord', () => {
    const html = render(MIC_TEST_IDLE);
    expect(html).toMatch(/<button[^>]*>Tester le micro<\/button>/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro/);
    expect(strip(html)).toContain('Rien n’est enregistré : seul le niveau du son est montré, 30 secondes au plus.');
    expect(html).not.toContain('Arrêter le test');
    expect(html).toContain('aria-live="polite"');
  });

  it('indisponible (capture en cours) : bouton grisé et la raison dite près du bouton', () => {
    const html = render(MIC_TEST_IDLE, 'Une capture du micro est en cours : le test est indisponible pendant une capture.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro<\/button>/);
    expect(strip(html)).toContain('Une capture du micro est en cours : le test est indisponible pendant une capture.');
  });

  it('pendant le test : voyant, barre de niveau avec état écrit, compte à rebours, « Arrêter le test » ; aucun « (s) »', () => {
    const view: View = { phase: 'running', remaining: 12, level: 0.3, state: 'bon', error: null, announce: MIC_TEST_TEXTS.started };
    const html = render(view);
    const text = strip(html);
    expect(text).toContain('Micro ouvert pour un test — rien n’est enregistré');
    expect(html).toMatch(/role="meter"[^>]*aria-valuenow="83"[^>]*aria-valuetext="Bon"/); // RMS 0,3 ≈ −10 dBFS sur l'échelle −60 à 0
    expect(html).toMatch(/<strong data-mic-level="bon">Bon<\/strong>/);
    expect(text).toContain('Niveau bon : votre voix est bien reçue.');
    expect(text).toContain('Arrêt automatique dans 12 secondes.');
    expect(html).toMatch(/<button[^>]*>Arrêter le test<\/button>/);
    expect(html).not.toContain('Tester le micro');
    expect(text).toContain(MIC_TEST_TEXTS.started);
    expect(strip(render({ ...view, remaining: 1, level: 0.02, state: 'faible' }))).toContain('Arrêt automatique dans 1 seconde.');
    expect(render({ ...view, level: 0, state: 'aucun son' })).toMatch(/aria-valuetext="Aucun son"/);
    for (const s of [html, render(MIC_TEST_IDLE), render({ ...view, remaining: 1 })]) expect(strip(s)).not.toContain('(s)');
  });

  it('refus : message en alerte ; refus du système en français', () => {
    const html = render({ ...MIC_TEST_IDLE, error: 'Aucun micro n’est branché ou reconnu sur ce poste.' });
    expect(html).toMatch(/role="alert"[^>]*>Aucun micro n’est branché ou reconnu sur ce poste\.<\/p>/);
    expect(microphoneRefusal({ name: 'NotAllowedError', message: 'Permission denied' })).toBe(
      'Le micro est refusé par le système : autorisez l’accès au micro pour Project OS dans les réglages de confidentialité, puis réessayez.',
    );
    expect(microphoneRefusal({ name: 'NotFoundError' })).toBe('Aucun micro n’est branché ou reconnu sur ce poste.');
    expect(microphoneRefusal({ name: 'NotReadableError' })).toBe('Le micro ne répond pas ou est déjà utilisé par une autre application.');
    // Repli : une phrase fixe, jamais le message brut du navigateur.
    expect(microphoneRefusal(new Error('Could not start audio source'))).toBe('Le micro est indisponible sur ce poste : vérifiez qu’il est branché et autorisé, puis réessayez.');
    expect(microphoneRefusal(undefined)).toBe('Le micro est indisponible sur ce poste : vérifiez qu’il est branché et autorisé, puis réessayez.');
  });
});

/** Faux périphériques : horloge, minuterie, flux et analyseur observables. */
function harness(opts: { until?: (now: number) => string; startError?: Error; mediaError?: unknown; rms?: () => number; store?: ReturnType<typeof createMicTestStore> } = {}) {
  let now = 1_000_000;
  let tick: (() => void) | null = null;
  const tracks = [{ stopped: false, onEnded: null as null | (() => void), stop() { this.stopped = true; }, addEventListener(_: 'ended', fn: () => void) { this.onEnded = fn; } }];
  const analyser = { closed: false, rms: opts.rms ?? (() => 0.3), close() { this.closed = true; } };
  const calls: string[] = [];
  const views: View[] = [];
  let resolveMedia: ((s: unknown) => void) | null = null;
  const deps = {
    start: vi.fn(async (): Promise<MicrophoneTestState> => {
      calls.push('start');
      if (opts.startError) throw opts.startError;
      return { testId: 'test-1', until: (opts.until ?? ((n) => new Date(n + 30_000).toISOString()))(now) };
    }),
    stop: vi.fn(async (id: string) => {
      calls.push(`stop:${id}`);
    }),
    getUserMedia: vi.fn(() => {
      calls.push('getUserMedia');
      if (opts.mediaError) return Promise.reject(opts.mediaError);
      return new Promise<{ getTracks(): typeof tracks }>((resolve) => {
        resolveMedia = resolve as (s: unknown) => void;
        resolve({ getTracks: () => tracks });
      });
    }),
    analyse: vi.fn(() => analyser),
    now: () => now,
    every: (_ms: number, fn: () => void) => {
      tick = fn;
      return () => {
        tick = null;
      };
    },
    onChange: (v: View) => views.push(v),
    store: opts.store ?? createMicTestStore(),
  };
  const ctl = createMicrophoneTest(deps);
  return {
    ctl,
    deps,
    tracks,
    analyser,
    calls,
    views,
    advance(ms: number) {
      now += ms;
      tick?.();
    },
    get ticking() {
      return tick !== null;
    },
    resolveMedia: () => resolveMedia,
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const announces = (views: readonly View[]) => [...new Set(views.map((v) => v.announce).filter(Boolean))];

describe('r3-micro — contrôleur du test (faux micro)', () => {
  it('départ : service puis micro ; niveau « bon » ; compte à rebours ; échéance à 30 s : micro rendu, une annonce de début et une de fin', async () => {
    const t = harness();
    await t.ctl.start();
    expect(t.calls).toEqual(['start', 'getUserMedia']);
    expect(t.ctl.view()).toMatchObject({ phase: 'running', remaining: 30, announce: MIC_TEST_TEXTS.started });
    t.advance(100);
    expect(t.ctl.view()).toMatchObject({ state: 'bon', remaining: 30 });
    expect(t.ctl.view().level).toBeCloseTo(0.3, 5);
    t.advance(17_900);
    expect(t.ctl.view().remaining).toBe(12);
    t.advance(11_999);
    expect(t.ctl.view().phase).toBe('running');
    expect(t.tracks[0]!.stopped).toBe(false);
    t.advance(1);
    await flush();
    expect(t.ctl.view()).toMatchObject({ phase: 'ended', announce: MIC_TEST_TEXTS.expired, error: null });
    expect(t.tracks[0]!.stopped).toBe(true);
    expect(t.analyser.closed).toBe(true);
    expect(t.calls).toEqual(['start', 'getUserMedia', 'stop:test-1']);
    expect(t.ticking).toBe(false);
    expect(announces(t.views)).toEqual([MIC_TEST_TEXTS.started, MIC_TEST_TEXTS.expired]);
  });

  it('niveau faible, puis aucun son (retombée progressive, état écrit)', async () => {
    let rms = 0.02;
    const t = harness({ rms: () => rms });
    await t.ctl.start();
    t.advance(100);
    expect(t.ctl.view().state).toBe('faible');
    rms = 0;
    for (let i = 0; i < 40; i++) t.advance(100);
    expect(t.ctl.view().state).toBe('aucun son');
  });

  it('« Arrêter le test » : micro rendu aussitôt, garde désarmée, annonce de fin', async () => {
    const t = harness();
    await t.ctl.start();
    t.advance(2_000);
    await t.ctl.stop();
    expect(t.tracks[0]!.stopped).toBe(true);
    expect(t.analyser.closed).toBe(true);
    expect(t.calls.at(-1)).toBe('stop:test-1');
    expect(t.ctl.view()).toMatchObject({ phase: 'ended', announce: MIC_TEST_TEXTS.ended });
    await t.ctl.stop(); // second arrêt : sans effet
    expect(t.calls.filter((c) => c.startsWith('stop'))).toHaveLength(1);
  });

  it('jamais plus de 30 secondes, même si le service rendait une échéance plus lointaine', async () => {
    const t = harness({ until: (n) => new Date(n + 120_000).toISOString() });
    await t.ctl.start();
    expect(t.ctl.view().remaining).toBe(30);
    t.advance(30_000);
    await flush();
    expect(t.ctl.view().phase).toBe('ended');
    expect(t.tracks[0]!.stopped).toBe(true);
  });

  it('micro refusé par le système : garde désarmée aussitôt, refus dit ; micro absent : refus dit', async () => {
    const t = harness({ mediaError: { name: 'NotAllowedError', message: 'Permission denied' } });
    await t.ctl.start();
    expect(t.calls).toEqual(['start', 'getUserMedia', 'stop:test-1']);
    expect(t.ctl.view()).toMatchObject({ phase: 'idle', error: expect.stringMatching(/^Le micro est refusé par le système/) });
    const u = harness({ mediaError: { name: 'NotFoundError' } });
    await u.ctl.start();
    expect(u.ctl.view().error).toBe('Aucun micro n’est branché ou reconnu sur ce poste.');
  });

  it('refus du service (capture en cours) : message dit, le micro n’est jamais demandé', async () => {
    const t = harness({ startError: new Error('Une autre capture utilise déjà le micro : le test est refusé pendant une capture.') });
    await t.ctl.start();
    expect(t.deps.getUserMedia).not.toHaveBeenCalled();
    expect(t.ctl.view()).toMatchObject({ phase: 'idle', error: 'Une autre capture utilise déjà le micro : le test est refusé pendant une capture.' });
  });

  it('micro débranché pendant le test : fin dite, micro rendu', async () => {
    const t = harness();
    await t.ctl.start();
    t.tracks[0]!.onEnded?.();
    await flush();
    expect(t.ctl.view()).toMatchObject({ phase: 'ended', error: MIC_TEST_TEXTS.trackEnded });
    expect(t.calls.at(-1)).toBe('stop:test-1');
  });

  it('démontage pendant le test : micro rendu, plus aucune mise à jour de l’écran', async () => {
    const t = harness();
    await t.ctl.start();
    const n = t.views.length;
    t.ctl.dispose();
    await flush();
    expect(t.tracks[0]!.stopped).toBe(true);
    expect(t.analyser.closed).toBe(true);
    expect(t.calls.at(-1)).toBe('stop:test-1');
    expect(t.views).toHaveLength(n);
    await t.ctl.start(); // après démontage : rien
    expect(t.calls.filter((c) => c === 'start')).toHaveLength(1);
  });

  it('démontage pendant la réponse du service : le micro du système n’est jamais demandé, la garde est désarmée', async () => {
    const t = harness();
    const p = t.ctl.start();
    t.ctl.dispose();
    await p;
    await flush();
    expect(t.deps.getUserMedia).not.toHaveBeenCalled();
    expect(t.calls).toEqual(['start', 'stop:test-1']);
  });

  it('démontage pendant l’ouverture du micro : le flux arrivé ensuite est rendu aussitôt', async () => {
    const t = harness();
    t.deps.getUserMedia.mockImplementationOnce(() => {
      t.calls.push('getUserMedia');
      t.ctl.dispose();
      return Promise.resolve({ getTracks: () => t.tracks });
    });
    await t.ctl.start();
    await flush();
    expect(t.tracks[0]!.stopped).toBe(true);
    expect(t.analyser.closed).toBe(true);
    expect(t.calls.at(-1)).toBe('stop:test-1');
  });
});

describe('r3-micro — panneau Transcription, étape « Source du son »', () => {
  const state = (captures: { status: string }[]) => ({ notice: null, recordingConsent: null, recordings: [], captures: captures.map((c, i) => ({ id: `c${i}`, recordingId: null, gaps: null, ...c })) });
  const ctx = (over: Record<string, unknown> = {}) => ({ meetingId: 'm1', editable: true, project: { project: { id: 'p1', status: 'active' } }, ...over });
  const panel = (captures: { status: string }[], over: Record<string, unknown> = {}) => {
    queue.results = [state(captures), null, { prepare: false, notice: false, write: true, micTest: true }];
    queue.index = 0;
    return renderToStaticMarkup(h(TranscriptionPanel, { ctx: ctx(over) as never }));
  };

  it('le bouton « Tester le micro » est dans l’étape « Source du son », disponible sans accord', () => {
    const html = panel([]);
    const step = html.slice(html.indexOf('data-step="source"'));
    expect(step).toMatch(/<button[^>]*>Tester le micro<\/button>/);
    expect(step).not.toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro/);
  });

  it('relance 1 (R2) : compte sans droit et réunion annulée : bouton indisponible, et la raison dite', () => {
    queue.results = [state([]), null, { prepare: false, notice: false, write: true, micTest: false }];
    queue.index = 0;
    const noRight = renderToStaticMarkup(h(TranscriptionPanel, { ctx: ctx() as never }));
    expect(noRight).toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro<\/button>/);
    expect(strip(noRight)).toContain('Votre compte ne peut pas utiliser le micro pour cette réunion.');
    const cancelled = panel([], { editable: false });
    expect(cancelled).toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro<\/button>/);
    expect(strip(cancelled)).toContain('Réunion annulée : le test du micro est indisponible.');
  });

  it('pendant une capture (en cours ou en pause) : indisponible, et dit pourquoi ; projet clôturé : indisponible', () => {
    for (const status of ['active', 'paused']) {
      const html = panel([{ status }]);
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro<\/button>/);
      expect(strip(html)).toContain('Une capture du micro est en cours : le test est indisponible pendant une capture.');
    }
    const closed = panel([], { project: { project: { id: 'p1', status: 'closed' } } });
    expect(strip(closed)).toContain('Projet clôturé : le test du micro est indisponible.');
  });
});

describe('r3-micro, relance 1 (R1) — un seul état du test pour toute la fenêtre', () => {
  it('deux composants ensemble : test lancé depuis l’un → actif pour la fenêtre ; fin → au repos', async () => {
    const store = createMicTestStore();
    const changes: boolean[] = [];
    store.subscribe(() => changes.push(store.isActive()));
    const a = harness({ store });
    const b = harness({ store });
    expect(store.isActive()).toBe(false);
    await a.ctl.start();
    expect(store.isActive()).toBe(true);
    expect(b.ctl.view().phase).toBe('idle'); // l'autre composant n'a rien lancé, mais la fenêtre sait qu'un test court
    await a.ctl.stop();
    expect(store.isActive()).toBe(false);
    expect(changes).toEqual([true, false]);
  });

  it('démontage pendant un test → au repos (le bouton n’est jamais laissé grisé) ; échec du départ → au repos ; échéance → au repos', async () => {
    const store = createMicTestStore();
    const a = harness({ store });
    await a.ctl.start();
    a.ctl.dispose();
    expect(store.isActive()).toBe(false);
    const refused = harness({ store, startError: new Error('Une autre capture utilise déjà le micro : le test est refusé pendant une capture.') });
    await refused.ctl.start();
    expect(store.isActive()).toBe(false);
    const denied = harness({ store, mediaError: { name: 'NotAllowedError' } });
    await denied.ctl.start();
    expect(store.isActive()).toBe(false);
    const timed = harness({ store });
    await timed.ctl.start();
    expect(store.isActive()).toBe(true);
    timed.advance(30_000);
    await flush();
    expect(store.isActive()).toBe(false);
  });

  it('changement de réunion pendant un test (démontage puis nouveau contrôleur) : au repos, le test de la réunion d’avant est arrêté', async () => {
    const store = createMicTestStore();
    const first = harness({ store });
    await first.ctl.start();
    first.ctl.dispose(); // nettoyage de l'effet sur `meetingId`
    await flush();
    expect(first.calls.at(-1)).toBe('stop:test-1');
    const second = harness({ store });
    expect(second.ctl.view()).toEqual(MIC_TEST_IDLE);
    expect(store.isActive()).toBe(false);
  });

  const consentState = { notice: { purpose: 'x' }, recordingConsent: { at: '2026-12-10T08:00:00.000Z', byName: 'Claire' }, recordings: [], captures: [] };
  const ctxOf = () => ({ meetingId: 'm1', editable: true, project: { project: { id: 'p1', status: 'active' } } });

  it('« Démarrer l’enregistrement » du panneau d’enregistrement indisponible pendant un test, même accord en vigueur, avec la raison', () => {
    const render = () => {
      queue.results = [consentState];
      queue.index = 0;
      return renderToStaticMarkup(h(MeetingRecordingPanel, { ctx: ctxOf() as never }));
    };
    expect(render()).toMatch(/<button[^>]*>Démarrer l’enregistrement<\/button>/);
    expect(render()).not.toMatch(/<button[^>]*disabled=""[^>]*>Démarrer l’enregistrement<\/button>/);
    const owner = {};
    microphoneTestStore.set(owner, true);
    try {
      const html = render();
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*title="Arrêtez le test du micro avant de démarrer l’enregistrement\."[^>]*>Démarrer l’enregistrement<\/button>/);
    } finally {
      microphoneTestStore.set(owner, false);
    }
    expect(render()).not.toMatch(/<button[^>]*disabled=""[^>]*>Démarrer l’enregistrement<\/button>/);
  });

  it('panneau Transcription : test en cours ailleurs → raison dite et « Démarrer l’enregistrement » indisponible', () => {
    const owner = {};
    microphoneTestStore.set(owner, true);
    try {
      queue.results = [{ ...consentState }, null, { prepare: false, notice: false, write: true, micTest: true }, consentState];
      queue.index = 0;
      const html = renderToStaticMarkup(h(TranscriptionPanel, { ctx: ctxOf() as never }));
      expect(strip(html)).toContain('Arrêtez le test du micro avant de démarrer l’enregistrement.');
      expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Démarrer l’enregistrement<\/button>/);
    } finally {
      microphoneTestStore.set(owner, false);
    }
  });
});
