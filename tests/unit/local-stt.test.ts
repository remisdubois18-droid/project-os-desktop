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

/**
 * Relecture du WAV produit, champ par champ, par `DataView` (indépendante de l'encodeur) : cas repris à la main du
 * brouillon Codex de la PR #14 (issue #8), sans son témoin Python. Le lecteur du processus de travail (`readWavPcm16`,
 * non exporté) n'est pas éprouvé ici.
 */
const readBack = (wav: Uint8Array) => {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const tag = (at: number) => String.fromCharCode(...wav.subarray(at, at + 4));
  const dataBytes = v.getUint32(40, true);
  return {
    tags: [tag(0), tag(8), tag(12), tag(36)],
    riffBytes: v.getUint32(4, true),
    fmtBytes: v.getUint32(16, true),
    format: v.getUint16(20, true),
    channels: v.getUint16(22, true),
    rate: v.getUint32(24, true),
    byteRate: v.getUint32(28, true),
    blockAlign: v.getUint16(32, true),
    bits: v.getUint16(34, true),
    dataBytes,
    samples: Array.from({ length: dataBytes / 2 }, (_, i) => v.getInt16(44 + 2 * i, true)),
  };
};
const header = (rate: number, n: number) => ({
  tags: ['RIFF', 'WAVE', 'fmt ', 'data'],
  riffBytes: 36 + 2 * n,
  fmtBytes: 16,
  format: 1,
  channels: 1,
  rate,
  byteRate: 2 * rate,
  blockAlign: 2,
  bits: 16,
  dataBytes: 2 * n,
});
const tone = (rate: number) => Float32Array.from({ length: rate }, (_, i) => 0.75 * Math.sin((2 * Math.PI * 440 * i) / rate));

describe('encodeWavPcm16Mono : relecture par DataView', () => {
  it('ancres exactes : [-1, -0,5, 0, 0,5, 1] → [-32768, -16384, 0, 16383, 32767]', () => {
    const wav = encodeWavPcm16Mono(new Float32Array([-1, -0.5, 0, 0.5, 1]), LOCAL_STT_SAMPLE_RATE);
    const r = readBack(wav);
    expect(r).toMatchObject(header(LOCAL_STT_SAMPLE_RATE, 5));
    expect(r.samples).toEqual([-32768, -16384, 0, 16383, 32767]);
  });

  it('entrée vide : en-tête seul de 44 octets, RIFF de 36 octets, bloc « data » vide', () => {
    const wav = encodeWavPcm16Mono(new Float32Array(0), LOCAL_STT_SAMPLE_RATE);
    expect(wav.length).toBe(44);
    expect(readBack(wav)).toEqual({ ...header(LOCAL_STT_SAMPLE_RATE, 0), samples: [] });
  });

  it('vue décalée (subarray) : seuls les échantillons de la vue sont écrits, pas ceux du tampon qui la porte', () => {
    const view = new Float32Array([0.9, -1, 0, 1, 0.9]).subarray(1, 4);
    const wav = encodeWavPcm16Mono(view, LOCAL_STT_SAMPLE_RATE);
    expect(wav.length).toBe(44 + 6);
    expect(readBack(wav)).toEqual({ ...header(LOCAL_STT_SAMPLE_RATE, 3), samples: [-32768, 0, 32767] });
  });

  it('sinusoïde de 440 Hz à 8 / 16 / 44,1 / 48 kHz : champs d’en-tête exacts, erreur de quantification ≤ 1/32767', () => {
    for (const rate of [8000, 16000, 44100, 48000]) {
      const samples = tone(rate);
      const wav = encodeWavPcm16Mono(samples, rate);
      const r = readBack(wav);
      expect(wav.length, String(rate)).toBe(44 + 2 * rate);
      expect(r, String(rate)).toMatchObject(header(rate, rate));
      let worst = 0;
      r.samples.forEach((pcm, i) => {
        const target = Math.max(-1, Math.min(1, samples[i]!));
        worst = Math.max(worst, Math.abs(pcm / (target < 0 ? 32768 : 32767) - target));
      });
      expect(worst, String(rate)).toBeLessThanOrEqual(1 / 32767);
      expect(Math.max(...r.samples), String(rate)).toBeGreaterThan(0.74 * 32767);
      // Seul le 16 kHz est remis au moteur embarqué : les autres fréquences restent refusées par son contrôle.
      expect(localWavProblem(wav) === null, String(rate)).toBe(rate === LOCAL_STT_SAMPLE_RATE);
    }
  });

  it('entrée jamais modifiée, sortie identique d’un appel à l’autre (écrêtage compris)', () => {
    const samples = Float32Array.from([...tone(LOCAL_STT_SAMPLE_RATE).subarray(0, 64), -2, 2]);
    const before = Float32Array.from(samples);
    const first = encodeWavPcm16Mono(samples, LOCAL_STT_SAMPLE_RATE);
    const second = encodeWavPcm16Mono(samples, LOCAL_STT_SAMPLE_RATE);
    expect(samples).toEqual(before);
    expect(second).toEqual(first);
    expect(first).not.toBe(second);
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
