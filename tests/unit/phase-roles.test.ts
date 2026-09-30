/** UC-09, ADR-R7 (lot R7 du chantier R) : rôles de projet d'une méthode — contrôles additifs et simulation. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';

const withRoles = (patch: (d: MethodDefinition) => MethodDefinition): MethodDefinition => patch(structuredClone(phasesMethod));

describe('rôles de projet (ADR-R7)', () => {
  it('méthodes sans rôle : validation et simulation inchangées (NOUVEAU-V7-12)', () => {
    for (const def of [phasesMethod, simpleMethod]) {
      expect(validateMethodDefinition(def).ok).toBe(true);
      expect(simulateMethod(def).findings.filter((f) => f.rule === 'project_role')).toEqual([]);
    }
  });

  it('rôles cités par une phase et un jalon : valide', () => {
    const def = withRoles((d) => ({
      ...d,
      projectRoles: [
        { key: 'chef', label: 'Chef de projet' },
        { key: 'sponsor', label: 'Sponsor' },
      ],
      phases: d.phases.map((p, i) => (i === 0 ? { ...p, ownerRole: 'chef', exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' } } : { ...p, ownerRole: 'chef' })),
    }));
    expect(validateMethodDefinition(def)).toMatchObject({ ok: true });
    expect(simulateMethod(def).findings.filter((f) => f.rule === 'project_role')).toEqual([]);
  });

  it('rôle en double, rôle inconnu d’une phase, d’un jalon ou de la clôture : erreurs', () => {
    const def = withRoles((d) => ({
      ...d,
      projectRoles: [
        { key: 'chef', label: 'Chef' },
        { key: 'chef', label: 'Chef bis' },
      ],
      phases: d.phases.map((p, i) => (i === 0 ? { ...p, ownerRole: 'inconnu', exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'absent' } } : p)),
      closure: { checks: [], deciderRole: 'personne' },
    }));
    const r = validateMethodDefinition(def);
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.path)).toEqual(
      expect.arrayContaining(['projectRoles', 'phases[0].ownerRole', 'phases[0].exit.deciderRole', 'closure.deciderRole']),
    );
  });

  it('simulation : rôle jamais cité (alerte), phase sans pilote (information)', () => {
    const def = withRoles((d) => ({ ...d, projectRoles: [{ key: 'qualite', label: 'Qualité' }] }));
    const findings = simulateMethod(def).findings.filter((f) => f.rule === 'project_role');
    expect(findings.find((f) => f.path === 'projectRoles[0]')).toMatchObject({ severity: 'warning' });
    expect(findings.filter((f) => f.severity === 'info')).toHaveLength(def.phases.length);
  });
});
