/**
 * Garde locale des crochets du tableau : on règle, on coche, on étiquette et on archive seulement si le projet se modifie, hors copie, et si la lecture a réussi.
 * `useQuery` est simulé : chaque crochet est rendu une fois avec la lecture voulue (réussie, ou en échec).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectContext } from '../../src/renderer/features/types';

const read = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/hooks')>()),
  useQuery: () => ({ data: read.data, error: read.error, loading: false, reload: () => undefined }),
}));

const { useArchiveState } = await import('../../src/renderer/features/projects/views/use-archive-state');
const { useBoardState } = await import('../../src/renderer/features/projects/views/use-board-state');
const { useDoneState } = await import('../../src/renderer/features/projects/views/use-done-state');
const { useLabelsState } = await import('../../src/renderer/features/projects/views/use-labels-state');

const DATA = { projectId: 'p', viewKey: 'kanban', mode: 'free', columns: [], placements: [], display: [], cards: [], done: [], labels: [], assignments: [], intakeColumnId: null };
const ctxOf = (copy: boolean) => ({ project: { id: 'p', status: 'active', ...(copy ? { copy: true } : {}) } }) as unknown as ProjectContext;

/** Ce que les quatre crochets autorisent. */
function allowed(readOnly: boolean, copy = false): Record<'board' | 'done' | 'labels' | 'archive', boolean> {
  let out!: Record<'board' | 'done' | 'labels' | 'archive', boolean>;
  const Probe = () => {
    out = {
      board: useBoardState(ctxOf(copy), 'kanban', 'free', readOnly).canArrange,
      done: useDoneState({ projectId: 'p', readOnly, copy }).canSet,
      labels: useLabelsState(ctxOf(copy), readOnly).canEdit,
      archive: useArchiveState({ projectId: 'p', viewKey: 'kanban', readOnly, copy }).canWrite,
    };
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  return out;
}

const NONE = { board: false, done: false, labels: false, archive: false };

describe('tableau : gestes proposés', () => {
  beforeEach(() => {
    read.data = DATA;
    read.error = null;
  });
  it('projet qui se modifie, lecture réussie : tous les gestes', () => {
    expect(allowed(false)).toEqual({ board: true, done: true, labels: true, archive: true });
  });
  it('projet clôturé, archivé ou reçu en lecture seule : aucun geste', () => {
    expect(allowed(true)).toEqual(NONE);
  });
  it('copie partielle : aucun geste', () => {
    expect(allowed(true, true)).toEqual(NONE);
  });
  it('lecture en échec : aucun geste', () => {
    read.data = undefined;
    read.error = new Error('illisible');
    expect(allowed(false)).toEqual(NONE);
  });
});
