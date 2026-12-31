/** T8a — colonne d'écran « Étiquettes » de la Liste : rendu des pastilles et câblage (le fichier exporté ne change pas). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ListLabelsCell } from '../../src/renderer/features/projects/views/ListLabelsCell';
import listSource from '../../src/renderer/features/projects/views/ListView.tsx?raw';
import headSource from '../../src/renderer/features/projects/tasks/ListHead.tsx?raw';

const labels = (n: number) => Array.from({ length: n }, (_, k) => ({ id: `l${k}`, name: `Étiquette ${k}`, color: k % 2 ? 'vert' : 'bleu' }));
const cell = (n: number) => renderToStaticMarkup(createElement('table', null, createElement('tbody', null, createElement('tr', null, createElement(ListLabelsCell, { labels: labels(n) })))));

describe('cellule « Étiquettes »', () => {
  it('une, deux, dix étiquettes : le nom écrit, la couleur par sa clé', () => {
    for (const n of [1, 2, 10]) {
      const html = cell(n);
      expect((html.match(/class="kanban-label"/g) ?? []).length).toBe(n);
      for (let k = 0; k < n; k++) expect(html).toContain(`Étiquette ${k}`);
    }
    expect(cell(2)).toContain('data-label-color="bleu"');
    expect(cell(2)).toContain('data-label-color="vert"');
  });
  it('un élément sans étiquette : cellule vide', () => {
    const html = cell(0);
    expect(html).toContain('<td data-testid="list-labels-cell"></td>');
  });
});

describe('câblage de la Liste (sources)', () => {
  it('l’en-tête n’est pas un bouton de tri ; les colonnes de la méthode viennent toujours de la règle du noyau', () => {
    expect(listSource).toContain('extra: showLabels ? { key: LABELS_WIDTH, label: LIST_LABELS_HEADER } : undefined');
    expect(headSource).toMatch(/\{extra && \(\s*<th scope="col">\s*\{extra\.label\}/);
    expect(listSource).toContain('viewColumnKeys(def, view, chosen)');
    expect(listSource).toContain('viewRows(def, view, ctx.items, options, cells)');
  });
  it('la colonne n’existe pas en copie partielle', () => {
    expect(listSource).toContain('const showLabels = !copy &&');
  });
  it('les étiquettes sont celles que le filtre commun lit déjà : aucune lecture de plus dans la Liste', () => {
    expect(listSource).toContain('const labels = filter.labels;');
    expect(listSource).not.toMatch(/useLabelsState|label\.get|(?<![.\w])call\(/);
  });
  it('la portée d’export de la Liste est celle d’avant', () => {
    expect(listSource).toContain('total: ownRows.length, shownIds: rows.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived');
  });
});
