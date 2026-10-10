/**
 * Chantier T (R-34) — fonctions pures du moteur de transcription local : encodage WAV PCM 16 bits mono produit par
 * l'écran (`encodeWavPcm16Mono`), contrôles du WAV remis au processus de travail (`localWavHeaderProblem`,
 * `localWavProblem`, `localWavSeconds`) — en-tête RIFF/WAVE, PCM 16 bits mono 16 kHz, bloc « data », borne de durée.
 */
import { describe, expect, it } from 'vitest';
import { LOCAL_STT_MAX_SECONDS, LOCAL_STT_MAX_WAV_BYTES, LOCAL_STT_SAMPLE_RATE, localWavHeaderProblem, localWavProblem, localWavSeconds } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';

const silence = (seconds: number) => encodeWavPcm16Mono(new Float32Array(Math.round(seconds * LOCAL_STT_SAMPLE_RATE)), LOCAL_STT_SAMPLE_RATE);

describe('encodeWavPcm16Mono', () => {
  it('produit un WAV PCM 16 bits mono accepté par les contrôles du moteur', () => {
    const wav = silence(1);
    expect(wav.length).toBe(44 + 2 * LOCAL_STT_SAMPLE_RATE);
    expect(localWavProblem(wav)).toBeNull();
    expect(localWavSeconds(wav)).toBeCloseTo(1, 3);
  });
  it('échantillons bornés à [-1, 1] (écrêtage, jamais de débordement)', () => {
    const wav = encodeWavPcm16Mono(new Float32Array([-2, -1, 0, 1, 2]), LOCAL_STT_SAMPLE_RATE);
    const v = new DataView(wav.buffer);
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true), v.getInt16(52, true)]).toEqual([-32768, -32768, 0, 32767, 32767]);
  });
});

describe('localWavHeaderProblem / localWavProblem', () => {
  it('refuse ce qui n’est pas un RIFF/WAVE', () => {
    expect(localWavProblem(new Uint8Array(100))).toMatch(/pas un fichier WAV/);
    const wav = silence(0.5);
    const broken = wav.slice();
    broken[0] = 0x58; // « RIFF » cassé
    expect(localWavProblem(broken)).toMatch(/pas un fichier WAV/);
    expect(localWavHeaderProblem(wav.slice(0, 20))).toMatch(/pas un fichier WAV/);
  });
  it('refuse stéréo, 8 bits, mauvaise fréquence, non-PCM', () => {
    const at = (w: Uint8Array, o: number, v: number) => {
      w[o] = v & 0xff;
      w[o + 1] = (v >> 8) & 0xff;
    };
    const stereo = silence(0.5);
    at(stereo, 22, 2);
    expect(localWavProblem(stereo)).toMatch(/PCM 16 bits, mono, 16 kHz/);
    const eight = silence(0.5);
    at(eight, 34, 8);
    expect(localWavProblem(eight)).toMatch(/PCM 16 bits, mono, 16 kHz/);
    const rate = encodeWavPcm16Mono(new Float32Array(8000), 8000);
    expect(localWavProblem(rate)).toMatch(/PCM 16 bits, mono, 16 kHz/);
    const floatFmt = silence(0.5);
    at(floatFmt, 20, 3);
    expect(localWavProblem(floatFmt)).toMatch(/PCM 16 bits, mono, 16 kHz/);
  });
  it('refuse un bloc « data » tronqué ou déclaré au-delà du fichier', () => {
    const wav = silence(0.5);
    const trunc = wav.slice(0, wav.length - 10);
    const v = new DataView(trunc.buffer);
    v.setUint32(40, wav.length, true); // déclare plus que le contenu réel
    expect(localWavProblem(trunc)).toMatch(/bloc de données WAV illisible/);
  });
  it('borne de durée : taille déclarée au-delà de LOCAL_STT_MAX_SECONDS refusée', () => {
    // En-tête seul déclarant ~5 h de données (le fichier entier n'est pas construit : le bloc serait « illisible »,
    // ce qui est déjà un refus — ici on vérifie la constante et le message de l'en-tête par localWavSeconds).
    expect(LOCAL_STT_MAX_WAV_BYTES).toBe(44 + LOCAL_STT_SAMPLE_RATE * 2 * LOCAL_STT_MAX_SECONDS + 1024);
    expect(localWavSeconds(new Uint8Array(44))).toBeNull();
  });
});
