/**
 * SCHEMAS T2a — tâches reliées et passage vers la brique d'affichage : le titre d'une tâche ne vient que des éléments déjà lus
 * par la page du projet ; une tâche illisible, supprimée ou absente a le libellé neutre ; l'identifiant d'une tâche ne sort
 * jamais dans les données d'affichage ; le format de la brique est dérivé du modèle, jamais l'inverse.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { toFlowEdges, toFlowNodes } from '../../src/renderer/components/diagram/flow';
import { requestOpenDiagram, takeOpenRequest } from '../../src/renderer/components/diagram/open-request';
import { linkableTasks, TASK_UNAVAILABLE, taskLabeler } from '../../src/renderer/features/diagrams/task-labels';
import { hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

const item = (id: string, typeKey: string, title: string, extra: Partial<Item> = {}): Item => ({ id, projectId: 'p1', typeKey, ref: `X-${id}`, title, state: null, fields: {}, phase: null, origin: { kind: 'manual' } as Item['origin'], createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null, ...extra }) as Item;
const method = { objectTypes: [{ key: 'action', traits: ['action'] }, { key: 'document', traits: ['document'] }, { key: 'reunion', traits: ['meeting'] }, { key: 'libre', traits: [] }] } as unknown as MethodDefinition;

describe('SCHEMAS T2a — tâches que l’on peut relier', () => {
  const items = [item('1', 'action', 'Rédiger la note'), item('2', 'document', 'Un document'), item('3', 'reunion', 'Comité'), item('4', 'libre', 'Carte libre'), item('5', 'action', 'Supprimée', { deletedAt: '2026-11-19T10:00:00.000Z' })];

  it('éléments lus, non supprimés, ni documents ni réunions', () => {
    expect(linkableTasks(items, method)).toEqual([
      { id: '1', label: 'X-1 Rédiger la note' },
      { id: '4', label: 'X-4 Carte libre' },
    ]);
  });

  it('libellé d’une tâche lue : référence et titre ; sinon le libellé neutre, sans rien dire de plus', () => {
    const label = taskLabeler(linkableTasks(items, method));
    expect(label('1')).toBe('X-1 Rédiger la note');
    for (const id of ['5', '2', 'inconnue', '']) expect(label(id)).toBe(TASK_UNAVAILABLE);
    expect(TASK_UNAVAILABLE).toBe('Tâche non accessible');
    // Aucune tâche lue (compte sans lecture) : tout est neutre.
    expect(taskLabeler([])('1')).toBe(TASK_UNAVAILABLE);
  });
});

describe('SCHEMAS T2a — du modèle vers la brique d’affichage', () => {
  const neutral = () => TASK_UNAVAILABLE;

  it('un nœud par nœud du modèle : position, taille de la géométrie commune, sélection ; l’identifiant de tâche ne sort pas', () => {
    const nodes = toFlowNodes(sampleMindmap(), 'n2', neutral, false);
    expect(nodes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(nodes[0]).toMatchObject({ type: 'diagram', position: { x: 0, y: 100 }, width: 180, height: 48, draggable: true, selected: false });
    expect(nodes[1]!.selected).toBe(true);
    expect(nodes[3]!.data).toMatchObject({ label: 'Hébergement', shape: 'topic', color: 'neutral', task: 'Tâche non accessible' });
    expect(nodes[0]!.data).toMatchObject({ task: null });
    expect(JSON.stringify(nodes)).not.toContain('tache-secrete-0001');
    expect(nodes[3]!.ariaLabel).toBe('Idée : Hébergement, reliée à la tâche Tâche non accessible');
  });

  it('lecture seule : rien n’est déplaçable ni reliable', () => {
    const nodes = toFlowNodes(sampleMindmap(), null, neutral, true);
    expect(nodes.every((n) => n.draggable === false)).toBe(true);
    expect(nodes.every((n) => n.type !== 'diagram' || n.data.connectable === false)).toBe(true);
  });

  it('procédure : une bande par couloir, derrière les nœuds, ni déplaçable ni sélectionnable', () => {
    const nodes = toFlowNodes(sampleProcedure(), null, neutral, false);
    const lanes = nodes.filter((n) => n.type === 'lane');
    expect(lanes.map((n) => [n.id, n.data.label, n.draggable, n.selectable, n.zIndex])).toEqual([
      ['lane:l1', 'Accueil', false, false, -1],
      ['lane:l2', 'Service instructeur', false, false, -1],
    ]);
    expect(nodes.find((n) => n.id === 's3')!.data).toMatchObject({ shape: 'decision', w: 180, h: 96 });
  });

  it('liens : l’arbre sans pointe, les liens libres avec une pointe et leur libellé', () => {
    const edges = toFlowEdges(sampleMindmap());
    expect(edges.map((e) => [e.id, e.source, e.target, e.markerEnd !== undefined, e.label ?? null])).toEqual([
      ['p:n2', 'n1', 'n2', false, null],
      ['p:n3', 'n1', 'n3', false, null],
      ['p:n4', 'n3', 'n4', false, null],
      ['e:n2>n4', 'n2', 'n4', true, 'dépend de'],
    ]);
  });

  it('libellés hostiles : passés tels quels, comme texte (aucun champ HTML dans les données d’affichage)', () => {
    const nodes = toFlowNodes(hostileMindmap(), null, neutral, false);
    expect(nodes[0]!.data.label).toBe('<script>alert(1)</script>');
    for (const n of nodes) expect(Object.keys(n.data).sort()).toEqual(['color', 'connectable', 'detail', 'facts', 'h', 'issue', 'label', 'next', 'shape', 'task', 'vertical', 'w']);
  });
});

describe('SCHEMAS — demande d’ouverture depuis un autre onglet', () => {
  it('lue une seule fois, pour le bon projet seulement', () => {
    requestOpenDiagram('p1', 'doc-1');
    expect(takeOpenRequest('p2')).toBeNull();
    expect(takeOpenRequest('p1')).toBe('doc-1');
    expect(takeOpenRequest('p1')).toBeNull();
  });
});
