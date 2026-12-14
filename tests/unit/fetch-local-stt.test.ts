/**
 * D-334 : la construction reproductible du moteur (`scripts/fetch-local-stt.mjs`) et le téléchargement au premier usage
 * (`LOCAL_STT_MODEL_MANIFEST`) épinglent exactement les mêmes fichiers : mêmes noms, tailles, empreintes et adresses.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error Script de construction en JavaScript.
import { MODEL_ARCHIVE, MODEL_FILES, VAD_FILE } from '../../scripts/fetch-local-stt.mjs';
// @ts-expect-error Script de mesure en JavaScript.
import { wordErrorRate, words } from '../../scripts/stt/mesure-transcription.mjs';
import { LOCAL_STT_MODEL_ARCHIVE, LOCAL_STT_MODEL_BYTES, LOCAL_STT_MODEL_FILES, LOCAL_STT_MODEL_MANIFEST, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';

type F = { name: string; url: string; sha256: string; bytes: number };

describe('D-334 : empreintes du modèle identiques entre la construction et le premier usage', () => {
  it('trois fichiers, mêmes noms, tailles, empreintes et adresses', () => {
    expect((MODEL_FILES as F[]).map(({ name, url, sha256, bytes }) => ({ name, url, sha256, bytes }))).toEqual(LOCAL_STT_MODEL_MANIFEST.map(({ name, url, sha256, bytes }) => ({ name, url, sha256, bytes })));
    expect(LOCAL_STT_MODEL_MANIFEST.map((f) => f.name).sort()).toEqual(Object.values(LOCAL_STT_MODEL_FILES).sort());
  });

  it('archive officielle et VAD épinglés, adresses https sur les hôtes officiels', () => {
    expect(MODEL_ARCHIVE).toEqual({ ...LOCAL_STT_MODEL_ARCHIVE });
    expect(VAD_FILE.to).toBe(`vad/${LOCAL_STT_VAD_FILE}`);
    for (const f of [...LOCAL_STT_MODEL_MANIFEST, LOCAL_STT_MODEL_ARCHIVE, VAD_FILE]) {
      expect(f.url).toMatch(/^https:\/\/(huggingface\.co\/csukuangfj\/|github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\/)/);
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('taille annoncée du modèle : environ 358 Mio', () => {
    expect(LOCAL_STT_MODEL_BYTES).toBe(112442483 + 262226114 + 816730);
    expect(Math.round(LOCAL_STT_MODEL_BYTES / 1024 / 1024)).toBe(358);
  });
});


describe('US-004 : taux d’erreur de mots (WER) de la mesure du vrai moteur', () => {
  it('normalisation : casse, ponctuation, apostrophes et traits d’union', () => {
    expect(words('L’avancement du lot-deux, validé !')).toEqual(['l', 'avancement', 'du', 'lot', 'deux', 'validé']);
  });
  it('identique : 0 ; une substitution, une suppression, une insertion sur 4 mots : 3/4', () => {
    expect(wordErrorRate('La séance est ouverte.', 'la séance est ouverte').wer).toBe(0);
    expect(wordErrorRate('la séance est ouverte', 'la scéance ouverte maintenant')).toMatchObject({ errors: 3, refWords: 4, wer: 0.75 });
    expect(wordErrorRate('', '').wer).toBe(0);
  });
});
