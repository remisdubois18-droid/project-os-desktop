/**
 * Mandat D-288, tranche jalons-suites (EXT-A-4, suite ; D-297) : l'essai d'une méthode au Studio avertit qu'un jalon à approbation
 * réservée n'a **aucun délégataire prévu** — « si le titulaire est absent, personne ne pourra décider ». Avertissement « à vérifier »,
 * jamais bloquant : la publication ne s'y heurte pas (barre unique `isPublicationBar` / `barIssues`).
 * Règle des délégataires prévus : `milestoneDelegateRoles` (`role-absence.ts`), lue seulement.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { isPublicationBar, problemsFromReports } from '../../src/core/studio/issue-text';
import { reservedWithoutDelegateFindings, simulateMethod } from '../../src/core/studio/simulation';

type Milestone = { deciderRole?: string; approval?: 'reserved' | 'indicative'; delegateRoles?: string[] };

/** Méthode à étapes : sortie de la 1re étape, un point de la 1re étape, clôture ; chacun réglé à part. */
function methode(o: { exit?: Milestone; point?: Milestone; closure?: Milestone } = {}): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.jalons_suites',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [
      { key: 'resp_budget', label: 'Responsable du budget' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    phases: d.phases.map((p, i) =>
      i === 0
        ? {
            ...p,
            ownerRole: 'chef',
            exit: { ...(p.exit ?? { checks: [] }), ...(o.exit ?? {}) },
            points: [{ id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'required', checks: [], ...(o.point ?? {}) }],
          }
        : { ...p, ownerRole: 'chef' },
    ),
    ...(o.closure ? { closure: { checks: [], ...o.closure } } : {}),
  } as MethodDefinition;
}

const reservedSans = { deciderRole: 'resp_budget', approval: 'reserved' as const };
const reservedAvec = { deciderRole: 'resp_budget', approval: 'reserved' as const, delegateRoles: ['suppleant'] };

describe('jalons-suites — avertissement de l’essai : jalon réservé sans délégataire prévu', () => {
  it('point réservé sans délégataire : un avertissement « à vérifier », chemin du point, phrase dite', () => {
    const def = methode({ point: reservedSans });
    const found = reservedWithoutDelegateFindings(def);
    expect(found).toEqual([
      {
        rule: 'project_role',
        severity: 'warning',
        path: 'phases[0].points[0]',
        message:
          'Le point « Arbitrage budgétaire » est réservé au rôle « Responsable du budget » sans aucun délégataire prévu : si le titulaire est absent, personne ne pourra décider. Prévoyez un délégataire si besoin.',
      },
    ]);
    // Repris par la simulation de l'essai (même objet).
    expect(simulateMethod(def).findings).toContainEqual(found[0]);
  });

  it('sortie d’étape et clôture réservées sans délégataire : un avertissement chacune, dans l’ordre de la méthode', () => {
    const def = methode({ exit: reservedSans, closure: { ...reservedSans } });
    const found = reservedWithoutDelegateFindings(def);
    expect(found.map((f) => f.path)).toEqual(['phases[0].exit', 'closure']);
    expect(found[0]!.message).toContain(`Le jalon de sortie de l’étape « ${def.phases[0]!.label} » est réservé au rôle « Responsable du budget » sans aucun délégataire prévu`);
    expect(found[1]!.message).toContain('Le jalon de clôture est réservé au rôle « Responsable du budget » sans aucun délégataire prévu');
  });

  it('délégataire prévu, approbation indicative ou sans décideur : aucun avertissement', () => {
    expect(reservedWithoutDelegateFindings(methode({ point: reservedAvec, exit: reservedAvec, closure: { ...reservedAvec } }))).toEqual([]);
    expect(reservedWithoutDelegateFindings(methode({ point: { deciderRole: 'resp_budget' }, exit: { deciderRole: 'resp_budget', approval: 'indicative' } }))).toEqual([]);
    expect(reservedWithoutDelegateFindings(methode())).toEqual([]);
    // Méthode sans jalon réservé : la simulation d'avant, au caractère près.
    const before = simulateMethod(methode({ point: { deciderRole: 'resp_budget' } }));
    expect(before.findings.some((f) => f.message.includes('délégataire'))).toBe(false);
  });

  it('délégataire égal au décideur seulement : compté comme aucun (règle unique `milestoneDelegateRoles`)', () => {
    expect(reservedWithoutDelegateFindings(methode({ point: { ...reservedSans, delegateRoles: ['resp_budget'] } })).map((f) => f.path)).toEqual(['phases[0].points[0]']);
  });

  it('jamais bloquant : ni barre de publication, ni problème bloquant ; compté comme « à vérifier »', () => {
    const def = methode({ point: reservedSans, exit: reservedSans });
    const report = simulateMethod(def);
    const found = report.findings.filter((f) => f.message.includes('aucun délégataire prévu'));
    expect(found).toHaveLength(2);
    for (const f of found) expect(isPublicationBar(f, def)).toBe(false);
    const problems = problemsFromReports([], report.findings, def).filter((p) => p.message.includes('aucun délégataire prévu'));
    expect(problems.map((p) => p.severity)).toEqual(['check', 'check']);
    expect(report.warnings).toBe(report.findings.filter((f) => f.severity === 'warning').length);
  });
});
