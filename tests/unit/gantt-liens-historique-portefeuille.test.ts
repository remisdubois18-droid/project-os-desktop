/**
 * GANTT-LIENS (D-258, CH-128) — passages bornés hors du Gantt :
 * - historique : une phrase pour l'action `updated` d'un lien (« R-14 dépend de R-12 : début → début, + 2 jours (avant : fin → début, 0 jour) ») ; les
 *   phrases `created` et `deleted` ne changent pas ;
 * - portefeuille (question 2, proposition appliquée) : pour un lien autre que « fin → début, 0 jour », pas de conflit de dates (contrôlées dans le
 *   Gantt) ; « amont supprimé », « amont annulé » et « amont en retard » restent ; une phrase de règle ajoutée.
 */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, Item, Link, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { timingChangeText } from '../../src/core/domain/link-timing';
import { buildEdges, DEPENDENCY_RULES } from '../../src/core/portfolio/dependencies';
import { describeProjectEvent, linkEventDetail } from '../../src/renderer/features/projects/history-text';

const ev = (action: string, changes: HistoryEvent['changes'] = []): HistoryEvent => ({
  seq: 1,
  id: 'e',
  at: '2031-10-13T08:00:00Z',
  actorId: null,
  actorName: 'Camille',
  projectId: 'p',
  entityKind: 'link',
  entityId: 'l1',
  action,
  changes,
  data: { fromId: 'b', toId: 'a', kind: 'depends_on' },
  correlationId: null,
});
const items = new Map([
  ['a', { id: 'a', ref: 'R-12', title: 'Trier', typeKey: 'carte' }],
  ['b', { id: 'b', ref: 'R-14', title: 'Emballer', typeKey: 'carte' }],
]);
const method = { definition: { objectTypes: [], workflows: [], phases: [] } } as unknown as MethodVersionRecord;
const changed = [
  { field: 'dependencyType', before: 'fs', after: 'ss' },
  { field: 'lagDays', before: 0, after: 2 },
];

describe('historique : lien changé', () => {
  it('phrase de l’action updated, avant et après en toutes lettres', () => {
    expect(timingChangeText(changed)).toBe('début → début, + 2 jours (avant : fin → début, 0 jour)');
    expect(describeProjectEvent(ev('updated', changed), method, items)).toEqual({
      subject: 'Dépendance',
      detail: 'R-14 « Emballer » dépend de R-12 « Trier » : début → début, + 2 jours (avant : fin → début, 0 jour)',
    });
    expect(linkEventDetail(ev('updated', changed), items, new Map(), 'p').detail).toBe('R-14 « Emballer » dépend de R-12 « Trier » : début → début, + 2 jours (avant : fin → début, 0 jour)');
  });

  it('created et deleted inchangés', () => {
    expect(describeProjectEvent(ev('created'), method, items).detail).toBe('R-14 « Emballer » dépend de R-12 « Trier »');
    expect(describeProjectEvent(ev('deleted'), method, items).detail).toBe('R-14 « Emballer » ne dépend plus de R-12 « Trier »');
    expect(linkEventDetail(ev('created'), items, new Map(), 'p').detail).toBe('R-14 « Emballer » dépend de R-12 « Trier »');
  });
});

describe('portefeuille : lien typé, dates contrôlées dans le Gantt', () => {
  const def = {
    objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
    workflows: [{ key: 'wf', states: [{ key: 'afaire', label: 'À faire', category: 'todo' }] }],
    phases: [],
  } as unknown as MethodDefinition;
  const project = { id: 'p', name: 'Alpha', status: 'active' } as Project;
  const it2 = (id: string, debut: string, echeance: string): Item => ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: id, state: 'afaire', fields: { debut, echeance }, deletedAt: null }) as unknown as Item;
  // Amont A 13-24, aval B 20-22 : l'échéance de l'amont (24) dépasse le début de l'aval (20).
  const a = it2('a', '2031-10-13', '2031-10-24');
  const b = it2('b', '2031-10-20', '2031-10-22');
  const ctx = { item: (id: string) => ({ item: id === 'a' ? a : b, def, project }) };
  const link = (extra: Partial<Link>): Link => ({ id: 'l', projectId: 'p', fromId: 'b', toId: 'a', kind: 'depends_on', createdAt: '', createdBy: '', ...extra }) as Link;

  it('fin → début, 0 jour : conflit de dates comme avant', () => {
    expect(buildEdges([link({})], ctx, '2031-10-01')[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
  });

  it('début → début ou décalage : aucun conflit de dates ; amont en retard toujours signalé', () => {
    expect(buildEdges([link({ dependencyType: 'ss' })], ctx, '2031-10-01')[0]!.conflicts).toEqual([]);
    expect(buildEdges([link({ lagDays: -5 })], ctx, '2031-10-01')[0]!.conflicts).toEqual([]);
    expect(buildEdges([link({ dependencyType: 'ff', lagDays: 2 })], ctx, '2031-11-03')[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_overdue']);
    expect(DEPENDENCY_RULES).toContain('Lien début → début, fin → fin, début → fin ou avec décalage : dates contrôlées dans le Gantt du projet.');
  });
});
