/**
 * Mandat D-288, tranche r2-source — écrans (rendu statique et règles pures de l'écran ; le parcours complet est prouvé par l'e2e) :
 * - RD-3a (D-300) : chaque état du bloc « Préparer le compte rendu » (à faire, en cours n %, brouillon en préparation, terminé,
 *   annulé, échec « Réessayer », interrompu « Relancer », corrections non enregistrées, conflit, service en ligne seul, fournisseur
 *   absent, lecture seule) ; marque d'une chaîne interrompue relue au retour ; la chaîne d'un clic (transcription, choix « Le texte
 *   parlé », régénération) et rien sans le clic ;
 * - RD-3c : source d'une proposition (heure, instant, point, pièce, diapositive, empreinte ; instant jamais inventé), citation de
 *   l'assistant retrouvée ou non, « Lire le passage » et sa demande au texte parlé. Données fictives.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MeetingProposal } from '../../src/core/contracts/api/meetings';
import { localClock } from '../../src/core/recordings/collection-gaps';
import {
  cancelClosure,
  CLOSURE_MARK_PREFIX,
  closureCancelRequested,
  closureState,
  DRAFT_ONLY_LABEL,
  INTERRUPTED_TEXT,
  MinutesProcessingView,
  NO_ENGINE_NOTE,
  OLD_DRAFT_TEXT,
  otherRetainedNote,
  ONLINE_ONLY_NOTE,
  processingView,
  resetClosureStates,
  runClosure,
  START_LABEL,
  startNote,
  TRANSCRIBER_MISSING,
  type ChainState,
  type ClosureTranscriber,
  type ProcessingInput,
} from '../../src/renderer/features/meetings/MinutesProcessing';
import { NO_PASSAGE_AT, PASSAGE_NOT_TRANSCRIBED, ProposalSourceLine, proposalSourceView, type SourceData } from '../../src/renderer/features/meetings/ReviewPanel';
import { pageOfRank, requestPassage, takePassageRequest } from '../../src/renderer/features/meetings/SpokenText';
import { TranscriptExcerpts } from '../../src/renderer/features/recordings/TranscriptExcerpts';

/* ----------------------------------------------------------------------------------------------- Fenêtre factice */

const store = new Map<string, string>();
const calls: { method: string; params: unknown }[] = [];
let answers: Record<string, unknown> = {};
const win = globalThis as unknown as { window: Record<string, unknown> };
win.window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
  projectOs: {
    invoke: async (method: string, params: unknown) => {
      calls.push({ method, params });
      const a = answers[method];
      if (a instanceof Error) return { ok: false, error: { code: (a as Error & { code?: string }).code ?? 'INTERNAL', message: a.message, details: (a as Error & { details?: unknown }).details } };
      return { ok: true, data: typeof a === 'function' ? (a as (p: unknown) => unknown)(params) : a };
    },
    on: () => () => undefined,
  },
};

beforeEach(() => {
  store.clear();
  calls.length = 0;
  answers = {};
  resetClosureStates();
});
afterEach(() => resetClosureStates());

/* ----------------------------------------------------------------------------------------------- RD-3a : vue du bloc */

const base = (over: Partial<ProcessingInput> = {}): ProcessingInput => ({
  recording: { fileName: 'capture.webm', seconds: 720, audioDeleted: false, transcriptOnly: false },
  transcript: null,
  chain: { phase: 'idle' },
  progress: null,
  marks: null,
  draft: { generatedAt: '2026-12-08T10:45:00.000Z', spoken: false },
  engine: 'local',
  editable: true,
  ...over,
});
const text = (v: ReturnType<typeof processingView>, key: string) => v.steps.find((s) => s.key === key)!.text;
const run = (step: 'transcribing' | 'drafting'): ChainState => ({ phase: 'running', step, recordingId: 'r1' });

