/** D-592 — tableau blanc : version du format, sections, groupes, alignement, verrous, votes, plusieurs notes, points de départ, notes en tâches. */
import { describe, expect, it } from 'vitest';
import { checkWhiteboard, emptyWhiteboard, WHITEBOARD_TEMPLATES, whiteboardFromTemplate, whiteboardMovedWith, whiteboardOutline, whiteboardSvg, type WhiteboardModel } from '../../src/core/diagrams';
import { addNotes, addSection, alignMany, clearVotes, distributeMany, duplicateMany, groupMany, lockMany, moveMany, removeMany, resizeSection, ungroupMany, voteNote, voteRanking } from '../../src/renderer/features/diagrams/whiteboard-arrange-ops';
import { addElement, addStroke, linkElements, moveElement, plainLines, removeElement, setNoteItem, type WhiteboardOpResult } from '../../src/renderer/features/diagrams/whiteboard-ops';
import { noteTitle, runTasksFromNotes } from '../../src/renderer/features/diagrams/tasks-from-notes';

const ok = (r: WhiteboardOpResult): WhiteboardModel => {
  if (!r.ok) throw new Error(r.message);
  return r.model;
};
const board = (...at: [number, number][]) => at.reduce((m, [x, y], k) => ok(addElement(m, `n${k + 1}`, 'note', x, y, `Note ${k + 1}`)), emptyWhiteboard());
const at = (m: WhiteboardModel, id: string) => { const n = m.nodes.find((x) => x.id === id)!; return [n.x, n.y]; };

describe('D-592 — version du format', () => {
  it('4 dès une section, un groupe, un verrou ou un vote ; retour en 2 quand il n’y en a plus', () => {
    const plain = board([0, 0], [300, 0]);
    expect(plain.schemaVersion).toBe(2);
    const voted = ok(voteNote(plain, 'n1', 1));
    expect(voted.schemaVersion).toBe(4);
    expect(ok(voteNote(voted, 'n1', -1))).toEqual(plain);
    const grouped = ok(groupMany(plain, ['n1', 'n2']));
    expect(grouped.schemaVersion).toBe(4);
    expect(ok(ungroupMany(grouped, ['n1']))).toEqual(plain);
    expect(ok(lockMany(ok(lockMany(plain, ['n1'], true)), ['n1'], false))).toEqual(plain);
    const zoned = ok(addSection(plain, 0, 0));
    expect(zoned.schemaVersion).toBe(4);
    expect(ok(removeMany(zoned, ['z1']))).toEqual(plain);
    // Un groupe réduit à un seul membre se défait.
    expect(ok(removeElement(grouped, 'n2'))).toEqual(board([0, 0]));
  });

  it('refuse un champ sans la version due, et la version sans le champ', () => {
    const plain = board([0, 0]);
    expect(() => checkWhiteboard({ ...plain, schemaVersion: 4 })).toThrow(/s’écrit en version 2/);
    expect(() => checkWhiteboard({ ...plain, nodes: [{ ...plain.nodes[0], votes: 2 }] })).toThrow(/s’écrit en version 4/);
    expect(() => checkWhiteboard({ ...plain, schemaVersion: 4, sections: [] })).toThrow(/liste de sections vide/);
    expect(() => checkWhiteboard({ ...plain, schemaVersion: 4, sections: [{ id: 'n1', label: 'A', x: 0, y: 0, w: 100, h: 100 }] })).toThrow(/déjà porté/);
    expect(() => checkWhiteboard({ ...plain, schemaVersion: 4, nodes: [{ id: 'n1', label: 'A', shape: 'rect', x: 0, y: 0, votes: 1 }] })).toThrow(/seule une note reçoit des votes/);
  });
});

