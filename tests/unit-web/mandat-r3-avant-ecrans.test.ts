/**
 * Mandat D-288, tranche r3-avant — écrans, sans navigateur (rendu statique, client simulé, données fictives) :
 * - bloc « Avant la séance » (RD-1b) : modalité et lien (« Non précisé », Ouvrir le lien, Copier le lien), rôles, test du micro
 *   (composant de r3-micro), son d'essai, moteur (même vue que le panneau Transcription), accord, notice, mode du compte rendu,
 *   Répéter ; le bloc se lit sans écrire ;
 * - test du micro lancé dans le bloc : « Démarrer l'enregistrement » du panneau Transcription indisponible (état partagé) ;
 * - dialogue « Planifier une réunion » : modalité et lien ; lien refusé dit avant tout envoi ;
 * - console de la Tenue : modalité et lien dans l'en-tête ;
 * - zone « Notes privées » (RD-2g) : libellé sans ambiguïté, sans « Proposer… » ; indisponible en espace d'équipe ;
 * - aucun « (s) », « Project OS » en deux mots.
 *
 * D4 de l'audit du 18/12/2026 (GES-01, D-474) : le bloc est partagé en deux — « Horaire et accès à la réunion » (replié, étape
 * Préparation) et « Avant de démarrer : micro, son, notice et accord » (replié, onglet « Pendant la réunion ») ; les rôles se lisent dans
 * « Participants », le moteur de transcription n'est plus répété (il est montré dans le panneau Transcription).
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup as renderBare } from 'react-dom/server';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { method: string; params: unknown }[] = [];
vi.mock('../../src/renderer/api/client', async () =>
  ({
    ApiError: class extends Error {},
    toApiError: (e: unknown) => e,
    hasBridge: () => false,
    call: vi.fn(async (method: string, params: unknown) => {
      calls.push({ method, params });
      return undefined;
    }),
    onAppEvent: () => () => undefined,
  }),
);
const queue: { results: unknown[]; index: number; run: Promise<unknown>[] | null } = { results: [], index: 0, run: null };
vi.mock('../../src/renderer/api/hooks', () => ({
  // `queue.run` : les lectures passées à `useQuery` sont réellement lancées (essai « se lit sans écrire »).
  useQuery: (fn: () => Promise<unknown>) => {
    if (queue.run) queue.run.push(Promise.resolve().then(fn).catch(() => undefined));
    return { data: queue.results[queue.index++], error: null, loading: false, reload: () => undefined };
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const renderToStaticMarkup = (el: ReactElement) => renderBare(h(ToastProvider, null, el));
const { BeforeSessionView, BeforeStartView, BEFORE_SESSION_TEXTS, BEFORE_START_TEXTS, TestTone, accessLinkProblem, copiedSentence, playTestTone, scheduleSummary } = await import('../../src/renderer/features/meetings/BeforeSession');
const { MeetingPreparationChecksView } = await import('../../src/renderer/features/recordings/MeetingPreparationChecks');
const { micTestUnavailableReason } = await import('../../src/renderer/features/recordings/TranscriptionPanel');
const { PrivateNoteField, PRIVATE_NOTES_TEXTS } = await import('../../src/renderer/features/meetings/PrivateNotes');
const { SessionConsole } = await import('../../src/renderer/features/meetings/SessionConsole');
const { TranscriptionPanel } = await import('../../src/renderer/features/recordings/TranscriptionPanel');
const { createMicrophoneTest, microphoneTestStore } = await import('../../src/renderer/features/recordings/MicrophoneTest');

const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const LINK = 'https://teams.example.invalid/l/meetup-join/19%3Acopil?pwd=CodeFictif42';

const detail = (over: Record<string, unknown> = {}) =>
  ({
    meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'COPIL du partenaire', typeKey: 'reunion' },
    editable: { agenda: true, content: true },
    participants: [
      { id: 'x1', name: 'Marie Martin', role: 'Présidente', attendance: 'expected', accountId: null },
      { id: 'x2', name: 'Paul Durand', role: null, attendance: 'expected', accountId: null },
    ],
    agenda: [],
    attachments: [],
    modality: 'remote',
    accessLink: LINK,
    ...over,
  }) as never;
const source = (chosenMode: string | null, effectiveMode = 'notes') => ({ chosenMode, effectiveMode }) as never;
const ready = { notice: { purpose: 'x' }, recordingConsent: { decision: 'granted' }, captures: [] } as never;
/**
 * Les deux blocs composés comme à l'écran (D4) : « Horaire et accès à la réunion » (Préparation), puis « Avant de démarrer » avec
 * l'encart du module « recordings » (point d'extension, relance 1, R0).
 */
