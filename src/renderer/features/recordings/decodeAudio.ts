/**
 * Préparation du son pour le moteur de transcription du poste (R-34 ; C2) : `decodeAudioData` (WebAudio, Chromium) lit
 * tous les formats acceptés, le contexte est ouvert directement à 16 kHz (le son préparé pèse trois fois moins en mémoire
 * qu'à la fréquence du système), puis encodage en son 16 bits mono 16 kHz (`encodeWavPcm16Mono`). Tout se fait sur le
 * poste : aucune donnée ne part. Les échecs portent un genre (`DecodeError`) ; le message du navigateur reste pour le
 * bloc « Détails techniques ».
 */
import { LOCAL_STT_MAX_SECONDS, LOCAL_STT_SAMPLE_RATE } from '../../../core/providers/localStt';
import { encodeWavPcm16Mono } from '../../../core/recordings/wav';
import { DecodeError } from './transcription-model';

const isMemory = (e: unknown) => e instanceof RangeError || /memory|alloc|mémoire/i.test(e instanceof Error ? e.message : String(e));

/** Audio d'un enregistrement → son 16 bits mono 16 kHz (paramètre `decodedWav` de `recordings.transcribe`). */
export async function decodeAudioToWav(data: Uint8Array, fileName: string): Promise<Uint8Array<ArrayBuffer>> {
  let probe: AudioContext;
  try {
    probe = new AudioContext({ sampleRate: LOCAL_STT_SAMPLE_RATE });
  } catch {
    probe = new AudioContext();
  }
  let audio: AudioBuffer;
  try {
    const copy = data.slice().buffer;
    audio = await probe.decodeAudioData(copy);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new DecodeError(isMemory(e) ? 'memory' : 'sound_unreadable', `« ${fileName} » : ${detail}`);
  } finally {
    await probe.close().catch(() => undefined);
  }
  if (audio.duration > LOCAL_STT_MAX_SECONDS) {
    throw new DecodeError('too_long', `« ${fileName} » dure ${Math.ceil(audio.duration / 60)} min : au-delà de ${LOCAL_STT_MAX_SECONDS / 3600} h, la transcription n’est pas possible sur ce poste. Découpez l’enregistrement en parties plus courtes.`);
  }
  try {
    const frames = Math.max(1, Math.ceil(audio.duration * LOCAL_STT_SAMPLE_RATE));
    const off = new OfflineAudioContext(1, frames, LOCAL_STT_SAMPLE_RATE);
    const src = off.createBufferSource();
    src.buffer = audio;
    src.connect(off.destination);
    src.start(0);
    const rendered = await off.startRendering();
    return encodeWavPcm16Mono(rendered.getChannelData(0), LOCAL_STT_SAMPLE_RATE);
  } catch (e) {
    throw new DecodeError(isMemory(e) ? 'memory' : 'sound_unreadable', `« ${fileName} » : ${e instanceof Error ? e.message : String(e)}`);
  }
}