describe('RD-3a — bloc « Préparer le compte rendu » : chaque état', () => {
  it('à faire : un seul geste proposé, rien n’est lancé seul', () => {
    const v = processingView(base());
    expect(text(v, 'recording')).toBe('conservé (12 min)');
    expect(text(v, 'transcription')).toBe('à faire');
    expect(text(v, 'marks')).toBe('après la transcription');
    expect(text(v, 'draft')).toBe(`tiré de vos notes à ${localClock('2026-12-08T10:45:00.000Z')}`);
    expect(v.primary).toEqual({ action: 'start', label: START_LABEL });
    expect(v.note).toBe(startNote(false));
    expect(v.note).toContain('Rien n’est lancé sans ce clic.');
    expect(v.note).toContain('Enregistrez d’abord vos corrections en cours.');
    expect(v.note).not.toContain('Le texte parlé');
    // Le choix n'est dit que s'il change (« Mes notes » ou aucun choix).
    expect(processingView(base({ switchesChoice: true })).note).toContain('Le choix « Le texte parlé » est pris pour cette réunion.');
    expect(v.cancel).toBe(false);
  });

  it('en cours : avancement lu sur le service, annulation offerte ; puis le brouillon en préparation', () => {
    const v = processingView(base({ chain: run('transcribing'), progress: 42 }));
    expect(text(v, 'transcription')).toBe('en cours : 42 %');
    expect(v.steps.find((s) => s.key === 'transcription')!.state).toBe('running');
    expect(v.primary).toBeNull();
    expect(v.cancel).toBe(true);
    const d = processingView(base({ chain: run('drafting'), transcript: { version: 1 } }));
    expect(text(d, 'transcription')).toBe('faite (version 1)');
    expect(text(d, 'draft')).toBe('en cours de préparation');
    expect(d.cancel).toBe(false);
  });

  it('terminé : repères et brouillon régénéré, dit d’après le brouillon relu, corrections gardées, plus aucun geste', () => {
    const at = '2026-12-08T11:02:00.000Z';
    const v = processingView(base({ chain: { phase: 'done', at }, transcript: { version: 1 }, marks: { marked: 3, total: 4, bySession: 3 }, draft: { generatedAt: at, spoken: true } }));
    expect(text(v, 'marks')).toBe('3 points sur 4 ont un repère (3 posés par la séance).');
    expect(text(v, 'draft')).toBe(`régénéré à ${localClock(at)}, avec le texte parlé ; vos corrections enregistrées sont gardées`);
    expect(v.primary).toBeNull();
    // Choix IA gardé ou texte parlé non repris : jamais « avec le texte parlé ».
    const ia = processingView(base({ chain: { phase: 'done', at }, transcript: { version: 1 }, draft: { generatedAt: at, spoken: false } }));
    expect(text(ia, 'draft')).toBe(`régénéré à ${localClock(at)}, sans texte parlé ; vos corrections enregistrées sont gardées`);
    // Un changement fait ensuite (brouillon régénéré, données changées) n'est pas masqué par « terminé ».
    const later = processingView(base({ chain: { phase: 'done', at }, transcript: { version: 1 }, draft: { generatedAt: '2026-12-08T11:30:00.000Z', spoken: false } }));
    expect(text(later, 'draft')).toBe(`tiré de vos notes à ${localClock('2026-12-08T11:30:00.000Z')}`);
    expect(later.primary?.label).toBe(DRAFT_ONLY_LABEL);
    const changed = processingView(base({ chain: { phase: 'done', at }, transcript: { version: 1 }, draft: { generatedAt: at, spoken: true, sourceChanged: true } }));
    expect(text(changed, 'draft')).toBe(`tiré du texte parlé à ${localClock(at)}`);
  });

  it('interrompu (application fermée) : « interrompue », « Relancer » ; rien n’est relancé seul', () => {
    const v = processingView(base({ chain: { phase: 'interrupted', step: 'transcribing', recordingId: 'r1' } }));
    expect(text(v, 'transcription')).toBe(INTERRUPTED_TEXT);
    expect(v.primary).toEqual({ action: 'restart', label: 'Relancer' });
    const d = processingView(base({ chain: { phase: 'interrupted', step: 'drafting', recordingId: 'r1' }, transcript: { version: 1 } }));
    expect(text(d, 'transcription')).toBe('faite (version 1)');
    expect(text(d, 'draft')).toBe('interrompu avant la préparation du brouillon');
    expect(d.primary?.label).toBe('Relancer');
  });

  it('chaîne interrompue pendant la transcription, texte fait depuis : seule la préparation du brouillon reste', async () => {
    const { processingInput } = await import('../../src/renderer/features/meetings/MinutesProcessing');
    const rec = { id: 'r1', createdAt: T('10:00:00'), fileName: 'c.webm', source: 'audio', audioDeletedAt: null, transcripts: [{ version: 1, deletedAt: null }] } as never;
    const built = processingInput(
      { meeting: { id: 'm1' }, agenda: [], minutesDraft: null, editable: { content: true } } as never,
      { recs: { recordings: [rec], captures: [] }, src: { selectedRecordingId: 'r1', marks: [], draftBase: null } as never, engine: 'local' },
      { phase: 'interrupted', step: 'transcribing', recordingId: 'r1' },
      null,
      true,
    )!;
    const v = processingView(built.input);
    expect(text(v, 'transcription')).toBe('faite (version 1)');
    expect(text(v, 'draft')).toBe('interrompu avant la préparation du brouillon');
    expect(v.primary?.label).toBe('Relancer');
  });

  it('échec avec son motif : « Réessayer » ; annulation : rien de conservé, le geste reste proposé', () => {
    const f = processingView(base({ chain: { phase: 'failed', step: 'transcribing', message: 'Le moteur ne répond pas.', advice: 'Réessayez.' } }));
    expect(text(f, 'transcription')).toBe('échec : Le moteur ne répond pas. Réessayez.');
    expect(f.primary).toEqual({ action: 'restart', label: 'Réessayer' });
    const c = processingView(base({ chain: { phase: 'cancelled' } }));
    expect(text(c, 'transcription')).toBe('annulée : rien n’a été conservé');
    expect(c.primary).toEqual({ action: 'restart', label: START_LABEL });
  });

  it('corrections non enregistrées, conflit de régénération : dits, jamais tranchés à la place de la personne', () => {
    const u = processingView(base({ chain: { phase: 'unsaved' }, transcript: { version: 1 } }));
    expect(text(u, 'draft')).toContain('enregistrez d’abord vos corrections du brouillon');
    expect(u.primary?.label).toBe('Relancer');
    const k = processingView(base({ chain: { phase: 'conflict' }, transcript: { version: 1 } }));
    expect(text(k, 'draft')).toContain('« Régénérer à partir de la réunion »');
    expect(k.primary).toBeNull();
  });

  it('texte déjà là : préparer le brouillon seul ; brouillon déjà tiré du texte parlé : rien', () => {
    expect(processingView(base({ transcript: { version: 2 } })).primary).toEqual({ action: 'draft', label: DRAFT_ONLY_LABEL });
    expect(processingView(base({ transcript: { version: 2 }, draft: { generatedAt: '2026-12-08T11:00:00.000Z', spoken: true } })).primary).toBeNull();
  });

  it('service en ligne seul, fournisseur absent, aucun moteur, son supprimé, lecture seule : aucun clic d’envoi', () => {
    expect(processingView(base({ engine: 'online_only' }))).toMatchObject({ primary: null, note: ONLINE_ONLY_NOTE });
    expect(processingView(base({ engine: 'unavailable' }))).toMatchObject({ primary: null, note: TRANSCRIBER_MISSING });
    expect(processingView(base({ engine: 'none' }))).toMatchObject({ primary: null, note: NO_ENGINE_NOTE });
    expect(processingView(base({ recording: { fileName: 'c.webm', seconds: 30, audioDeleted: true, transcriptOnly: false } })).primary).toBeNull();
    expect(processingView(base({ editable: false })).primary).toBeNull();
  });

  it('rendu : étapes, geste et annulation', () => {
    const html = renderToStaticMarkup(createElement(MinutesProcessingView, { view: processingView(base({ chain: run('transcribing'), progress: 42 })), onPrimary: () => undefined, onCancel: () => undefined }));
    expect(html).toContain('Préparer le compte rendu');
    expect(html).toContain('en cours : 42 %');
    expect(html).toContain('Annuler la transcription');
    const idle = renderToStaticMarkup(createElement(MinutesProcessingView, { view: processingView(base()), onPrimary: () => undefined, onCancel: () => undefined }));
    expect(idle).toContain(`>${START_LABEL}<`);
    expect(idle).toContain('data-closure-action="start"');
  });
});

