/** Recette du 27/12/2026 : un archivage fini après le passage à un autre tableau n'y pose pas son message « Carte archivée ». */
import { expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

vi.mock('react', async (orig) => {
  const played = (await import('../helpers/ecran-joue')).playedReact(await orig<typeof import('react')>());
  // Le tableau ne se vide que si `useCallback` rend la même fonction d'un rendu à l'autre, comme le vrai.
  return { ...played, useCallback: <T>(f: T, deps: readonly unknown[]) => played.useMemo(() => f, deps) };
});
const { useBoardWork } = await import('../../src/renderer/features/projects/views/use-board-work');

it('le geste d’un tableau n’écrit que sur ce tableau', () => {
  let here!: ReturnType<typeof useBoardWork>;
  const Board = ({ viewKey }: { viewKey: string }) => ((here = useBoardWork(viewKey)), null);
  const undo = { ids: ['i1'], id: 'i1', ref: 'A-1', title: 'Carte 1' };
  const props = { viewKey: 'actions' };
  const s = playScreen(Board, props, []);
  s.render();
  const archived = here.setWork;
  archived({ undo });
  s.render();
  expect(here.work.undo).toEqual(undo);
  props.viewKey = 'idees';
  s.render();
  expect(here.work.undo).toBeNull();
  archived({ undo, archiving: null });
  s.render();
  expect(here.work.undo).toBeNull();
  here.setWork({ undo });
  s.render();
  expect(here.work.undo).toEqual(undo);
});
