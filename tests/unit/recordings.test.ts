/**
 * Chantier M — mission 2 : fonctions pures de la conservation (sans durée par défaut, justification), adaptateur de
 * transcription (requête multipart, réponse, erreurs), découpage d'un texte long pour l'assistant et fusion des actions ;
 * signature des formats audio, nom conservé (extension gardée), frontière multipart absente de l'audio.
 */
import { describe, expect, it } from 'vitest';
import { audioSignatureProblem, audioStoredName } from '../../src/core/recordings/audio';
import { RECORDING_NOTES, retentionCandidates, retentionCutoff, retentionRuleProblems } from '../../src/core/recordings/retention';
import {
  ASSISTANT_MAX_INPUT,
  AssistantError,
  TRANSCRIPTION_MAX_UPLOAD_BYTES,
  boundaryFor,
  buildTranscriptionRequest,
  mergeActions,
  parseTranscriptionResponse,
  splitForAssistant,
} from '../../src/core/providers';

describe('conservation', () => {
  const now = new Date('2026-10-31T00:00:00Z');
  const items = [
    { id: 'a', createdAt: '2026-09-01T00:00:00Z', deletedAt: null },
    { id: 'b', createdAt: '2026-10-30T00:00:00Z', deletedAt: null },
    { id: 'c', createdAt: '2026-08-01T00:00:00Z', deletedAt: '2026-09-01T00:00:00Z' },
  ];
  it('sans règle : rien n’est supprimé (aucune durée par défaut)', () => {
    expect(retentionCutoff(null, now)).toBeNull();
    expect(retentionCandidates(items, null, now)).toEqual([]);
  });
  it('avec une durée : seuls les éléments plus anciens et non supprimés', () => {
    expect(retentionCandidates(items, 30, now).map((i) => i.id)).toEqual(['a']);
  });
  it('justification exigée pour une durée ; aucun minimum légal codé', () => {
    expect(retentionRuleProblems(30, undefined)).toHaveLength(1);
    expect(retentionRuleProblems(1, 'Validation du compte rendu')).toEqual([]);
    expect(retentionRuleProblems(null, undefined)).toEqual([]);
    expect(RECORDING_NOTES.join(' ')).toMatch(/aucun « minimum légal »/);
  });
});

describe('adaptateur de transcription (API audio/transcriptions compatible OpenAI)', () => {
  const audio = new Uint8Array([1, 2, 3, 4, 5]);
  it('requête multipart : modèle, format détaillé, langue, fichier ; jeton porteur ; déterministe', () => {
    const r = buildTranscriptionRequest({ baseUrl: 'https://t.exemple/v1/', model: 'm' }, 'k', audio, { fileName: 'réunion "1".wav', mimeType: 'audio/wav', language: 'fr' });
    expect(r.url).toBe('https://t.exemple/v1/audio/transcriptions');
    expect(r.headers.authorization).toBe('Bearer k');
    const text = new TextDecoder('latin1').decode(r.body);
    expect(text).toMatch(/name="model"\r\n\r\nm\r\n/);
    expect(text).toMatch(/name="response_format"\r\n\r\nverbose_json/);
    expect(text).toMatch(/name="language"\r\n\r\nfr/);
    expect(text).toContain('filename="réunion _1_.wav"'.replace('é', 'Ã©'));
    expect(buildTranscriptionRequest({ baseUrl: 'https://t.exemple/v1', model: 'm' }, 'k', audio, { fileName: 'réunion "1".wav', mimeType: 'audio/wav', language: 'fr' }).body).toEqual(r.body);
    expect(() => buildTranscriptionRequest({ baseUrl: 'https://t', model: ' ' }, null, audio, { fileName: 'a.wav', mimeType: 'audio/wav', language: null })).toThrow(AssistantError);
    expect(() => buildTranscriptionRequest({ baseUrl: 'https://t', model: 'm' }, null, new Uint8Array(TRANSCRIPTION_MAX_UPLOAD_BYTES + 1), { fileName: 'a.wav', mimeType: 'audio/wav', language: null })).toThrow(/taille maximale/);
  });
  it('réponse détaillée : segments horodatés ; sans segments : un segment ; erreurs classées', () => {
    const r = parseTranscriptionResponse(200, JSON.stringify({ text: 'A. B.', language: 'french', segments: [{ start: 0, end: 1.5, text: ' A.' }, { start: 1.5, end: 3, text: 'B.' }] }), 'm');
    expect(r).toEqual({ language: 'french', text: 'A. B.', model: 'm', segments: [{ startMs: 0, endMs: 1500, text: 'A.', speaker: null }, { startMs: 1500, endMs: 3000, text: 'B.', speaker: null }] });
    expect(parseTranscriptionResponse(200, JSON.stringify({ text: 'Seul', duration: 2 }), 'm').segments).toEqual([{ startMs: 0, endMs: 2000, text: 'Seul', speaker: null }]);
    expect(() => parseTranscriptionResponse(200, '{ x', 'm')).toThrow(/illisible/);
    expect(() => parseTranscriptionResponse(200, '{}', 'm')).toThrow(/sans texte/);
    expect(() => parseTranscriptionResponse(401, '{"error":{"message":"no"}}', 'm')).toThrow(/Accès refusé/);
  });
});

