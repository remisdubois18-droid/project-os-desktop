/**
 * Modèles de workflow prédéfinis (décision R-06, écart EC-37) : chaque modèle donne un workflow valide et sans alerte
 * de simulation une fois rattaché à un type ; contenu générique (aucune condition sur un champ, donc aucun seuil) ;
 * la copie est indépendante du modèle et des autres copies, avec une clé unique.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod } from '../../src/core/methods/builtin';
import { BLANK_WORKFLOW_MODEL_ID, WORKFLOW_MODELS, newWorkflow, simulateMethod, workflowFromModel, workflowModel } from '../../src/core/studio';

/** Méthode simple dont le type « Action » suit le workflow donné. */
function methodWith(def: MethodDefinition, wf: MethodDefinition['workflows'][number]): MethodDefinition {
  const out = structuredClone(def);
  out.workflows = [...out.workflows, wf];
  out.objectTypes = out.objectTypes.map((t) => (t.key === 'action' ? { ...t, workflow: wf.key } : t));
  return out;
}

describe('modèles de workflow prédéfinis (R-06, EC-37)', () => {
  it('chaque modèle donne un workflow valide, sans alerte de simulation, une fois rattaché à un type', () => {
    const base = simpleMethod;
    expect(WORKFLOW_MODELS.length).toBeGreaterThanOrEqual(4);
    for (const model of WORKFLOW_MODELS) {
      const wf = workflowFromModel(base.workflows, model, `Essai ${model.label}`);
      const def = methodWith(base, wf);
      expect(validateMethodDefinition(def).issues, model.id).toEqual([]);
      const findings = simulateMethod(def).findings.filter((f) => f.path.startsWith(`workflows[${def.workflows.length - 1}]`));
      expect(findings, model.id).toEqual([]);
      // Un état de chaque catégorie utile : à faire au départ, au moins un état terminé.
      expect(wf.states.find((s) => s.key === wf.initial)?.category, model.id).toBe('todo');
      expect(wf.states.some((s) => s.category === 'done'), model.id).toBe(true);
    }
  });

  it('contenu générique : aucune condition sur un champ, aucun seuil ; identifiants et libellés distincts', () => {
    expect(new Set(WORKFLOW_MODELS.map((m) => m.id)).size).toBe(WORKFLOW_MODELS.length);
    expect(new Set(WORKFLOW_MODELS.map((m) => m.label)).size).toBe(WORKFLOW_MODELS.length);
    for (const m of WORKFLOW_MODELS) {
      for (const t of m.workflow.transitions ?? []) {
        expect(t.conditions, m.id).toBeUndefined();
        expect(t.typeKeys, m.id).toBeUndefined();
      }
      expect(m.description.length, m.id).toBeGreaterThan(0);
    }
  });

  it('le modèle simple est celui créé jusqu’ici par défaut (même états, transitions libres)', () => {
    const blank = workflowModel(BLANK_WORKFLOW_MODEL_ID)!;
    const fromModel = workflowFromModel([], blank, 'Suivi');
    expect(fromModel).toEqual(newWorkflow([], 'Suivi'));
    expect(workflowModel('inconnu')).toBeUndefined();
  });

  it('copie indépendante : clé unique, libellé choisi, modifier la copie ne change ni le modèle ni une autre copie', () => {
    const model = workflowModel('relecture')!;
    const snapshot = structuredClone(model.workflow);
    const a = workflowFromModel([], model, '  Relecture des livrables ');
    const b = workflowFromModel([a], model, 'Relecture des livrables');
    expect(a.key).toBe('relecture_des_livrables');
    expect(b.key).toBe('relecture_des_livrables_2');
    expect(a.label).toBe('Relecture des livrables');
    a.states[0]!.label = 'Premier jet';
    a.transitions!.push({ from: ['valide'], to: 'abandonne' });
    a.transitions![0]!.label = 'Envoyer';
    expect(model.workflow).toEqual(snapshot);
    expect(b.states[0]!.label).toBe('Brouillon');
    expect(b.transitions).toEqual(snapshot.transitions);
  });
});
