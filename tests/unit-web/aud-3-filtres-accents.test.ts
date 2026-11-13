/**
 * AUD-3 (D-216) : les filtres de texte du Portefeuille et de la liste de « Mon travail » ignorent les accents comme la recherche
 * globale et le filtre du tableau (`foldText`) : « systeme » trouve « Système », « echeance » trouve « Échéance ».
 */
import { describe, expect, it } from 'vitest';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { filterProjects } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { filterWorkRows, type MyWorkRow } from '../../src/renderer/features/my-work/data';

describe('AUD-3 : filtres sans accents', () => {
  it('filterProjects : « systeme » trouve « Système » ; « ECOLE » trouve « École » ; le code aussi', () => {
    const rows = [{ name: 'Système d’archivage', code: 'SYS' }, { name: 'École numérique', code: 'ÉCO' }, { name: 'Autre', code: null }] as unknown as PortfolioProjectRow[];
    expect(filterProjects(rows, 'systeme', new Set()).map((r) => r.name)).toEqual(['Système d’archivage']);
    expect(filterProjects(rows, 'ECOLE', new Set()).map((r) => r.name)).toEqual(['École numérique']);
    expect(filterProjects(rows, 'eco', new Set()).map((r) => r.name)).toEqual(['École numérique']);
    expect(filterProjects(rows, 'école', new Set()).map((r) => r.name)).toEqual(['École numérique']);
  });

  it('filterWorkRows : « echeance » trouve « Échéance » ; « Prevu » trouve « Prévu » ; le projet aussi', () => {
    const row = (id: string, title: string, project: string) => ({ p: { project: { id: 'p', name: project } }, e: { id, ref: id, title } }) as unknown as MyWorkRow;
    const rows = [row('a-1', 'Échéance du marché', 'Hôtel de ville'), row('a-2', 'Autre', 'Hotel du lac')];
    expect(filterWorkRows(rows, 'echeance', '').map((r) => r.e.id)).toEqual(['a-1']);
    expect(filterWorkRows(rows, 'ÉCHÉANCE', '').map((r) => r.e.id)).toEqual(['a-1']);
    expect(filterWorkRows(rows, 'hotel', '').map((r) => r.e.id)).toEqual(['a-1', 'a-2']);
  });
});
