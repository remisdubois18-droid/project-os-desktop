/**
 * Mandat D-288, tranche rd-4g (RD-4g) : libellés d'une transcription partielle (fonctions pures, sans écran).
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { partialSpokenSentence, partialUntilLabel, type TranscriptSummary } from '../../src/core/contracts/api/recordings';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }) }));
const { keptPartialSentence, partialView } = await import('../../src/renderer/features/recordings/transcription-progress');
const { TranscribeView } = await import('../../src/renderer/features/recordings/TranscribeStep');
const model = await import('../../src/renderer/features/recordings/transcription-model');
const text = await import('../../src/renderer/features/recordings/transcription-text');

describe('RD-4g — fin d’une partielle', () => {
  it('minutes entières reçues, secondes sous la minute, heures au-delà', () => {
    expect(partialUntilLabel(12 * 60_000)).toBe('jusqu’à 12 min');
    expect(partialUntilLabel(12 * 60_000 + 59_000)).toBe('jusqu’à 12 min');
    expect(partialUntilLabel(45_000)).toBe('jusqu’à 45 s');
    expect(partialUntilLabel(65 * 60_000)).toBe('jusqu’à 1 h 05 min');
    expect(partialUntilLabel(Number.NaN)).toBe('jusqu’à 0 s');
    expect(partialUntilLabel(-5)).toBe('jusqu’à 0 s');
  });
});

describe('RD-4g — signalement à l’écran', () => {
  it('rien pour une transcription complète (ancienne ou nouvelle)', () => {
    expect(partialView({ partialUntilMs: null, replacedBy: null })).toBeNull();
    expect(partialView({})).toBeNull();
  });
  it('partielle en cours de validité : badge, fin et relance', () => {
    const v = partialView({ partialUntilMs: 12 * 60_000, replacedBy: null })!;
    expect(v.badge).toBe('Partielle (jusqu’à 12 min)');
    expect(v.sentence).toMatch(/passages reçus avant l’arrêt/);
    expect(v.sentence).toMatch(/Relancez la transcription/);
    expect(v.sentence).not.toMatch(/\(s\)/);
  });
  it('partielle remplacée : nomme la version complète', () => {
    expect(partialView({ partialUntilMs: 60_000, replacedBy: 3 })!.sentence).toBe('Transcription partielle, remplacée par la transcription complète n° 3.');
  });
});

describe('RD-4g relance 1 — étape « Transcrire »', () => {
  const t = (version: number, partialUntilMs: number | null, replacedBy: number | null = null) => ({ version, partialUntilMs, replacedBy }) as unknown as TranscriptSummary;
  it('phrase gardée : seulement pour une partielle créée depuis le lancement et non remplacée', () => {
    expect(keptPartialSentence([t(1, null)], 1)).toBeNull();
    expect(keptPartialSentence([t(1, null), t(2, 12 * 60_000, 3), t(3, null)], 3)).toBeNull();
    expect(keptPartialSentence([t(1, null), t(2, 6 * 60_000, 3)], 1)).toBeNull();
    expect(keptPartialSentence([t(1, null), t(2, 12 * 60_000)], 1)).toBe('Les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 2 (jusqu’à 12 min). Relancez la transcription pour obtenir le texte complet.');
  });
  it('relance 2 : rien de nouveau gardé, une partielle plus ancienne reste la dernière : elle est nommée', () => {
    const sentence = 'Rien de nouveau n’est gardé ; la transcription partielle n° 1 (jusqu’à 12 min) reste la dernière. Relancez la transcription pour obtenir le texte complet.';
    expect(keptPartialSentence([t(1, 12 * 60_000)], 1)).toBe(sentence);
    // Supprimée (conservation) : jamais nommée.
    expect(keptPartialSentence([{ ...t(1, 12 * 60_000), deletedAt: '2026-12-10T00:00:00Z' } as TranscriptSummary], 1)).toBeNull();
    // Correction à la main d'une partielle : la dernière version est la corrigée, encore partielle.
    expect(keptPartialSentence([t(1, 12 * 60_000), t(2, 12 * 60_000)], 2)).toBe(sentence.replace('n° 1', 'n° 2'));
  });
  it('confirmation de l’annulation : les passages reçus sont gardés', () => {
    expect(text.CANCEL_CONFIRM.question).toBe('Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle.');
  });
  const noop = () => undefined;
  const view = (over: Record<string, unknown>) =>
    renderToStaticMarkup(
      h(TranscribeView, {
        fileName: 'comite.wav', access: 'ok', canWrite: true, showEngine: false, engine: model.engineView({ state: 'ready', detail: '', configId: 'c' }, true),
        choices: [{ id: 'local', label: 'Sur ce poste', embedded: true }], choiceId: 'local', language: 'fr', duration: model.durationNote(null, null),
        phase: 'idle', progress: null, confirmCancel: false, cancelRequested: false, failure: null, online: null, busy: false, localUsable: true,
        onChoice: noop, onLanguage: noop, onTranscribe: noop, onPreview: noop, onChecked: noop, onAskCancel: noop, onConfirmCancel: noop, onKeepGoing: noop,
        dropAudio: false, onDropAudio: noop, ...over,
      } as Parameters<typeof TranscribeView>[0]),
    );
  it('annulée avec une partielle gardée : jamais « rien n’a été conservé »', () => {
    const html = view({ phase: 'cancelled', keptPartial: 'Les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1 (jusqu’à 12 min).' });
    expect(html).toContain('Transcription annulée : les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1');
    expect(html).not.toContain('rien n’a été conservé');
    expect(view({ phase: 'cancelled' })).toContain('rien n’a été conservé');
  });
  it('échec avec une partielle gardée : la phrase suit l’échec', () => {
    const html = view({ phase: 'failed', failure: model.failureOf({ code: 'CONFLICT', details: { kind: 'crashed' } }), keptPartial: 'Les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1 (jusqu’à 6 min).' });
    expect(html).toContain('data-kept-partial');
    expect(html).toContain('jusqu’à 6 min');
  });
  it('phrase du compte rendu et du partage', () => {
    expect(partialSpokenSentence(6 * 60_000)).toBe('Transcription partielle (jusqu’à 6 min) : la suite de la réunion n’a pas été transcrite.');
  });
});

describe('RD-4g relance 2 — bloc de clôture de la réunion', () => {
  it('une partielle n’est pas « faite » : fin dite, relance complète proposée', async () => {
    const { processingView, START_LABEL } = await import('../../src/renderer/features/meetings/MinutesProcessing');
    const base = {
      recording: { fileName: 'comite.wav', seconds: 900, audioDeleted: false, transcriptOnly: false },
      chain: { phase: 'idle' } as never,
      progress: null,
      marks: null,
      draft: null,
      engine: 'local' as const,
      editable: true,
    };
    const partial = processingView({ ...base, transcript: { version: 2, partialUntilMs: 12 * 60_000 } });
    const step = partial.steps.find((s) => s.key === 'transcription')!;
    expect(step.text).toBe('partielle (jusqu’à 12 min, version 2) : relancez la transcription pour obtenir le texte complet');
    expect(step.text).not.toContain('faite');
    expect(step.state).toBe('todo');
    expect(partial.primary).toEqual({ action: 'start', label: START_LABEL });
    const full = processingView({ ...base, transcript: { version: 3, partialUntilMs: null } });
    expect(full.steps.find((s) => s.key === 'transcription')!.text).toBe('faite (version 3)');
    expect(full.primary?.action).toBe('draft');
  });
  it('partielle remplacée par une partielle qui va plus loin : la phrase le dit', () => {
    expect(partialView({ partialUntilMs: 60_000, replacedBy: 2, replacedByPartial: true })!.sentence).toBe('Transcription partielle, remplacée par la transcription partielle n° 2, qui va au moins aussi loin.');
  });
});
