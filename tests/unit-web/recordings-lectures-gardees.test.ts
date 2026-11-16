/**
 * Lectures des écrans de réunion et de l'onglet « Assistants » (chantier M) faites selon le droit (MC82-M-2, M-4 ;
 * MC83-M-1, M-2). Client de l'API simulé, essai déterministe :
 * - fonctions de lecture : droit `no` → aucune méthode appelée, `null` ; `recordings.meeting` avec `partial` (droit
 *   porté par la réunion ou son type) → lecture faite ; refus du noyau (`FORBIDDEN`) → `null` ;
 * - emploi par les panneaux : chaque panneau rendu passe par la garde, avec l'identifiant de son projet.
 * (Fichier nommé `recordings-*` : seul motif d'essai `unit-web` attribué à M ; il couvre aussi les lectures des
 * fournisseurs montrées dans l'écran de réunion.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const GUARDED = ['recordings.meeting', 'proposals.list', 'providers.runs', 'providers.list', 'items.list'];
const calls: { method: string; params: unknown }[] = [];
let decisions: Record<string, string> = {};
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
    if (method === 'access.status') return { team: true };
    if (method === 'access.myPermissions') return { account: null, capabilities: Object.entries(decisions).map(([m, decision]) => ({ method: m, decision })) };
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
  decisions = {};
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

  it('droit absent (`no`) : aucune méthode lue n’est appelée, chaque lecture rend null', async () => {
    expect(await all()).toEqual([null, null, null, null, null]);
    expect(methods().filter((m) => GUARDED.includes(m))).toEqual([]);
  });

  it('droit acquis : chaque méthode est appelée une fois', async () => {
    decisions = Object.fromEntries(GUARDED.map((m) => [m, 'granted']));
    expect((await all()).every((x) => x !== null)).toBe(true);
    expect(methods().filter((m) => GUARDED.includes(m)).sort()).toEqual([...GUARDED].sort());
  });

  it('`recordings.meeting` avec `partial` (droit porté par la réunion ou son type) : lecture faite', async () => {
    decisions = { 'recordings.meeting': 'partial' };
    expect(await meetingRecordingRead('m1', 'p1')).not.toBeNull();
    expect(methods()).toContain('recordings.meeting');
  });

  it('`recordings.meeting` refusé par le noyau (`FORBIDDEN`) : null, sans erreur', async () => {
    decisions = { 'recordings.meeting': 'partial' };
    forbid = ['recordings.meeting'];
    expect(await meetingRecordingRead('m1', 'p1')).toBeNull();
  });
});

describe('emploi par les panneaux, avec l’identifiant du projet (MC83-M-2)', () => {
  it('panneau « Enregistrement » : droit `no` → aucun appel `recordings.meeting` ; droit lu pour le projet de la réunion', async () => {
    renderToStaticMarkup(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    await settle();
    expect(methods()).not.toContain('recordings.meeting');
    expect(calls.find((c) => c.method === 'access.myPermissions')?.params).toEqual({ projectId: 'projet-1' });
  });

  it('panneau « Enregistrement » : droit `partial` → lecture faite pour la réunion', async () => {
    decisions = { 'recordings.meeting': 'partial' };
    renderToStaticMarkup(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    await settle();
    expect(calls.find((c) => c.method === 'recordings.meeting')?.params).toEqual({ meetingId: 'reunion-1' });
  });

  it('panneau des propositions et onglet « Assistants » : rien sans droit ; droits lus pour le projet', async () => {
    renderToStaticMarkup(createElement(MeetingProposalsPanel, { ctx: meetingCtx as never }));
    renderToStaticMarkup(createElement(AssistantsTab, { ctx: projectCtx as never }));
    await settle();
    expect(methods().filter((m) => GUARDED.includes(m))).toEqual([]);
    const scoped = calls.filter((c) => c.method === 'access.myPermissions' && c.params && Object.keys(c.params as object).length > 0);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((c) => (c.params as { projectId: string }).projectId === 'projet-1')).toBe(true);
  });

  it('avec les droits : les panneaux lisent pour le bon projet', async () => {
    decisions = Object.fromEntries(GUARDED.map((m) => [m, 'granted']));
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
  it('panneau « Enregistrement » sans droit : texte « ne peut pas lire », pas de panneau', async () => {
    const html = await renderTwice(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    expect(html).toContain('data-unreadable="recordings"');
    expect(html).toContain('Votre compte ne peut pas lire l’enregistrement ni l’accord d’enregistrement de cette réunion.');
    expect(html).not.toContain('data-recording-panel');
  });

  it('panneau « Enregistrement » avec un droit partiel : panneau rendu avec les données, sans texte de refus', async () => {
    decisions = { 'recordings.meeting': 'partial' };
    const html = await renderTwice(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    expect(html).toContain('data-recording-panel="reunion-1"');
    expect(html).toContain('Aucun accord d’enregistrement en vigueur');
    expect(html).not.toContain('data-unreadable');
  });

  it('refus du noyau (`FORBIDDEN`) : même texte, sans bandeau d’erreur', async () => {
    decisions = { 'recordings.meeting': 'partial' };
    forbid = ['recordings.meeting'];
    const html = await renderTwice(createElement(MeetingRecordingPanel, { ctx: meetingCtx as never }));
    expect(html).toContain('data-unreadable="recordings"');
    expect(html).not.toContain('role="alert"');
  });

  it('onglet « Assistants » sans droit : propositions, envois et connexions dits illisibles, sans compteur', async () => {
    const html = await renderTwice(createElement(AssistantsTab, { ctx: projectCtx as never }));
    expect(html).toContain('data-unreadable="proposals"');
    expect(html).toContain('Votre compte ne peut pas lire les propositions de ce projet.');
    expect(html).toContain('Votre compte ne peut pas lire les envois de ce projet.');
    expect(html).toContain('Votre compte ne peut pas lire les connexions des fournisseurs.');
    expect(html).not.toContain('Aucune proposition en attente');
  });

  it('onglet « Assistants » avec les droits : listes vides dites vides', async () => {
    decisions = Object.fromEntries(GUARDED.map((m) => [m, 'granted']));
    const html = await renderTwice(createElement(AssistantsTab, { ctx: projectCtx as never }));
    expect(html).toContain('Aucune proposition en attente.');
    expect(html).toContain('Aucun envoi.');
    expect(html).not.toContain('data-unreadable');
  });
});
