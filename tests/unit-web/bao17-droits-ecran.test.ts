/**
 * BAO-17 (D-259), relance 1 — chemin « sans droit » des deux écrans et promesses rejetées des formulaires.
 * - Chargement des onglets « Priorités » et « Feuille de route » : l'aperçu des droits (`access.status`, `access.myPermissions`)
 *   est simulé à « non » ; le vrai `callIfAllowed` s'exécute : aucun appel de lecture ne part (donc aucun refus inscrit au
 *   Journal en équipe), l'état rendu est « refusé » (`null`). Si un chargeur appelait `call` à la place, l'essai rougit.
 * - Droit accordé : l'appel part, une fois, épinglé au compte.
 * - Un enregistrement refusé (nom de critère en double, plafond de 20) ne laisse aucune promesse rejetée non rattrapée :
 *   la promesse rendue par `runForm` se résout toujours (sans `.catch`, `resolves` échoue).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [] as string[], decision: 'denied' as string, rows: [] as unknown[] }));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const actual = await orig<typeof import('../../src/renderer/api/client')>();
  const answer = async (method: string): Promise<unknown> => {
    net.calls.push(method);
    if (method === 'access.status') return { team: true, currentAccount: { id: 'a1' } };
    if (method === 'access.myPermissions') return { account: { id: 'a1' }, capabilities: ['portfolio.priorities', 'portfolio.roadmap', 'portfolio.saveCriterion', 'portfolio.setScore'].map((m) => ({ method: m, decision: net.decision })) };
    if (method === 'portfolio.priorities') return { includeClosed: false, criteria: [], rows: net.rows, bounds: { score: { min: 1, max: 5 }, weight: { min: 1, max: 10 } }, maxActiveCriteria: 20, excluded: { count: 0 }, rules: [] };
    return { rows: [] };
  };
  return { ...actual, call: (m: string) => answer(m), callFor: (_a: unknown, m: string) => answer(m) };
});

import { runForm } from '../../src/renderer/features/portfolio/priorities/model';
import { loadPriorities } from '../../src/renderer/features/portfolio/priorities/PrioritiesPanel';
import { loadRoadmap } from '../../src/renderer/features/portfolio/roadmap/RoadmapPanel';

const reads = () => net.calls.filter((m) => m.startsWith('portfolio.'));
beforeEach(() => {
  net.calls = [];
  net.decision = 'denied';
  net.rows = [];
});

describe('BAO-17 — chargement sans le droit : aucun appel, état « refusé »', () => {
  it('Priorités : droit refusé → null, aucune lecture du portefeuille', async () => {
    expect(await loadPriorities(false)).toBeNull();
    expect(reads()).toEqual([]);
    expect(net.calls).toContain('access.myPermissions');
  });

  it('Feuille de route : droit refusé → null, aucune lecture du portefeuille', async () => {
    expect(await loadRoadmap('2026-11-19', false)).toBeNull();
    expect(reads()).toEqual([]);
    expect(net.calls).toContain('access.myPermissions');
  });

  it('droit « selon l’élément » (partiel) : même abstention', async () => {
    net.decision = 'partial';
    expect(await loadPriorities(true)).toBeNull();
    expect(await loadRoadmap('2026-11-19', true)).toBeNull();
    expect(reads()).toEqual([]);
  });

  it('droit accordé : une lecture, notes modifiables seulement pour un projet actif lu et permis', async () => {
    net.decision = 'granted';
    net.rows = [
      { projectId: 'p-a', status: 'active', state: 'complete' },
      { projectId: 'p-c', status: 'closed', state: 'complete' },
      { projectId: 'p-n', status: 'active', state: 'not_read' },
    ];
    const v = await loadPriorities(false);
    expect(reads()).toEqual(['portfolio.priorities']);
    expect(v?.canEditCriteria).toBe(true);
    expect([...v!.writable]).toEqual(['p-a']);
    await loadRoadmap('2026-11-19', false);
    expect(reads()).toEqual(['portfolio.priorities', 'portfolio.roadmap']);
  });
});

describe('BAO-17 — formulaires : un refus d’enregistrement ne laisse pas de promesse rejetée', () => {
  it('runForm : rejet rattrapé (la bannière est déjà posée par l’appelant), suite non exécutée', async () => {
    let done = 0;
    await expect(runForm(() => Promise.reject(new Error('Un critère actif porte déjà ce nom.')), () => (done += 1))).resolves.toBeUndefined();
    expect(done).toBe(0);
    await runForm(() => Promise.resolve(), () => (done += 1));
    expect(done).toBe(1);
  });
});
