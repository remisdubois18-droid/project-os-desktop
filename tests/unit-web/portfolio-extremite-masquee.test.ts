/**
 * MC20-K-2, côté onglet (coordination) : une extrémité masquée (projet que le compte ne lit pas, MC19-K-8) s'affiche
 * par son seul libellé neutre, sans bouton vers le projet illisible (il mènerait au refus), sans « Projet … », statut du
 * projet, type, état, dates ni indicateur « supprimé ». L'extrémité lisible garde son bouton. Rendu par
 * `react-dom/server`, graphe masqué par la logique réelle de K (`maskDependencyOverview`).
 * Étape 1b d'EQUIPE-DROITS (annonce P-6, passage CH-277) : une extrémité non lue d'un **autre projet** que l'extrémité en clair
 * n'est plus masquée mais réduite (rendu de `portfolio-extremite-remplacement`, essai `equipe-droits-1b-extremite-reduite`) ;
 * reste masquée l'extrémité non lue du **même projet** que l'autre — c'est le cas essayé ici (élément « secret » du projet
 * Alpha, que le compte ne lit pas).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MASKED_ITEM_LABEL, MASKED_PROJECT_LABEL, isMaskedEnd, maskDependencyOverview } from '../../src/core/access/masking';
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
  ...over,
});

let links = 0;
const edge = (downstream: DependencyEnd, upstream: DependencyEnd): DependencyEdge => ({
  linkId: `lien-${++links}`,
  linkProjectId: downstream.projectId,
  downstream,
  upstream,
  crossProject: downstream.projectId !== upstream.projectId,
  conflicts: [],
  createdAt: '2026-10-01T20:00:00.000Z',
  createdBy: 'Lou',
});

const secret = end({ itemId: 'i-b7', ref: 'B-7', title: 'Projet secret de fusion', deleted: true, typeLabel: 'Jalon', stateLabel: 'Terminé', category: 'done', projectId: 'p-alpha', projectName: 'Alpha', projectStatus: 'closed' });

const render = (edges: DependencyEdge[], currentProjectId: string | null) =>
  renderToStaticMarkup(
    createElement(
      NavigationContext.Provider,
      { value: { route: { kind: 'projects' }, navigate: () => undefined } },
      createElement(DependencyTable, { edges, currentProjectId, onItem: () => undefined, caption: 'Dépendances', testId: 'essai' }),
    ),
  );

/** Contenu de la cellule `<td>` d'indice `col` de la première ligne. */
const cell = (html: string, col: number): string => {
  const row = html.slice(html.indexOf('<tbody>'));
  const cells = row.split('<td>').slice(1).map((c) => c.slice(0, c.indexOf('</td>')));
  return cells[col] ?? '';
};

describe('onglet « Dépendances » : extrémité masquée (MC20-K-2)', () => {
  const overview: DependencyOverview = { today: '2026-10-01', projectId: 'p-alpha', edges: [edge(end({}), secret)], conflictCount: 0, rules: [] };
  const masked = maskDependencyOverview(overview, (e) => e.itemId !== 'i-b7');

  it('le masquage réel de K donne une extrémité reconnue par isMaskedEnd', () => {
    expect(isMaskedEnd(masked.edges[0]!.upstream)).toBe(true);
    expect(isMaskedEnd(masked.edges[0]!.downstream)).toBe(false);
  });

  for (const current of ['p-alpha', null]) {
    it(`amont masqué, ${current ? 'onglet du projet lisible' : 'vue du portefeuille'} : libellé neutre seul, aucun bouton`, () => {
      const html = render(masked.edges, current);
      const up = cell(html, 1);
      expect(up).toContain(MASKED_ITEM_LABEL);
      expect(up).toContain('data-masked-end');
      expect(up).not.toContain('<button');
      expect(up).not.toMatch(/Projet |clôturé|archivé|supprimé|Jalon|Terminé|échéance|début/);
      for (const leak of ['B-7', 'secret', 'i-b7']) expect(html).not.toContain(leak);
      const down = cell(html, 0);
      expect(down).toContain('<button');
      expect(down).toContain('A-1');
      expect(down).not.toContain('data-masked-end');
    });
  }

  it('aval masqué (vue du portefeuille) : même rendu neutre, l’amont lisible garde son bouton', () => {
    const reverse = maskDependencyOverview({ ...overview, projectId: null, edges: [edge(secret, end({}))] }, (e) => e.itemId !== 'i-b7');
    const html = render(reverse.edges, null);
    expect(cell(html, 0)).toContain('data-masked-end');
    expect(cell(html, 0)).not.toContain('<button');
    expect(cell(html, 1)).toContain('<button');
    for (const leak of ['B-7', 'secret']) expect(html).not.toContain(leak);
  });

  it('défense en profondeur : une extrémité masquée qui garderait statut et « supprimé » ne les affiche pas', () => {
    const raw = { ...secret, ref: '—', title: MASKED_ITEM_LABEL, projectName: MASKED_PROJECT_LABEL };
    const html = render([edge(end({}), raw)], 'p-alpha');
    const up = cell(html, 1);
    expect(up).not.toContain('<button');
    expect(up).not.toMatch(/clôturé|supprimé|Jalon|Terminé|échéance/);
  });

  it('une extrémité lisible d’un autre projet garde le bouton vers ce projet et son statut', () => {
    const closed = end({ itemId: 'i-c2', ref: 'C-2', title: 'Recette', projectId: 'p-gamma', projectName: 'Gamma', projectStatus: 'closed' });
    const html = render([edge(end({}), closed)], 'p-alpha');
    const up = cell(html, 1);
    expect(up).toContain('<button');
    expect(up).toContain('Projet Gamma (clôturé)');
    expect(up).not.toContain('data-masked-end');
  });
});