describe('texte long pour l’assistant (limite de P5 étendue)', () => {
  it('découpage aux paragraphes et aux phrases, parties au plus de la limite, rien perdu', () => {
    const para = (n: number) => `Paragraphe ${n}. ` + 'Une phrase utile. '.repeat(200);
    const text = Array.from({ length: 20 }, (_, i) => para(i)).join('\n\n');
    const parts = splitForAssistant(text);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(ASSISTANT_MAX_INPUT);
    expect(parts.join(' ').replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' ').trim());
    expect(splitForAssistant('court')).toEqual(['court']);
    const blob = 'x'.repeat(45_000);
    expect(splitForAssistant(blob).map((p) => p.length)).toEqual([20_000, 20_000, 5_000]);
  });
  it('fusion : doublons de titre retirés entre les parties, avertissements gardés', () => {
    const merged = mergeActions([
      { actions: [{ title: 'Envoyer le CR', fields: {}, excerpt: null }], warnings: ['w1'] },
      { actions: [{ title: '  envoyer  le cr ', fields: {}, excerpt: null }, { title: 'Budget', fields: {}, excerpt: null }], warnings: [] },
    ]);
    expect(merged.actions.map((a) => a.title)).toEqual(['Envoyer le CR', 'Budget']);
    expect(merged.warnings).toEqual(['w1', '1 action en double entre les parties du texte : non reprise.']);
  });
});

describe('fichiers audio (M2-M-6, M2-M-7) et frontière multipart (M2-M-10)', () => {
  const b = (...parts: (string | number[])[]) => new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
  it('signature du format contrôlée pour chaque extension acceptée', () => {
    expect(audioSignatureProblem('.wav', b('RIFF', [0, 0, 0, 0], 'WAVEfmt '))).toBeNull();
    expect(audioSignatureProblem('.WAV', b('RIFF', [0, 0, 0, 0], 'AVI '))).toMatch(/RIFF\/WAVE/);
    expect(audioSignatureProblem('.mp3', b('ID3', [3, 0]))).toBeNull();
    expect(audioSignatureProblem('.mp3', b([0xff, 0xfb, 0x90]))).toBeNull();
    expect(audioSignatureProblem('.mp3', b('Ceci est un texte'))).toMatch(/ne correspond pas au format \.mp3/);
    expect(audioSignatureProblem('.m4a', b([0, 0, 0, 0x20], 'ftypM4A '))).toBeNull();
    expect(audioSignatureProblem('.mp4', b([0, 0, 0, 0x20], 'ftypisom'))).toBeNull();
    expect(audioSignatureProblem('.mp4', b('RIFF'))).toMatch(/ftyp/);
    expect(audioSignatureProblem('.aac', b([0xff, 0xf1, 0x50]))).toBeNull();
    for (const ext of ['.ogg', '.oga', '.opus']) expect(audioSignatureProblem(ext, b('OggS', [0]))).toBeNull();
    expect(audioSignatureProblem('.webm', b([0x1a, 0x45, 0xdf, 0xa3]))).toBeNull();
    expect(audioSignatureProblem('.flac', b('fLaC'))).toBeNull();
    expect(audioSignatureProblem('.flac', b('OggS'))).toMatch(/fLaC/);
    expect(audioSignatureProblem('.txt', b('x'))).toMatch(/non accepté/);
    expect(audioSignatureProblem('.wav', new Uint8Array(0))).not.toBeNull();
  });
  it('nom conservé : portable, borné, extension gardée', () => {
    const long = `${'Compte rendu du comite de pilotage '.repeat(4)}.wav`;
    const n = audioStoredName(long, '.wav', 120);
    expect(n.endsWith('.wav')).toBe(true);
    expect(n.length).toBeLessThanOrEqual(120);
    expect(audioStoredName('Réunion: "1".MP3', '.mp3')).toBe('Réunion_ _1_.mp3');
    expect(audioStoredName('.wav', '.wav')).toBe('audio.wav');
  });
  it('frontière multipart jamais présente dans l’audio, même fabriqué pour la contenir', () => {
    // Audio de 409 600 octets : l'empreinte n'échantillonne qu'un octet sur 100 ; la frontière calculée est recopiée
    // aux positions 1 à 99 (non échantillonnées) : même empreinte, donc même frontière candidate, présente dans l'audio.
    const audio = new Uint8Array(4096 * 100).fill(9);
    const first = boundaryFor(audio);
    expect(boundaryFor(audio)).toBe(first); // déterministe
    const crafted = audio.slice();
    crafted.set(new TextEncoder().encode(first), 1);
    const text = (u: Uint8Array) => new TextDecoder('latin1').decode(u);
    expect(text(crafted).includes(first)).toBe(true);
    const chosen = boundaryFor(crafted);
    expect(chosen).not.toBe(first);
    expect(text(crafted).includes(chosen)).toBe(false);
    const req = buildTranscriptionRequest({ baseUrl: 'https://t', model: 'm' }, null, crafted, { fileName: 'a.wav', mimeType: 'audio/wav', language: null });
    expect(req.headers['content-type']).toBe(`multipart/form-data; boundary=${chosen}`);
  });
  it('M2R1-M-4 : audio fabriqué avec des dizaines de milliers de variantes : un seul parcours, durée bornée', () => {
    // 4 Mio : l'empreinte n'échantillonne qu'un octet sur 1 024 ; 20 variantes par bloc, hors des octets échantillonnés.
    const audio = new Uint8Array(4 * 1024 * 1024).fill(7);
    const base = boundaryFor(audio);
    const enc = new TextEncoder();
    let n = 1;
    for (let block = 0; block < 4096; block++) {
      for (let k = 0; k < 20; k++) {
        const v = enc.encode(`${base}x${n++}z`);
        audio.set(v, block * 1024 + 1 + k * 50);
      }
    }
    expect(boundaryFor(audio).startsWith(base)).toBe(true); // même empreinte : même base
    const t0 = Date.now();
    const chosen = boundaryFor(audio);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(chosen).toBe(`${base}x${n}z`); // les variantes 1 à n-1 sont présentes
    expect(new TextDecoder('latin1').decode(audio).includes(chosen)).toBe(false);
  });
});
