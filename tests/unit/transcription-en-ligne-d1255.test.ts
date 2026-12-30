/** Transcription en ligne : ce qui se demande selon le service et le modèle (D-1255). */
import { describe, expect, it } from 'vitest';
import { buildTranscriptionRequest, parseTranscriptionResponse, refusesTimes, replyAskedOf, uploadLimit } from '../../src/core/providers/transcription';
import { ONLINE_LIMIT_NOTE, onlineTooBig } from '../../src/renderer/features/recordings/transcription-text';

const OPENAI = 'https://api.openai.com/v1';
const MISTRAL = 'https://api.mistral.ai/v1';
const fields = (baseUrl: string, model: string, untimedModel?: string) => {
  const spec = buildTranscriptionRequest({ baseUrl, model, untimedModel }, 'x', new Uint8Array([1, 2, 3]), { fileName: 'a.mp3', mimeType: 'audio/mpeg', language: 'fr' });
  const body = new TextDecoder().decode(spec.body as Uint8Array);
  return Object.fromEntries([...body.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)\r\n/g)].map((m) => [m[1], m[2]]));
};

describe('demande envoyée', () => {
  it('les heures sont demandées à un service compatible, comme avant', () => {
    expect(fields('https://stt.example/v1', 'whisper-large-v3')).toEqual({ model: 'whisper-large-v3', response_format: 'verbose_json', language: 'fr' });
    expect(fields(OPENAI, 'whisper-1')).toMatchObject({ response_format: 'verbose_json', language: 'fr' });
  });

  it('le modèle qui remplace whisper-1 reçoit une demande qu’il accepte', () => {
    expect(fields(OPENAI, 'gpt-transcribe')).toEqual({ model: 'gpt-transcribe', response_format: 'json', 'languages[]': 'fr' });
    expect(fields(OPENAI, 'gpt-4o-mini-transcribe')).toEqual({ model: 'gpt-4o-mini-transcribe', response_format: 'json', language: 'fr' });
    expect(fields('https://relais.example/v1', 'openai/gpt-transcribe')).toMatchObject({ response_format: 'json', 'languages[]': 'fr' });
  });

  it('Mistral : passages et voix demandés à sa façon', () => {
    expect(fields(MISTRAL, 'voxtral-mini-transcribe-3')).toEqual({ model: 'voxtral-mini-transcribe-3', timestamp_granularities: 'segment', diarize: 'true', language: 'fr' });
  });

  it('un modèle qui a refusé les heures reçoit ensuite une demande de texte seul, pas les autres', () => {
    expect(replyAskedOf({ baseUrl: 'https://stt.example', model: 'm', untimedModel: 'm' })).toBe('text');
    expect(replyAskedOf({ baseUrl: 'https://stt.example', model: 'autre', untimedModel: 'm' })).toBe('detailed');
    expect(refusesTimes(400, '{"error":{"param":"response_format"}}')).toBe(true);
    expect(refusesTimes(400, '{"error":{"message":"fichier illisible"}}')).toBe(false);
    expect(refusesTimes(500, 'response_format')).toBe(false);
  });
});

describe('réponse lue', () => {
  it('les repères de voix de Mistral deviennent « Voix 1 », « Voix 2 »', () => {
    const segment = (text: string, start: number, speaker_id: string | null) => ({ type: 'transcription_segment', text, start, end: start + 1, speaker_id });
    const r = parseTranscriptionResponse(200, JSON.stringify({ model: 'v', text: 'A B C', language: null, segments: [segment(' A', 0, 'speaker_4'), segment('B', 1, 'speaker_1'), segment('C', 2, 'speaker_4'), segment('D', 3, null)] }), 'v');
    expect(r.segments.map((s) => [s.startMs, s.text, s.speaker])).toEqual([[0, 'A', 'Voix 1'], [1000, 'B', 'Voix 2'], [2000, 'C', 'Voix 1'], [3000, 'D', null]]);
  });
});

describe('taille acceptée (OpenAI : 25 Mo)', () => {
  it('dite pour chaque service, refusée avant l’envoi', () => {
    const mo = 1024 * 1024;
    expect(uploadLimit(OPENAI).maxBytes).toBeLessThan(25 * mo);
    expect(uploadLimit('https://api.openai.com.exemple.org/v1').maxBytes).toBe(100 * mo);
    expect(onlineTooBig(60 * mo, OPENAI)).toBe('Cet enregistrement pèse 60 Mo. Ce service en ligne accepte moins de 25 Mo. Transcrivez-le sur ce poste, ou découpez-le.');
    expect(onlineTooBig(60 * mo, MISTRAL)).toBeNull();
    expect(ONLINE_LIMIT_NOTE).toContain('OpenAI moins de 25 Mo');
    expect(() => buildTranscriptionRequest({ baseUrl: OPENAI, model: 'm' }, null, new Uint8Array(25 * mo), { fileName: 'a.wav', mimeType: 'audio/wav', language: null })).toThrow(/moins de 25 Mo/);
  });
});
