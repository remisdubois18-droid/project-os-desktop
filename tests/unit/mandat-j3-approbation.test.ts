/**
 * Mandat D-288, tranche J3 (EXT-A-4, EXT-A-7) : approbation réservée au rôle décideur, choisie par jalon (sortie, point, clôture), et
 * délégataires prévus par la méthode. Contrat (ajout seul), lecteur, validation aux chemins du contrat, fonctions du Studio
 * (`milestone-editing.ts`), comparaison de versions (`method-diff.ts`), et bibliothèque inchangée (SM-02). La garde elle-même
 * (`phases.ts`) est éprouvée en intégration (`tests/integration/mandat-j3-approbation-reservee.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { MethodDefinitionV2Schema } from '../../src/core/contracts/method-v2';
import { MILESTONE_APPROVALS, MilestoneSchema, type MethodDefinition } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { interpretMethod, readDraft } from '../../src/core/domain/method-reader';
import { validateMethodDefinition, validateMethodDraft } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';
import {
  milestoneIsEmpty,
  projectRoleUsed,
  withClosureDeciderRole,
  withMilestoneApproval,
  withMilestoneDecider,
  withPointDeciderRole,
} from '../../src/core/studio/milestone-editing';
import { methodesFournies } from '../fixtures/studio-reference/calculer-reference';

/** v2 : Sponsor, Suppléant, Chef ; la première étape a un point « Go MEP » ; sortie de la première étape et clôture décidées par le Sponsor. */
function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.mandat_j3',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [
      { key: 'sponsor', label: 'Sponsor' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    closure: { checks: [], deciderRole: 'sponsor' },
    phases: d.phases.map((p, i) =>
      i === 0 ? { ...p, exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' }, points: [{ id: 'pt_go', label: 'Go MEP', level: 'required', deciderRole: 'sponsor', checks: [] }] } : p,
    ),
  } as MethodDefinition;
}
const ok = <T,>(r: { def: T } | { refused: string }): T => {
  if ('refused' in r) throw new Error(r.refused);
  return r.def;
};
const stepKey = phasesMethod.phases[0]!.key;
const exit = { kind: 'exit' as const, phaseKey: stepKey };
const point = { kind: 'point' as const, phaseKey: stepKey, pointId: 'pt_go' };
const closure = { kind: 'closure' as const };
const issues = (def: unknown) => validateMethodDraft(def).issues;
const paths = (def: unknown) => issues(def).map((i) => i.path);

describe('contrat : approbation et délégataires, en ajout seul', () => {
  it('schéma : `approval` facultatif (indicatif ou réservé), `delegateRoles` facultatif ; hérité par la sortie, le point et la clôture v2', () => {
    expect(MILESTONE_APPROVALS).toEqual(['indicative', 'reserved']);
    expect(MilestoneSchema.safeParse({ checks: [] }).success).toBe(true);
    expect(MilestoneSchema.safeParse({ checks: [], deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['suppleant'] }).success).toBe(true);
    expect(MilestoneSchema.safeParse({ checks: [], approval: 'obligatoire' }).success).toBe(false);
    expect(MilestoneSchema.safeParse({ checks: [], delegateRoles: ['Pas Une Clé'] }).success).toBe(false);
    const d = methode() as MethodDefinition & { phases: { points?: unknown[] }[] };
    const v2 = {
      ...d,
      closure: { ...d.closure!, approval: 'reserved' },
      phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...p.exit!, approval: 'reserved', delegateRoles: ['suppleant'] }, points: [{ id: 'pt_go', label: 'Go MEP', level: 'required', deciderRole: 'sponsor', approval: 'reserved', checks: [] }] } : p)),
    };
    expect(MethodDefinitionV2Schema.safeParse(v2).success).toBe(true);
  });

  it('méthode sans `approval` : lue, interprétée et validée à l’identique (aucun membre ajouté au modèle)', () => {
    const def = methode();
    const read = readDraft(def);
    expect(read.ok).toBe(true);
    const model = interpretMethod(def);
    for (const pt of [model.phases[0]!.exit!, model.phases[0]!.points[0]!, model.closure!]) {
      expect(pt).not.toHaveProperty('approval');
      expect(pt).not.toHaveProperty('delegateRoles');
      expect(pt.deciderRole).toBe('sponsor');
    }
    expect(issues(def)).toEqual([]);
  });

  it('lecteur : l’approbation et les délégataires de la définition passent au modèle, pour les trois jalons', () => {
    const def = ok(withMilestoneApproval(ok(withMilestoneApproval(ok(withMilestoneApproval(methode(), exit, 'reserved', ['suppleant'])), point, 'reserved')), closure, 'reserved', ['chef']));
    const model = interpretMethod(def);
    expect(model.phases[0]!.exit).toMatchObject({ approval: 'reserved', delegateRoles: ['suppleant'] });
    expect(model.phases[0]!.points[0]).toMatchObject({ approval: 'reserved' });
    expect(model.phases[0]!.points[0]).not.toHaveProperty('delegateRoles');
    expect(model.closure).toMatchObject({ approval: 'reserved', delegateRoles: ['chef'] });
    expect(issues(def)).toEqual([]);
  });
});

