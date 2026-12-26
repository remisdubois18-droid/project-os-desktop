/**
 * G-reunions-1 (UC-30) : la capture du micro vit hors des écrans, avec un témoin toujours visible. Quitter la réunion ne coupe plus
 * rien ; sans aucun témoin, la capture est mise en pause et le micro est rendu. Joué avec un faux enregistreur et un faux espace.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptureStreamEvents } from '../../src/renderer/features/recordings/capture-lifecycle';
import { capturedSeconds, createLiveCapture, type LiveCapture, type LiveCaptureDeps } from '../../src/renderer/features/recordings/live-capture';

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

const A = { meetingId: 'r1', projectId: 'p1', title: 'Comité de suivi' };
const B = { meetingId: 'r2', projectId: 'p1', title: 'Atelier' };

let calls: { method: string; p: Record<string, unknown> }[];
let refuse: Record<string, Error>;
let status: string;
let note: string | null;
let recorder: FakeRecorder;
let events: CaptureStreamEvents;
let micOpen: boolean;
let clock: number;
let capture: LiveCapture;

const names = () => calls.map((c) => c.method.replace('recordings.', ''));
const sent = () => calls.filter((c) => c.method === 'recordings.appendCapture').map((c) => new TextDecoder().decode(c.p.chunk as Uint8Array));
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  calls = [];
  refuse = {};
  status = 'active';
  note = null;
  micOpen = false;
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
    open: async (_source, e) => {
      micOpen = true;
      events = e;
      return { stream: {} as MediaStream, setEnabled: () => undefined, release: () => void (micOpen = false) } as never;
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

describe('quitter l’écran de la réunion', () => {
  it('le bandeau reste : le micro enregistre toujours, rien n’est mis en pause ni perdu', async () => {
    const { panel } = await recording();
    panel();
    await settle();
    recorder.pending = 'suite';
    recorder.deliver();
    await settle();
    expect(capture.view().running).toMatchObject({ captureId: 'c1', meeting: A, paused: false, stopped: false });
    expect(capture.view().panels).toEqual([]);
    expect([recorder.state, micOpen]).toEqual(['recording', true]);
    expect(sent()).toEqual(['début ', 'suite']);
    expect(names()).not.toContain('pauseCapture');
  });

  it('plus aucun témoin : dernières secondes envoyées, puis capture en pause et micro rendu', async () => {
    const { panel, banner } = await recording();
    recorder.pending = 'fin';
    panel();
    banner();
    await settle();
    expect(sent()).toEqual(['début ', 'fin']);
    expect(names().at(-1)).toBe('pauseCapture');
    expect(calls.at(-1)!.p).toEqual({ captureId: 'c1' });
    expect([recorder.state, micOpen, capture.isOpen()]).toEqual(['inactive', false, false]);
  });

  it('bandeau remonté dans la foulée : rien n’est coupé', async () => {
    const { panel, banner } = await recording();
    panel();
    banner();
    capture.witness();
    await settle();
    expect(recorder.state).toBe('recording');
    expect(names()).not.toContain('pauseCapture');
  });

  it('déjà en pause et plus aucun témoin : micro rendu, aucune seconde pause demandée', async () => {
    const { panel, banner } = await recording();
    await capture.pause();
    panel();
    banner();
    await settle();
    expect(names().filter((m) => m === 'pauseCapture')).toHaveLength(1);
    expect(micOpen).toBe(false);
  });

  it('écran parti pendant que le système demandait l’accès au micro : rien ne reste ouvert', async () => {
    await capture.start({ ...A, source: 'microphone' });
    await settle();
    expect(names()).toEqual(['startCapture', 'pauseCapture']);
    expect([micOpen, capture.isOpen()]).toEqual([false, false]);
  });

  it('page rechargée : micro rendu tout de suite, pause demandée', async () => {
    await recording();
    capture.abandonPage();
    expect([micOpen, capture.isOpen()]).toEqual([false, false]);
    expect(names().at(-1)).toBe('pauseCapture');
  });
});

describe('pause, reprise et arrêt, d’où qu’ils soient demandés', () => {
  it('la durée ne compte pas les pauses ; les dernières données partent avant la pause', async () => {
    await recording();
    clock += 60_000;
    recorder.pending = 'avant la pause';
    await capture.pause();
    expect(names().slice(-2)).toEqual(['appendCapture', 'pauseCapture']);
    clock += 300_000;
    expect(capturedSeconds(capture.view().running!, clock)).toBe(60);
    await capture.resume();
    clock += 30_000;
    expect(capturedSeconds(capture.view().running!, clock)).toBe(90);
  });

  it('arrêter et conserver : tout est envoyé avant, le micro est rendu, une seule fin même demandée deux fois', async () => {
    await recording();
    recorder.pending = 'fin';
    await Promise.all([capture.finish(true), capture.finish(true)]);
    expect(names().slice(-2)).toEqual(['appendCapture', 'stopCapture']);
    expect(names().filter((m) => m === 'stopCapture')).toHaveLength(1);
    expect([micOpen, capture.view().running, capture.view().endedId]).toEqual([false, null, 'c1']);
  });

  it('arrêt refusé (projet clôturé entre-temps) : micro rendu, capture mise en pause plutôt que laissée « en cours »', async () => {
    await recording();
    refuse['recordings.stopCapture'] = new Error('Ce projet est clôturé.');
    await expect(capture.finish(true)).rejects.toThrow('Ce projet est clôturé.');
    expect(names().filter((n) => n !== 'captures').slice(-2)).toEqual(['stopCapture', 'pauseCapture']);
    expect([micOpen, capture.isOpen()]).toEqual([false, false]);
  });

  it('une autre réunion ne démarre pas de second enregistrement', async () => {
    await recording();
    await expect(capture.start({ ...B, source: 'microphone' })).rejects.toThrow('Un enregistrement est déjà ouvert pour la réunion « Comité de suivi ». Arrêtez-le avant d’en démarrer un autre.');
    expect(names().filter((m) => m === 'startCapture')).toHaveLength(1);
  });
});

describe('arrêts sans geste de la personne', () => {
  it('morceau refusé (projet clôturé) : micro rendu, capture mise en pause, cause dite avec sa réunion', async () => {
    await recording();
    refuse['recordings.appendCapture'] = new Error('Ce projet est clôturé.');
    recorder.pending = 'refusé';
    recorder.deliver();
    await settle();
    expect(calls.at(-1)).toEqual({ method: 'recordings.pauseCapture', p: { captureId: 'c1', cause: 'device' } });
    expect([micOpen, capture.view().running]).toEqual([false, null]);
    expect(capture.view().incident).toMatchObject({ meeting: A, error: { message: 'Ce projet est clôturé.' } });
  });

  it('accord retiré pendant la capture : la note de l’espace est la cause affichée', async () => {
    await recording();
    capture.sync([{ id: 'c1', status: 'discarded', note: 'accord d’enregistrement retiré' }]);
    expect(micOpen).toBe(false);
    expect(capture.view().incident?.error.message).toBe('Capture arrêtée : accord d’enregistrement retiré.');
  });

  it('micro débranché : la partie enregistrée reste à garder, la panne est notée', async () => {
    await recording();
    events.onMicrophoneEnded?.();
    await settle();
    expect(capture.view().running).toMatchObject({ stopped: true });
    expect(calls.at(-1)).toEqual({ method: 'recordings.pauseCapture', p: { captureId: 'c1', cause: 'device' } });
    await capture.finish(true);
    expect(names().at(-1)).toBe('stopCapture');
  });
});
