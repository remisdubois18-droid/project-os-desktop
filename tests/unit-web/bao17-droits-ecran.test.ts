/**
 * BAO-17 (D-259), relance 1 — chargement des deux écrans et promesses rejetées des formulaires.
 * - Chargement des onglets « Priorités » et « Feuille de route » (espace individuel, D-313 : tout est permis) : le vrai
 *   `callIfAllowed` s'exécute, l'appel part une fois.
 * - Un enregistrement refusé (nom de critère en double, plafond de 20) ne laisse aucune promesse rejetée non rattrapée :
 *   la promesse rendue par `runForm` se résout toujours (sans `.catch`, `resolves` échoue).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [] as string[], rows: [] as unknown[] }));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const actual = await orig<typeof import('../../src/renderer/api/client')>();
  const answer = async (method: string): Promise<unknown> => {
    net.calls.push(method);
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
  net.rows = [];
});

describe('BAO-17 — chargement', () => {
  it('une lecture, notes modifiables seulement pour un projet actif lu et permis', async () => {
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
