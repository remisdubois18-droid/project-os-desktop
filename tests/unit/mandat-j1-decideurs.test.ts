/**
 * Mandat D-288, tranche J1 (EXT-A-10) : au Studio, rôle décideur d'un point de validation et du jalon de clôture. Fonctions pures de
 * `milestone-editing.ts` : le membre `deciderRole` existant est posé ou retiré (jamais une chaîne vide), un rôle inconnu est refusé,
 * rien d'autre ne change ; la méthode reste valide. Information seulement : aucune règle de droit ici.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';
import { projectRoleUsed, withClosureDeciderRole, withPointDeciderRole } from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';

function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  const { closure: _c, ...rest } = d;
  return {
    ...rest,
    key: 'user.mandat_j1',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [{ key: 'chef', label: 'Chef de projet' }, { key: 'sponsor', label: 'Sponsor' }],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, points: [{ id: 'pt_revue', label: 'Revue', level: 'info', checks: [] }, { id: 'pt_autre', label: 'Autre revue', level: 'info', checks: [] }] } : p)),
  } as MethodDefinition;
}
const ok = <T,>(r: { def: T } | { refused: string }): T => {
  if ('refused' in r) throw new Error(r.refused);
  return r.def;
};
const stepKey = phasesMethod.phases[0]!.key;

describe('EXT-A-10 : décideur d’un point et de la clôture', () => {
  it('point : posé, changé, retiré (le membre disparaît) ; le reste du point et de la méthode est inchangé', () => {
    const base = methode();
    const pose = ok(withPointDeciderRole(base, stepKey, 'pt_revue', 'sponsor'));
    expect(pose.phases[0]!.points![0]).toEqual({ id: 'pt_revue', label: 'Revue', level: 'info', checks: [], deciderRole: 'sponsor' });
    // Seul le point visé change : le second point de la même étape reste tel quel.
    expect(pose.phases[0]!.points![1]).toEqual(base.phases[0]!.points![1]);
    expect('deciderRole' in pose.phases[0]!.points![1]!).toBe(false);
    expect(pose.phases.slice(1)).toEqual(base.phases.slice(1));
    expect(validateMethodDraft(pose).issues).toEqual([]);
    const retire = ok(withPointDeciderRole(pose, stepKey, 'pt_revue', null));
    expect(retire).toEqual(base);
    expect('deciderRole' in retire.phases[0]!.points![0]!).toBe(false);
  });

  it('point : rôle inconnu ou point disparu, refusés sans rien changer', () => {
    const base = methode();
    expect(withPointDeciderRole(base, stepKey, 'pt_revue', 'comite')).toEqual({ refused: expect.stringContaining('n’existe pas dans la méthode') });
    expect(withPointDeciderRole(base, stepKey, 'pt_absent', 'sponsor')).toEqual({ refused: 'Ce point de validation n’existe plus.' });
  });

  it('clôture : sans jalon, le choix en crée un sans prérequis ; retiré, le jalon vide disparaît ; un jalon qui porte autre chose reste', () => {
    const base = methode();
    expect(base.closure).toBeUndefined();
    const pose = ok(withClosureDeciderRole(base, 'sponsor'));
    expect(pose.closure).toEqual({ checks: [], deciderRole: 'sponsor' });
    expect(ok(withClosureDeciderRole(pose, null))).toEqual(base);
    const avecPrerequis = { ...base, closure: { label: 'Bilan', derogable: true, checks: [] } } as MethodDefinition;
    const garde = ok(withClosureDeciderRole(ok(withClosureDeciderRole(avecPrerequis, 'chef')), null));
    expect(garde.closure).toEqual({ label: 'Bilan', derogable: true, checks: [] });
    expect(withClosureDeciderRole(base, 'comite')).toEqual({ refused: expect.stringContaining('n’existe pas dans la méthode') });
  });
});

describe('Rôle cité seulement par un point ou par la clôture (retouche de la coordination)', () => {
  const jamaisCite = (def: MethodDefinition) =>
    simulateMethod(def).findings.filter((f) => f.rule === 'project_role' && f.path.startsWith('projectRoles[')).map((f) => f.message);
  it('le rôle n’est plus « jamais cité » et reste compté comme utilisé (bouton « Retirer » désactivé)', () => {
    const base = methode();
    expect(projectRoleUsed(base, 'sponsor')).toBe(false);
    expect(jamaisCite(base)).toContain('Le rôle de projet « Sponsor » n’est cité par aucune étape, aucun jalon ni aucun passage.');
    const parPoint = ok(withPointDeciderRole(base, stepKey, 'pt_revue', 'sponsor'));
    expect(projectRoleUsed(parPoint, 'sponsor')).toBe(true);
    expect(jamaisCite(parPoint).some((m) => m.includes('« Sponsor »'))).toBe(false);
    const parCloture = ok(withClosureDeciderRole(base, 'sponsor'));
    expect(projectRoleUsed(parCloture, 'sponsor')).toBe(true);
    expect(jamaisCite(parCloture).some((m) => m.includes('« Sponsor »'))).toBe(false);
  });
});