describe('D-592 — sections', () => {
  it('une section emporte ce qu’elle contient, tracés compris ; le reste ne bouge pas ; supprimée, son contenu reste', () => {
    let m = ok(addSection(board([40, 60], [2000, 2000]), 0, 0));
    m = ok(addStroke(m, 's1', [50, 50, 90.5, 90], 'blue', 'thin'));
    expect([...whiteboardMovedWith(m, ['z1'])].sort()).toEqual(['n1', 's1', 'z1']);
    const moved = ok(moveMany(m, ['z1'], 100, 10));
    expect(at(moved, 'n1')).toEqual([140, 70]);
    expect(at(moved, 'n2')).toEqual([2000, 2000]);
    expect(moved.strokes[0]!.points).toEqual([150, 60, 190.5, 100]);
    expect(ok(removeMany(moved, ['z1'])).nodes).toHaveLength(2);
    // Agrandir ne déplace rien.
    expect(at(ok(resizeSection(m, 'z1', { x: 0, y: 0, w: 900, h: 900 })), 'n1')).toEqual([40, 60]);
  });

  it('copie d’une section : à côté, avec son contenu et ses flèches ; ni tâche ni vote', () => {
    let m = ok(addSection(board([20, 60], [240, 60]), 0, 0));
    m = ok(voteNote(ok(setNoteItem(ok(linkElements(m, 'n1', 'n2')), 'n1', 'tache-1')), 'n1', 1));
    const copied = ok(duplicateMany(m, ['z1']));
    expect(copied.sections).toHaveLength(2);
    expect(copied.nodes).toHaveLength(4);
    expect(copied.edges).toEqual([{ from: 'n1', to: 'n2' }, { from: 'n3', to: 'n4' }]);
    expect(copied.nodes[2]).toEqual({ id: 'n3', label: 'Note 1', shape: 'note', x: 20, y: 444 });
    expect([...whiteboardMovedWith(copied, ['z1'])].sort()).toEqual(['n1', 'n2', 'z1']);
  });

  it('copie d’une section qui a des voisines : posée sur aucune, elle ne prend le contenu d’aucune', () => {
    let m = ok(addNotes(whiteboardFromTemplate('ideas'), 'A', 480, 60));
    for (const ids of [['z1'], ['z1', 'z2']]) {
      const r = duplicateMany(m, ids);
      const copies = r.ok ? r.selection! : [];
      expect(copies).toHaveLength(ids.length);
      expect([...whiteboardMovedWith(ok(r), copies)]).not.toContain('n1');
      m = ok(r);
    }
  });

  it('groupe à cheval sur le bord : il suit en entier ; élément verrouillé : il suit la section, même choisi avec elle', () => {
    let m = ok(addSection(board([40, 60], [900, 60], [40, 200]), 0, 0));
    m = ok(lockMany(ok(groupMany(m, ['n1', 'n2'])), ['n3'], true));
    expect(ok(moveMany(m, ['z1'], 10, 0)).nodes.map((n) => n.x)).toEqual([50, 910, 50]);
    expect(ok(moveMany(m, ['z1', 'n1', 'n2', 'n3'], 10, 0)).nodes.map((n) => n.x)).toEqual([50, 910, 50]);
  });

  it('plan : hors section d’abord, puis chaque section et son contenu ; image dessinée', () => {
    const m = ok(voteNote(ok(addSection(board([40, 60], [2000, 0]), 0, 0, 'Idées')), 'n1', 1));
    expect(whiteboardOutline(m)).toBe('Note : Note 2\nSection : Idées\nNote : Note 1 (1 vote)');
    const { svg } = whiteboardSvg(m);
    expect(svg).toContain('Idées');
    expect(svg).toContain('1 vote');
    expect(svg).toContain('1 section');
  });

  it('chaque point de départ est un tableau blanc valide', () => {
    for (const t of WHITEBOARD_TEMPLATES) expect(checkWhiteboard(whiteboardFromTemplate(t.key)).sections?.length ?? 0).toBe(t.rows.flat().length);
  });
});

