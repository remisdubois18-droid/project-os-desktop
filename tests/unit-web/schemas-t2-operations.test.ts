/**
 * SCHEMAS T2 — opérations d'édition d'un schéma (pures) : chaque geste de l'écran rend un modèle **valide** (revalidé par le
 * noyau), la sélection suivante et la phrase annoncée ; un geste impossible ne change rien et dit pourquoi.
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram, DIAGRAM_LIMITS, emptyDiagram, type DiagramModel } from '../../src/core/diagrams';
import {
  addBranch,
  addFree,
  addLane,
  cleanLabel,
  linkNodes,
  moveNode,
  newNodeId,
  placeNode,
  removeLane,
  removeNode,
  renameLane,
  renameNode,
  setLinkLabel,
  setNodeColor,
  setNodeItem,
  setNodeLane,
  setNodeShape,
  unlinkNodes,
  type OpResult,
} from '../../src/renderer/features/diagrams/model-ops';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

const ok = (r: OpResult) => {
  if (!r.ok) throw new Error(`Refus inattendu : ${r.message}`);
  expect(checkDiagram(r.model)).toEqual(r.model);
  return r;
};
const refused = (r: OpResult) => {
  expect(r.ok).toBe(false);
  return r.message;
};

describe('SCHEMAS T2 — libellés', () => {
  it('texte simple seulement : caractères de contrôle et sauts de ligne deviennent des espaces, 300 caractères au plus', () => {
    expect(cleanLabel('  Bonjour\n\tle\u0000 monde  ')).toBe('Bonjour le monde');
    expect(cleanLabel('<b>gras</b>')).toBe('<b>gras</b>');
    expect(cleanLabel('x'.repeat(500))).toHaveLength(DIAGRAM_LIMITS.labelChars);
    expect(cleanLabel('a b c')).toBe('a b c');
  });
});

describe('SCHEMAS T2 — carte d’idées', () => {
  it('ajouter une branche sous le nœud choisi : enfant, placé à droite, sélectionné, annoncé', () => {
    const r = ok(addBranch(sampleMindmap(), 'n1', 'Budget'));
    const added = r.model.nodes.find((n) => n.id === r.selected)!;
    expect(added).toMatchObject({ label: 'Budget', parent: 'n1' });
    expect(added.x).toBeGreaterThan(0);
    // Sous les branches existantes de n1, sans chevauchement.
    for (const other of r.model.nodes.filter((n) => n.id !== added.id)) expect(other.x === added.x && other.y === added.y).toBe(false);
    expect(r.message).toBe('Branche « Budget » ajoutée sous « Refonte du site ».');
    expect(sampleMindmap().nodes).toHaveLength(4);
  });

  it('sans sélection : la branche part de la première racine ; carte vide : elle devient la racine', () => {
    expect(ok(addBranch(sampleMindmap(), null, 'X')).model.nodes.at(-1)!.parent).toBe('n1');
    const empty: DiagramModel = { schemaVersion: 1, kind: 'mindmap', nodes: [], edges: [] };
    const r = ok(addBranch(empty, null, 'Idée centrale'));
    expect(r.model.nodes).toEqual([{ id: 'n1', label: 'Idée centrale', x: 0, y: 0 }]);
  });

  it('identifiant neuf : le premier libre', () => {
    expect(newNodeId(sampleMindmap())).toBe('n5');
    expect(newNodeId({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'n2', label: '', x: 0, y: 0 }], edges: [] })).toBe('n1');
  });

  it('idée libre : sans parent', () => {
    const r = ok(addFree(sampleMindmap(), 'À part'));
    expect(r.model.nodes.at(-1)).toMatchObject({ label: 'À part' });
    expect(r.model.nodes.at(-1)!.parent).toBeUndefined();
  });

  it('renommer : libellé nettoyé ; même libellé : rien ne change', () => {
    const r = ok(renameNode(sampleMindmap(), 'n2', '  Contenus\néditoriaux '));
    expect(r.model.nodes[1]!.label).toBe('Contenus éditoriaux');
    expect(r.message).toBe('« Contenus » renommé en « Contenus éditoriaux ».');
    expect(refused(renameNode(sampleMindmap(), 'n2', 'Contenus'))).toMatch(/inchangé/);
    expect(refused(renameNode(sampleMindmap(), 'absent', 'X'))).toMatch(/introuvable/);
  });

  it('supprimer une branche : ses sous-branches et leurs liens partent avec elle, le parent est sélectionné', () => {
    const r = ok(removeNode(sampleMindmap(), 'n3'));
    expect(r.model.nodes.map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(r.model.edges).toEqual([]);
    expect(r.selected).toBe('n1');
    expect(r.message).toBe('« Technique » supprimé, avec 1 sous-branche.');
    const leaf = ok(removeNode(sampleMindmap(), 'n2'));
    expect(leaf.message).toBe('« Contenus » supprimé.');
    expect(leaf.model.edges).toEqual([]);
  });

  it('relier deux idées : lien libre ; refus du lien vers soi, du doublon et du nœud absent', () => {
    const r = ok(linkNodes(sampleMindmap(), 'n3', 'n2', 'voir aussi'));
    expect(r.model.edges.at(-1)).toEqual({ from: 'n3', to: 'n2', label: 'voir aussi' });
    expect(r.message).toBe('« Technique » relié à « Contenus ».');
    expect(refused(linkNodes(sampleMindmap(), 'n2', 'n2'))).toMatch(/elle-même/);
    expect(refused(linkNodes(sampleMindmap(), 'n2', 'n4'))).toMatch(/déjà reliés/);
    expect(refused(linkNodes(sampleMindmap(), 'n2', 'fantome'))).toMatch(/introuvable/);
  });

  it('retirer un lien, changer son libellé', () => {
    expect(ok(unlinkNodes(sampleMindmap(), 'n2', 'n4')).model.edges).toEqual([]);
    expect(refused(unlinkNodes(sampleMindmap(), 'n1', 'n2'))).toMatch(/Aucun lien/);
    expect(ok(setLinkLabel(sampleMindmap(), 'n2', 'n4', '')).model.edges).toEqual([{ from: 'n2', to: 'n4' }]);
    expect(ok(setLinkLabel(sampleMindmap(), 'n2', 'n4', ' bloque ')).model.edges[0]!.label).toBe('bloque');
  });

  it('déplacer : pas de 20, annoncé ; bornes du modèle respectées', () => {
    const r = ok(moveNode(sampleMindmap(), 'n2', 20, 0));
    expect(r.model.nodes[1]).toMatchObject({ x: 280, y: 40 });
    expect(r.message).toBe('« Contenus » déplacé vers la droite.');
    expect(ok(moveNode(sampleMindmap(), 'n2', 0, -20)).message).toBe('« Contenus » déplacé vers le haut.');
    const far = ok(placeNode(sampleMindmap(), 'n2', 1e9, -1e9));
    expect(far.model.nodes[1]).toMatchObject({ x: DIAGRAM_LIMITS.coord, y: -DIAGRAM_LIMITS.coord });
    expect(refused(placeNode(sampleMindmap(), 'n2', Number.NaN, 0))).toMatch(/position/i);
  });

  it('couleur : jeton de la liste fermée, ou retirée ; autre valeur refusée', () => {
    expect(ok(setNodeColor(sampleMindmap(), 'n1', 'red')).model.nodes[0]!.color).toBe('red');
    expect(ok(setNodeColor(sampleMindmap(), 'n2', null)).model.nodes[1]!.color).toBeUndefined();
    expect(refused(setNodeColor(sampleMindmap(), 'n1', '#ff0000' as never))).toMatch(/couleur/i);
  });

  it('relier une branche à une tâche : seul l’identifiant est rangé ; la délier le retire', () => {
    const r = ok(setNodeItem(sampleMindmap(), 'n2', 'item-42'));
    expect(r.model.nodes[1]).toEqual({ id: 'n2', label: 'Contenus', color: 'blue', x: 260, y: 40, parent: 'n1', itemId: 'item-42' });
    expect(r.message).toBe('« Contenus » relié à une tâche.');
    expect(ok(setNodeItem(sampleMindmap(), 'n4', null)).model.nodes[3]!.itemId).toBeUndefined();
    expect(refused(setNodeItem(sampleMindmap(), 'n2', 'a b'))).toMatch(/tâche/);
  });

  it('une carte d’idées n’a ni forme de procédure ni couloir', () => {
    expect(refused(setNodeShape(sampleMindmap(), 'n1', 'decision'))).toMatch(/procédure/);
    expect(refused(addLane(sampleMindmap(), 'Accueil'))).toMatch(/couloir/);
  });

  it('à la borne de 2 000 nœuds : l’ajout est refusé avec la phrase du noyau, rien ne change', () => {
    const full: DiagramModel = { schemaVersion: 1, kind: 'mindmap', nodes: Array.from({ length: 2000 }, (_, k) => ({ id: `n${k + 1}`, label: '', x: 0, y: k })), edges: [] };
    expect(refused(addBranch(full, 'n1', 'De trop'))).toMatch(/plus de 2000 nœuds/);
  });
});

describe('SCHEMAS T2 — procédure (opérations communes, T3 les emploie)', () => {
  it('ajouter une étape après le nœud choisi : étape reliée, à droite', () => {
    const r = ok(addBranch(sampleProcedure(), 's2', 'Notifier'));
    const added = r.model.nodes.at(-1)!;
    expect(added).toMatchObject({ label: 'Notifier', shape: 'step', lane: 'l1' });
    expect(r.model.edges.at(-1)).toEqual({ from: 's2', to: added.id });
    expect(r.message).toBe('Étape « Notifier » ajoutée après « Vérifier le dossier ».');
    const first = ok(addBranch(emptyDiagram('procedure', 'Début'), null, 'Suite'));
    expect(first.model.edges).toEqual([{ from: 'n1', to: first.selected }]);
  });

  it('forme, couloir, suppression d’un couloir', () => {
    expect(ok(setNodeShape(sampleProcedure(), 's2', 'decision')).model.nodes[1]!.shape).toBe('decision');
    expect(ok(setNodeLane(sampleProcedure(), 's1', 'l2')).model.nodes[0]!.lane).toBe('l2');
    expect(ok(setNodeLane(sampleProcedure(), 's1', null)).model.nodes[0]!.lane).toBeUndefined();
    expect(refused(setNodeLane(sampleProcedure(), 's1', 'fantome'))).toMatch(/couloir/i);
    const lane = ok(addLane(sampleProcedure(), ' Direction '));
    expect(lane.model.lanes!.at(-1)).toEqual({ id: 'l3', label: 'Direction' });
    expect(ok(renameLane(sampleProcedure(), 'l1', 'Guichet')).model.lanes![0]!.label).toBe('Guichet');
    const removed = ok(removeLane(sampleProcedure(), 'l2'));
    expect(removed.model.lanes).toEqual([{ id: 'l1', label: 'Accueil' }]);
    expect(removed.model.nodes.filter((n) => n.lane === 'l2')).toEqual([]);
    expect(removed.message).toBe('Couloir « Service instructeur » retiré ; ses 2 étapes restent, sans couloir.');
  });

  it('supprimer une étape : ses liens partent, les autres étapes restent', () => {
    const r = ok(removeNode(sampleProcedure(), 's2'));
    expect(r.model.nodes.map((n) => n.id)).toEqual(['s1', 's3', 's4']);
    expect(r.model.edges).toEqual([{ from: 's3', to: 's4', label: 'Oui' }]);
  });
});
