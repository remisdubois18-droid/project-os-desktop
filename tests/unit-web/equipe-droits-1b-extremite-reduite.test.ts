/**
 * EQUIPE-DROITS, étape 1b (UC-08, UC-21 ; R-48 ; décision 3 de la coordination, D-274) — à l'écran, une extrémité **réduite**
 * (objet d'un autre projet que le compte ne lit pas, sur un poste qui détient ce projet) prend le rendu d'une extrémité de
 * remplacement : référence, titre, état et la mention « non consultable ici » ; non ouvrable ; ni projet, ni type, ni dates.
 * Vrai code de l'écran (`DependencyTable`) sur la sortie du vrai masquage (`maskDependencyOverview`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { maskDependencyOverview } from '../../src/core/access/masking';
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import { DependencyTable } from '../../src/renderer/features/portfolio/shared';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const end = (over: Partial<DependencyEnd>): DependencyEnd => ({
  itemId: 'i-a1',
  ref: 'A-1',
  title: 'Livrer le lot',
  deleted: false,
  typeLabel: 'Action',
  stateLabel: 'En cours',
  category: 'active',
  start: '2026-09-01',
  due: '2026-09-30',
  projectId: 'p-alpha',
  projectName: 'Alpha',
  projectStatus: 'active',
  nature: 'real',
  ...over,
});
const secret = end({ itemId: 'i-s7', ref: 'S-7', title: 'Fournir le réseau', typeLabel: 'Livrable', stateLabel: 'À faire', category: 'todo', start: '2026-08-03', due: '2026-08-21', projectId: 'p-secret', projectName: 'Secret', projectStatus: 'closed' });
const edge = (downstream: DependencyEnd, upstream: DependencyEnd): DependencyEdge => ({
  linkId: 'lien-1',
  linkProjectId: downstream.projectId,
  downstream,
  upstream,
  crossProject: true,
  conflicts: [],
  createdAt: '2026-10-01T20:00:00.000Z',
  createdBy: 'Lou',
});
const reduced = (e: DependencyEdge): DependencyOverview =>
  maskDependencyOverview({ today: '2026-12-01', projectId: 'p-alpha', edges: [e], conflictCount: 0, rules: [] }, (x) => x.projectId === 'p-alpha');
const render = (edges: DependencyEdge[]) =>
  renderToStaticMarkup(
    createElement(
      NavigationContext.Provider,
      { value: { route: { kind: 'projects' }, navigate: () => undefined } },
      createElement(DependencyTable, { edges, currentProjectId: 'p-alpha', onItem: () => undefined, caption: 'Dépendances', testId: 'essai' }),
    ),
  );
const cell = (html: string, col: number): string => {
  const row = html.slice(html.indexOf('<tbody>'));
  return row.split('<td>').slice(1).map((c) => c.slice(0, c.indexOf('</td>')))[col] ?? '';
};
const LEAKS = ['Secret', 'p-secret', 'clôturé', 'Livrable', '2026-08', '21/08/2026', '03/08/2026', 'projet non accessible', 'hors de la copie détenue'];

describe('étape 1b, écran : extrémité réduite d’une dépendance vers un autre projet', () => {
  it('amont réduit : référence, titre, état, « non consultable ici » ; ni bouton, ni projet, ni type, ni dates ; pas le libellé du masque', () => {
    const html = render(reduced(edge(end({}), secret)).edges);
    const up = cell(html, 1);
    expect(up).toContain('data-replacement-end');
    for (const shown of ['S-7', 'Fournir le réseau', 'À faire', 'non consultable ici']) expect(up).toContain(shown);
    expect(up).not.toContain('<button');
    for (const leak of LEAKS) expect(html, leak).not.toContain(leak);
    expect(up).not.toContain('élément d’un projet non accessible');
    expect(cell(html, 0)).toContain('<button');
  });

  it('aval réduit : même rendu, non ouvrable ; l’amont lu garde son bouton', () => {
    const html = render(reduced(edge(secret, end({}))).edges);
    const down = cell(html, 0);
    for (const shown of ['S-7', 'Fournir le réseau', 'non consultable ici']) expect(down).toContain(shown);
    expect(down).not.toContain('<button');
    for (const leak of LEAKS) expect(html, leak).not.toContain(leak);
    expect(cell(html, 1)).toContain('<button');
  });
});
