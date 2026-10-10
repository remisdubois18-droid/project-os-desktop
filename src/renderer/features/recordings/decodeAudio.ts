/**
 * Décodage de l'audio pour le moteur de transcription embarqué (R-34) : `decodeAudioData` (WebAudio, Chromium) lit
 * tous les formats acceptés, `OfflineAudioContext` rééchantillonne en mono 16 kHz, puis encodage WAV PCM 16 bits
 * (`encodeWavPcm16Mono`). Tout se fait sur le poste : aucune donnée ne part.
 */
import { LOCAL_STT_MAX_SECONDS, LOCAL_STT_SAMPLE_RATE } from '../../../core/providers/localStt';
import { encodeWavPcm16Mono } from '../../../core/recordings/wav';

/** Audio d'un enregistrement → WAV PCM 16 bits mono 16 kHz (paramètre `decodedWav` de `recordings.transcribe`). */
export async function decodeAudioToWav(data: Uint8Array, fileName: string): Promise<Uint8Array<ArrayBuffer>> {
  const probe = new AudioContext();
  let audio: AudioBuffer;
  try {
    const copy = data.slice().buffer;
    audio = await probe.decodeAudioData(copy);
  } catch (e) {
    throw new Error(`L’audio « ${fileName} » n’a pas pu être décodé sur ce poste : ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    await probe.close().catch(() => undefined);
  }
  if (audio.duration > LOCAL_STT_MAX_SECONDS) throw new Error(`« ${fileName} » dure ${Math.ceil(audio.duration / 60)} min : au-delà de la borne du moteur local (${LOCAL_STT_MAX_SECONDS / 3600} h).`);
  const frames = Math.max(1, Math.ceil(audio.duration * LOCAL_STT_SAMPLE_RATE));
  const off = new OfflineAudioContext(1, frames, LOCAL_STT_SAMPLE_RATE);
  const src = off.createBufferSource();
  src.buffer = audio;
  src.connect(off.destination);
  src.start(0);
  const rendered = await off.startRendering();
  return encodeWavPcm16Mono(rendered.getChannelData(0), LOCAL_STT_SAMPLE_RATE);
}
