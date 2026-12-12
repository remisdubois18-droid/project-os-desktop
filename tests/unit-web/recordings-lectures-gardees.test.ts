/**
 * Lectures des écrans de réunion et de l'onglet « Assistants » (chantier M ; MC82-M-2, M-4 ; MC83-M-1, M-2), espace
 * individuel (D-313 : tout est permis). Client de l'API simulé, essai déterministe :
 * - fonctions de lecture : chaque méthode est lue ; refus du noyau (`FORBIDDEN`) → `null` ;
 * - emploi par les panneaux : chaque panneau lit pour l'identifiant de son projet.
 * (Fichier nommé `recordings-*` : seul motif d'essai `unit-web` attribué à M ; il couvre aussi les lectures des
 * fournisseurs montrées dans l'écran de réunion.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const GUARDED = ['recordings.meeting', 'proposals.list', 'providers.runs', 'providers.list', 'items.list'];
const calls: { method: string; params: unknown }[] = [];
let forbid: string[] = [];

class FakeApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  ApiError: FakeApiError,
  toApiError: (e: unknown) => e,
  call: vi.fn(async (method: string, params?: unknown) => {
    calls.push({ method, params });
    if (forbid.includes(method)) throw new FakeApiError('FORBIDDEN', 'Refusé');
    if (GUARDED.includes(method)) return method === 'recordings.meeting' ? { captures: [], recordings: [], consents: [], recordingConsent: null } : [];
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

// `useQuery` simulé (MC84-M-1) : au premier rendu, chaque requête est lancée ; au second (`renderTwice`), chacune
// rend le résultat de sa lecture, dans le même ordre (le rendu statique n'exécute pas les effets).
const query = { results: [] as unknown[], index: 0, pending: [] as Promise<void>[] };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const i = query.index++;
    if (i in query.results) return { data: query.results[i], error: null, loading: false, reload: () => undefined };
    query.pending.push(fn().then((r) => void (query.results[i] = r), () => void (query.results[i] = undefined)));
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));

const { assistantsReads } = await import('../../src/renderer/features/providers/reads');
const { meetingRecordingRead } = await import('../../src/renderer/features/recordings/reads');
const { MeetingRecordingPanel } = await import('../../src/renderer/features/recordings/MeetingRecordingPanel');
const { MeetingProposalsPanel } = await import('../../src/renderer/features/providers/MeetingProposalsPanel');
const { AssistantsTab } = await import('../../src/renderer/features/providers/AssistantsTab');

const settle = () => new Promise((r) => setTimeout(r, 0));
const methods = () => calls.map((c) => c.method);
const project = { id: 'projet-1', name: 'Projet de démonstration' };
const projectCtx = { project, method: { definition: { objectTypes: [{ key: 'reunion', label: 'Réunion', traits: ['meeting'] }, { key: 'action', label: 'Action', traits: ['action'] }] } }, items: [] };
const meetingCtx = { project: projectCtx, meetingId: 'reunion-1', category: null, editable: true };

beforeEach(() => {
  calls.length = 0;
  forbid = [];
  query.results = [];
  query.index = 0;
  query.pending = [];
});

/** Rendu, lectures attendues, puis second rendu avec leurs résultats. */
async function renderTwice(element: Parameters<typeof renderToStaticMarkup>[0]): Promise<string> {
  renderToStaticMarkup(element);
  await Promise.all(query.pending);
  query.index = 0;
  return renderToStaticMarkup(element);
}

describe('fonctions de lecture (MC82-M-2, MC83-M-1)', () => {
  const all = () =>
    Promise.all([
      meetingRecordingRead('m1', 'p1'),
      assistantsReads.proposals('p1'),
      assistantsReads.runs('p1'),
      assistantsReads.configs(),
      assistantsReads.meetings('p1', ['reunion']),
    ]);

  it('chaque méthode est appelée une fois', async () => {
    expect((await all()).every((x) => x !== null)).toBe(true);
    expect(methods().filter((m) => GUARDED.includes(m)).sort()).toEqual([...GUARDED].sort());
  });

  it('`recordings.meeting` : lecture faite', async () => {
    expect(await meetingRecordingRead('m1', 'p1')).not.toBeNull();
    expect(methods()).toContain('recordings.meeting');
  });

  it('`recordings.meeting` refusé par le noyau (`FORBIDDEN`) : null, sans erreur', async () => {
    forbid = ['recordings.meeting'];
    expect(await meetingRecordingRead('m1', 'p1')).toBeNull();
  });
});

describe('emploi par les panneaux, avec l’identifiant du projet (MC83-M-2)', () => {
  it('panneau « Enregistrement » : lecture faite pour la réunion', async () => {
    renderToStaticMarkup(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    await settle();
    expect(calls.find((c) => c.method === 'recordings.meeting')?.params).toEqual({ meetingId: 'reunion-1' });
  });

  it('les panneaux lisent pour le bon projet', async () => {
    renderToStaticMarkup(createElement(MeetingProposalsPanel, { ctx: meetingCtx as never }));
    renderToStaticMarkup(createElement(AssistantsTab, { ctx: projectCtx as never }));
    await settle();
    const p = calls.filter((c) => c.method === 'proposals.list').map((c) => (c.params as { projectId: string }).projectId);
    // Panneau des propositions de la réunion (1) + onglet « Assistants » : propositions d'assistant (2) et propositions de toute
    // origine pour les seules alertes de validation (3, `alertProposals`, T4 : restes de CORR-UC34).
    expect(p).toEqual(['projet-1', 'projet-1', 'projet-1']);
    expect(calls.find((c) => c.method === 'providers.runs')?.params).toEqual({ projectId: 'projet-1' });
  });
});

describe('rendu selon la lecture (MC84-M-1)', () => {
  it('panneau « Enregistrement » : panneau rendu avec les données, sans texte de refus', async () => {
    const html = await renderTwice(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    expect(html).toContain('data-recording-panel="reunion-1"');
    expect(html).toContain('Aucun accord d’enregistrement en vigueur');
    expect(html).not.toContain('data-unreadable');
  });

  it('refus du noyau (`FORBIDDEN`) : même texte, sans bandeau d’erreur', async () => {
    forbid = ['recordings.meeting'];
    const html = await renderTwice(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    expect(html).toContain('data-unreadable="recordings"');
    expect(html).not.toContain('role="alert"');
  });

  it('onglet « Assistants » : listes vides dites vides', async () => {
    const html = await renderTwice(createElement(AssistantsTab, { ctx: projectCtx as never }));
    expect(html).toContain('Aucune proposition en attente.');
    expect(html).toContain('Aucun envoi.');
    expect(html).not.toContain('data-unreadable');
  });
});