describe('validation aux chemins du contrat', () => {
  /** Définition modifiée librement (forme non typée : on écrit ce que le Studio n'écrirait jamais). */
  type Loose = { phases: Record<string, any>[]; closure?: Record<string, any> };
  const avec = (patch: (d: Loose) => void): unknown => {
    const d = methode() as unknown as Loose;
    patch(d);
    return d;
  };

  it('réservé sans décideur : bloquant, sur la sortie, le point et la clôture', () => {
    const d = avec((x) => {
      delete x.phases[0]!.exit.deciderRole;
      x.phases[0]!.exit.approval = 'reserved';
      delete x.phases[0]!.points[0].deciderRole;
      x.phases[0]!.points[0].approval = 'reserved';
      x.closure = { checks: [], approval: 'reserved' };
    });
    expect(paths(d)).toEqual(expect.arrayContaining(['phases[0].exit.approval', 'phases[0].points[0].approval', 'closure.approval']));
    expect(issues(d).find((i) => i.path === 'phases[0].exit.approval')!.message).toContain('sans en désigner');
  });

  it('délégataire inconnu, en double ou égal au décideur : bloquant, à l’indice du délégataire', () => {
    const d = avec((x) => {
      Object.assign(x.phases[0]!.exit as object, { approval: 'reserved', delegateRoles: ['suppleant', 'comite', 'suppleant', 'sponsor'] });
    });
    const found = issues(d).filter((i) => i.path?.startsWith('phases[0].exit.delegateRoles'));
    expect(found.map((i) => i.path)).toEqual(['phases[0].exit.delegateRoles[1]', 'phases[0].exit.delegateRoles[2]', 'phases[0].exit.delegateRoles[3]']);
    expect(found[0]!.message).toContain('n’est pas un rôle de projet');
    expect(found[1]!.message).toContain('deux fois');
    expect(found[2]!.message).toContain('son rôle décideur');
  });

  it('délégataires sans approbation réservée : bloquant (indicatif ou absent) ; liste vide et `indicative` explicite : acceptés', () => {
    const d = avec((x) => {
      x.phases[0]!.points[0].delegateRoles = ['suppleant'];
      x.closure = { checks: [], deciderRole: 'sponsor', approval: 'indicative', delegateRoles: ['chef'] };
    });
    expect(paths(d)).toEqual(expect.arrayContaining(['phases[0].points[0].delegateRoles', 'closure.delegateRoles']));
    const accepte = avec((x) => {
      x.phases[0]!.exit.approval = 'indicative';
      x.closure = { checks: [], deciderRole: 'sponsor', approval: 'reserved', delegateRoles: [] };
    });
    expect(issues(accepte)).toEqual([]);
    // Validation d'une version publiée (même contrôle croisé).
    expect(validateMethodDefinition(d).issues.map((i) => i.path)).toEqual(expect.arrayContaining(['closure.delegateRoles']));
  });
});