/* ----------------------------------------------------------------------------------------------- RD-3a : chaîne */

const fakeTranscriber = (outcome: 'done' | 'cancelled' | 'throw', seen: string[] = []): ClosureTranscriber => ({
  transcribeOnPoste: async (p) => {
    seen.push(p.recordingId);
    p.onStage('running');
    // Pendant la transcription, la marque du poste dit l'étape (relue au retour si l'application se ferme).
    seen.push(store.get(`${CLOSURE_MARK_PREFIX}m1`) ?? 'sans marque');
    if (outcome === 'throw') throw new Error('panne');
    return { kind: outcome };
  },
  failureOf: () => ({ message: 'Le moteur du poste a échoué.', advice: 'Réessayez.' }),
});

describe('RD-3a — la chaîne d’un clic', () => {
  it('marque d’une chaîne laissée en cours : relue au retour comme « interrompue »', () => {
    store.set(`${CLOSURE_MARK_PREFIX}m1`, JSON.stringify({ recordingId: 'r1', step: 'transcribing', at: '2026-12-08T11:00:00.000Z' }));
    expect(closureState('m1')).toEqual({ phase: 'interrupted', step: 'transcribing', recordingId: 'r1' });
    expect(closureState('m1')).toBe(closureState('m1'));
    expect(closureState('m2')).toEqual({ phase: 'idle' });
  });

  it('transcription, choix « Le texte parlé » pour cette réunion, régénération avec la révision lue ; marque effacée', async () => {
    const seen: string[] = [];
    answers = {
      'meetings.minutesSource': { chosenMode: null, recordings: [{ recordingId: 'r1' }] },
      'meetings.setMinutesMode': {},
      'meetings.get': { minutesDraft: { rev: 3, regenerationBase: true } },
      'meetings.generateMinutes': { generatedAt: '2026-12-08T11:05:00.000Z' },
    };
    const end = await runClosure('m1', 'r1', { transcribe: true, transcriber: fakeTranscriber('done', seen) });
    expect(end).toEqual({ phase: 'done', at: '2026-12-08T11:05:00.000Z' });
    expect(seen[0]).toBe('r1');
    expect(JSON.parse(seen[1]!)).toMatchObject({ recordingId: 'r1', step: 'transcribing' });
    // SAP-01 : la copie de secours du brouillon est d'abord cherchée dans la base de l'espace (aucune ici).
    expect(calls.map((c) => c.method)).toEqual(['meetings.recovery', 'meetings.minutesSource', 'meetings.get', 'meetings.setMinutesMode', 'meetings.get', 'meetings.generateMinutes']);
    expect(calls[3]!.params).toEqual({ meetingId: 'm1', mode: 'transcription', recordingId: 'r1' });
    expect(calls[5]!.params).toEqual({ meetingId: 'm1', expectedRev: 3 });
    expect(store.has(`${CLOSURE_MARK_PREFIX}m1`)).toBe(false);
  });

  it('choix IA gardé ; choix déjà « texte parlé » : aucun changement de choix', async () => {
    answers = { 'meetings.minutesSource': { chosenMode: 'ia', recordings: [] }, 'meetings.get': { minutesDraft: null }, 'meetings.generateMinutes': { generatedAt: '2026-12-08T11:05:00.000Z' } };
    await runClosure('m1', 'r1', { transcribe: false, transcriber: null });
    expect(calls.map((c) => c.method)).toEqual(['meetings.recovery', 'meetings.minutesSource', 'meetings.get', 'meetings.generateMinutes']);
    expect(calls[3]!.params).toEqual({ meetingId: 'm1' });
  });

  it('corrections non enregistrées dans l’écran du brouillon : rien n’est régénéré', async () => {
    // SAP-01 (audit du 21/12/2026) : la copie de secours est lue dans la base chiffrée de l'espace, plus dans le stockage du navigateur.
    answers = { 'meetings.recovery': { value: '{"participants":"Claire"}', at: '2026-12-08T11:00:00.000Z' } };
    const s = await runClosure('m1', 'r1', { transcribe: true, transcriber: fakeTranscriber('done') });
    expect(s).toEqual({ phase: 'unsaved' });
    expect(calls).toEqual([{ method: 'meetings.recovery', params: { key: 'minutes:m1' } }]);
  });

  it('copie laissée en clair par une version précédente : reprise dans la base, effacée du navigateur, rien n’est régénéré (SAP-01)', async () => {
    store.set('project-os.meetings.unsaved.minutes:m1', JSON.stringify({ value: '{"participants":"Claire"}', at: '2026-12-08T11:00:00.000Z' }));
    answers = { 'meetings.recovery': null, 'meetings.get': { minutesDraft: { sections: [{ key: 'participants' }] } }, 'meetings.saveRecovery': (p: { value: string }) => ({ value: p.value, at: '2026-12-21T10:00:00.000Z' }) };
    const s = await runClosure('m1', 'r1', { transcribe: true, transcriber: fakeTranscriber('done') });
    expect(s).toEqual({ phase: 'unsaved' });
    expect(calls).toEqual([
      { method: 'meetings.recovery', params: { key: 'minutes:m1' } },
      { method: 'meetings.get', params: { meetingId: 'm1' } },
      { method: 'meetings.saveRecovery', params: { key: 'minutes:m1', value: '{"participants":"Claire"}', at: '2026-12-08T11:00:00.000Z' } },
    ]);
    expect(store.has('project-os.meetings.unsaved.minutes:m1')).toBe(false);
  });

  it('annulation demandée trop tard (le moteur rend son texte) : la chaîne s’arrête, aucun brouillon régénéré (relance 1, R4)', async () => {
    answers = { 'recordings.cancelTranscription': { cancelled: false } };
    const late: ClosureTranscriber = {
      transcribeOnPoste: async () => {
        await cancelClosure('m1');
        expect(closureCancelRequested('m1')).toBe(true);
        return { kind: 'done' };
      },
      failureOf: () => ({ message: '', advice: '' }),
    };
    expect(await runClosure('m1', 'r1', { transcribe: true, transcriber: late })).toEqual({ phase: 'cancelled' });
    expect(calls.map((c) => c.method)).toEqual(['recordings.cancelTranscription']);
    // Texte gardé par le moteur : seul le brouillon reste proposé, jamais lancé seul.
    expect(processingView(base({ chain: { phase: 'cancelled' }, transcript: { version: 1 } })).primary).toEqual({ action: 'draft', label: DRAFT_ONLY_LABEL });
  });

  it('annulation, échec, fournisseur absent : rien d’autre n’est appelé', async () => {
    expect(await runClosure('m1', 'r1', { transcribe: true, transcriber: fakeTranscriber('cancelled') })).toEqual({ phase: 'cancelled' });
    expect(await runClosure('m1', 'r1', { transcribe: true, transcriber: fakeTranscriber('throw') })).toEqual({ phase: 'failed', step: 'transcribing', message: 'Le moteur du poste a échoué.', advice: 'Réessayez.' });
    expect(await runClosure('m1', 'r1', { transcribe: true, transcriber: null })).toMatchObject({ phase: 'failed', message: TRANSCRIBER_MISSING });
    expect(calls).toEqual([]);
  });

  it('enregistrement retenu différent de celui transcrit : dit à la fin, le retenu n’est pas changé (relance 1, R3)', async () => {
    answers = {
      'meetings.minutesSource': {
        chosenMode: 'transcription',
        selectedRecordingId: 'rY',
        recordings: [
          { recordingId: 'rY', fileName: 'capture-matin.webm' },
          { recordingId: 'rX', fileName: 'capture-apres-midi.webm' },
        ],
      },
      'meetings.get': { minutesDraft: { rev: 4, regenerationBase: true } },
      'meetings.generateMinutes': { generatedAt: T('15:00:00') },
    };
    const end = await runClosure('m1', 'rX', { transcribe: false, transcriber: null });
    expect(calls.map((c) => c.method)).not.toContain('meetings.setMinutesMode');
    expect(end).toEqual({ phase: 'done', at: T('15:00:00'), note: otherRetainedNote('capture-matin.webm', 'capture-apres-midi.webm') });
    const v = processingView(base({ chain: end, transcript: { version: 1 }, draft: { generatedAt: T('15:00:00'), spoken: true } }));
    expect(v.note).toBe('Brouillon préparé avec « capture-matin.webm », l’enregistrement retenu ; « capture-apres-midi.webm » est transcrit : changez l’enregistrement retenu dans « Compte rendu » si besoin, ou réunissez-les.');
  });

  it('brouillon ancien, choix « Mes notes » : rien n’est écrit, ni le choix ni le brouillon (relance 2, R1)', async () => {
    answers = { 'meetings.minutesSource': { chosenMode: 'notes', recordings: [{ recordingId: 'r1' }] }, 'meetings.get': { minutesDraft: { rev: 2, regenerationBase: false } } };
    expect(await runClosure('m1', 'r1', { transcribe: false, transcriber: null })).toEqual({ phase: 'old_draft' });
    expect(calls.map((c) => c.method)).toEqual(['meetings.recovery', 'meetings.minutesSource', 'meetings.get']);
  });

  it('brouillon ancien sans base de régénération : jamais remplacé par la chaîne (relance 1, R1)', async () => {
    answers = { 'meetings.minutesSource': { chosenMode: 'transcription', recordings: [] }, 'meetings.get': { minutesDraft: { rev: 2, regenerationBase: false } }, 'meetings.generateMinutes': { generatedAt: T('11:00:00') } };
    expect(await runClosure('m1', 'r1', { transcribe: false, transcriber: null })).toEqual({ phase: 'old_draft' });
    expect(calls.map((c) => c.method)).not.toContain('meetings.generateMinutes');
    const old = { generatedAt: T('10:45:00'), spoken: false, old: true };
    const v = processingView(base({ chain: { phase: 'old_draft' }, transcript: { version: 1 }, draft: old }));
    expect(text(v, 'draft')).toBe(OLD_DRAFT_TEXT);
    expect(v.steps.find((s) => s.key === 'draft')!.text).not.toMatch(/^Brouillon/);
    expect(v.primary).toBeNull();
    // Relu du brouillon (relance 2, R2) : sans chaîne en mémoire (après une relance), l'état est le même…
    expect(text(processingView(base({ transcript: { version: 1 }, draft: old })), 'draft')).toBe(OLD_DRAFT_TEXT);
    // … et après « Régénérer à partir de la réunion » (brouillon avec base), l'état ordinaire revient.
    const regenerated = processingView(base({ chain: { phase: 'old_draft' }, transcript: { version: 1 }, draft: { generatedAt: T('11:30:00'), spoken: true, old: false } }));
    expect(text(regenerated, 'draft')).toBe(`tiré du texte parlé à ${localClock(T('11:30:00'))}`);
  });

  it('conflit de la régénération (corrections touchées) : « à trancher », sans réponse à la place de la personne', async () => {
    const conflict = Object.assign(new Error('Conflit'), { code: 'CONFLICT', details: { rev: 3, sections: [{ key: 'participants' }] } });
    answers = { 'meetings.minutesSource': { chosenMode: 'transcription', recordings: [] }, 'meetings.get': { minutesDraft: { rev: 3, regenerationBase: true } }, 'meetings.generateMinutes': conflict };
    expect(await runClosure('m1', 'r1', { transcribe: false, transcriber: null })).toEqual({ phase: 'conflict' });
    expect(calls.filter((c) => c.method === 'meetings.generateMinutes')).toHaveLength(1);
  });
});