describe('D-592 — plusieurs éléments', () => {
  it('aligner et répartir : un groupe compte pour un bloc, un élément verrouillé sert de repère', () => {
    const m = board([0, 0], [500, 40], [1300, 90]);
    expect(at(ok(alignMany(m, ['n1', 'n2', 'n3'], 'top')), 'n3')).toEqual([1300, 0]);
    expect(ok(distributeMany(m, ['n3', 'n1', 'n2'], 'x')).nodes.map((n) => n.x)).toEqual([0, 650, 1300]);
    const grouped = ok(groupMany(m, ['n1', 'n2']));
    const aligned = ok(alignMany(grouped, ['n1', 'n2', 'n3'], 'bottom'));
    expect(aligned.nodes.map((n) => n.y)).toEqual([50, 90, 90]);
    const locked = ok(alignMany(ok(lockMany(m, ['n2'], true)), ['n1', 'n2'], 'top'));
    expect([at(locked, 'n1'), at(locked, 'n2')]).toEqual([[0, 40], [500, 40]]);
    expect(alignMany(locked, ['n1', 'n2'], 'top')).toMatchObject({ ok: false, message: 'Ces éléments sont déjà alignés.' });
    expect(alignMany(m, ['n1'], 'top')).toMatchObject({ ok: false });
    expect(distributeMany(m, ['n1', 'n2'], 'x')).toMatchObject({ ok: false });
  });

  it('groupe : un membre emporte les autres ; verrou : ni déplacé, ni supprimé', () => {
    const grouped = ok(groupMany(board([0, 0], [300, 0], [600, 0]), ['n1', 'n2']));
    expect(ok(moveMany(grouped, ['n1'], 10, 10)).nodes.map((n) => n.x)).toEqual([10, 310, 600]);
    const locked = ok(lockMany(board([0, 0], [300, 0]), ['n1'], true));
    expect(moveElement(locked, 'n1', 10, 0)).toMatchObject({ ok: false });
    expect(removeElement(locked, 'n1')).toMatchObject({ ok: false });
    expect(ok(removeMany(locked, ['n1', 'n2'])).nodes.map((n) => n.id)).toEqual(['n1']);
    expect(ok(moveMany(locked, ['n1', 'n2'], 5, 0)).nodes.map((n) => n.x)).toEqual([0, 305]);
  });

  it('une idée par ligne, lignes vides ignorées ; votes classés puis remis à zéro', () => {
    const made = addNotes(emptyWhiteboard(), 'Un\n\n  Deux \r\nTrois\n', 0, 0);
    expect(made).toMatchObject({ ok: true, selection: ['n1', 'n2', 'n3'] });
    expect(ok(made).nodes.map((n) => n.label)).toEqual(['Un', 'Deux', 'Trois']);
    expect(addNotes(emptyWhiteboard(), ' \n', 0, 0)).toMatchObject({ ok: false });
    expect(addNotes(emptyWhiteboard(), 'x\n'.repeat(101), 0, 0)).toMatchObject({ ok: false });
    const voted = ok(voteNote(ok(voteNote(ok(voteNote(ok(made), 'n1', 1)), 'n2', 1)), 'n2', 1));
    expect(voteRanking(voted).map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(ok(clearVotes(voted))).toEqual(ok(made));
  });
});

it('texte collé dans un champ de plusieurs lignes : les lignes restent', () => {
  expect(plainLines('Un\r\nDeux\tbis\u2028Trois')).toBe('Un\nDeux bis\nTrois');
});

describe('D-592 — notes changées en tâches', () => {
  it('une création par note libre, puis une seule version avec les liens ; un échec arrête tout', async () => {
    const m = ok(setNoteItem(board([0, 0], [300, 0], [600, 0]), 'n3', 'deja'));
    const calls: string[] = [];
    let saved: WhiteboardModel | null = null;
    const call = async (method: string, params: unknown) => {
      calls.push(method);
      if (method === 'items.create') return { id: `i${calls.length}`, ref: `T-${calls.length}` };
      saved = (params as { content: WhiteboardModel }).content;
      return { versions: [{ version: 1, id: 'v1' }, { version: 2, id: 'v2' }] };
    };
    const p = { projectId: 'p', documentId: 'd', baseVersion: 1, baseVersionId: 'v1', model: m, ids: ['n1', 'n2', 'n3'], typeKey: 'action' };
    expect(await runTasksFromNotes(call, p)).toMatchObject({ refs: ['T-1', 'T-2'], version: 2, versionId: 'v2' });
    expect(calls).toEqual(['items.create', 'items.create', 'documents.saveDiagramVersion']);
    expect(saved!.nodes.map((n) => n.itemId)).toEqual(['i1', 'i2', 'deja']);
    await expect(runTasksFromNotes(async () => { throw new Error('non'); }, p)).rejects.toThrow('non');
    await expect(runTasksFromNotes(call, { ...p, ids: ['n3'] })).rejects.toThrow(/Aucune note libre/);
    expect(noteTitle('Un\n\nDeux')).toBe('Un – Deux');
  });
});
