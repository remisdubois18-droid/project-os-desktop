import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { methodChecks, removePoint, detachmentSentence } from '../../src/core/studio/milestone-editing';
import { base, type Souple } from '../helpers/sm24-methodes';

const def = (d: Souple): MethodDefinition => d as MethodDefinition;
const bloq = (d: Souple) => validateMethodDefinition(d).issues.map((i) => i.message);
const chk = (d: Souple) => methodChecks(def(d));

describe('revue SM-24', () => {
  it('ARB-I-07 : une règle lit un point, une AUTRE vise un autre point : aucun bloquant', () => {
    const d = base();
    d.conditionalRules.push({ id: 'regle_lit', label: 'Lit', when: { op: 'point', point: 'pt_revue', is: 'approved' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }] });
    expect(bloq(d)).toEqual([]);
  });

  it('étape vide : un seul constat (pas aussi « sans point »)', () => {
    const d = base();
    d.phases.push({ key: 'vide', label: 'Vide' });
    const c = chk(d).filter((x) => x.path === 'phases[2]');
    expect(c.map((x) => x.check)).toEqual(['empty_step']);
  });

  it('règle qui lit « title » : pas de faux « jamais appliquée »', () => {
    const d = base();
    d.conditionalRules.push({ id: 'regle_t', label: 'Titre', when: { op: 'filled', field: 'title' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_option' } }] });
    expect(chk(d).filter((c) => c.check === 'rule_never_applied')).toEqual([]);
  });

  it('question facultative lue par « filled » : pas de faux « à vérifier » (la règle teste justement la réponse)', () => {
    const d = base();
    d.projectFields.push({ key: 'note_libre', label: 'Remarque', type: 'text', required: false });
    d.conditionalRules.push({ id: 'regle_f', label: 'Remarque remplie', when: { op: 'filled', field: 'note_libre' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_option' } }] });
    expect(chk(d).filter((c) => c.check === 'optional_question_read')).toEqual([]);
  });

  it('document jamais appliqué (appliesByDefault false, aucune règle ne l’ajoute) sur sorte sans état fait : pas bloquant', () => {
    const d = base();
    d.workflows = [{ key: 'wf', label: 'E', initial: 'a', states: [{ key: 'a', label: 'A', category: 'todo' }] }];
    d.deliverables[0].appliesByDefault = false;
    d.deliverables[1].obligation = 'optional';
    d.deliverables[1].point = undefined;
    expect(bloq(d).filter((m) => /état « fait »/.test(m)).length).toBe(0);
  });

  it('détachement : la phrase promet un contrôle à la sortie alors que l’étape n’a plus ni sortie ni point', () => {
    const d = base();
    d.phases[1].exit = undefined; // étape « bilan » : on lui donne un seul point
    d.phases[1].points = [{ id: 'pt_b', label: 'Point bilan', level: 'required', checks: [] }];
    d.deliverables[1].point = 'pt_b';
    const r = removePoint(def(d), 'bilan', 'pt_b');
    if ('refused' in r) throw new Error(r.refused);
    const s = detachmentSentence('Point bilan', r.documents, r.meetings, r.after);
    expect(r.def.phases[1]!.exit).toBeUndefined();
    expect(r.def.phases[1]!.points ?? []).toHaveLength(0);
    expect(s).not.toMatch(/contrôlé à la sortie/);
  });

  it('détachement : document facultatif — la phrase dit « reste attendu / contrôlé » à tort', () => {
    const d = base();
    d.deliverables[0].obligation = 'optional';
    const r = removePoint(def(d), 'etude', 'pt_revue');
    if ('refused' in r) throw new Error(r.refused);
    expect(r.after).toBe('none');
    const s = detachmentSentence('Revue', r.documents, r.meetings, r.after);
    expect(s).not.toMatch(/Ce qui reste/);
    expect(s).toMatch(/^Point « Revue » retiré\. Il ne demande plus /);
  });

  it('performance : 120 règles, 600 documents, 30 étapes', () => {
    const d = base();
    d.phases = Array.from({ length: 30 }, (_, i) => ({ key: `e${i}`, label: `E${i}`, exit: { id: `s${i}`, label: `S${i}`, checks: [] }, points: [{ id: `p${i}`, label: `P${i}`, level: 'required', appliesByDefault: false, checks: [] }] }));
    d.deliverables = Array.from({ length: 600 }, (_, i) => ({ id: `d${i}`, label: `D${i}`, phase: `e${i % 30}`, typeKey: 'note', obligation: 'optional' }));
    d.conditionalRules = Array.from({ length: 120 }, (_, i) => ({ id: `r${i}`, label: `R${i}`, when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: `d${i}` } }, { do: 'include', target: { kind: 'point', id: `p${i % 30}` } }] }));
    const t = performance.now();
    validateMethodDefinition(d);
    chk(d);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});