/* ----------------------------------------------------------------------------------------------- RD-3c : source */

const T = (hms: string) => `2026-12-08T${hms}.000Z`;
const agenda = [{ id: 'a1', title: 'Accueil' }, { id: 'a2', title: 'Budget' }] as never;
const proposal = (over: Partial<MeetingProposal['proposal']> = {}, mp: Partial<MeetingProposal> = {}): MeetingProposal =>
  ({
    proposal: { id: 'p1', sourceKind: 'meeting', createdAt: T('09:07:12'), payload: { title: 'Réviser le budget', fields: {} }, status: 'pending', ...over },
    agendaId: 'a2',
    alerts: [],
    resultItem: null,
    presented: { attachmentId: 'att-1', fileName: 'COPIL-v2.pdf', sha256: '3f2a1b2c3d4e5f60718293a4', slide: 4 },
    ...mp,
  }) as unknown as MeetingProposal;
const data = (over: Partial<SourceData> = {}): SourceData => ({
  captures: [{ recordingId: 'r1', startedAt: T('09:00:00'), endedAt: T('10:00:00'), gaps: [{ kind: 'pause', from: T('09:20:00'), to: T('09:25:00'), atMs: 1_200_000 }] }],
  entries: [],
  capture: { startedAt: T('09:00:00'), gaps: [] },
  selectedRecordingId: 'r1',
  transcript: {
    version: 2,
    hasTimings: true,
    segments: [
      { startMs: 420_000, endMs: 430_000, text: 'Le budget révisé est prêt.' },
      { startMs: 430_000, endMs: 440_000, text: 'Marie Martin enverra le tableau avant vendredi.' },
    ],
    excerpts: [],
  },
  ...over,
});

