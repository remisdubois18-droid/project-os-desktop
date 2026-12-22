/**
 * IA-ANON, relance 1 (UC-31, UC-41) — avertissement avant d'envoyer la voix à une transcription en ligne (réponse du
 * propriétaire, 2026-11-18 : « Prévenir avant ») : présent en ligne, **avant** la case d'accord ; absent pour le moteur
 * de ce poste et pour un service à une adresse de ce poste. Rendu statique de la vue pure.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LocalEngineState } from '../../src/core/contracts/api/providers';
import { VOICE_NOT_MASKED } from '../../src/core/providers/anonymize-voice';

vi.mock('../../src/renderer/api/client', async () => ({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }) }));

const { TranscribeView } = await import('../../src/renderer/features/recordings/TranscribeStep');
const model = await import('../../src/renderer/features/recordings/transcription-model');

type Props = Parameters<typeof TranscribeView>[0];
const noop = () => undefined;
const ready: LocalEngineState = { state: 'ready', detail: '', configId: 'cfg1' };
const base = (over: Partial<Props> = {}): Props => ({
  fileName: 'comite.wav',
  access: 'ok',
  canWrite: true,
  showEngine: false,
  engine: model.engineView(ready, true),
  choices: [{ id: 'local', label: 'Sur ce poste', embedded: true }],
  choiceId: 'local',
  language: 'fr',
  duration: model.durationNote(null, null),
  phase: 'idle',
  progress: null,
  confirmCancel: false,
  cancelRequested: false,
  failure: null,
  online: null,
  busy: false,
  localUsable: true,
  onChoice: noop,
  onLanguage: noop,
  onTranscribe: noop,
  onPreview: noop,
  onChecked: noop,
  onAskCancel: noop,
  onConfirmCancel: noop,
  onKeepGoing: noop,
  ...over,
});
const preview = (sendsOutside: boolean) =>
  ({
    recording: { id: 'r1', fileName: 'comite.wav', mimeType: 'audio/wav', size: 2048 },
    recordingConsent: { inForce: true },
    config: { id: 's1', label: 'Service', providerLabel: 'Service', model: 'm', destination: sendsOutside ? 'stt.example' : 'ce poste (127.0.0.1:9000)', sendsOutside, embedded: false },
    language: 'fr',
    dataSent: ['le fichier audio « comite.wav » (2 Ko)'],
    url: 'https://stt.example/v1/audio/transcriptions',
    maxUploadBytes: 1,
    fingerprint: 'f',
  }) as never;
const service = { choices: [{ id: 's1', label: 'Service', embedded: false }], choiceId: 's1' };
const view = (over: Partial<Props>) => renderToStaticMarkup(h(TranscribeView, base(over)));

describe('avertissement « la voix part telle quelle »', () => {
  it('le texte dit que les noms prononcés ne peuvent pas être masqués et conseille le moteur de ce poste', () => {
    expect(VOICE_NOT_MASKED).toContain('La voix part telle quelle');
    expect(VOICE_NOT_MASKED).toContain('les noms prononcés ne peuvent pas être masqués');
    expect(VOICE_NOT_MASKED).toContain('Préférez le moteur de ce poste');
  });

  it('service en ligne : présent dans l’aperçu, avant la case d’accord', () => {
    const markup = view({ ...service, online: { preview: preview(true), checked: false } });
    expect(markup).toContain('data-voice-warning');
    expect(markup).toContain(VOICE_NOT_MASKED);
    expect(markup.indexOf('data-voice-warning')).toBeGreaterThan(0);
    expect(markup.indexOf('data-voice-warning')).toBeLessThan(markup.indexOf('type="checkbox"'));
  });

  it('moteur de ce poste : absent', () => {
    const markup = view({});
    expect(markup).not.toContain('data-voice-warning');
    expect(markup).not.toContain('La voix part telle quelle');
  });

  it('service à une adresse de ce poste, ou aperçu pas encore demandé : absent', () => {
    expect(view({ ...service, online: { preview: preview(false), checked: false } })).not.toContain('data-voice-warning');
    expect(view({ ...service, online: { preview: null, checked: false } })).not.toContain('data-voice-warning');
  });
});

describe('V-14 — lieu du traitement avant l’envoi de la voix', () => {
  it('même encadré que les assistants, avant la case d’accord ; rien pour un traitement sur ce poste', () => {
    const outside = view({ ...service, online: { preview: preview(true), checked: false } });
    expect(outside).toContain('data-processing-zone');
    expect(outside.indexOf('data-processing-zone')).toBeLessThan(outside.indexOf('type="checkbox"'));
    expect(view({ ...service, online: { preview: preview(false), checked: false } })).not.toContain('data-processing-zone');
    expect(view({})).not.toContain('data-processing-zone');
  });
});
