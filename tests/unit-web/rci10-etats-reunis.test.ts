/** RCI-10 : états liés réunis en un objet ; un changement sans effet garde le même objet, donc ne redessine rien. */
import { expect, it } from 'vitest';
import { applyChange } from '../../src/renderer/components/use-grouped-state';

it('applyChange : change plusieurs états d’un coup, à partir de l’état du moment, et garde l’objet quand rien ne change', () => {
  const now = { busy: true, error: 'refus' as string | null, step: 1 };
  expect(applyChange(now, { busy: false, error: null })).toEqual({ busy: false, error: null, step: 1 });
  expect(applyChange(now, (s) => ({ step: s.step + 1 }))).toEqual({ busy: true, error: 'refus', step: 2 });
  expect(applyChange(now, { busy: true, error: 'refus' })).toBe(now);
  expect(applyChange(now, {})).toBe(now);
});