describe('Studio : fonctions pures de milestone-editing', () => {
  it('réserver puis revenir au rôle indicatif : le membre disparaît (jamais `indicative` écrit), le reste du jalon est inchangé', () => {
    const base = methode();
    const reserve = ok(withMilestoneApproval(base, exit, 'reserved'));
    expect(reserve.phases[0]!.exit).toEqual({ ...base.phases[0]!.exit, approval: 'reserved' });
    expect(reserve.phases.slice(1)).toEqual(base.phases.slice(1));
    expect(ok(withMilestoneApproval(reserve, exit, 'indicative'))).toEqual(base);
    const pt = ok(withMilestoneApproval(base, point, 'reserved', ['suppleant']));
    expect(pt.phases[0]!.points![0]).toEqual({ id: 'pt_go', label: 'Go MEP', level: 'required', deciderRole: 'sponsor', checks: [], approval: 'reserved', delegateRoles: ['suppleant'] });
    // Liste vide : le membre disparaît.
    expect(ok(withMilestoneApproval(pt, point, 'reserved', [])).phases[0]!.points![0]).not.toHaveProperty('delegateRoles');
    expect(ok(withMilestoneApproval(pt, point, 'indicative'))).toEqual(base);
    const cl = ok(withMilestoneApproval(base, closure, 'reserved', ['chef', 'suppleant']));
    expect(cl.closure).toEqual({ checks: [], deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['chef', 'suppleant'] });
    expect(issues(cl)).toEqual([]);
  });

  it('refus : sans décideur, délégataire inconnu, en double, égal au décideur, délégataires sans réservé, jalon absent', () => {
    const base = methode();
    const sansDecideur = ok(withPointDeciderRole(base, stepKey, 'pt_go', null));
    expect(withMilestoneApproval(sansDecideur, point, 'reserved')).toEqual({ refused: expect.stringContaining('Choisissez d’abord le rôle décideur') });
    expect(withMilestoneApproval(base, exit, 'reserved', ['comite'])).toEqual({ refused: expect.stringContaining('n’existe pas') });
    expect(withMilestoneApproval(base, exit, 'reserved', ['suppleant', 'suppleant'])).toEqual({ refused: 'Ce délégataire est déjà prévu.' });
    expect(withMilestoneApproval(base, exit, 'reserved', ['sponsor'])).toEqual({ refused: expect.stringContaining('son propre délégataire') });
    expect(withMilestoneApproval(base, exit, 'indicative', ['suppleant'])).toEqual({ refused: expect.stringContaining('approbation réservée') });
    expect(withMilestoneApproval(base, { kind: 'point', phaseKey: stepKey, pointId: 'pt_absent' }, 'reserved')).toEqual({ refused: 'Ce jalon n’existe plus.' });
  });

  it('retirer le décideur retire l’approbation et les délégataires ; en changer retire ce rôle des délégataires', () => {
    const base = methode();
    const reserve = ok(withMilestoneApproval(ok(withMilestoneApproval(base, point, 'reserved', ['suppleant', 'chef'])), closure, 'reserved', ['suppleant']));
    // Point : retiré par la commande du Studio.
    const sansPoint = ok(withPointDeciderRole(reserve, stepKey, 'pt_go', null));
    expect(sansPoint.phases[0]!.points![0]).toEqual({ id: 'pt_go', label: 'Go MEP', level: 'required', checks: [] });
    // Changé pour le Suppléant : il quitte la liste des délégataires, l'approbation reste réservée.
    const change = ok(withPointDeciderRole(reserve, stepKey, 'pt_go', 'suppleant'));
    expect(change.phases[0]!.points![0]).toMatchObject({ deciderRole: 'suppleant', approval: 'reserved', delegateRoles: ['chef'] });
    expect(issues(change)).toEqual([]);
    // Clôture : jalon vide après retrait du décideur, donc retiré (approbation et délégataires compris).
    expect(ok(withClosureDeciderRole(reserve, null)).closure).toBeUndefined();
    const seul = ok(withClosureDeciderRole(reserve, 'suppleant'));
    expect(seul.closure).toEqual({ checks: [], deciderRole: 'suppleant', approval: 'reserved' });
    // Règle unique, aussi pour la sortie (éditeur de l'onglet Étapes) ; un jalon indicatif ne reçoit jamais `approval`.
    expect(withMilestoneDecider({ checks: [], deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['chef'] }, null)).toEqual({ checks: [] });
    expect(withMilestoneDecider({ checks: [], deciderRole: 'sponsor' }, 'chef')).toEqual({ checks: [], deciderRole: 'chef' });
    expect(milestoneIsEmpty(withMilestoneDecider({ checks: [], deciderRole: 'sponsor', approval: 'reserved' }, null))).toBe(true);
  });

  it('un rôle cité seulement comme délégataire est « utilisé » (ne se retire pas)', () => {
    const base = methode();
    expect(projectRoleUsed(base, 'chef')).toBe(false);
    expect(projectRoleUsed(ok(withMilestoneApproval(base, exit, 'reserved', ['chef'])), 'chef')).toBe(true);
    expect(projectRoleUsed(ok(withMilestoneApproval(base, point, 'reserved', ['chef'])), 'chef')).toBe(true);
    expect(projectRoleUsed(ok(withMilestoneApproval(base, closure, 'reserved', ['chef'])), 'chef')).toBe(true);
  });
});

