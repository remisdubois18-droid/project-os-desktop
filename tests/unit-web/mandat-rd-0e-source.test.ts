/**
 * Mandat D-288, tranche rd-0e (RD-0e ; RD-2b en partie) — côté interface, sans navigateur :
 * - ouverture des flux selon la source choisie : micro seul (inchangé : le flux du micro tel quel, aucune demande d'écran) ;
 *   micro et son du poste (demande d'écran avec son, **image arrêtée aussitôt**, son du poste mêlé au micro en une piste) ;
 *   refus du micro, refus ou absence du son du poste : tout est rendu, cause dite ;
 * - panne : micro coupé pendant une capture mêlée → signal de panne ; son du poste coupé → avertissement seul ;
 * - suites de r1-panne, passage 2 : la panne est signalée même si un envoi de morceau a échoué avant ;
 * - choix de la source avant la séance : mémorisé par réunion sur ce poste, montré dans « Avant la séance » et dans le panneau.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/api/client', async () => ({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: true, reload: () => undefined }) }));

const { openCaptureStream, reportDevicePanne, stillCollecting, createCaptureSourceStore, CAPTURE_SOURCE_LABELS } = await import('../../src/renderer/features/recordings/capture-lifecycle');
const { CaptureSourceChoice } = await import('../../src/renderer/features/recordings/MeetingRecordingPanel');

type Listener = () => void;
function track(kind: 'audio' | 'video', label: string = kind) {
  const listeners: Listener[] = [];
  const t = {
    kind, label, enabled: true, readyState: 'live' as 'live' | 'ended',
    stop: vi.fn(() => { t.readyState = 'ended'; }),
    addEventListener: (type: string, fn: Listener) => { if (type === 'ended') listeners.push(fn); },
    removeEventListener: (_type: string, fn: Listener) => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); },
    end: () => { t.readyState = 'ended'; for (const fn of [...listeners]) fn(); },
  };
  return t;
}
type T = ReturnType<typeof track>;
function stream(...tracks: T[]) {
  return { getTracks: () => [...tracks], getAudioTracks: () => tracks.filter((x) => x.kind === 'audio'), getVideoTracks: () => tracks.filter((x) => x.kind === 'video') };
}
function deps(opts: { mic?: ReturnType<typeof stream> | Error; display?: ReturnType<typeof stream> | Error } = {}) {
  const mixed = stream(track('audio', 'mêlé'));
  const d = {
    getUserMedia: vi.fn(async () => { if (opts.mic instanceof Error) throw opts.mic; return opts.mic ?? stream(track('audio', 'micro')); }),
    getDisplayMedia: vi.fn(async () => { if (opts.display instanceof Error) throw opts.display; return opts.display ?? stream(track('video', 'fenêtre'), track('audio', 'poste')); }),
    mix: vi.fn((_tracks: unknown[]) => ({ stream: mixed, close: vi.fn() })),
  };
  return { d, mixed };
}
const events = () => ({ onMicrophoneEnded: vi.fn(), onSystemEnded: vi.fn() });

describe('ouverture des flux selon la source', () => {
  it('micro seul : flux du micro tel quel, aucune demande d’écran, aucun mélange', async () => {
    const mic = stream(track('audio', 'micro'));
    const { d } = deps({ mic });
    const o = await openCaptureStream('microphone', d as never, events());
    expect(o.stream).toBe(mic);
    expect(d.getDisplayMedia).not.toHaveBeenCalled();
    expect(d.mix).not.toHaveBeenCalled();
    o.release();
    expect(mic.getTracks()[0]!.stop).toHaveBeenCalled();
  });

  it('micro et son du poste : image arrêtée aussitôt et jamais enregistrée, son du poste mêlé au micro', async () => {
    const micTrack = track('audio', 'micro');
    const video = track('video', 'fenêtre');
    const system = track('audio', 'poste');
    const { d, mixed } = deps({ mic: stream(micTrack), display: stream(video, system) });
    const o = await openCaptureStream('microphone+system', d as never, events());
    expect(video.stop).toHaveBeenCalled();
    expect(d.mix).toHaveBeenCalledWith([micTrack, system]);
    expect(o.stream).toBe(mixed);
    expect(o.stream.getVideoTracks()).toEqual([]);
    o.setEnabled(false);
    expect([micTrack.enabled, system.enabled]).toEqual([false, false]);
    o.setEnabled(true);
    expect([micTrack.enabled, system.enabled]).toEqual([true, true]);
    o.release();
    for (const t of [micTrack, system, mixed.getTracks()[0]!]) expect(t.stop).toHaveBeenCalled();
    expect(d.mix.mock.results[0]!.value.close).toHaveBeenCalled();
  });

  it('micro refusé : rien d’autre n’est demandé, cause dite', async () => {
    const { d } = deps({ mic: new Error('Permission denied') });
    await expect(openCaptureStream('microphone+system', d as never, events())).rejects.toThrow(/Micro indisponible ou refusé : Permission denied/);
    expect(d.getDisplayMedia).not.toHaveBeenCalled();
  });

  it('son du poste refusé : micro rendu, cause dite, conseil « Micro seul »', async () => {
    const micTrack = track('audio', 'micro');
    const { d } = deps({ mic: stream(micTrack), display: new Error('NotSupportedError') });
    await expect(openCaptureStream('microphone+system', d as never, events())).rejects.toThrow(/Son du poste indisponible ou refusé : NotSupportedError.*« Micro seul »/);
    expect(micTrack.stop).toHaveBeenCalled();
  });

  it('demande d’écran sans son (poste qui ne capte pas le son du système) : tout est rendu, cause dite', async () => {
    const micTrack = track('audio', 'micro');
    const video = track('video');
    const { d } = deps({ mic: stream(micTrack), display: stream(video) });
    await expect(openCaptureStream('microphone+system', d as never, events())).rejects.toThrow(/Son du poste non capté/);
    expect(micTrack.stop).toHaveBeenCalled();
    expect(video.stop).toHaveBeenCalled();
    expect(d.mix).not.toHaveBeenCalled();
  });
});

describe('mélange qui ne démarre pas', () => {
  it('refus dit, tout est rendu (jamais du silence enregistré sans le dire)', async () => {
    const micTrack = track('audio', 'micro');
    const video = track('video');
    const system = track('audio', 'poste');
    const { d } = deps({ mic: stream(micTrack), display: stream(video, system) });
    d.mix.mockImplementationOnce(() => Promise.reject(new Error('le mélange du son ne démarre pas')) as never);
    await expect(openCaptureStream('microphone+system', d as never, events())).rejects.toThrow(/n’a pas pu être mêlé au micro : le mélange du son ne démarre pas.*« Micro seul »/);
    for (const t of [micTrack, video, system]) expect(t.stop).toHaveBeenCalled();
  });
});

describe('pannes pendant une capture mêlée', () => {
  it('micro coupé : signal de panne ; son du poste coupé : avertissement seul ; rien après la fin', async () => {
    const micTrack = track('audio', 'micro');
    const system = track('audio', 'poste');
    const { d } = deps({ mic: stream(micTrack), display: stream(track('video'), system) });
    const ev = events();
    const o = await openCaptureStream('microphone+system', d as never, ev);
    system.end();
    expect(ev.onSystemEnded).toHaveBeenCalledTimes(1);
    expect(ev.onMicrophoneEnded).not.toHaveBeenCalled();
    micTrack.end();
    expect(ev.onMicrophoneEnded).toHaveBeenCalledTimes(1);
    o.release();
    micTrack.end();
    expect(ev.onMicrophoneEnded).toHaveBeenCalledTimes(1);
  });

  it('passage 2 de r1-panne : panne signalée même si un envoi de morceau a échoué avant', async () => {
    const pause = vi.fn(async () => undefined);
    await reportDevicePanne(Promise.reject(new Error('Morceau manquant')), pause);
    expect(pause).toHaveBeenCalledTimes(1);
    const refused = vi.fn(async () => { throw new Error('refus'); });
    await expect(reportDevicePanne(Promise.resolve(), refused)).resolves.toBeUndefined();
  });

  it('après un envoi refusé, la panne n’est dite que si la capture est encore ouverte', () => {
    expect(stillCollecting('active')).toBe(true);
    expect(stillCollecting('paused')).toBe(true);
    for (const s of ['interrupted', 'finished', 'aborted', 'discarded', 'recovered', undefined] as const) expect(stillCollecting(s)).toBe(false);
  });
});

describe('choix de la source avant la séance', () => {
  it('par réunion, « micro seul » par défaut, gardé sur ce poste, valeur inconnue ignorée', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const store = createCaptureSourceStore(storage);
    expect(store.get('m1')).toBe('microphone');
    const seen = vi.fn();
    const off = store.subscribe(seen);
    store.set('m1', 'microphone+system');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(store.get('m1')).toBe('microphone+system');
    expect(store.get('m2')).toBe('microphone');
    expect(createCaptureSourceStore(storage).get('m1')).toBe('microphone+system');
    mem.set([...mem.keys()][0]!, 'écran');
    expect(createCaptureSourceStore(storage).get('m1')).toBe('microphone');
    off();
    expect(createCaptureSourceStore(null).get('m1')).toBe('microphone');
  });

  it('choix montré avec ses deux libellés, la limite du poste et le casque ; désactivable pendant une capture', () => {
    expect(CAPTURE_SOURCE_LABELS).toEqual({ microphone: 'Micro seul', 'microphone+system': 'Micro et son du poste' });
    const html = renderToStaticMarkup(h(CaptureSourceChoice, { meetingId: 'm1', disabled: false }));
    expect(html).toContain('data-capture-source="m1"');
    expect(html).toContain('Micro seul');
    expect(html).toContain('Micro et son du poste');
    // D4 de l'audit du 18/12/2026 (GES-01) : plus de texte de développement à l'écran.
    expect(html).toContain('Possible sous Windows');
    expect(html).not.toContain('à vérifier');
    expect(html).toMatch(/casque/);
    expect(html).not.toContain('(s)');
    expect(html).not.toMatch(/disabled=""/);
    expect(renderToStaticMarkup(h(CaptureSourceChoice, { meetingId: 'm1', disabled: true }))).toMatch(/disabled=""/);
  });
});
