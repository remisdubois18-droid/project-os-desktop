/**
 * BAO-11, étape 1 — exemple « Problème » ajouté au brouillon sur demande : type, workflow et bloc ; rien n'est remplacé
 * si une clé existe déjà (refus écrit) ; les autres réglages du bloc sont gardés ; la définition d'origine est intacte.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { checkedDraft, RECOMMENDED_PROBLEM_TYPE, setProblemType, validateRaidConfig, withProblemExample } from '../../src/core/raid';
import { validateMethodDraft } from '../../src/core/domain/method-validation';

const base = (): MethodDefinition => structuredClone(simpleMethod_1_3_0);

describe('exemple « Problème »', () => {
  it('ajoute le type, son workflow et le bloc ; brouillon valide ; origine intacte', () => {
    const def = base();
    const before = JSON.stringify(def);
    const r = withProblemExample(def);
    expect(r.refusal).toBeNull();
    const next = r.definition!;
    expect(JSON.stringify(def)).toBe(before);
    expect(next.objectTypes.map((t) => t.key)).toEqual(['action', 'decision', 'reunion', 'probleme']);
    expect(next.objectTypes.at(-1)).toMatchObject({ key: 'probleme', refPrefix: 'PB', traits: [], workflow: 'probleme', roles: { assignee: 'responsable', due: 'echeance' } });
    expect(next.workflows.at(-1)!.states.map((s) => [s.key, s.category])).toEqual([
      ['ouvert', 'todo'],
      ['en_cours', 'active'],
      ['resolu', 'done'],
      ['annule', 'cancelled'],
    ]);
    expect(next.modules).toEqual({ raid: { problems: [{ typeKey: 'probleme' }] } });
    expect(validateMethodDraft(next).ok).toBe(true);
    expect(validateRaidConfig(next.modules!.raid, next).issues).toEqual([]);
    expect(r.additions).toEqual(['type d’élément « Problème » (références PB-…)', 'statuts « Suivi des problèmes »', 'registre des problèmes (bloc « modules.raid »)']);
  });

  it('clé existante : refus écrit, rien n’est remplacé', () => {
    const once = withProblemExample(base()).definition!;
    expect(withProblemExample(once)).toEqual({
      definition: null,
      additions: [],
      refusal: 'Un type d’élément de clé « probleme » existe déjà : rien n’est remplacé. Réglez-le comme problème ci-dessous, ou renommez-le d’abord.',
    });
    const wf = base();
    wf.workflows.push({ ...structuredClone(wf.workflows[0]!), key: 'probleme' });
    expect(withProblemExample(wf).refusal).toBe('Des statuts de clé « probleme » existent déjà : rien n’est remplacé.');
    const bad = base();
    bad.modules = { raid: ['x'] };
    expect(withProblemExample(bad).refusal).toBe('Le bloc « modules.raid » du brouillon n’est pas un objet : corrigez-le d’abord.');
  });

  it('garde les autres réglages du bloc et des modules ; préfixe déjà pris remplacé', () => {
    const def = base();
    def.objectTypes[0]!.refPrefix = 'PB';
    def.modules = { raid: { decisions: [{ typeKey: 'decision', reasonField: 'description' }] }, autre: { x: 1 } };
    const next = withProblemExample(def).definition!;
    expect(next.modules).toEqual({ raid: { decisions: [{ typeKey: 'decision', reasonField: 'description' }], problems: [{ typeKey: 'probleme' }] }, autre: { x: 1 } });
    expect(next.objectTypes.at(-1)!.refPrefix).toBe('P');
    expect(RECOMMENDED_PROBLEM_TYPE.refPrefix).toBe('PB');
  });

  it('désigner puis retirer un type de problème ; bloc vide retiré', () => {
    const on = setProblemType(base(), 'action', true);
    expect(on.modules).toEqual({ raid: { problems: [{ typeKey: 'action' }] } });
    expect(setProblemType(on, 'action', false).modules).toBeUndefined();
  });

  it('brouillon vérifié avant d’être transmis au Studio : valide → accepté ; invalide → refus écrit, rien transmis', () => {
    const ok = checkedDraft(setProblemType(base(), 'action', true));
    expect(ok.ok).toBe(true);
    const broken = base();
    broken.objectTypes.push({ ...structuredClone(broken.objectTypes[0]!) }); // clé de type en double
    const bad = checkedDraft(broken);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.message).toMatch(/^Le brouillon deviendrait invalide : .+/);
  });
});
