/**
 * C2 (UC-31) — le panneau « Transcription » à chacun de ses états, en rendu statique (aucun navigateur, aucun appel réel) :
 * vues pures (`TranscribeView`, `EngineStatusView`, `NoticeStepView`, `FailureBox`), fonctions pures du modèle et de
 * l'avancement, chaîne de préparation du moteur essayée avec un faux `call`, résultat et résultat vide.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocalEngineState } from '../../src/core/contracts/api/providers';
import type { TranscriptionProgress } from '../../src/core/contracts/api/recordings';
import { DEFAULT_NOTICE } from '../../src/core/recordings/notice-default';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
const queue: { results: unknown[]; index: number } = { results: [], index: 0 };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: queue.results[queue.index++], error: null, loading: false, reload: () => undefined }),
}));

const { TranscribeView, FailureBox } = await import('../../src/renderer/features/recordings/TranscribeStep');
const { EngineStatusView } = await import('../../src/renderer/features/recordings/EngineStatus');
const { NoticeStepView } = await import('../../src/renderer/features/recordings/NoticeStep');
const { TranscriptPanel } = await import('../../src/renderer/features/recordings/RecordingsPage');
const model = await import('../../src/renderer/features/recordings/transcription-model');
const { progressView, formatElapsed } = await import('../../src/renderer/features/recordings/transcription-progress');
const text = await import('../../src/renderer/features/recordings/transcription-text');
const { MeasureView, MEASURE_SENTENCE } = await import('../../src/renderer/features/recordings/MeasurePanel');

type Props = Parameters<typeof TranscribeView>[0];
const noop = () => undefined;
const state = (s: LocalEngineState['state'], detail = ''): LocalEngineState => ({ state: s, detail, configId: s === 'not_installed' ? null : 'cfg1' });
const base = (over: Partial<Props> = {}): Props => ({
  fileName: 'comite.wav',
  access: 'ok',
  canWrite: true,
  showEngine: false,
  engine: model.engineView(state('ready'), true),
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
const view = (over: Partial<Props> = {}) => renderToStaticMarkup(h(TranscribeView, base(over)));
const prog = (over: Partial<TranscriptionProgress> = {}): TranscriptionProgress => ({ recordingId: 'r1', phase: 'transcribing', percent: 42, elapsedSeconds: 65, audioSeconds: 600, cancelRequested: false, ...over });
const strip = (html: string) => html.replace(/<details[\s\S]*?<\/details>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

beforeEach(() => {
  queue.results = [];
  queue.index = 0;
});

describe('C2 — états du moteur', () => {
  it('moteur non installé : la phrase, la marche à suivre et les détails techniques repliés', () => {
    const html = renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(state('not_installed', 'fichiers manquants dans /x : silero_vad.onnx'), true) }));
    expect(html).toContain('Moteur de transcription non installé : voici comment faire');
    expect(html).toContain('<ol');
    expect(html).toMatch(/<details[^>]*>\s*<summary>Détails techniques<\/summary>[\s\S]*silero_vad\.onnx/);
    expect(strip(html)).not.toContain('silero_vad');
  });
  it('à préparer, prêt, ne démarre pas', () => {
    expect(renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(state('to_prepare'), true) }))).toContain('Il sera préparé au premier clic sur « Transcrire »');
    const ready = renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(state('ready'), true) }));
    expect(ready).toContain('Moteur de transcription : prêt');
    expect(ready).toContain(text.LOCAL_SENTENCE);
    const failing = renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(state('failing', 'cause 42'), true) }));
    expect(failing).toContain('Moteur de transcription : ne démarre pas');
    expect(strip(failing)).not.toContain('cause 42');
  });
  it('compte sans droit de préparer : « Demandez à un responsable… », jamais un bouton qui échouerait', () => {
    expect(model.engineView(state('to_prepare'), false)).toMatchObject({ action: 'ask_admin', text: text.ASK_ADMIN });
    expect(model.engineView(null, false).text).toContain(text.ASK_ADMIN);
  });
});

describe('C2 — notice et accord', () => {
  it('notice à compléter : le brouillon dans le formulaire, ou une phrase si le compte ne peut pas l’enregistrer', () => {
    const withForm = renderToStaticMarkup(h(NoticeStepView, { notice: null, consentInForce: false, informed: false, canSetNotice: true, onInformed: noop, form: h('div', { 'data-form': 'brouillon' }) }));
    expect(withForm).toContain('data-notice="to-complete"');
    expect(withForm).toContain('data-form="brouillon"');
    const without = renderToStaticMarkup(h(NoticeStepView, { notice: null, consentInForce: false, informed: false, canSetNotice: false, onInformed: noop, form: h('div', { 'data-form': 'brouillon' }) }));
    expect(without).not.toContain('data-form');
    expect(without).toContain('Demandez à un responsable d’enregistrer la notice');
  });
  it('accord à donner : résumé de trois lignes et case d’information ; accord en vigueur : plus de case', () => {
    const notice = { ...DEFAULT_NOTICE, purpose: 'CR', controller: 'Direction', contact: 'p@x.fr' };
    const todo = renderToStaticMarkup(h(NoticeStepView, { notice, consentInForce: false, informed: false, canSetNotice: true, onInformed: noop, form: null }));
    expect(todo).toContain('Les participants ont reçu l’information ci-dessus');
    expect(todo).toContain('premier geste');
    expect(todo.match(/<dt>/g)).toHaveLength(3);
    const done = renderToStaticMarkup(h(NoticeStepView, { notice, consentInForce: true, informed: false, canSetNotice: true, onInformed: noop, form: null }));
    expect(done).not.toContain('type="checkbox"');
  });
});

describe('C2 — étape « Transcrire »', () => {
  it('prêt : un bouton, la phrase du moteur du poste, ni aperçu ni case', () => {
    const html = view();
    expect(html).toContain('>Transcrire<');
    expect(html).toContain(text.LOCAL_SENTENCE);
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain('Voir les données envoyées');
    expect(html).not.toContain('Où transcrire ?');
    expect(html).toContain('Langue de l’enregistrement');
    expect(html).toContain(text.LANGUAGE_NOTE);
    expect(html).toContain('Détecter la langue');
  });
  it('un choix « Où transcrire ? » n’apparaît que s’il y a plusieurs lieux', () => {
    const html = view({ choices: [{ id: 'local', label: 'Sur ce poste', embedded: true }, { id: 's1', label: 'Service — hors du poste', embedded: false }] });
    expect(html).toContain('Où transcrire ?');
  });
  it('service en ligne : aperçu et case toujours exigés, bouton inactif tant que la case n’est pas cochée', () => {
    const preview = { fingerprint: 'f', config: { destination: 'api.exemple.fr', label: 'Service' }, dataSent: ['le fichier audio'], recordingConsent: { inForce: true } } as never;
    const noPreview = view({ choices: [{ id: 's1', label: 'Service', embedded: false }], choiceId: 's1', online: { preview: null, checked: false } });
    expect(noPreview).toContain('Voir les données envoyées');
    expect(noPreview).not.toContain(text.LOCAL_SENTENCE);
    expect(noPreview).not.toContain('Envoyer et transcrire');
    const withPreview = view({ choices: [{ id: 's1', label: 'Service', embedded: false }], choiceId: 's1', online: { preview, checked: false } });
    expect(withPreview).toContain('type="checkbox"');
    expect(withPreview).toMatch(/<button[^>]*disabled[^>]*>Envoyer et transcrire/);
    expect(withPreview).toContain(text.ONLINE_CANNOT_CANCEL);
    expect(model.needsPreviewAndCheckbox({ embedded: false })).toBe(true);
    expect(model.needsPreviewAndCheckbox({ embedded: true })).toBe(false);
  });
  it('préparation du moteur puis du son : une phrase chacune', () => {
    expect(view({ phase: 'engine' })).toContain('Préparation du moteur (une seule fois)');
    expect(view({ phase: 'sound' })).toContain('Préparation du son');
  });
  it('transcription en cours : barre avec nom accessible, pourcentage, phase, temps écoulé ; annulation à confirmer dans la ligne', () => {
    const html = view({ phase: 'running', progress: progressView(prog()) });
    expect(html).toContain('<progress');
    expect(html).toContain('aria-label="Avancement de la transcription"');
    expect(html).toContain('value="42"');
    expect(html).toContain('42 %');
    expect(html).toContain('Transcription en cours');
    expect(html).toContain('Temps écoulé : 1 min 05 s');
    expect(html).toContain('Annuler la transcription');
    const ask = view({ phase: 'running', progress: progressView(prog()), confirmCancel: true });
    expect(ask).toContain('Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle.');
    expect(ask).toContain('Oui, annuler');
    expect(ask).toContain('Continuer');
  });
  it('annulation demandée, puis annulée', () => {
    expect(view({ phase: 'running', progress: progressView(prog({ phase: 'cancelling' })), cancelRequested: true })).toContain('Annulation en cours');
    expect(view({ phase: 'cancelled' })).toContain('Transcription annulée : rien n’a été conservé');
  });
  it('durées : avertissement dès une heure, refus au-delà de quatre heures (bouton inactif)', () => {
    const long = view({ duration: model.durationNote(3700, null) });
    expect(long).toContain('Durée : 1 h 02');
    expect(long).toContain('est long');
    expect(long).toContain('estimation prudente');
    const refused = view({ duration: model.durationNote(5 * 3600, null) });
    expect(refused).toContain('n’est pas possible sur ce poste');
    expect(refused).toMatch(/<button[^>]*disabled[^>]*>Transcrire/);
    expect(model.durationNote(600, 0.4).estimateText).toBe('Temps estimé : environ 4 min (d’après vos transcriptions mesurées)');
    expect(model.durationNote(30, null).estimateText).toBe('Temps estimé : moins d’une minute (estimation prudente, non mesurée sur ce poste)');
  });
  it('projet clôturé ou réunion annulée : boutons grisés et une phrase ; compte sans droit : une phrase', () => {
    const closed = view({ access: 'project_closed' });
    expect(closed).toContain('Projet clôturé : lecture seule.');
    expect(closed).toMatch(/<button[^>]*disabled[^>]*>Transcrire/);
    const cancelled = view({ access: 'meeting_cancelled' });
    expect(cancelled).toContain('Réunion annulée : lecture seule.');
    expect(cancelled).toMatch(/<button[^>]*disabled[^>]*>Transcrire/);
    const norights = view({ canWrite: false });
    expect(norights).toContain('Votre compte ne peut pas lancer de transcription ici.');
    expect(norights).toMatch(/<button[^>]*disabled[^>]*>Transcrire/);
  });
  it('aucun moteur utilisable : une phrase, pas de bouton', () => {
    const html = view({ choices: [], choiceId: '' });
    expect(html).toContain('Aucun moteur de transcription activé');
    expect(html).not.toContain('>Transcrire<');
  });
});

describe('C2 — avancement', () => {
  it('« il reste environ … » seulement après 5 % et 30 s ; jamais NaN ni plus de 100 %', () => {
    expect(progressView(prog({ percent: 4, elapsedSeconds: 100 })).remaining).toBeNull();
    expect(progressView(prog({ percent: 6, elapsedSeconds: 20 })).remaining).toBeNull();
    expect(progressView(prog({ percent: 10, elapsedSeconds: 60 })).remaining).toBe('Il reste environ 9 min.');
    expect(progressView(prog({ percent: 99, elapsedSeconds: 600 })).remaining).toBe('Il reste moins d’une minute.');
    expect(progressView(prog({ percent: Number.NaN })).percent).toBe(0);
    expect(progressView(prog({ percent: 140 })).percent).toBe(100);
    expect(progressView(prog({ phase: 'detecting', percent: 5, elapsedSeconds: 100 })).remaining).toBeNull();
    expect(formatElapsed(45)).toBe('45 s');
    expect(formatElapsed(3725)).toBe('1 h 02 min');
    expect(formatElapsed(Number.NaN)).toBe('0 s');
  });
  it('phase par phase : un libellé en français pour chacune', () => {
    for (const phase of ['preparing', 'loading', 'detecting', 'transcribing', 'cancelling'] as const) expect(progressView(prog({ phase })).phaseLabel).toBe(text.PHASE_LABELS[phase]);
  });
});

describe('C2 — échecs', () => {
  const KINDS = ['engine_missing', 'model_missing', 'bad_wave', 'bad_job', 'too_long', 'inference_failed', 'timeout', 'busy', 'crashed', 'spawn_failed', 'failed'];
  it('chaque genre d’erreur du moteur a une phrase et un conseil ; le message brut va dans les détails techniques', () => {
    for (const kind of KINDS) {
      const f = model.failureOf({ code: 'CONFLICT', message: `Transcription locale échouée : brut-${kind}`, details: { kind } });
      expect(f.kind).toBe(kind);
      expect(f.message.length).toBeGreaterThan(10);
      expect(f.advice.length).toBeGreaterThan(10);
      const html = renderToStaticMarkup(h(FailureBox, { failure: f }));
      expect(html).toContain(f.message);
      expect(strip(html)).not.toContain(`brut-${kind}`);
      expect(html).toContain(`brut-${kind}`);
      expect(html).toMatch(/<details[^>]*>\s*<summary>Détails techniques/);
    }
  });
  it('genre inconnu : phrase générale ; annulation : phrase d’annulation ; refus ordinaire : sa propre phrase', () => {
    expect(model.failureOf({ code: 'CONFLICT', message: 'x', details: { kind: 'inconnu' } }).message).toBe(text.FAILURES.unknown!.message);
    expect(model.failureOf({ code: 'CANCELLED', message: 'x' }).kind).toBe('cancelled');
    expect(model.failureOf({ code: 'VALIDATION', message: 'Aucun accord d’enregistrement en vigueur.' }).message).toBe('Aucun accord d’enregistrement en vigueur.');
    expect(model.failureOf(new model.DecodeError('memory', 'détail')).message).toBe(text.FAILURES.memory!.message);
  });
});

describe('C2 — résultat', () => {
  const transcript = (t: string) => ({ id: 't1', version: 2, text: t, characters: t.length, createdAt: '2026-10-28T10:00:00.000Z', createdBy: 'Camille', deletedAt: null, providerLabel: 'Transcription sur ce poste (moteur inclus)', model: 'whisper-small-int8', destination: 'ce poste', segments: [], excerpts: [], extractions: [] });
  const render = (t: string) => {
    queue.results = [transcript(t), [], { project: { status: 'active' }, method: { definition: { objectTypes: [] } } }];
    queue.index = 0;
    return renderToStaticMarkup(h(TranscriptPanel, { transcriptId: 't1', projectId: 'p1', recordingId: 'r1' }));
  };
  it('résultat : texte visible, en-tête en français, valeurs enregistrées dans les détails techniques, phrase de relecture, copie', () => {
    const html = render('Bonjour à tous, la séance est ouverte.');
    expect(html).toContain('Bonjour à tous, la séance est ouverte.');
    expect(strip(html)).toContain('Transcription n° 2');
    expect(strip(html)).not.toMatch(/whisper|moteur embarqué|Transcription v2/i);
    expect(html).toMatch(/<details[^>]*>\s*<summary>Détails techniques<\/summary>[\s\S]*whisper-small-int8/);
    expect(html).toContain(text.REVIEW_SENTENCE);
    expect(html).toContain('Copier le texte');
    expect(html).not.toContain('Corriger le texte');
  });
  it('résultat vide : « Aucune parole n’a été reconnue… »', () => {
    const html = render('   ');
    expect(html).toContain('Aucune parole n’a été reconnue');
    expect(html).not.toContain('data-transcript-text');
  });
});

describe('C2 — préparation du moteur en un geste (faux call)', () => {
  const fakeCall = (log: string[], over: Record<string, unknown> = {}) =>
    (async (method: string) => {
      log.push(method);
      if (method in over) {
        const v = over[method];
        if (v instanceof Error) throw v;
        return v;
      }
      if (method === 'providers.create') return { id: 'cfg-new' };
      if (method === 'providers.test') return { ok: true, error: null, steps: [] };
      if (method === 'providers.get') return { id: 'cfg-new', enabled: false, rev: 3 };
      if (method === 'providers.enable') return { id: 'cfg-new' };
      throw new Error(`appel inattendu ${method}`);
    }) as unknown as import('../../src/renderer/features/recordings/transcription-model').CallFn;

  it('aucune connexion : création, contrôle, activation, dans cet ordre', async () => {
    const log: string[] = [];
    await expect(model.prepareEngine(fakeCall(log), state('to_prepare'))).resolves.toBe('cfg1');
    expect(log).toEqual(['providers.test', 'providers.get', 'providers.enable']);
    const log2: string[] = [];
    await expect(model.prepareEngine(fakeCall(log2), { state: 'to_prepare', detail: '', configId: null })).resolves.toBe('cfg-new');
    expect(log2).toEqual(['providers.create', 'providers.test', 'providers.get', 'providers.enable']);
  });
  it('connexion déjà prête : réutilisée sans aucun appel ; déjà activée : pas de nouvelle activation', async () => {
    const log: string[] = [];
    await expect(model.prepareEngine(fakeCall(log), state('ready'))).resolves.toBe('cfg1');
    expect(log).toEqual([]);
    const log2: string[] = [];
    await model.prepareEngine(fakeCall(log2, { 'providers.get': { id: 'cfg1', enabled: true, rev: 4 } }), state('failing'));
    expect(log2).toEqual(['providers.test', 'providers.get']);
  });
  it('arrêt au premier échec : le contrôle échoue, rien n’est activé', async () => {
    const log: string[] = [];
    const err = model.prepareEngine(fakeCall(log, { 'providers.test': { ok: false, error: 'cause brute', steps: [] } }), state('to_prepare'));
    await expect(err).rejects.toMatchObject({ name: 'PrepareError', technical: 'cause brute' });
    expect(log).toEqual(['providers.test']);
    const log2: string[] = [];
    await expect(model.prepareEngine(fakeCall(log2, { 'providers.create': new Error('refus') }), { state: 'to_prepare', detail: '', configId: null })).rejects.toThrow('refus');
    expect(log2).toEqual(['providers.create']);
  });
  it('moteur non installé : rien n’est tenté', async () => {
    const log: string[] = [];
    await expect(model.prepareEngine(fakeCall(log), state('not_installed', 'absent'))).rejects.toMatchObject({ technical: 'absent' });
    expect(log).toEqual([]);
  });
});

describe('C2 — chaîne du moteur du poste', () => {
  const wav = new Uint8Array(44 + 32000 * 90); // 90 s
  const mkCall = (log: string[]) =>
    (async (method: string) => {
      log.push(method);
      if (method === 'recordings.audioData') return { data: new Uint8Array(4), fileName: 'a.wav' };
      if (method === 'recordings.previewSend') return { fingerprint: 'fp' };
      if (method === 'recordings.transcribe') return { id: 't1' };
      throw new Error(`appel inattendu ${method}`);
    }) as unknown as import('../../src/renderer/features/recordings/transcription-model').CallFn;

  it('chaîne complète : durée annoncée avant l’envoi au moteur, consent: true, décodage mesuré', async () => {
    const log: string[] = [];
    const stages: string[] = [];
    let announced = -1;
    const r = await model.transcribeOnPoste(
      {
        call: mkCall(log),
        decode: async () => wav as never,
        isCancelled: () => false,
        setStage: (s) => stages.push(s),
        onDuration: (s) => {
          announced = s;
          log.push('durée');
        },
      },
      { recordingId: 'r1', language: 'fr', engine: state('ready') },
    );
    expect(r.kind).toBe('done');
    expect(announced).toBe(90);
    expect(log).toEqual(['recordings.audioData', 'durée', 'recordings.previewSend', 'recordings.transcribe']);
    expect(stages).toEqual(['sound', 'running']);
  });
  it('annulation avant l’envoi au moteur : aucun appel à recordings.transcribe', async () => {
    const log: string[] = [];
    let cancelled = false;
    const r = await model.transcribeOnPoste(
      {
        call: mkCall(log),
        decode: async () => {
          cancelled = true; // la personne annule pendant la préparation du son
          return wav as never;
        },
        isCancelled: () => cancelled,
        setStage: () => undefined,
        onDuration: () => undefined,
      },
      { recordingId: 'r1', language: null, engine: state('ready') },
    );
    expect(r.kind).toBe('cancelled');
    expect(log).not.toContain('recordings.transcribe');
    expect(log).not.toContain('recordings.previewSend');
  });
  it('plus de quatre heures : refus clair avant tout envoi', async () => {
    const log: string[] = [];
    const big = new Uint8Array(44 + 32000 * (4 * 3600 + 5));
    await expect(
      model.transcribeOnPoste({ call: mkCall(log), decode: async () => big as never, isCancelled: () => false, setStage: () => undefined, onDuration: () => undefined }, { recordingId: 'r1', language: 'fr', engine: state('ready') }),
    ).rejects.toMatchObject({ kind: 'too_long' });
    expect(log).not.toContain('recordings.transcribe');
  });
  it('annulation rendue par le service (CANCELLED) : résultat « annulée », pas une erreur', async () => {
    const call = (async (method: string) => {
      if (method === 'recordings.audioData') return { data: new Uint8Array(4), fileName: 'a.wav' };
      if (method === 'recordings.previewSend') return { fingerprint: 'fp' };
      throw Object.assign(new Error('annulée'), { code: 'CANCELLED' });
    }) as unknown as import('../../src/renderer/features/recordings/transcription-model').CallFn;
    const r = await model.transcribeOnPoste({ call, decode: async () => wav as never, isCancelled: () => false, setStage: () => undefined, onDuration: () => undefined }, { recordingId: 'r1', language: 'fr', engine: state('ready') });
    expect(r.kind).toBe('cancelled');
  });
});

describe('C2 — bloc « Mesure (facultatif) »', () => {
  const station = { system: 'linux 6.1', cores: 4, memoryMb: 16000 };
  const row = (over: object = {}) => ({ at: '2026-10-28T09:57', engine: 'poste', audioSeconds: 600, decodeSeconds: 4, engineSeconds: 240, totalSeconds: 250, ratio: 0.4, passages: 42, characters: 5321, outcome: 'ok', errorKind: null, ...over });
  const render = (over: object = {}) =>
    renderToStaticMarkup(h(MeasureView, { measures: { enabled: false, rows: [], medianRatio: null, station }, canSet: true, busy: false, copied: null, error: null, onToggle: noop, onCopy: noop, onClear: noop, ...over } as never));
  it('replié, désactivé par défaut : la phrase de garantie, la case, aucune mesure', () => {
    const html = render();
    expect(html).toMatch(/<details[^>]*data-measure="off"[^>]*>\s*<summary>Mesure \(facultatif\)<\/summary>/);
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).toContain(MEASURE_SENTENCE);
    expect(html).toContain('Garde, sur ce poste seulement, la durée et les erreurs de chaque transcription : jamais le texte, ni le son, ni le nom d’un fichier. Rien n’est envoyé.');
    expect(html).toContain('Aucune mesure pour l’instant.');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Copier le résumé/);
  });
  it('tableau en français : rapport lisible, résultat, copie et effacement ; compte sans droit : phrase', () => {
    const rows = [row(), row({ outcome: 'échec', errorKind: 'crashed', ratio: null }), row({ ratio: 1.5 })];
    const html = render({ measures: { enabled: true, rows, medianRatio: 0.4, station } });
    expect(html).toContain('data-measure="on"');
    expect(html).toContain('2,5 fois plus vite que le son');
    expect(html).toContain('1,5 fois plus lent que le son');
    expect(html).toContain('Sur ce poste');
    expect(html).toContain('Réussie');
    expect(html).toContain('Échec');
    expect(html).toContain('Vitesse médiane : 2,5 fois plus vite que le son');
    expect(html).toContain('Copier le résumé');
    expect(html).toContain('Effacer les mesures');
    expect(html).not.toContain('crashed</td>');
    expect(render({ canSet: false })).toContain('Demandez à un responsable pour activer la mesure.');
  });
});
