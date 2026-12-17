/**
 * D-398 (audit du 16/12/2026, constats FUN-N23 et FUN-N20) — règles pures du noyau :
 * - l'avancement ne compte que les types de travail (actions, livrables, jalons, documents) quand la méthode en déclare ; sinon l'ancienne
 *   règle (méthode faite au Studio sans traits) ; un seul total ; phrase d'explication ;
 * - le brouillon du compte rendu reprend une décision « prise en séance » dans la section « validé ».
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit, countsInProgress, progressScopeText, progressTotal } from '../../src/core/domain/cockpit';
import { decidedHereLine } from '../../src/core/meetings/minutes';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown> = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
const counted = (def: MethodDefinition) => def.objectTypes.filter((t) => countsInProgress(def, t)).map((t) => t.key);

describe('FUN-N23 — avancement limité au travail', () => {
  it('méthode par phases : parties prenantes, marchés, pièces d’achat, cas de test, hypothèses… hors de l’avancement', () => {
    expect(counted(phasesMethod)).toEqual(['livrable', 'action', 'document', 'mise_en_production']);
  });

  it('méthode simple : actions, documents et mise en production', () => {
    expect(counted(simpleMethod)).toEqual(['action', 'document', 'mise_en_production']);
  });

  it('méthode sans type de travail (Studio, sans traits) : l’ancienne règle (types à statuts hors risque et coût)', () => {
    const studio = structuredClone(simpleMethod);
    studio.key = 'espace.sans_traits';
    studio.objectTypes = studio.objectTypes.map((t) => (t.traits.includes('risk') || t.traits.includes('cost') ? t : { ...t, traits: [] }));
    expect(counted(studio)).toEqual(studio.objectTypes.filter((t) => t.workflow && !t.traits.includes('risk') && !t.traits.includes('cost')).map((t) => t.key));
  });

  it('une partie prenante « Plus concernée » ne fait plus monter l’avancement ; un seul total', () => {
    const def = phasesMethod;
    const pp = def.objectTypes.find((t) => t.key === 'partie_prenante')!;
    const ppDone = def.workflows.find((w) => w.key === pp.workflow)!.states.find((s) => s.category === 'done')!.key;
    const items = [item('a1', 'action', 'terminee'), item('a2', 'action', 'a_faire'), item('pp', 'partie_prenante', ppDone), item('d', 'decision', 'a_instruire')];
    const cockpit = computeCockpit(def, items, '2026-12-17');
    expect(cockpit.progress.map((p) => p.typeKey)).toEqual(['action']);
    expect(progressTotal(cockpit.progress)).toEqual({ done: 1, counted: 2, ratio: 0.5 });
  });

  it('phrase au survol : ce qui compte et ce qui n’y entre pas', () => {
    const text = progressScopeText(simpleMethod);
    expect(text.startsWith('Avancement : éléments terminés (actions, documents et mises en production), parmi ceux qui ne sont pas annulés.')).toBe(true);
    expect(text).toContain('Les autres éléments (');
    expect(text).toContain('n’y entrent pas.');
  });
});

describe('FUN-N20 — ligne du compte rendu', () => {
  it('référence, type, titre et état ; mention « prise en séance »', () => {
    const d = item('d-1', 'decision', 'prise', { date_decision: '2027-01-14' });
    expect(decidedHereLine(simpleMethod, { ...d, ref: 'D-1', title: 'Choisir l’hébergeur' })).toMatch(/^- D-1 \[Décision\] Choisir l’hébergeur.* — prise en séance \(Prise\)$/);
  });
});
