/**
 * D-334 : la construction reproductible du moteur (`scripts/fetch-local-stt.mjs`) et le téléchargement au premier usage
 * (`LOCAL_STT_MODEL_MANIFEST`) épinglent exactement les mêmes fichiers : mêmes noms, tailles, empreintes et adresses.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error Script de construction en JavaScript.
import { MODEL_ARCHIVE, MODEL_FILES, SHERPA_WINDOWS, VAD_FILE } from '../../scripts/fetch-local-stt.mjs';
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

  it('EFC-09 : adresses figées sur une révision précise, jamais une branche', () => {
    for (const f of LOCAL_STT_MODEL_MANIFEST) expect(f.url).toMatch(/\/resolve\/[0-9a-f]{40}\/[^/]+$/);
  });

  it('bibliothèque Windows sans synthèse de la parole : publication officielle, à la version de sherpa-onnx installée', () => {
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version: string }> };
    expect(lock.packages['node_modules/sherpa-onnx-node']!.version).toBe(SHERPA_WINDOWS.version);
    expect(SHERPA_WINDOWS.url).toBe(`https://github.com/k2-fsa/sherpa-onnx/releases/download/v${SHERPA_WINDOWS.version}/sherpa-onnx-v${SHERPA_WINDOWS.version}-win-x64-shared-MT-Release-no-tts.tar.bz2`);
    for (const h of [SHERPA_WINDOWS.sha256, SHERPA_WINDOWS.library.sha256]) expect(h).toMatch(/^[0-9a-f]{64}$/);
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

describe('D-334 : installateur complet — copie du modèle contrôlé avant la construction', () => {
  it('modèle absent ou différent : rien n’est copié, problèmes nommés', async () => {
    // @ts-expect-error Script de construction en JavaScript.
    const { stageModel } = await import('../../scripts/dist-win-complet.mjs');
    const { mkdtempSync, writeFileSync, existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const root = mkdtempSync(join(tmpdir(), 'pos-complet-'));
    writeFileSync(join(root, 'small-tokens.txt'), 'autre');
    const problems: string[] = stageModel(root, join(root, 'stage'));
    expect(problems).toHaveLength(3);
    expect(problems.join(' ')).toContain('taille ou empreinte différente');
    expect(existsSync(join(root, 'stage'))).toBe(false);
  });
});
