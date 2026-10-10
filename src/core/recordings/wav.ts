/**
 * WAV PCM 16 bits, mono (UC-31, moteur de transcription local) : encodage des échantillons décodés par l'écran
 * (`decodeAudioData` + rééchantillonnage à 16 kHz) en un fichier WAV remis au moteur embarqué. Fonction pure.
 */

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** En-tête RIFF/WAVE 44 octets + données PCM 16 bits mono à `sampleRate` Hz (échantillons dans [-1, 1]). */
export function encodeWavPcm16Mono(samples: Float32Array, sampleRate: number): Uint8Array<ArrayBuffer> {
  const n = samples.length;
  const dataBytes = n * 2;
  const out = new Uint8Array(44 + dataBytes);
  const v = new DataView(out.buffer);
  out.set(ascii('RIFF'), 0);
  v.setUint32(4, 36 + dataBytes, true);
  out.set(ascii('WAVE'), 8);
  out.set(ascii('fmt '), 12);
  v.setUint32(16, 16, true); // bloc fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // octets/s
  v.setUint16(32, 2, true); // octets/trame
  v.setUint16(34, 16, true); // bits/échantillon
  out.set(ascii('data'), 36);
  v.setUint32(40, dataBytes, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}