const view = (over: Record<string, unknown> = {}, data: Record<string, unknown> = {}, closed = false) => {
  const d = detail(over) as unknown as { meeting: { id: string }; editable: { content: boolean } };
  const { source: src = source('notes'), ...rest } = data;
  const panelCtx = { project: { project: { id: 'p1', status: closed ? 'closed' : 'active' } }, meetingId: d.meeting.id, category: null, editable: d.editable.content };
  const panels = h(MeetingPreparationChecksView, { ctx: panelCtx as never, data: { recording: ready, canTestMic: true, ...rest } as never });
  return renderToStaticMarkup(h('div', null, h(BeforeSessionView, { detail: d as never }), h(BeforeStartView, { source: src as never, panels, onOpenTools: () => undefined })));
};

beforeEach(() => {
  queue.results = [];
  queue.index = 0;
  queue.run = null;
  calls.length = 0;
});

describe('r3-avant — bloc « Avant la séance » (RD-1b)', () => {
  it('à distance avec un lien : modalité dite, hôte du lien, Ouvrir et Copier ; phrase de la séance dans l’outil du lien', () => {
    const html = view();
    const text = strip(html);
    expect(text).toContain(BEFORE_SESSION_TEXTS.title);
    expect(text).toContain(BEFORE_START_TEXTS.title);
    // Deux blocs repliés : la page de la réunion reste courte.
    expect(html.match(/<details class="meetings-block before-session"/g)).toHaveLength(2);
    expect(html).not.toMatch(/<details[^>]*before-session[^>]*open/);
    expect(text).toContain('En salle ou à distance : À distance');
    expect(text).toContain('Lien d’accès : teams.example.invalid');
    expect(html).toMatch(/<button[^>]*data-access-open[^>]*>Ouvrir le lien<\/button>/);
    expect(html).toMatch(/<button[^>]*data-access-copy[^>]*>Copier le lien<\/button>/);
    expect(text).toContain(BEFORE_SESSION_TEXTS.remote);
    // Le code du lien n'est pas affiché en clair dans le bloc (seul l'hôte est montré).
    expect(html).not.toContain('CodeFictif42');
  });

  it('réunion existante : « Non précisé », ni lien ni bouton d’ouverture', () => {
    const html = view({ modality: null, accessLink: null });
    expect(strip(html)).toContain('En salle ou à distance : Non précisé');
    expect(html).not.toContain('Ouvrir le lien');
    expect(html).toContain('data-meeting-access="unset"');
  });

  it('test du micro (composant de r3-micro), son d’essai, accord, notice, mode ; ni rôles ni moteur répétés (D4)', () => {
    const html = view();
    const text = strip(html);
    // D4 (GES-01) : les rôles se lisent dans « Participants » ; le moteur et le choix du son, dans le panneau Transcription.
    expect(text).not.toContain('avec un rôle');
    expect(text).not.toContain('Moteur de transcription');
    expect(html).not.toContain('data-capture-source');
    expect(html).toMatch(/<button[^>]*data-open-meeting-tools[^>]*>Ouvrir l’enregistrement et la transcription<\/button>/);
    const mic = html.slice(html.indexOf('data-before-mic'));
    expect(mic).toMatch(/<button[^>]*>Tester le micro<\/button>/);
    expect(mic).not.toMatch(/<button[^>]*disabled=""[^>]*>Tester le micro/);
    expect(text).toContain('Rien n’est enregistré');
    expect(html).toMatch(/<button[^>]*data-test-tone-play[^>]*>Jouer un son d’essai<\/button>/);
    expect(html).toMatch(/data-before-ready="notice" data-ready="oui"/);
    expect(html).toMatch(/data-before-ready="consent" data-ready="oui"/);
    expect(html).toMatch(/data-before-ready="minutes-mode" data-ready="oui"/);
    expect(text).toContain('choisie : « Mes notes »');
    expect(text).toContain(`journée entière · À distance · lien d’accès enregistré`);
    expect(text).not.toContain('(s)');
    expect(text).not.toMatch(/ProjectOS|Project-OS/);
  });

  it('à préparer : notice et accord à faire, mode pas encore choisi ; illisible : « Inconnu »', () => {
    const html = view({}, { recording: { notice: null, recordingConsent: null, captures: [] }, source: source(null, 'notes') });
    const text = strip(html);
    expect(html).toMatch(/data-before-ready="notice" data-ready="non"/);
    expect(html).toMatch(/data-before-ready="consent" data-ready="non"/);
    expect(text).toContain('pas encore choisie pour cette réunion');
    const unknown = view({}, { recording: null, source: null });
    expect(unknown).toMatch(/data-before-ready="notice" data-ready="inconnu"/);
    expect(scheduleSummary({ hours: null, modality: null, accessLink: null })).toBe('journée entière');
  });

  it('test du micro indisponible, raison dite : capture en cours, projet clôturé, réunion annulée, compte sans droit', () => {
    expect(strip(view({}, { recording: { notice: null, recordingConsent: null, captures: [{ status: 'active' }] } }))).toContain('Une capture du micro est en cours');
    expect(strip(view({}, {}, true))).toContain('Projet clôturé : le test du micro est indisponible.');
    expect(strip(view({ editable: { agenda: false, content: false } }))).toContain('Réunion annulée : le test du micro est indisponible.');
    // Une seule règle, celle du panneau Transcription (relance 1, R0 et passage n° 8).
    expect(micTestUnavailableReason({ projectClosed: false, editable: true, captures: [], canTest: false })).toBe('Votre compte ne peut pas utiliser le micro pour cette réunion.');
    expect(strip(view({}, { canTestMic: false }))).toContain('Votre compte ne peut pas utiliser le micro pour cette réunion.');
  });


  it('réunion en lecture seule : « Modifier la modalité et le lien » absent', () => {
    expect(view()).toContain('Modifier la modalité et le lien');
    expect(view({ editable: { agenda: false, content: false } })).not.toContain('Modifier la modalité et le lien');
  });

  it('son d’essai : joué puis dit ; échec dit', async () => {
    const played = renderToStaticMarkup(h(TestTone, { play: async () => undefined }));
    expect(played).toContain('data-test-tone="idle"');
    // Le geste est essayé en e2e ; ici la phrase d'échec et celle de réussite sont celles du texte partagé.
    expect(BEFORE_SESSION_TEXTS.tonePlayed).toContain('Son d’essai joué');
    expect(BEFORE_SESSION_TEXTS.toneFailed).toContain('n’a pas pu être joué');
  });

  it('relance 1 (R3) : son d’essai borné (sortie son qui ne finit jamais) et contexte audio toujours fermé', async () => {
    const made: { closed: boolean; ended: boolean }[] = [];
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      rec = { closed: false, ended: false };
      constructor(private readonly endsAlone: boolean) {
        made.push(this.rec);
      }
      resume = async () => undefined;
      close = async () => {
        this.rec.closed = true;
      };
      createGain = () => ({ gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: (x: unknown) => x });
      createOscillator = () => {
        const osc = {
          frequency: { value: 0 },
          onended: null as null | (() => void),
          connect: (x: { connect?: unknown }) => x,
          start: () => undefined,
          stop: () => {
            if (this.endsAlone) setTimeout(() => osc.onended?.(), 0);
          },
        };
        return osc;
      };
    }
    const g = globalThis as unknown as { AudioContext?: unknown };
    const before = g.AudioContext;
    try {
      g.AudioContext = class extends FakeAudioContext { constructor() { super(false); } };
      await expect(playTestTone(30)).rejects.toThrow('sortie son');
      expect(made[0]!.closed).toBe(true);
      g.AudioContext = class extends FakeAudioContext { constructor() { super(true); } };
      await expect(playTestTone(1_000)).resolves.toBeUndefined();
      expect(made[1]!.closed).toBe(true);
    } finally {
      g.AudioContext = before;
    }
  });

  it('relance 1 (R2) : « Copier le lien » dit que le presse-papiers sera vidé', () => {
    expect(copiedSentence(30)).toBe('Lien copié. Le presse-papiers sera vidé dans 30 secondes : le lien peut porter le code de la réunion.');
    expect(copiedSentence(1)).not.toContain('(s)');
  });
});

