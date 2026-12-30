/**
 * Relecture d'ensemble, enregistrements de réunion (G-reunions-4, 5, 11 à 14 et 16) : ce que l'écran dit est vrai. En rendu statique, sans
 * navigateur ni appel réel.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordingSummary } from '../../src/core/contracts/api/recordings';
import { RECORDING_NOTES } from '../../src/core/recordings/retention';

vi.mock('../../src/renderer/api/client', async () => ({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
const queue: { results: unknown[]; index: number } = { results: [], index: 0 };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: queue.results[queue.index++], error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const { TranscribeView } = await import('../../src/renderer/features/recordings/TranscribeStep');
const { NoticeStepView } = await import('../../src/renderer/features/recordings/NoticeStep');
const { RecordingCard } = await import('../../src/renderer/features/recordings/RecordingsPage');
const { TranscriptionPanel } = await import('../../src/renderer/features/recordings/TranscriptionPanel');
const { CaptureSourceChoice } = await import('../../src/renderer/features/recordings/MeetingRecordingPanel');
const { openCaptureStream } = await import('../../src/renderer/features/recordings/capture-lifecycle');
const model = await import('../../src/renderer/features/recordings/transcription-model');

type Props = Parameters<typeof TranscribeView>[0];
const noop = () => undefined;
const strip = (html: string) =>
  html
    .replace(/<details[\s\S]*?<\/details>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ');
const MO = 1024 * 1024;
const LOCAL = { id: 'local', label: 'Sur ce poste', embedded: true };
const ONLINE = { id: 'svc', label: 'Service — hors du poste', embedded: false };
const view = (over: Partial<Props> = {}) =>
  renderToStaticMarkup(
    h(TranscribeView, {
      fileName: 'comite.wav',
      access: 'ok',
      showEngine: false,
      engine: model.engineView({ state: 'ready', detail: '', configId: 'cfg1' }),
      choices: [LOCAL, ONLINE],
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
    }),
  );

beforeEach(() => {
  queue.results = [];
  queue.index = 0;
});

describe('G-reunions-4 — délai dépassé', () => {
  const timeout = (details: object = {}) => model.failureOf({ code: 'CONFLICT', message: 'délai', details: { kind: 'timeout', ...details } });
  const KEPT = 'Les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 2 (jusqu’à 12 min).';

  it('rien de gardé : l’écran le dit', () => {
    const html = strip(view({ phase: 'failed', failure: timeout() }));
    expect(html).toContain('La transcription a pris trop de temps et a été arrêtée.');
    expect(html).toContain('Rien n’a été conservé.');
  });

  it('passages gardés : jamais « Rien n’a été conservé »', () => {
    const html = strip(view({ phase: 'failed', failure: timeout({ partialTranscriptId: 't2', partialVersion: 2, partialUntilMs: 720_000 }), keptPartial: KEPT }));
    expect(html).toContain(KEPT);
    expect(html).not.toContain('Rien n’a été conservé');
    expect(html).toContain('Découpez l’enregistrement en parties plus courtes');
  });

  it('passages gardés, liste pas encore relue : la phrase fausse n’apparaît pas un instant', () => {
    const html = strip(view({ phase: 'failed', failure: timeout({ partialTranscriptId: 't2', partialVersion: 2, partialUntilMs: 720_000 }), keptPartial: null }));
    expect(html).not.toContain('Rien n’a été conservé');
  });

  it('autre échec : rien n’est affirmé', () => {
    expect(strip(view({ phase: 'failed', failure: model.failureOf({ code: 'CONFLICT', message: 'x', details: { kind: 'crashed' } }) }))).not.toContain('Rien n’a été conservé');
  });
});

describe('G-reunions-5 — la limite de 100 Mo est celle des services en ligne', () => {
  it('service en ligne et son trop gros : dit avant l’envoi, bouton grisé', () => {
    const html = view({ choiceId: 'svc', sizeBytes: 230 * MO });
    expect(strip(html)).toContain('Cet enregistrement pèse 230 Mo. Ce service en ligne accepte 100 Mo au plus.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Voir les données envoyées<\/button>/);
  });

  it('même son sur ce poste : aucune limite annoncée, « Transcrire » utilisable', () => {
    const html = view({ choiceId: 'local', sizeBytes: 230 * MO });
    expect(strip(html)).not.toContain('100 Mo');
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Transcrire<\/button>/);
  });

  it('service en ligne et son assez petit : aperçu possible', () => {
    const html = view({ choiceId: 'svc', sizeBytes: 100 * MO });
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Voir les données envoyées<\/button>/);
  });

  it('étape « Source du son » : la limite est annoncée avant d’enregistrer ou d’importer', () => {
    const state = { meeting: { id: 'm1', title: 'Comité', projectId: 'p1', date: null }, participants: [], notice: null, recordingConsent: null, consents: [], recordings: [], captures: [] };
    queue.results = [state, { state: 'ready', detail: '', configId: 'c1' }, state, { enabled: false, rows: [], medianRatio: null }];
    const ctx = { project: { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [] } }, items: [] }, meetingId: 'm1', category: null, editable: true };
    const html = renderToStaticMarkup(h(TranscriptionPanel, { ctx: ctx as never }));
    const step = strip(html.slice(html.indexOf('data-step="source"'), html.indexOf('data-step="recordings"')));
    expect(step).toContain('500 Mo au plus');
    expect(step).toContain('Un service de transcription en ligne accepte 100 Mo au plus, et OpenAI moins de 25 Mo. La transcription sur ce poste n’a pas cette limite.');
  });
});

describe('G-reunions-11 — le panneau de la réunion s’appelle « Transcription »', () => {
  // Texte de l'écran lu dans sa source : le bloc n'apparaît qu'une fois une réunion choisie.
  const source = Object.values(import.meta.glob('../../src/renderer/features/recordings/RecordingsPage.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]!;
  it('le cadre « Audio » renvoie au bon panneau', () => {
    expect(source).not.toContain('panneau « Enregistrement »');
    expect(source).toContain('(panneau « Transcription »)');
  });
});

describe('G-reunions-12 — réglages : aucun partage annoncé', () => {
  it('les rappels ne parlent ni de partage ni de publication', () => {
    const notes = RECORDING_NOTES.join(' ');
    expect(notes).toContain('restent propres à ce poste');
    expect(notes).not.toMatch(/partag|publication/i);
  });
});

describe('G-reunions-13 — son du poste sur Mac', () => {
  it('le choix de la source dit ce qui est pris en charge, sans note de travail', () => {
    const html = strip(renderToStaticMarkup(h(CaptureSourceChoice, { meetingId: 'm1', disabled: false })));
    expect(html).not.toContain('à vérifier');
    expect(html).toContain('Sous Windows seulement : non pris en charge pour l’instant sur Mac.');
  });

  it('son du poste non capté : même phrase dans le refus', async () => {
    const track = () => ({ stop: noop, addEventListener: noop });
    const mic = { getAudioTracks: () => [track()], getVideoTracks: () => [], getTracks: () => [track()] };
    const display = { getAudioTracks: () => [], getVideoTracks: () => [], getTracks: () => [] };
    const error = await openCaptureStream(
      'microphone+system',
      { getUserMedia: async () => mic, getDisplayMedia: async () => display, mix: () => ({ stream: mic, close: noop }) } as never,
      {} as never,
    ).then(
      () => '',
      (e: Error) => e.message,
    );
    expect(error).toContain('Son du poste non capté');
    expect(error).not.toContain('à vérifier');
    expect(error).toContain('non pris en charge pour l’instant sur Mac');
  });
});

describe('G-reunions-14 — un son du micro est enregistré, pas importé', () => {
  const rec: RecordingSummary = {
    id: 'r1',
    meetingId: 'm1',
    meetingTitle: 'Comité',
    projectId: 'p1',
    fileName: 'capture-2026-12-08-09-00.webm',
    mimeType: 'audio/webm',
    size: 2048,
    sha256: 'a'.repeat(64),
    createdAt: '2026-12-08T09:00:00.000Z',
    createdBy: 'Claire',
    audioDeletedAt: '2026-12-09T09:00:00.000Z',
    transcripts: [],
    source: 'audio',
  };
  const card = (captureSeconds: number | null) => {
    queue.index = 0;
    queue.results = [{ project: { id: 'p1', status: 'active' } }];
    return strip(renderToStaticMarkup(h(RecordingCard, { rec, onChanged: noop, compact: true, captureSeconds })));
  };

  it('son du micro : « enregistré le »', () => {
    expect(card(12)).toContain('— enregistré le ');
    expect(card(0)).toContain('— enregistré le ');
    expect(card(12)).not.toContain('importé le');
  });
  it('fichier importé : « importé le »', () => {
    expect(card(null)).toContain('— importé le ');
  });
});

describe('G-reunions-16 — « l’information ci-dessus » est entière', () => {
  const step = (over: object) =>
    strip(
      renderToStaticMarkup(
        h(NoticeStepView, {
          notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Membres du comité', contact: 'p@exemple.invalid', other: 'Retrait possible à tout moment.', ...over },
          consentInForce: false,
          informed: false,
          onInformed: noop,
          form: null,
        }),
      ),
    );

  it('destinataires et autres informations montrés au-dessus de la case', () => {
    const html = step({});
    for (const t of ['Destinataires Membres du comité', 'Autres informations Retrait possible à tout moment.']) expect(html).toContain(t);
    expect(html.indexOf('Autres informations')).toBeLessThan(html.indexOf('Les participants ont reçu l’information ci-dessus'));
  });
  it('aucune autre information : pas de ligne vide', () => {
    expect(step({ other: '' })).not.toContain('Autres informations');
  });
});
