/** D-791 : au Studio, changer le type qui porte les réserves ne garde que les réglages qui lui conviennent. */
import { expect, it } from 'vitest';
import { phasesMethod_1_16_0 as def } from '../../src/core/methods/builtin/phases-1.16.0';
import { fitBlock } from '../../src/core/studio/block-fields';
import { resolveVisitsConfig } from '../../src/core/visits';
import { RESERVE_FIELDS } from '../../src/renderer/features/visits/StudioInsert';

it('un autre type choisi au Studio ne garde que ce qui lui convient', () => {
  const reserves = resolveVisitsConfig(def).config!.reserves;
  const targets = { visit: 'visite', document: 'document' };
  expect(fitBlock(def, 'action', RESERVE_FIELDS, targets, reserves as never)).toMatchObject({ typeKey: 'action' });
  expect(fitBlock(def, 'reserve', RESERVE_FIELDS, targets, reserves as never)).toEqual(reserves);
});