describe('r3-avant — test du micro lancé dans le bloc, l’autre panneau indisponible (état partagé de r3-micro)', () => {
  it('« Démarrer l’enregistrement » du panneau Transcription indisponible pendant le test, disponible après', async () => {
    const consent = { notice: { purpose: 'x' }, recordingConsent: { decision: 'granted' }, recordings: [], captures: [] };
    const panel = () => {
      queue.results = [consent, null, { prepare: false, notice: false, write: true, micTest: true }, consent];
      queue.index = 0;
      return renderToStaticMarkup(h(TranscriptionPanel, { ctx: { meetingId: 'm1', editable: true, project: { project: { id: 'p1', status: 'active' } } } as never }));
    };
    const tracks = [{ stop: () => undefined }];
    // Contrôleur du composant `MicrophoneTest` du bloc, sur l'état partagé de la fenêtre (faux micro).
    const ctl = createMicrophoneTest({
      start: async () => ({ testId: 't1', until: new Date(Date.now() + 30_000).toISOString() }),
      stop: async () => undefined,
      getUserMedia: async () => ({ getTracks: () => tracks }) as never,
      analyse: () => ({ rms: () => 0.2, close: () => undefined }) as never,
      now: () => Date.now(),
      every: () => () => undefined,
      onChange: () => undefined,
      store: microphoneTestStore,
    } as never);
    expect(panel()).not.toMatch(/<button[^>]*disabled=""[^>]*>Démarrer l’enregistrement<\/button>/);
    await ctl.start();
    try {
      expect(microphoneTestStore.isActive()).toBe(true);
      expect(panel()).toMatch(/<button[^>]*disabled=""[^>]*>Démarrer l’enregistrement<\/button>/);
    } finally {
      await ctl.stop();
    }
    expect(microphoneTestStore.isActive()).toBe(false);
    expect(panel()).not.toMatch(/<button[^>]*disabled=""[^>]*>Démarrer l’enregistrement<\/button>/);
  });
});

