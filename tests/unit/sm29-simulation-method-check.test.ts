/**
 * SM-29 (Demande DA de SM-24, point 1) — les « à vérifier » de la méthode (étape sans point, document jamais demandé, règle sans effet…)
 * ont leur propre règle de simulation `method_check` ; les prérequis de jalon jamais remplissables restent `impossible_condition`.
 */
import { describe, expect, it } from 'vitest';
import { simulateMethod, SIMULATION_RULES } from '../../src/core/studio/simulation';
import { asMethod, base } from '../helpers/sm24-methodes';

describe('SM-29 / SM-24 DA (1) — règle « method_check »', () => {
  it('la règle existe dans la liste des règles', () => {
    expect(SIMULATION_RULES).toContain('method_check');
  });
  it('une étape sans point de validation est rangée sous method_check, plus sous « condition impossible »', () => {
    const d = base();
    d.expectedMeetings.push({ id: 'reu_a', label: 'Réunion A', phase: 'sans_point', obligation: 'optional' });
    d.phases.push({ key: 'sans_point', label: 'Sans point' });
    const f = simulateMethod(asMethod(d)).findings.filter((x) => x.path === 'phases[2]');
    expect(f.map((x) => x.rule)).toEqual(['method_check']);
    expect(f[0]!.severity).toBe('warning');
  });
  it('un prérequis de jalon jamais remplissable reste « impossible_condition »', () => {
    const d = base();
    d.phases[0].exit = { checks: [{ kind: 'project', message: 'Budget connu', condition: { field: 'inconnu', op: 'eq', value: 'x' } }] };
    const rules = simulateMethod(asMethod(d)).findings.filter((x) => /\.checks\[/.test(x.path ?? '')).map((x) => x.rule);
    for (const r of rules) expect(r).toBe('impossible_condition');
  });
});
