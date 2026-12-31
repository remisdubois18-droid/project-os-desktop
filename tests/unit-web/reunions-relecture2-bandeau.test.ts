/**
 * G-reunions-1 (UC-30) : bandeau de l'enregistrement en cours, posé en tête de tout écran, et sorties qui coupent forcément le micro
 * (fermer la fenêtre, changer d'Espace de travail) : une question d'abord, puis arrêt et son gardé.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfirmRequest } from '../../src/renderer/components/confirm-dialog';

const askConfirm = vi.fn<(r: ConfirmRequest) => Promise<boolean>>();
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm: (r: ConfirmRequest) => askConfirm(r) }));

const { runBeforeClose } = await import('../../src/renderer/components/before-close');
const { handleCloseRequest, registerClosePresenter, presenterRefusesLock } = await import('../../src/renderer/components/leave-guard');
const { captureExitQuestion, endBeforeExit, guardCaptureExits } = await import('../../src/renderer/features/recordings/capture-exits');
const { recordingsFeature } = await import('../../src/renderer/features/recordings/index');
const { backToMeeting, RecordingBannerView } = await import('../../src/renderer/features/recordings/RecordingBanner');
const { closeWorkspaceGuarded } = await import('../../src/renderer/shell/menu/model');
const { takeRequestedMeeting } = await import('../../src/renderer/shell/menu/meeting-request');
type LiveCapture = import('../../src/renderer/features/recordings/live-capture').LiveCapture;
type LiveCaptureView = import('../../src/renderer/features/recordings/live-capture').LiveCaptureView;
type RunningCapture = import('../../src/renderer/features/recordings/live-capture').RunningCapture;

const MEETING = { meetingId: 'r1', projectId: 'p1', title: 'Comité de suivi' };
const running = (over: Partial<RunningCapture> = {}): RunningCapture => ({
  captureId: 'c1',
  meeting: MEETING,
  source: 'microphone',
  paused: false,
  stopped: false,
  systemLost: false,
  bytes: 10,
  startedMs: 0,
  activeMs: 0,
  maxBytes: 1,
  maxSeconds: 1,
  ...over,
});
const view = (over: Partial<LiveCaptureView> = {}): LiveCaptureView => ({ running: running(), incident: null, endedId: null, changes: 0, panels: [], ...over });

const noop = () => undefined;
const banner = (v: LiveCaptureView, over: { writable?: boolean; seconds?: number } = {}) =>
  renderToStaticMarkup(
    createElement(RecordingBannerView, {
      view: v,
      seconds: over.seconds ?? 65,
      busy: false,
      writable: over.writable ?? true,
      error: null,
      actions: { onPause: noop, onResume: noop, onStop: noop, onBack: noop, onDismiss: noop },
    }),
  );

describe('bandeau « Enregistrement en cours »', () => {
  it('le module le pose en tête de tout écran de l’Espace de travail', () => {
    expect(recordingsFeature.moduleBanners?.map((b) => b.key)).toEqual(['recording-live', 'recording-cut', 'recording-retention']);
  });

  it('en cours : durée, réunion, pause, arrêt et retour à la réunion', () => {
    const html = banner(view());
    expect(html).toContain('data-recording-banner="en-cours"');
    for (const t of ['Enregistrement en cours', '01:05', 'Comité de suivi', 'Pause', 'Arrêter et conserver', 'Revenir à la réunion']) expect(html).toContain(t);
  });

  it('en pause : dit que le micro est coupé et propose de reprendre', () => {
    const html = banner(view({ running: running({ paused: true }) }));
    expect(html).toContain('Enregistrement en pause (micro coupé)');
    expect(html).toContain('Reprendre');
  });

  it('dans la réunion elle-même : toujours affiché, sans « Revenir à la réunion »', () => {
    const html = banner(view({ panels: ['r1'] }));
    expect(html).toContain('Enregistrement en cours');
    expect(html).not.toContain('Revenir à la réunion');
  });

  it('projet qui ne se modifie plus : la pause reste possible, garder est refusé avec sa raison', () => {
    const html = banner(view(), { writable: false });
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Pause/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Arrêter et conserver/);
    expect(html).toContain('Ce projet ne se modifie plus');
  });

  it('arrêt sans geste de la personne, écran de la réunion fermé : la cause est dite ; rien quand la réunion la montre déjà', () => {
    const incident = { meeting: MEETING, error: { code: 'INTERNAL', message: 'Le micro a été débranché.' } as never };
    expect(banner(view({ running: null, incident }))).toContain('Le micro a été débranché.');
    expect(banner(view({ running: null, incident, panels: ['r1'] }))).toBe('');
    expect(banner(view({ running: null }))).toBe('');
  });

  it('« Revenir à la réunion » ouvre l’onglet Réunions du projet sur la bonne réunion', () => {
    const navigate = vi.fn();
    backToMeeting({ route: { kind: 'my-work' }, navigate } as never, MEETING);
    expect(navigate).toHaveBeenCalledWith({ kind: 'project', projectId: 'p1', tab: 'tab:meetings', anchor: 'r1' });
    expect(takeRequestedMeeting('p1')).toBe('r1');
  });
});

describe('sorties qui coupent le micro', () => {
  let open: boolean;
  let ended: boolean[];
  let reported: unknown[];
  let refuse: Error | null;
  let listeners: Set<() => void>;
  let answers: boolean[];
  let off: () => void;
  const capture = {
    view: () => view({ running: open ? running() : null }),
    isOpen: () => open,
    subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)),
    finish: async (keep: boolean) => {
      ended.push(keep);
      open = false;
      for (const l of listeners) l();
      if (refuse) throw refuse;
    },
    report: (_m: unknown, e: unknown) => void reported.push(e),
  } as unknown as LiveCapture;
  const settle = async () => {
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
  };

  beforeEach(() => {
    open = true;
    ended = [];
    reported = [];
    refuse = null;
    listeners = new Set();
    answers = [];
    askConfirm.mockReset();
    (globalThis as { projectOsClose?: unknown }).projectOsClose = { answer: (v: boolean) => answers.push(v), onRequest: noop, onFlush: noop };
    off = guardCaptureExits(capture);
  });
  afterEach(() => {
    off();
    delete (globalThis as { projectOsClose?: unknown }).projectOsClose;
  });

  it('la question dit ce qui se passe, avec les mots de l’enregistrement', () => {
    const q = captureExitQuestion('Comité de suivi');
    expect(q.title).toBe('Arrêter l’enregistrement ?');
    expect(q.message).toContain('« Comité de suivi »');
    expect([q.confirmLabel, q.cancelLabel]).toEqual(['Arrêter et quitter', 'Continuer l’enregistrement']);
  });

  it('fermer la fenêtre : « Continuer » garde la fenêtre et l’enregistrement', async () => {
    askConfirm.mockResolvedValue(false);
    handleCloseRequest();
    await settle();
    expect(answers).toEqual([false]);
    expect(ended).toEqual([]);
  });

  it('fermer la fenêtre : « Arrêter et quitter » garde le son, puis ferme', async () => {
    askConfirm.mockResolvedValue(true);
    handleCloseRequest();
    await settle();
    expect(ended).toEqual([true]);
    expect(answers).toEqual([false, true]);
  });

  it('son non gardé : la fenêtre reste ouverte et la cause est dite', async () => {
    askConfirm.mockResolvedValue(true);
    refuse = new Error('Le disque est plein.');
    handleCloseRequest();
    await settle();
    expect(answers).toEqual([false]);
    expect(reported).toEqual([refuse]);
  });

  it('une urne ouverte garde la place : c’est elle qui refuse la fermeture', async () => {
    off();
    const urn = vi.fn();
    const release = registerClosePresenter({ dirty: () => true, ask: urn });
    off = guardCaptureExits(capture);
    expect(presenterRefusesLock()).toBe(true);
    handleCloseRequest();
    await settle();
    expect(urn).toHaveBeenCalledOnce();
    expect(askConfirm).not.toHaveBeenCalled();
    release();
  });

  it('fermeture sans question possible : l’enregistrement est arrêté et gardé avant', async () => {
    await runBeforeClose();
    expect(ended).toEqual([true]);
  });

  it('changer d’Espace de travail : la question est posée, un refus ne ferme rien', async () => {
    const close = vi.fn(async () => undefined);
    const nav = { leaveWorkspace: async () => true, setGuard: noop };
    askConfirm.mockResolvedValueOnce(false);
    expect(await closeWorkspaceGuarded(nav, close)).toEqual({ outcome: 'refused' });
    expect(close).not.toHaveBeenCalled();
    askConfirm.mockResolvedValueOnce(true);
    expect(await closeWorkspaceGuarded(nav, close)).toEqual({ outcome: 'closed' });
    expect(ended).toEqual([true]);
  });

  it('rien en cours : aucune question', async () => {
    open = false;
    expect(await endBeforeExit(capture)).toBe(true);
    expect(askConfirm).not.toHaveBeenCalled();
  });
});
