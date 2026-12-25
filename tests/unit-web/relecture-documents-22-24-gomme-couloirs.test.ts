/**
 * documents-22 et 24, G-documents-18 (relecture d'ensemble de la version 2) : la gomme retire plusieurs tracés d'un geste ; deux
 * couloirs ne portent jamais le même nom ; une procédure parle d'« étape », pas de « branche ».
 */
import { describe, expect, it } from 'vitest';
import type { DiagramModel, WhiteboardModel } from '../../src/core/diagrams';
import { addLane, renameLane } from '../../src/renderer/features/diagrams/model-ops';
import { runTaskFromBranch, taskFromBranchSentence } from '../../src/renderer/features/diagrams/task-from-branch-run';
import { eraseStroke } from '../../src/renderer/features/diagrams/whiteboard-ops';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

describe('gomme', () => {
  it('retire tous les tracés touchés, garde les autres, et le dit', () => {
    const base = sampleWhiteboard();
    const stroke = base.strokes[0]!;
    const board: WhiteboardModel = { ...base, strokes: ['a', 'b', 'c'].map((id) => ({ ...stroke, id })) };
    const both = eraseStroke(board, ['a', 'c']);
    expect(both.ok && both.model.strokes.map((s) => s.id)).toEqual(['b']);
    expect(both.message).toBe('Tracés effacés.');
    // Un tracé déjà retiré, encore à l'écran, ne bloque pas les autres.
    const again = eraseStroke(board, ['parti', 'b']);
    expect(again.ok && again.model.strokes.map((s) => s.id)).toEqual(['a', 'c']);
    expect(again.message).toBe('Tracé effacé.');
  });
});

describe('couloirs', () => {
  const model: DiagramModel = { ...sampleProcedure(), lanes: [{ id: 'l1', label: 'Direction' }, { id: 'l2', label: 'Équipe' }] };
  it('un nom déjà pris est refusé, à l’ajout comme au renommage, accents et majuscules compris', () => {
    expect(addLane(model, ' equipe ')).toEqual({ ok: false, message: 'Un couloir « equipe » existe déjà. Donnez un autre nom.' });
    expect(renameLane(model, 'l1', 'ÉQUIPE').ok).toBe(false);
  });
  it('un autre nom passe ; un couloir garde le droit de changer l’écriture du sien', () => {
    expect(addLane(model, 'Accueil').ok).toBe(true);
    expect(renameLane(model, 'l2', 'équipe').ok).toBe(true);
  });
});

describe('tâche créée depuis un nœud', () => {
  const run = (model: DiagramModel) => runTaskFromBranch(async () => null, { projectId: 'p', documentId: 'd', baseVersion: 1, baseVersionId: 'v1', model: { ...model, nodes: model.nodes.map((n, i) => (i === 0 ? { ...n, itemId: 'x' } : n)) }, nodeId: model.nodes[0]!.id, typeKey: 't' });
  it('« étape » dans une procédure, « branche » dans une carte d’idées', async () => {
    expect((await run(sampleProcedure())).failures[0]!.message).toBe('Cette étape est déjà reliée à une tâche.');
    expect((await run(sampleMindmap())).failures[0]!.message).toBe('Cette branche est déjà reliée à une tâche.');
    const done = { item: { id: 'i', ref: 'A-1', title: 'T' }, linked: true, version: 2, versionId: 'v2', model: null, failures: [] };
    expect(taskFromBranchSentence(done, 'étape')).toBe('Tâche A-1 créée et reliée à l’étape ; version 2 du schéma enregistrée.');
  });
});
