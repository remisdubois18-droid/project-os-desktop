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

vi.mock('../../src/renderer/api/client', () => ({
  ApiError: FakeApiError,
  toApiError: (e: unknown) => e,
  call: vi.fn(async (method: string, params?: unknown) => {
    calls.push({ method, params });
    if (method === 'access.status') return { team: true };
    if (method === 'access.myPermissions') return { capabilities: Object.entries(decisions).map(([m, decision]) => ({ method: m, decision })) };
    if (forbid.includes(method)) throw new FakeApiError('FORBIDDEN', 'Refusé');
    if (GUARDED.includes(method)) return method === 'recordings.meeting' ? { captures: [], recordings: [] } : [];
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

// Chaque requête d'écran est lancée tout de suite (le rendu statique n'exécute pas les effets).
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    void fn().catch(() => undefined);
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
});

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
    expect(p).toEqual(['projet-1', 'projet-1']);
    expect(calls.find((c) => c.method === 'providers.runs')?.params).toEqual({ projectId: 'projet-1' });
  });
});