describe('RD-3c — source d’une proposition', () => {
  it('proposée pendant la projection : heure, instant, point, pièce, diapositive, empreinte ; passage à lire', () => {
    const v = proposalSourceView(proposal(), { agenda }, data())!;
    expect(v.sentence).toBe(
      `Source : proposée à ${localClock(T('09:07:12'))}, à 00:07:12 de l’enregistrement, point « Budget », pendant « COPIL-v2.pdf », diapositive 4 (empreinte 3f2a1b2c3d4e).`,
    );
    expect(v.passage).toEqual({ recordingId: 'r1', range: { first: 0, last: 1, startMs: 420_000, endMs: 440_000 } });
    const html = renderToStaticMarkup(createElement(ProposalSourceLine, { view: v, onReadPassage: () => undefined }));
    expect(html).toContain('Lire le passage');
  });

  it('instant jamais inventé : avant la capture, dans une pause ; aucun passage proposé', () => {
    const before = proposalSourceView(proposal({ createdAt: T('08:55:00') }), { agenda }, data())!;
    expect(before.sentence).toContain('avant le début de l’enregistrement (instant inconnu)');
    expect(before.passage).toBeNull();
    const pause = proposalSourceView(proposal({ createdAt: T('09:22:00') }), { agenda }, data())!;
    expect(pause.sentence).toContain(`instant inconnu — Propos non recueillis de ${localClock(T('09:20:00'))} à ${localClock(T('09:25:00'))} (pause)`);
    expect(pause.passage).toBeNull();
  });

  it('texte absent ou sans passage à l’instant : dit, sans lien', () => {
    expect(proposalSourceView(proposal(), { agenda }, data({ transcript: null }))!.note).toBe(PASSAGE_NOT_TRANSCRIBED);
    expect(proposalSourceView(proposal({ createdAt: T('09:15:00') }), { agenda }, data())!.note).toBe(NO_PASSAGE_AT);
  });

  it('réunion ni enregistrée ni projetée : aucune ligne de source', () => {
    expect(proposalSourceView(proposal({}, { presented: null }), { agenda }, data({ captures: [] }))).toBeNull();
  });

  it('proposition faite un autre jour que la capture : la date est dite', () => {
    const v = proposalSourceView(proposal({ createdAt: '2026-12-05T14:02:00.000Z' }), { agenda }, data())!;
    expect(v.sentence).toMatch(/^Source : proposée le \d\d\/\d\d\/2026 \d\d:\d\d, avant le début de l’enregistrement \(instant inconnu\)/);
  });

  it('pièce lue au journal de séance quand la proposition ne la porte pas', () => {
    const entries = [{ at: T('09:06:00'), kind: 'slide' as const, agendaId: null, attachmentId: 'att-9', fileName: 'Planning.pdf', sha256: 'abcdef0123456789', slide: 2 }];
    expect(proposalSourceView(proposal({}, { presented: null }), { agenda }, data({ entries }))!.sentence).toContain('pendant « Planning.pdf », diapositive 2 (empreinte abcdef012345)');
  });

  it('action extraite par l’assistant : citation retrouvée dans la version citée, ou « passage non retrouvé »', () => {
    const ai = proposal({ id: 'p9', sourceKind: 'ai', createdAt: T('12:00:00') }, { presented: null, agendaId: null });
    const found = proposalSourceView(ai, { agenda }, data({ transcript: { ...data().transcript!, excerpts: [{ proposalId: 'p9', excerpt: 'Marie Martin enverra le tableau' }] } }))!;
    expect(found.sentence).toBe('Source : citation retrouvée de 00:07:10 à 00:07:20 de l’enregistrement (version retenue 2).');
    expect(found.passage?.range).toEqual({ first: 1, last: 1, startMs: 430_000, endMs: 440_000 });
    const lost = proposalSourceView(ai, { agenda }, data({ transcript: { ...data().transcript!, excerpts: [{ proposalId: 'p9', excerpt: 'Paul validera le planning' }] } }))!;
    expect(lost.sentence).toBe('Source : citation de l’assistant — passage non retrouvé dans la version retenue du texte (version 2).');
    expect(lost.passage).toBeNull();
    expect(proposalSourceView(ai, { agenda }, data())).toBeNull();
    // Texte sans repère de temps (.txt importé) : jamais « de 00:00:00 à 00:00:00 », ni pièce (relance 1, R5).
    const flat = { version: 1, segments: [{ startMs: 0, endMs: 0, text: 'Marie Martin enverra le tableau avant vendredi.' }], excerpts: [{ proposalId: 'p9', excerpt: 'enverra le tableau' }], hasTimings: false };
    const entries = [{ at: T('08:59:00'), kind: 'slide' as const, agendaId: null, attachmentId: 'att-9', fileName: 'Planning.pdf', sha256: 'abc', slide: 2 }];
    const untimed = proposalSourceView(ai, { agenda }, data({ transcript: flat, entries }))!;
    expect(untimed.sentence).toBe('Source : citation retrouvée (texte sans repère de temps, version retenue 1).');
    const html = renderToStaticMarkup(createElement(TranscriptExcerpts, { transcript: { excerpts: [{ proposalId: 'p9', excerpt: 'enverra le tableau', createdAt: T('12:00:00') }], deletedAt: null, segments: flat.segments.map((s) => ({ ...s, speaker: null })), version: 1 } }));
    expect(html).toContain('— texte sans repère de temps');
    expect(html).not.toContain('00:00:00');
    // Passage de durée nulle d'un texte horodaté (relance 2, R3) : la règle du service (`hasTimings`) dit « horodaté », l'instant est dit.
    const zero = { version: 3, segments: [{ startMs: 0, endMs: 4_000, text: 'Bonjour.' }, { startMs: 5_000, endMs: 5_000, text: 'Marie Martin enverra le tableau.' }], excerpts: [{ proposalId: 'p9', excerpt: 'enverra le tableau' }], hasTimings: true };
    expect(proposalSourceView(ai, { agenda }, data({ transcript: zero }))!.sentence).toBe('Source : citation retrouvée de 00:00:05 à 00:00:05 de l’enregistrement (version retenue 3).');
    const zhtml = renderToStaticMarkup(createElement(TranscriptExcerpts, { transcript: { excerpts: [{ proposalId: 'p9', excerpt: 'enverra le tableau', createdAt: T('12:00:00') }], deletedAt: null, segments: zero.segments.map((s) => ({ ...s, speaker: null })), version: 3 } }));
    expect(zhtml).toContain('— 00:00:05–00:00:05');
  });

  it('« Lire le passage » : demande d’un seul usage, pour l’enregistrement retenu seulement ; page du passage', () => {
    requestPassage('m1', 'r1', { first: 250, last: 251, startMs: 1, endMs: 2 });
    expect(takePassageRequest('m1', 'r2')).toBeNull();
    requestPassage('m1', 'r1', { first: 250, last: 251, startMs: 1, endMs: 2 });
    expect(takePassageRequest('m1', 'r1')).toEqual({ first: 250, last: 251, startMs: 1, endMs: 2 });
    expect(takePassageRequest('m1', 'r1')).toBeNull();
    expect(pageOfRank(250)).toBe(2);
    expect(pageOfRank(0)).toBe(0);
  });

  it('citations sous la transcription : place dans le texte et « Lire le passage », ou « non retrouvé dans la version n »', () => {
    const segments = data().transcript!.segments.map((s) => ({ ...s, speaker: null }));
    const excerpts = [
      { proposalId: 'p1', excerpt: 'enverra le tableau', createdAt: T('12:00:00') },
      { proposalId: 'p2', excerpt: 'Paul validera', createdAt: T('12:00:00') },
    ];
    const html = renderToStaticMarkup(createElement(TranscriptExcerpts, { transcript: { excerpts, deletedAt: null, segments, version: 2 } }));
    expect(html).toContain('— 00:07:10–00:07:20');
    expect(html).toContain('Lire le passage');
    expect(html).toContain('passage non retrouvé dans cette version (2)');
  });
});
