/**
 * Dernière relecture (UC-30) : l'urne d'un sondage couvre toute la fenêtre, bandeau d'enregistrement compris. Le micro n'y reste jamais
 * ouvert : pause d'abord, avec l'accord de la personne. Une pause que l'espace refuse de noter laisse un écran juste et une reprise possible.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLiveCapture, type LiveCapture, type LiveCaptureDeps } from '../../src/renderer/features/recordings/live-capture';

/** Enregistreur du navigateur, réduit à ce que la capture en utilise. */
class FakeRecorder extends EventTarget {
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  /** Son produit depuis la dernière livraison. */
  pending = '';
  start() {
    this.state = 'recording';
  }
  requestData() {
    this.deliver();
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    queueMicrotask(() => {
      this.deliver();
      this.dispatchEvent(new Event('stop'));
    });
  }
  deliver() {
    const e = Object.assign(new Event('dataavailable'), { data: new Blob([this.pending]) });
    this.pending = '';
    this.ondataavailable?.(e);
    this.dispatchEvent(e);
  }
}

const { pauseBeforeCover } = await import('../../src/renderer/features/recordings/capture-exits');
const { mayCoverWindow, registerCover } = await import('../../src/renderer/components/before-close');

const A = { meetingId: 'r1', projectId: 'p1', title: 'Comité de suivi' };

let calls: { method: string; p: Record<string, unknown> }[];
let refuse: Record<string, Error>;
let status: string;
let note: string | null;
let recorder: FakeRecorder;
let clock: number;
let capture: LiveCapture;

const names = () => calls.map((c) => c.method.replace('recordings.', ''));
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  calls = [];
  refuse = {};
  status = 'active';
  note = null;
  clock = 1_000_000;
  let n = 0;
  const call = async (method: string, p: Record<string, unknown>) => {
    calls.push({ method, p });
    if (refuse[method]) throw refuse[method];
    if (method === 'recordings.startCapture') return { id: `c${++n}`, limits: { chunkMaxBytes: 1, maxBytes: 500 * 1024 * 1024, maxSeconds: 14_400, armMs: 1 } };
    if (method === 'recordings.appendCapture') return { bytes: 10 };
    if (method === 'recordings.captures') return [{ id: 'c1', status, note }];
    return {};
  };
  capture = createLiveCapture({
    call: call as unknown as LiveCaptureDeps['call'],
    recorderType: () => ({ recorder: 'audio/webm;codecs=opus', mime: 'audio/webm' }),
    open: async () => {
      return { stream: {} as MediaStream, setEnabled: () => undefined, release: () => undefined } as never;
    },
    createRecorder: () => (recorder = new FakeRecorder()) as unknown as MediaRecorder,
    now: () => clock,
  });
});
afterEach(() => vi.useRealTimers());

/** Bandeau affiché, panneau de la réunion ouvert, enregistrement démarré. */
async function recording() {
  const banner = capture.witness();
  const panel = capture.panel(A.meetingId);
  await capture.start({ ...A, source: 'microphone' });
  recorder.pending = 'début ';
  recorder.deliver();
  await settle();
  return { banner, panel };
}

it('micro ouvert : question, puis pause réelle avant l’urne ; un refus laisse l’enregistrement et l’écran', async () => {
  await recording();
  const asked: string[] = [];
  const off = registerCover(() => pauseBeforeCover(capture, async (q) => (asked.push(q.message), asked.length > 1)));
  expect(await mayCoverWindow()).toBe(false);
  expect(capture.view().running).toMatchObject({ paused: false });
  expect(await mayCoverWindow()).toBe(true);
  expect(capture.view().running).toMatchObject({ paused: true });
  expect(recorder.state).toBe('paused');
  expect(asked[0]).toContain('« Comité de suivi »');
  // Déjà en pause, ou rien d'ouvert : aucune question.
  expect(await mayCoverWindow()).toBe(true);
  await capture.finish(true);
  expect(await mayCoverWindow()).toBe(true);
  expect(asked).toHaveLength(2);
  off();
});

it('pause que l’espace ne note pas : l’écran dit « en pause », et reprendre la note d’abord', async () => {
  await recording();
  refuse['recordings.pauseCapture'] = new Error('Espace occupé.');
  await expect(capture.pause()).rejects.toThrow('Espace occupé.');
  expect(recorder.state).toBe('paused');
  expect(capture.view().running).toMatchObject({ paused: true });
  delete refuse['recordings.pauseCapture'];
  await capture.resume();
  expect(names().slice(-2)).toEqual(['pauseCapture', 'resumeCapture']);
  expect(capture.view().running).toMatchObject({ paused: false });
  expect(recorder.state).toBe('recording');
});

it('accord retiré pendant que la pause se note : la cause exacte est dite, pas « Cette capture n’est pas en cours »', async () => {
  await recording();
  status = 'discarded';
  note = 'accord d’enregistrement retiré ; capture arrêtée, rien n’est conservé';
  refuse['recordings.pauseCapture'] = new Error('Cette capture n’est pas en cours.');
  await expect(capture.pause()).rejects.toThrow('Capture arrêtée : accord d’enregistrement retiré');
  // Même chose à l'arrêt demandé après coup.
  refuse['recordings.stopCapture'] = new Error('Cette capture n’est pas en cours.');
  await expect(capture.finish(true)).rejects.toThrow('Capture arrêtée : accord d’enregistrement retiré');
  expect(capture.isOpen()).toBe(false);
});

it('accord retiré avant l’envoi du dernier morceau de la pause : la cause exacte est dite, même si l’espace finit à peine d’arrêter', async () => {
  await recording();
  status = 'interrupted';
  note = null;
  refuse['recordings.appendCapture'] = new Error('Cette capture n’est pas en cours.');
  recorder.pending = 'suite ';
  const paused = capture.pause();
  setTimeout(() => {
    status = 'discarded';
    note = 'accord d’enregistrement retiré ; capture arrêtée, rien n’est conservé';
  }, 150);
  await expect(paused).rejects.toThrow('Capture arrêtée : accord d’enregistrement retiré');
});

it('accord retiré pendant l’envoi : le refus d’un morceau est remplacé par la cause exacte dès qu’elle est connue', async () => {
  await recording();
  status = 'interrupted';
  refuse['recordings.appendCapture'] = new Error('Cette capture n’est pas en cours.');
  recorder.pending = 'refusé';
  recorder.deliver();
  await settle();
  expect(capture.view().incident?.error.message).toBe('Cette capture n’est pas en cours.');
  capture.sync([{ id: 'c1', status: 'discarded', note: 'accord d’enregistrement retiré' }]);
  expect(capture.view().incident?.error.message).toBe('Capture arrêtée : accord d’enregistrement retiré.');
  // Message refermé par la personne : il ne revient pas.
  capture.clearIncident();
  capture.sync([{ id: 'c1', status: 'discarded', note: 'accord d’enregistrement retiré' }]);
  expect(capture.view().incident).toBeNull();
});
