/** D-1246 : ce que l'écran propose de supprimer selon ce qui reste d'un enregistrement, et ce qu'il dit après. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RecordingConsent, RecordingSummary, TranscriptSummary } from '../../src/core/contracts/api/recordings';

vi.mock('../../src/renderer/api/client', async () => ({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
const { LeftAfterWithdrawal, RecordingFiles, remainingOf, removalChoices, removedSentence } = await import('../../src/renderer/features/recordings/RemoveRecording');

const text = (deletedAt: string | null) => ({ deletedAt }) as TranscriptSummary;
const rec = (over: Partial<RecordingSummary>) => ({ id: 'r', fileName: 'comite.wav', source: 'audio', audioDeletedAt: null, transcripts: [], ...over }) as RecordingSummary;
const consent = (decision: RecordingConsent['decision']) => ({ kind: 'recording', decision }) as RecordingConsent;
const noop = () => undefined;

describe('ce qui reste, ce qui est proposé', () => {
  it('compte les sons et les versions encore lisibles ; une transcription importée n’a pas de son', () => {
    expect(remainingOf([rec({ transcripts: [text(null), text(null), text('2026-12-30')] }), rec({ source: 'transcript', transcripts: [text(null)] }), rec({ audioDeletedAt: '2026-12-30' })])).toEqual({ sounds: 1, texts: 3 });
  });
  it('un choix seulement quand il y a un son et un texte', () => {
    expect(removalChoices({ sounds: 1, texts: 2 }).map((c) => c.label)).toEqual(['Le son et les transcriptions (2 versions)', 'Le son seulement', 'Les transcriptions (2 versions) seulement']);
    expect(removalChoices({ sounds: 1, texts: 0 })).toEqual([{ what: 'audio', label: 'Le son' }]);
    expect(removalChoices({ sounds: 0, texts: 1 })).toEqual([{ what: 'transcripts', label: 'La transcription' }]);
    expect(removalChoices({ sounds: 0, texts: 0 })).toEqual([]);
  });
  it('la phrase dit ce qui est parti, et le fichier resté sur le disque', () => {
    expect(removedSentence({ at: '', sounds: 1, transcripts: 2, pending: 0 })).toBe('1 son supprimé, 2 textes de transcription supprimés.');
    expect(removedSentence({ at: '', sounds: 1, transcripts: 0, pending: 1 })).toContain('n’a pas pu être retiré du disque');
    expect(removedSentence({ at: '', sounds: 0, transcripts: 0, pending: 0 })).toBe('Il ne restait rien à supprimer.');
  });
});

describe('boutons de la carte et encadré après un retrait', () => {
  const card = (r: RecordingSummary) => renderToStaticMarkup(h(RecordingFiles, { rec: r, onChanged: noop }));
  it('son : copie et suppression ; texte seul : suppression ; plus rien : aucun bouton', () => {
    expect(card(rec({}))).toMatch(/Enregistrer une copie du son….*Supprimer cet enregistrement…/s);
    const imported = card(rec({ source: 'transcript', transcripts: [text(null)] }));
    expect(imported).toContain('Supprimer cette transcription…');
    expect(imported).not.toContain('copie du son');
    expect(card(rec({ audioDeletedAt: '2026-12-30', transcripts: [text('2026-12-30')] }))).not.toContain('<button');
  });
  it('proposé seulement quand l’accord n’est plus donné et qu’il reste des paroles', () => {
    const left = (over: object) => renderToStaticMarkup(h(LeftAfterWithdrawal, { state: { recordingConsent: null, consents: [consent('granted'), consent('withdrawn')], recordings: [rec({})], ...over }, onChanged: noop }));
    expect(left({})).toContain('Un enregistrement de cette réunion reste sur ce poste');
    expect(left({ recordingConsent: consent('granted') })).toBe('');
    expect(left({ recordings: [rec({ audioDeletedAt: '2026-12-30' })] })).toBe('');
    expect(left({ consents: [] })).toBe('');
  });
});
