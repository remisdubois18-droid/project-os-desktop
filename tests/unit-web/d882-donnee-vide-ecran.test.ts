/** D-882 — choix de ce qui s'écrit quand une donnée reliée est vide. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EmptyChoiceSelect } from '../../src/renderer/features/documents/EmptyChoiceSelect';

it('écran : trois choix pour une colonne, un choix d’office de plus pour une valeur seule', () => {
  const shown = (column: boolean) => renderToStaticMarkup(createElement(EmptyChoiceSelect, { id: 'x', name: 'Échéance', value: undefined, column, disabled: false, onChange: () => undefined }));
  expect(shown(true)).toContain('aria-label="Si « Échéance » est vide"');
  expect(shown(true)).toMatch(/<option value="blank" selected="">Rien<\/option>/);
  expect(shown(true).match(/<option/g)).toHaveLength(3);
  expect(shown(false).match(/<option/g)).toHaveLength(4);
});