describe('comparaison de versions (method-diff)', () => {
  it('dit le passage à l’approbation réservée et les délégataires prévus, pour la sortie, le point et la clôture', () => {
    const before = methode();
    const after = ok(withMilestoneApproval(ok(withMilestoneApproval(ok(withMilestoneApproval(before, exit, 'reserved', ['suppleant'])), point, 'reserved')), closure, 'reserved', ['chef']));
    const details = diffMethods(before, after).changes.filter((c) => c.kind === 'point').flatMap((c) => c.details);
    expect(details).toEqual(
      expect.arrayContaining([
        'approbation : rôle indicatif → réservée au rôle décideur',
        'délégataires prévus : aucun → Suppléant',
        'délégataires prévus : aucun → Chef de projet',
      ]),
    );
    expect(details.filter((d) => d.startsWith('approbation'))).toHaveLength(3);
    expect(diffMethods(after, before).changes.flatMap((c) => c.details)).toEqual(expect.arrayContaining(['approbation : réservée au rôle décideur → rôle indicatif', 'délégataires prévus : Suppléant → aucun']));
    // Aucune différence sans changement ; `indicative` explicite = absent.
    expect(diffMethods(before, before).changes).toEqual([]);
    const explicite = structuredClone(before) as MethodDefinition;
    explicite.closure = { ...explicite.closure!, approval: 'indicative' };
    expect(diffMethods(before, explicite).changes).toEqual([]);
  });
});

describe('bibliothèque inchangée (SM-02)', () => {
  it('aucune méthode fournie ne porte `approval` ni `delegateRoles` ; modèles sans ces membres ; validation sans nouveau problème', () => {
    const fournies = methodesFournies();
    expect(fournies.length).toBeGreaterThan(40);
    for (const { definition } of fournies) {
      const text = JSON.stringify(definition);
      expect(text).not.toContain('"approval"');
      expect(text).not.toContain('"delegateRoles"');
      const model = interpretMethod(definition);
      const all = [...model.phases.flatMap((p) => [p.exit, ...p.points]), model.closure].filter((p) => p !== null);
      for (const p of all) expect(Object.keys(p!)).not.toEqual(expect.arrayContaining(['approval']));
      expect(validateMethodDefinition(definition).issues.filter((i) => /approval|delegateRoles/.test(i.path ?? ''))).toEqual([]);
    }
  });
});

describe('blocage strict du décideur (D-770)', () => {
  const at = (d: MethodDefinition) => d.phases[0]!.points![0]!;
  it('Studio : posé avec l’approbation réservée, gardé par un autre réglage, retiré avec elle', () => {
    const strict = ok(withMilestoneApproval(methode(), point, 'reserved', ['suppleant'], true));
    expect(at(strict)).toMatchObject({ approval: 'reserved', strict: true, delegateRoles: ['suppleant'] });
    expect(issues(strict)).toEqual(issues(methode()));
    // Cocher un délégataire ou changer de décideur ne lève pas le blocage.
    expect(at(ok(withMilestoneApproval(strict, point, 'reserved', [])))).toHaveProperty('strict', true);
    expect(withMilestoneDecider(at(strict), 'chef')).toMatchObject({ deciderRole: 'chef', strict: true });
    // Retiré : le membre disparaît, il n'est jamais écrit à « faux ».
    expect(at(ok(withMilestoneApproval(strict, point, 'reserved', ['suppleant'], false)))).not.toHaveProperty('strict');
    expect(at(ok(withMilestoneApproval(strict, point, 'indicative')))).not.toHaveProperty('strict');
    expect(withMilestoneDecider(at(strict), null)).not.toHaveProperty('strict');
    for (const target of [exit, closure]) expect(issues(ok(withMilestoneApproval(methode(), target, 'reserved', [], true)))).toEqual(issues(methode()));
  });
  it('contrat et validation : seulement avec une approbation réservée ; lu par le modèle ; dit par la comparaison', () => {
    expect(MilestoneSchema.safeParse({ checks: [], deciderRole: 'sponsor', approval: 'reserved', strict: false }).success).toBe(false);
    const seul = { ...methode(), closure: { checks: [], deciderRole: 'sponsor', strict: true as const } };
    expect(paths(seul)).toContain('closure.strict');
    const reserved = ok(withMilestoneApproval(methode(), closure, 'reserved'));
    const strict = ok(withMilestoneApproval(reserved, closure, 'reserved', [], true));
    expect(interpretMethod(strict).closure).toHaveProperty('strict', true);
    expect(interpretMethod(reserved).closure).not.toHaveProperty('strict');
    const said = (a: MethodDefinition, b: MethodDefinition) => JSON.stringify(diffMethods(a, b));
    expect(said(reserved, strict)).toContain('décision refusée aux autres personnes');
    expect(said(strict, reserved)).toContain('de nouveau permise, et notée');
  });
});
