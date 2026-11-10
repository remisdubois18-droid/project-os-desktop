/**
 * Revue adverse de g32 (D-194) : faux changements de « Ce qui change » (SM-16) et décideur non comparé.
 * Constats 1, 3 et 4 de la revue ; essais écrits rouges avant le correctif d'ORCH.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { atelier } from '../fixtures/studio-diff/atelier';

const clone = <T>(x: T): T => structuredClone(x);
type Mut = { -readonly [K in keyof MethodDefinition]: any };

function base(): Mut {
  const d = clone(atelier('1.0.0')) as Mut;
  // Sortie de la première étape sans libellé : le libellé affiché est celui de repli.
  if (d.phases[0].exit) delete d.phases[0].exit.label;
  else d.phases[0].exit = { checks: [] };
  return d;
}

describe('g32 — « Ce qui change » ne compte que ce que l’auteur a changé', () => {
  it('renommer une étape ne renomme pas sa sortie sans libellé', () => {
    const a = base();
    const b = clone(a);
    b.phases[0].label = `${a.phases[0].label} bis`;
    const c = diffMethods(a as MethodDefinition, b as MethodDefinition);
    expect(c.changes.filter((x) => x.kind === 'point')).toEqual([]);
    expect(c.changes.filter((x) => x.kind === 'step')).toHaveLength(1);
  });

  it('ajouter une étape avec sa sortie ne compte pas en plus un nouveau point de validation', () => {
    const a = base();
    const b = clone(a);
    b.phases.push({ ...clone(a.phases[0]), key: 'etape_neuve', label: 'Étape neuve', points: [] });
    const c = diffMethods(a as MethodDefinition, b as MethodDefinition);
    expect(c.changes.filter((x) => x.kind === 'point')).toEqual([]);
    expect(c.changes.filter((x) => x.kind === 'step' && x.change === 'added')).toHaveLength(1);
  });

  it('renommer un type d’élément ne modifie pas les documents attendus de ce type', () => {
    const a = base();
    const doc = (a.deliverables ?? []).find((d: { typeKey?: string }) => d.typeKey);
    expect(doc).toBeDefined();
    const b = clone(a);
    const t = b.objectTypes.find((x: { key: string }) => x.key === doc.typeKey);
    t.label = `${t.label} renommé`;
    const c = diffMethods(a as MethodDefinition, b as MethodDefinition);
    expect(c.changes.filter((x) => x.kind === 'document')).toEqual([]);
  });

  it('changer le décideur d’une sortie est dit', () => {
    const a = base();
    a.projectRoles = [
      { key: 'chef', label: 'Chef de projet' },
      { key: 'sponsor', label: 'Commanditaire' },
    ];
    const roles = a.projectRoles as { key: string }[];
    a.phases[0].exit.deciderRole = roles[0]!.key;
    const b = clone(a);
    b.phases[0].exit.deciderRole = roles[1]!.key;
    const c = diffMethods(a as MethodDefinition, b as MethodDefinition);
    const p = c.changes.filter((x) => x.kind === 'point');
    expect(p).toHaveLength(1);
    expect(p[0]!.details.join(' ')).toMatch(/décide/);
  });

  it('témoin : changer le libellé explicite d’une sortie reste un renommage', () => {
    const a = base();
    a.phases[0].exit.label = 'Go';
    const b = clone(a);
    b.phases[0].exit.label = 'Feu vert';
    const p = diffMethods(a as MethodDefinition, b as MethodDefinition).changes.filter((x) => x.kind === 'point');
    expect(p.map((x) => x.change)).toEqual(['renamed']);
  });
});
