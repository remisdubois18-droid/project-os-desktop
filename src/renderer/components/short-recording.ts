/**
 * Son court pris au micro (D-1104), gardé en mémoire le temps de la dictée : jamais écrit, jamais rejoué. Rendu en WAV 16 kHz mono, la forme que lit
 * le moteur de transcription du poste.
 */
import { LOCAL_STT_SAMPLE_RATE } from '../../core/providers/localStt';
import { encodeWavPcm16Mono } from '../../core/recordings/wav';

export interface ShortRecording {
  /** Arrête le micro et rend le son préparé. */
  finish(): Promise<Uint8Array<ArrayBuffer>>;
  /** Arrête le micro et oublie le son. */
  drop(): void;
}

async function toWav(sound: Blob): Promise<Uint8Array<ArrayBuffer>> {
  const ctx = new AudioContext({ sampleRate: LOCAL_STT_SAMPLE_RATE });
  try {
    const audio = await ctx.decodeAudioData(await sound.arrayBuffer());
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * LOCAL_STT_SAMPLE_RATE)), LOCAL_STT_SAMPLE_RATE);
    const source = off.createBufferSource();
    source.buffer = audio;
    source.connect(off.destination);
    source.start(0);
    return encodeWavPcm16Mono((await off.startRendering()).getChannelData(0), LOCAL_STT_SAMPLE_RATE);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export async function recordShortly(): Promise<ShortRecording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  const free = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const recorder = new MediaRecorder(stream);
    const parts: Blob[] = [];
    recorder.addEventListener('dataavailable', (e) => parts.push(e.data));
    const stopped = new Promise<void>((resolve) => recorder.addEventListener('stop', () => resolve(), { once: true }));
    recorder.start();
    const stop = async () => {
      // Micro débranché : l'enregistreur s'est déjà arrêté seul.
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;
      free();
    };
    return {
      finish: async () => {
        await stop();
        return toWav(new Blob(parts, { type: recorder.mimeType }));
      },
      drop: () => void stop(),
    };
  } catch (e) {
    free();
    throw e;
  }
}
