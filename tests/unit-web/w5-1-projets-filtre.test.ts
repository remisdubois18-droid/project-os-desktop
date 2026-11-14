/**
 * W5-1 (Demande W4-6-D2) — « Projets » s'ouvre sur un filtre demandé (paramètre de navigation), « Actifs » par défaut ;
 * toute autre entrée du cadre reste sur « Actifs ». Même écran : le menu « Projets » ne change pas la route d'une autre entrée.
 */
import { describe, expect, it } from 'vitest';
import { routeOf, sameScreen } from '../../src/renderer/shell/menu/model';
import { projectsFilterOf } from '../../src/renderer/shell/navigation';

describe('W5-1 — filtre demandé à l’ouverture de « Projets »', () => {
  it('sans paramètre : « Actifs » (l’entrée du menu ne change pas)', () => {
    expect(projectsFilterOf(routeOf('projects'))).toBe('active');
    expect(projectsFilterOf({ kind: 'projects' })).toBe('active');
    expect(projectsFilterOf({ kind: 'my-work' })).toBe('active');
  });

  it('avec paramètre : le filtre demandé', () => {
    for (const f of ['all', 'closed', 'archived', 'active'] as const) expect(projectsFilterOf({ kind: 'projects', filter: f })).toBe(f);
  });

  it('« Projets » avec un filtre reste le même écran (la garde de sortie n’est pas consultée)', () => {
    expect(sameScreen({ kind: 'projects' }, { kind: 'projects', filter: 'all' })).toBe(true);
  });
});
