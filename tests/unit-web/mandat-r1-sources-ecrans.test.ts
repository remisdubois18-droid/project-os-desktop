/**
 * Mandat D-288, tranche r1-sources — écrans, en rendu statique (aucun navigateur, aucun appel réel) : dialogue d'import
 * d'une transcription (champs exigés, refus dit dans le dialogue) ; carte d'une transcription importée (badge, provenance,
 * aucune étape « Transcrire ») ; locuteur montré, jamais « Locuteur inconnu » à la place du texte ; phrase des propos non
 * recueillis ; ligne de conservation du compte rendu publié ; case « Ne pas garder le son » décochée par défaut.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptureSummary, RecordingSummary, TranscriptDetail } from '../../src/core/contracts/api/recordings';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
const queue: { results: unknown[]; index: number } = { results: [], index: 0 };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: queue.results[queue.index++], error: null, loading: false, reload: () => undefined }),
}));

const { TranscriptImportView, importFormProblems, EMPTY_IMPORT_FORM } = await import('../../src/renderer/features/recordings/TranscriptImportDialog');
const { RecordingCard, TranscriptPanel, PublishedMinutesRetention } = await import('../../src/renderer/features/recordings/RecordingsPage');
const { CaptureGapsView } = await import('../../src/renderer/features/recordings/TranscriptionPanel');
const { TranscribeView } = await import('../../src/renderer/features/recordings/TranscribeStep');
const { ShareBlock } = await import('../../src/renderer/features/recordings/RecordingShares');
const model = await import('../../src/renderer/features/recordings/transcription-model');

const noop = () => undefined;
const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/\s+/g, ' ');
const local = (h_: number, m: number) => new Date(2026, 11, 8, h_, m, 0).toISOString();
const PROJECT = { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [] } } };

const rec = (over: Partial<RecordingSummary> = {}): RecordingSummary => ({
  id: 'r1',
  meetingId: 'm1',
  meetingTitle: 'COPIL du partenaire',
  projectId: 'p1',
  fileName: 'copil-partenaire.vtt',
  mimeType: 'text/vtt',
  size: 366,
  sha256: 'a'.repeat(64),
  createdAt: '2026-12-08T09:00:00.000Z',
  createdBy: 'Claire',
  audioDeletedAt: null,
  transcripts: [],
  source: 'transcript',
  provenance: { platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-08' },
  gaps: null,
  ...over,
});

beforeEach(() => {
  queue.results = [];
  queue.index = 0;
});

describe('r1-sources — dialogue d’import', () => {
  const view = (over: Partial<Parameters<typeof TranscriptImportView>[0]> = {}) =>
    renderToStaticMarkup(h(TranscriptImportView, { form: EMPTY_IMPORT_FORM, busy: false, error: null, onChoose: noop, onChange: noop, onSubmit: noop, onCancel: noop, ...over }));

  it('champs : fichier, plateforme, « Autorisée par », date ; bouton « Importer » grisé tant qu’il manque un champ exigé', () => {
    const html = view();
    expect(html).toContain('Importer une transcription');
    expect(html).toContain('Choisir le fichier…');
    expect(html).toContain('Plateforme');
    expect(html).toContain('Autorisée par');
    expect(html).toContain('Date de l’autorisation');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Importer<\/button>/);
    expect(importFormProblems(EMPTY_IMPORT_FORM)).toEqual(['le fichier', 'la plateforme', 'qui a autorisé la collecte']);
    const full = { ...EMPTY_IMPORT_FORM, sourcePath: '/x/copil-partenaire.vtt', platform: 'Teams', authorizedBy: 'Marie Martin (hôte)' };
    expect(importFormProblems(full)).toEqual([]);
    expect(importFormProblems({ ...full, authorizedOn: '08/12/2026' })).toEqual(['une date valide']);
    expect(view({ form: full })).toMatch(/<button[^>]*>Importer<\/button>/);
    expect(view({ form: full })).not.toMatch(/<button[^>]*disabled=""[^>]*>Importer<\/button>/);
    expect(strip(view({ form: full }))).toContain('copil-partenaire.vtt');
  });

  it('sans accord prêt (case d’information non cochée) : « Importer » grisé et la phrase le dit (relance 1)', () => {
    const full = { ...EMPTY_IMPORT_FORM, sourcePath: '/x/copil-partenaire.vtt', platform: 'Teams', authorizedBy: 'Marie Martin (hôte)' };
    const html = view({ form: full, consentReady: false });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Importer<\/button>/);
    expect(html).toContain('Cochez d’abord « Les participants ont reçu l’information ci-dessus »');
    expect(importFormProblems({ ...full, authorizedOn: '2026-13-45' })).toEqual(['une date valide']);
  });

  it('refus dit dans le dialogue, qui reste ouvert', () => {
    const html = view({ form: { ...EMPTY_IMPORT_FORM, sourcePath: '/x/mal-forme.vtt' }, error: 'Ligne 8 : horodatage illisible.' });
    expect(html).toContain('role="dialog"');
    expect(html).toMatch(/role="alert"[^>]*>[^<]*Ligne 8 : horodatage illisible\./);
  });
});

describe('r1-sources — carte d’une transcription importée', () => {
  it('badge, provenance, aucune étape « Transcrire »', () => {
    queue.results = [PROJECT];
    const html = renderToStaticMarkup(h(RecordingCard, { rec: rec(), onChanged: noop, compact: true }));
    expect(html).toContain('Transcription importée (sans son)');
    expect(strip(html)).toContain('Teams — autorisée par Marie Martin (hôte) le 08/12/2026');
    expect(html).not.toContain('data-transcribe');
    expect(html).not.toContain('Ko —');
  });

  it('partage en équipe : « Partager l’audio… » masqué pour une transcription importée, montré pour un son (relance 1)', () => {
    const team = { team: true, canManage: false, currentAccount: { id: 'a1' } };
    queue.results = [team, [], [], null];
    const imported = renderToStaticMarkup(h(ShareBlock, { rec: rec() }));
    expect(imported).toContain('Partager la transcription…');
    expect(imported).not.toContain('Partager l’audio…');
    queue.results = [team, [], [], null];
    queue.index = 0;
    expect(renderToStaticMarkup(h(ShareBlock, { rec: rec({ source: 'audio', provenance: null, fileName: 'comite.wav' }) }))).toContain('Partager l’audio…');
  });

  it('son supprimé après la transcription : badge distinct de la conservation', () => {
    queue.results = [PROJECT];
    const after = renderToStaticMarkup(h(RecordingCard, { rec: rec({ source: 'audio', provenance: null, fileName: 'comite.wav', audioDeletedAt: '2026-12-08T10:00:00Z', audioDeletedBy: 'after_transcription' }), onChanged: noop, compact: true }));
    expect(after).toContain('Son supprimé après la transcription');
    expect(after).not.toContain('Audio supprimé (conservation)');
    queue.results = [PROJECT];
    queue.index = 0;
    const kept = renderToStaticMarkup(h(RecordingCard, { rec: rec({ source: 'audio', provenance: null, fileName: 'comite.wav', audioDeletedAt: '2026-12-08T10:00:00Z', audioDeletedBy: 'retention' }), onChanged: noop, compact: true }));
    expect(kept).toContain('Audio supprimé (conservation)');
  });

  it('propos non recueillis listés sur la carte', () => {
    queue.results = [PROJECT];
    const html = renderToStaticMarkup(h(RecordingCard, { rec: rec({ source: 'audio', provenance: null, fileName: 'capture.webm', audioDeletedAt: '2026-12-08T11:00:00Z', gaps: [{ kind: 'pause', from: local(10, 12), to: local(10, 19), atMs: 1 }] }), onChanged: noop, compact: true }));
    expect(html).toContain('Propos non recueillis de 10:12 à 10:19 (pause)');
  });

  it('locuteur montré quand le fichier le dit ; jamais « Locuteur inconnu » à la place du texte', () => {
    const t: TranscriptDetail = {
      id: 't1', recordingId: 'r1', version: 1, language: null, providerLabel: 'Import (Teams)', model: 'vtt', destination: 'aucune (fichier importé)', characters: 40,
      textSha256: 'b'.repeat(64), createdAt: '2026-12-08T09:00:00Z', createdBy: 'Claire', deletedAt: null, correctedFrom: null, extractions: [], excerpts: [],
      text: 'Bonjour à tous. Le budget révisé est prêt.',
      segments: [
        { startMs: 0, endMs: 1, text: 'Bonjour à tous.', speaker: null },
        { startMs: 1, endMs: 2, text: 'Le budget révisé est prêt.', speaker: 'Paul Durand' },
      ],
    };
    queue.results = [t, [], PROJECT];
    const html = renderToStaticMarkup(h(TranscriptPanel, { transcriptId: 't1', projectId: 'p1' }));
    expect(strip(html)).toContain('Paul Durand : Le budget révisé est prêt.');
    expect(strip(html)).toContain('Bonjour à tous.');
    expect(html).not.toContain('Locuteur inconnu');
  });
});

describe('r1-sources — capture en cours, réglages, case du son', () => {
  it('captures de la réunion : intervalles listés', () => {
    const c = { id: 'c1', status: 'paused', gaps: [{ kind: 'pause', from: local(10, 12), to: null, atMs: 5 }] } as unknown as CaptureSummary;
    const old = { id: 'c0', status: 'interrupted', gaps: null } as unknown as CaptureSummary;
    const html = renderToStaticMarkup(h(CaptureGapsView, { captures: [c, old] }));
    expect(html).toContain('Propos non recueillis à partir de 10:12 (pause)');
    expect(renderToStaticMarkup(h(CaptureGapsView, { captures: [old] }))).toBe('');
    // Relance 1 (B2) : une capture abandonnée ou non conservée ne fait plus rien dire.
    for (const status of ['aborted', 'discarded', 'finished', 'recovered']) {
      const gone = { id: `c-${status}`, status, recordingId: null, gaps: [{ kind: 'pause', from: local(10, 12), to: local(10, 19), atMs: 5 }] } as unknown as CaptureSummary;
      expect(renderToStaticMarkup(h(CaptureGapsView, { captures: [gone] })), status).toBe('');
    }
    const interrupted = { id: 'ci', status: 'interrupted', recordingId: null, gaps: [{ kind: 'interruption', from: null, to: null, atMs: 2_530_000 }] } as unknown as CaptureSummary;
    expect(renderToStaticMarkup(h(CaptureGapsView, { captures: [interrupted] }))).toContain('après 00:42:10');
  });

  it('« Réglages » : ligne du compte rendu publié, en lecture seule', () => {
    const html = renderToStaticMarkup(h(PublishedMinutesRetention));
    expect(strip(html)).toContain('Compte rendu publié : conservé, jamais supprimé par Project OS. Ses versions publiées sont figées.');
    expect(html).not.toMatch(/<(input|button|select)/);
  });

  it('étape « Transcrire » : case « Ne pas garder le son après la transcription », décochée par défaut', () => {
    const html = renderToStaticMarkup(
      h(TranscribeView, {
        fileName: 'comite.wav', access: 'ok', canWrite: true, showEngine: false, engine: model.engineView({ state: 'ready', detail: '', configId: 'c' }, true),
        choices: [{ id: 'local', label: 'Sur ce poste', embedded: true }], choiceId: 'local', language: 'fr', duration: model.durationNote(null, null), phase: 'idle',
        progress: null, confirmCancel: false, cancelRequested: false, failure: null, online: null, busy: false, localUsable: true,
        onChoice: noop, onLanguage: noop, onTranscribe: noop, onPreview: noop, onChecked: noop, onAskCancel: noop, onConfirmCancel: noop, onKeepGoing: noop,
        dropAudio: false, onDropAudio: noop,
      }),
    );
    expect(html).toContain('Ne pas garder le son après la transcription');
    expect(html).toMatch(/<input type="checkbox"[^>]*data-drop-audio=""(?![^>]*checked)[^>]*\/>/);
  });
});
