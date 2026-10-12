import { describe, expect, it, vi } from 'vitest';
import { captureLifecycle } from '../../src/renderer/features/recordings/capture-lifecycle';

class Recorder extends EventTarget {
  state: RecordingState = 'recording';
  stop = vi.fn(() => { this.state = 'inactive'; queueMicrotask(() => this.dispatchEvent(new Event('stop'))); });
}
describe('cycle terminal du MediaRecorder', () => {
  it('stop déjà livré : une demande tardive se termine une seule fois sans appeler stop sur inactive', async () => {
    const recorder = new Recorder();
    const ended = vi.fn();
    const lifecycle = captureLifecycle(recorder as unknown as MediaRecorder, ended, vi.fn());
    recorder.state = 'inactive';
    recorder.dispatchEvent(new Event('stop'));
    await lifecycle.stop();
    await lifecycle.stop();
    expect(recorder.stop).not.toHaveBeenCalled();
    expect(ended).toHaveBeenCalledTimes(1);
  });
  it('erreur puis dernières données puis stop : erreur visible, fin attendue après les données', async () => {
    const recorder = new Recorder();
    const order: string[] = [];
    const lifecycle = captureLifecycle(recorder as unknown as MediaRecorder, () => order.push('fin'), () => order.push('erreur'));
    recorder.addEventListener('dataavailable', () => order.push('données'));
    recorder.dispatchEvent(new Event('error'));
    recorder.dispatchEvent(new Event('dataavailable'));
    await lifecycle.stop();
    expect(order).toEqual(['erreur', 'données', 'fin']);
    expect(recorder.stop).toHaveBeenCalledTimes(1);
  });
  it('un retrait par le backend libère aussi un clic Arrêter déjà en attente', async () => {
    const recorder = new Recorder();
    const ended = vi.fn();
    const lifecycle = captureLifecycle(recorder as unknown as MediaRecorder, ended, vi.fn());
    lifecycle.dispose();
    await lifecycle.stopped;
    recorder.dispatchEvent(new Event('stop'));
    expect(ended).not.toHaveBeenCalled();
  });
});
