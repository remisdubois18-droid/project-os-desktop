/** Suivi installé avant start : stop peut survenir sans clic (périphérique perdu, erreur média). */
export function captureLifecycle(recorder: MediaRecorder, onStopped: () => void, onError: (error: Error) => void) {
  let ended = false;
  let resolveStopped!: () => void;
  const stopped = new Promise<void>((resolve) => { resolveStopped = resolve; });
  const complete = () => {
    if (ended) return;
    ended = true;
    resolveStopped();
    onStopped();
  };
  recorder.addEventListener('stop', complete);
  const failed = (event: Event) => {
    const error = 'error' in event && event.error instanceof Error ? event.error : new Error('Le périphérique audio a interrompu la capture.');
    onError(error);
    // MediaRecorder livre ensuite ses dernières données puis stop, conformément à son contrat.
  };
  recorder.addEventListener('error', failed);
  return {
    stopped,
    get ended() { return ended; },
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      return stopped;
    },
    dispose: () => {
      ended = true;
      resolveStopped();
      recorder.removeEventListener('stop', complete);
      recorder.removeEventListener('error', failed);
    },
  };
}
