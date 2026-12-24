/**
 * SCHEMAS T2b — « Créer une tâche depuis une branche » (ajout de la coordination, retirable) : suite de deux opérations
 * existantes, **non atomiques** — `items.create`, puis `documents.saveDiagramVersion` avec l'identifiant de la tâche sur la
 * branche. `call` injecté ; la suite ne lève jamais ; tout échec est dans `failures` et dit à la personne.
 */
import { describe, expect, it } from 'vitest';
import { branchTaskTypes, runTaskFromBranch, taskFromBranchSentence, type BranchCall } from '../../src/renderer/features/diagrams/task-from-branch-run';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { sampleMindmap } from '../fixtures/schemas/models';

const base = { projectId: 'p1', documentId: 'doc-1', baseVersion: 3, baseVersionId: 'v3', model: sampleMindmap(), nodeId: 'n2', typeKey: 'action' };
const created = { id: 'item-9', ref: 'A-9', title: 'Contenus' };
const detail = { versions: [{ version: 3, id: 'v3' }, { version: 4, id: 'v4' }] };

function recorder(answers: Record<string, unknown | Error>): { call: BranchCall; calls: { method: string; params: unknown }[] } {
  const calls: { method: string; params: unknown }[] = [];
  return {
    calls,
    call: async (method, params) => {
      calls.push({ method, params });
      const answer = answers[method];
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}
const refusal = (code: string, message: string) => Object.assign(new Error(message), { code });

describe('SCHEMAS T2b — suite d’opérations', () => {
  it('tout réussit : tâche créée au titre de la branche, puis nouvelle version du schéma avec son identifiant', async () => {
    const { call, calls } = recorder({ 'items.create': created, 'documents.saveDiagramVersion': detail });
    const r = await runTaskFromBranch(call, base);
    expect(calls.map((c) => c.method)).toEqual(['items.create', 'documents.saveDiagramVersion']);
    expect(calls[0]!.params).toEqual({ projectId: 'p1', typeKey: 'action', title: 'Contenus' });
    const saved = calls[1]!.params as { documentId: string; baseVersion: number; baseVersionId: string; content: { nodes: { id: string; itemId?: string }[] } };
    expect(saved.documentId).toBe('doc-1');
    expect([saved.baseVersion, saved.baseVersionId]).toEqual([3, 'v3']);
    expect(saved.content.nodes.find((n) => n.id === 'n2')!.itemId).toBe('item-9');
    // Rien d'autre ne change dans le schéma, et le titre de la tâche n'y est pas rangé à part.
    expect(saved.content.nodes.filter((n) => n.id !== 'n2')).toEqual(sampleMindmap().nodes.filter((n) => n.id !== 'n2'));
    expect(r).toMatchObject({ item: created, linked: true, version: 4, versionId: 'v4', failures: [] });
    expect(r.model!.nodes.find((n) => n.id === 'n2')!.itemId).toBe('item-9');
    expect(taskFromBranchSentence(r)).toBe('Tâche A-9 créée et reliée à la branche ; version 4 du schéma enregistrée.');
  });

  it('création refusée : rien d’autre n’est appelé, le schéma n’est pas touché', async () => {
    const { call, calls } = recorder({ 'items.create': refusal('FORBIDDEN', 'Opération refusée : créer un objet.') });
    const r = await runTaskFromBranch(call, base);
    expect(calls.map((c) => c.method)).toEqual(['items.create']);
    expect(r).toMatchObject({ item: null, linked: false, version: null, model: null });
    expect(r.failures).toEqual([{ stage: 'create', message: 'Opération refusée : créer un objet.', code: 'FORBIDDEN' }]);
    expect(taskFromBranchSentence(r)).toBe('La tâche n’a pas été créée : Opération refusée : créer un objet. Le schéma n’a pas changé.');
  });

  it('seconde opération en échec : la tâche existe, le schéma n’est pas enregistré, et c’est dit', async () => {
    const { call, calls } = recorder({ 'items.create': created, 'documents.saveDiagramVersion': refusal('CONFLICT', 'Ce schéma a déjà une version 4, plus récente que la version 3 que vous modifiez : rien n’a été enregistré.') });
    const r = await runTaskFromBranch(call, base);
    expect(calls.map((c) => c.method)).toEqual(['items.create', 'documents.saveDiagramVersion']);
    expect(r.item).toEqual(created);
    expect(r.linked).toBe(false);
    expect(r.version).toBeNull();
    // Le modèle relié est rendu pour l'écran : la personne peut encore enregistrer le lien.
    expect(r.model!.nodes.find((n) => n.id === 'n2')!.itemId).toBe('item-9');
    expect(r.failures).toEqual([{ stage: 'save', message: 'Ce schéma a déjà une version 4, plus récente que la version 3 que vous modifiez : rien n’a été enregistré.', code: 'CONFLICT' }]);
    expect(taskFromBranchSentence(r)).toBe('La tâche A-9 a été créée, mais le schéma n’a pas pu être enregistré avec son lien : Ce schéma a déjà une version 4, plus récente que la version 3 que vous modifiez : rien n’a été enregistré. La tâche existe dans le projet ; la branche est reliée à l’écran seulement.');
  });

  it('refus avant tout appel : branche absente, déjà reliée, ou sans libellé', async () => {
    for (const [nodeId, why] of [['absent', /introuvable/], ['n4', /déjà reliée/]] as const) {
      const { call, calls } = recorder({});
      const r = await runTaskFromBranch(call, { ...base, nodeId });
      expect(calls).toEqual([]);
      expect(r.failures[0]).toMatchObject({ stage: 'create', code: null });
      expect(r.failures[0]!.message).toMatch(why);
    }
    const blank = { ...sampleMindmap(), nodes: sampleMindmap().nodes.map((n) => (n.id === 'n2' ? { ...n, label: '   ' } : n)) };
    const { call, calls } = recorder({});
    const r = await runTaskFromBranch(call, { ...base, model: blank });
    expect(calls).toEqual([]);
    expect(r.failures[0]!.message).toMatch(/libellé/);
  });

  it('réponse inattendue du service : traitée comme un échec, jamais une exception', async () => {
    const { call } = recorder({ 'items.create': { pas: 'un élément' } });
    const r = await runTaskFromBranch(call, base);
    expect(r.item).toBeNull();
    expect(r.failures[0]).toMatchObject({ stage: 'create' });
    const second = recorder({ 'items.create': created, 'documents.saveDiagramVersion': null });
    const r2 = await runTaskFromBranch(second.call, base);
    expect(r2.item).toEqual(created);
    expect(r2.linked).toBe(false);
    expect(r2.failures[0]).toMatchObject({ stage: 'save' });
  });
});

describe('SCHEMAS T2b — types de tâche proposés', () => {
  it('les types de la méthode, sauf les documents et les réunions ; aucun type écrit en dur', () => {
    const method = { objectTypes: [{ key: 'action', label: 'Action', traits: ['action'] }, { key: 'document', label: 'Document', traits: ['document'] }, { key: 'reunion', label: 'Réunion', traits: ['meeting'] }, { key: 'risque', label: 'Risque', traits: [] }] } as unknown as MethodDefinition;
    expect(branchTaskTypes(method)).toEqual([{ key: 'action', label: 'Action' }, { key: 'risque', label: 'Risque' }]);
    expect(branchTaskTypes({ objectTypes: [] } as unknown as MethodDefinition)).toEqual([]);
  });
});