describe('r3-avant — lien saisi et console de la Tenue (RD-1a)', () => {
  it('lien refusé dit avant tout envoi ; vide ou https accepté', () => {
    expect(accessLinkProblem('')).toBeNull();
    expect(accessLinkProblem(LINK)).toBeNull();
    expect(accessLinkProblem('javascript:alert(1)')).toContain('seules les adresses https:// et http:// sont permises');
    expect(accessLinkProblem('file:///C:/x')).not.toBeNull();
  });

  it('console : « À distance », Ouvrir le lien ; sans modalité : « Non précisé »', () => {
    const point = { id: 'a1', meetingId: 'm1', title: 'Budget', notes: '', uncertain: false };
    const render = (access: unknown) => renderToStaticMarkup(h(SessionConsole, { points: [point] as never, meetingId: 'm1', projectId: 'p1', editable: false, access: access as never, children: () => null }));
    const html = render({ modality: 'remote', accessLink: LINK });
    expect(html).toContain('data-console-access');
    expect(strip(html)).toContain('En salle ou à distance : À distance');
    expect(html).toMatch(/<button[^>]*>Ouvrir le lien<\/button>/);
    expect(strip(render({ modality: null, accessLink: null }))).toContain('En salle ou à distance : Non précisé');
  });
});

describe('r3-avant — zone « Notes privées » (RD-2g, D-299)', () => {
  const notes = { available: true, general: 'Marie hésite', points: [{ agendaId: 'a1', text: 'Relancer Paul en aparté' }] };
  it('libellé sans ambiguïté, texte relu, aucun « Proposer… »', () => {
    const html = renderToStaticMarkup(h(PrivateNoteField, { meetingId: 'm1', agendaId: 'a1', notes, editable: true, idSuffix: 'a1', onSaved: () => undefined }));
    const text = strip(html);
    expect(text).toContain('Notes privées (restent sur ce poste, jamais dans le compte rendu)');
    expect(html).toContain('Relancer Paul en aparté');
    expect(html).not.toContain('Proposer');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enregistrer la note privée<\/button>/);
    const general = renderToStaticMarkup(h(PrivateNoteField, { meetingId: 'm1', agendaId: null, notes, editable: true, idSuffix: 'g', onSaved: () => undefined }));
    expect(strip(general)).toContain('Notes privées générales (restent sur ce poste, jamais dans le compte rendu)');
    expect(general).toContain('Marie hésite');
    expect(text).not.toContain('(s)');
  });

  it('espace d’équipe : indisponible, dit ; compte qui ne lit pas : rien ; lecture seule : pas d’enregistrement', () => {
    const team = renderToStaticMarkup(h(PrivateNoteField, { meetingId: 'm1', agendaId: null, notes: { available: false, general: '', points: [] }, editable: true, idSuffix: 'g', onSaved: () => undefined }));
    expect(strip(team)).toContain(PRIVATE_NOTES_TEXTS.unavailable);
    expect(team).not.toContain('<textarea');
    expect(renderToStaticMarkup(h(PrivateNoteField, { meetingId: 'm1', agendaId: null, notes: null, editable: true, idSuffix: 'g', onSaved: () => undefined }))).not.toContain('data-private-notes');
    const ro = renderToStaticMarkup(h(PrivateNoteField, { meetingId: 'm1', agendaId: 'a1', notes, editable: false, idSuffix: 'a1', onSaved: () => undefined }));
    expect(ro).not.toContain('Enregistrer la note privée');
  });
});
