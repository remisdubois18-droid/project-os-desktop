/**
 * Chantier M — mission 2 : fonctions pures de la conservation (sans durée par défaut, justification), adaptateur de
 * transcription (requête multipart, réponse, erreurs), découpage d'un texte long pour l'assistant et fusion des actions.
 */
import { describe, expect, it } from 'vitest';
import { RECORDING_NOTES, retentionCandidates, retentionCutoff, retentionRuleProblems } from '../../src/core/recordings/retention';
import {
  ASSISTANT_MAX_INPUT,
  AssistantError,
  TRANSCRIPTION_MAX_UPLOAD_BYTES,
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
    const r = buildTranscriptionRequest({ baseUrl: 'https://t.exemple/v1/', model: 'm' }, 'k', audio, 'réunion "1".wav', 'audio/wav', 'fr');
    expect(r.url).toBe('https://t.exemple/v1/audio/transcriptions');
    expect(r.headers.authorization).toBe('Bearer k');
    const text = new TextDecoder('latin1').decode(r.body);
    expect(text).toMatch(/name="model"\r\n\r\nm\r\n/);
    expect(text).toMatch(/name="response_format"\r\n\r\nverbose_json/);
    expect(text).toMatch(/name="language"\r\n\r\nfr/);
    expect(text).toContain('filename="réunion _1_.wav"'.replace('é', 'Ã©'));
    expect(buildTranscriptionRequest({ baseUrl: 'https://t.exemple/v1', model: 'm' }, 'k', audio, 'réunion "1".wav', 'audio/wav', 'fr').body).toEqual(r.body);
    expect(() => buildTranscriptionRequest({ baseUrl: 'https://t', model: ' ' }, null, audio, 'a.wav', 'audio/wav', null)).toThrow(AssistantError);
    expect(() => buildTranscriptionRequest({ baseUrl: 'https://t', model: 'm' }, null, new Uint8Array(TRANSCRIPTION_MAX_UPLOAD_BYTES + 1), 'a.wav', 'audio/wav', null)).toThrow(/taille maximale/);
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
    expect(merged.warnings).toEqual(['w1', '1 action(s) en double entre les parties du texte : non reprise(s).']);
  });
});
