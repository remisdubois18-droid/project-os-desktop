/**
 * EQUIPE-DROITS, étape 1b (LST ; UC-08, UC-21 ; fiche UC08 § 3.5, R-48 Q-12 et Q-13) — vue des dépendances, logique pure :
 * une extrémité qui n'est pas en clair, d'un **autre projet** que l'extrémité en clair de la même arête, est **réduite** (sa
 * référence, son titre, son état, « supprimé » ; ni type, ni dates, ni nom ni statut de projet ; forme `replacement`, non
 * ouvrable) et non plus masquée ; les conflits sont recalculés sur l'extrémité réduite (amont supprimé ou annulé seulement),
 * les arêtes retriées et le nombre de conflits recompté. Reste masquée : une arête sans extrémité en clair, ou dont
 * l'extrémité non lue est du même projet que l'autre.
 */
import { describe, expect, it } from 'vitest';
import { isMaskedEnd, maskDependencyOverview } from '../../src/core/access';
import type { DependencyEdge, DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import { REPLACEMENT_END_LABEL } from '../../src/core/portfolio/dependencies';

const TODAY = '2026-12-01';
const end = (id: string, projectId: string, over: Partial<DependencyEnd> = {}): DependencyEnd => ({
  itemId: id,
  ref: `${projectId.toUpperCase()}-${id}`,
  title: `Objet ${id}`,
  deleted: false,
  typeLabel: 'Action',
  stateLabel: 'À faire',
  category: 'todo',
  start: '2026-11-01',
  due: '2026-11-10',
  projectId,
  projectName: `Projet ${projectId}`,
  projectStatus: 'closed',
  nature: 'real',
  ...over,
});
const edge = (linkId: string, downstream: DependencyEnd, upstream: DependencyEnd, conflicts: DependencyEdge['conflicts'] = []): DependencyEdge => ({
  linkId,
  linkProjectId: downstream.projectId,
  downstream,
  upstream,
  crossProject: downstream.projectId !== upstream.projectId,
  conflicts,
  createdAt: '2026-11-01T00:00:00Z',
  createdBy: 'Camille',
});
const view = (edges: DependencyEdge[]): DependencyOverview => ({ today: TODAY, projectId: null, edges, conflictCount: edges.filter((e) => e.conflicts.length > 0).length, rules: [] });
const readsAlpha = (e: DependencyEnd) => e.projectId === 'alpha';
const NEUTRAL = { typeLabel: '', start: null, due: null, projectName: 'projet non accessible', projectStatus: 'active', nature: 'replacement' };
const late = { kind: 'upstream_overdue' as const, message: 'L’élément amont BETA-2 « Objet 2 » (projet Projet beta) est en retard : échéance du 10/11/2026 dépassée.' };

describe('étape 1b : extrémité réduite d’une dépendance vers un autre projet', () => {
  it('amont d’un autre projet non lu : réduit à sa référence, son titre et son état ; ni type, ni dates, ni projet ; jamais le masque', () => {
    const out = maskDependencyOverview(view([edge('l1', end('1', 'alpha'), end('2', 'beta', { stateLabel: 'En cours', category: 'active', start: '2026-10-02', due: '2026-10-09' }), [late])]), readsAlpha);
    const e = out.edges[0]!;
    expect(e.upstream).toEqual({ itemId: '2', ref: 'BETA-2', title: 'Objet 2', deleted: false, stateLabel: 'En cours', category: 'active', projectId: 'beta', ...NEUTRAL });
    expect(isMaskedEnd(e.upstream)).toBe(false);
    expect(e.downstream).toEqual(end('1', 'alpha'));
    expect(e.createdBy).toBe('Camille');
    // Conflit recalculé sur l'extrémité réduite : le retard (une date) n'est plus dit, ni compté.
    expect(e.conflicts).toEqual([]);
    expect(out.conflictCount).toBe(0);
    expect(JSON.stringify(out)).not.toMatch(/Projet beta|2026-10-09|2026-10-02|en retard/);
  });

  it('amont réduit annulé ou supprimé : son conflit est dit, avec la mention « non consultable ici » ; arêtes retriées, conflits recomptés', () => {
    const edges = [
      edge('l-retard', end('1', 'alpha'), end('2', 'beta'), [late]),
      edge('l-annule', end('3', 'alpha'), end('4', 'beta', { stateLabel: 'Annulée', category: 'cancelled' })),
      edge('l-supprime', end('5', 'alpha'), end('6', 'beta', { deleted: true })),
    ];
    const out = maskDependencyOverview(view(edges), readsAlpha);
    const by = (id: string) => out.edges.find((e) => e.linkId === id)!;
    expect(by('l-annule').conflicts.map((c) => c.kind)).toEqual(['upstream_cancelled']);
    expect(by('l-annule').conflicts[0]!.message).toContain(`BETA-4 « Objet 4 » (${REPLACEMENT_END_LABEL})`);
    expect(by('l-supprime').conflicts.map((c) => c.kind)).toEqual(['upstream_deleted']);
    expect(by('l-supprime').upstream).toMatchObject({ deleted: true, ...NEUTRAL });
    expect(by('l-retard').conflicts).toEqual([]);
    // Même ordre que le module (conflits d'abord, puis référence de l'aval), sur les arêtes telles que rendues.
    expect(out.edges.map((e) => e.linkId)).toEqual(['l-annule', 'l-supprime', 'l-retard']);
    expect(out.conflictCount).toBe(2);
    expect(REPLACEMENT_END_LABEL).toBe('non consultable ici');
  });

  it('aval d’un autre projet non lu : réduit, auteur du lien « — » ; le retard de l’amont lu reste dit, aucune date de l’aval', () => {
    const out = maskDependencyOverview(view([edge('l1', end('7', 'beta', { start: '2026-11-05' }), end('8', 'alpha', { due: '2026-11-20' }))]), readsAlpha);
    const e = out.edges[0]!;
    expect(e.downstream).toMatchObject({ ref: 'BETA-7', title: 'Objet 7', stateLabel: 'À faire', ...NEUTRAL });
    expect(e.upstream).toEqual(end('8', 'alpha', { due: '2026-11-20' }));
    expect(e.createdBy).toBe('—');
    expect(e.conflicts.map((c) => c.kind)).toEqual(['upstream_overdue']);
    expect(JSON.stringify(e)).not.toMatch(/2026-11-05|Projet beta/);
  });

  it('reste masquée : arête sans extrémité en clair ; extrémité non lue du même projet que l’autre', () => {
    const edges = [
      edge('l-aucune', end('1', 'beta'), end('2', 'gamma'), [late]),
      edge('l-interne', end('3', 'alpha'), end('4', 'alpha', { title: 'Interne non lu' })),
    ];
    const out = maskDependencyOverview(view(edges), (e) => e.projectId === 'alpha' && e.itemId !== '4');
    const by = (id: string) => out.edges.find((e) => e.linkId === id)!;
    expect([isMaskedEnd(by('l-aucune').downstream), isMaskedEnd(by('l-aucune').upstream)]).toEqual([true, true]);
    expect(by('l-aucune').conflicts).toEqual([{ kind: 'upstream_overdue', message: 'Conflit de dépendance avec un élément d’un projet non accessible.' }]);
    expect(isMaskedEnd(by('l-interne').upstream)).toBe(true);
    expect(isMaskedEnd(by('l-interne').downstream)).toBe(false);
    expect(out.edges).toHaveLength(2);
    expect(JSON.stringify(out)).not.toMatch(/Interne non lu|Projet beta|Projet gamma|BETA-|GAMMA-/);
    expect(out.conflictCount).toBe(1);
  });

  it('tout en clair : la vue est rendue telle quelle (mêmes arêtes, même ordre, même nombre de conflits)', () => {
    const o = view([edge('l1', end('1', 'alpha'), end('2', 'beta'), [late]), edge('l2', end('3', 'alpha'), end('4', 'alpha'))]);
    expect(maskDependencyOverview(o, () => true)).toEqual(o);
  });
});
