/** D-1386 : une vue enregistrée se reconnaît à ses tris, ses groupes et ses largeurs. */
import { expect, it } from 'vitest';
import type { ListDisplay } from '../../src/core/ui/layout';
import { isShownView } from '../../src/renderer/features/projects/tasks/list-views';

const display: ListDisplay = { columns: ['ref', 'title'], groupBy: 'state', groupThen: ['due'], sort: { key: 'ref', dir: 1 }, sortThen: [{ key: 'title', dir: -1 }], widths: { ref: 90, 'labels.list': 200 }, hideClosed: false };

it('l’ordre des largeurs ne compte pas ; une largeur, un tri ou un groupe changé, si', () => {
  expect(isShownView(display, { ...display, widths: { 'labels.list': 200, ref: 90 } })).toBe(true);
  expect(isShownView(display, { ...display, widths: { ref: 91, 'labels.list': 200 } })).toBe(false);
  expect(isShownView(display, { ...display, sortThen: [{ key: 'title', dir: 1 }] })).toBe(false);
  expect(isShownView(display, { ...display, groupThen: undefined })).toBe(false);
});
