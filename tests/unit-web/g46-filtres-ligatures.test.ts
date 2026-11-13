/**
 * g46 (revue d'AUD-3) — les filtres de texte du Portefeuille et de « Mon travail » replient « œ » et « æ » comme la
 * recherche globale (`searchFold`) : « oeuvre » trouve « Œuvre sociale », « coeur » trouve « Cœur de ville ».
 */
import { describe, expect, it } from 'vitest';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { filterProjects } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { filterWorkRows, type MyWorkRow } from '../../src/renderer/features/my-work/data';

describe('g46 : filtres et ligatures', () => {
  it('filterProjects : « oeuvre » trouve « Œuvre sociale », « Cœur » trouve « Cœur de ville » et « coeur »', () => {
    const rows = [{ name: 'Œuvre sociale', code: null }, { name: 'Cœur de ville', code: 'CŒUR' }, { name: 'Autre', code: null }] as unknown as PortfolioProjectRow[];
    expect(filterProjects(rows, 'oeuvre', new Set()).map((r) => r.name)).toEqual(['Œuvre sociale']);
    expect(filterProjects(rows, 'coeur', new Set()).map((r) => r.name)).toEqual(['Cœur de ville']);
    expect(filterProjects(rows, 'Cœur', new Set()).map((r) => r.name)).toEqual(['Cœur de ville']);
  });

  it('filterWorkRows : « ex aequo » et « oeuvre » trouvent leurs ligatures ; le projet aussi', () => {
    const row = (id: string, title: string, project: string) => ({ p: { project: { id: 'p', name: project } }, e: { id, ref: id, title } }) as unknown as MyWorkRow;
    const rows = [row('a-1', 'Classement ex æquo', 'Main-d’œuvre'), row('a-2', 'Autre', 'Ville')];
    expect(filterWorkRows(rows, 'ex aequo', '').map((r) => r.e.id)).toEqual(['a-1']);
    expect(filterWorkRows(rows, 'oeuvre', '').map((r) => r.e.id)).toEqual(['a-1']);
  });
});
