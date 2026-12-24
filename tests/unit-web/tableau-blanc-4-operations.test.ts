/**
 * TABLEAU-BLANC TB-4 — opérations pures du tableau blanc (`features/diagrams/whiteboard-ops.ts`). Chaque geste rend un
 * modèle **revalidé par le noyau** (`checkWhiteboard`) ou un refus dit avec la phrase du noyau (sans le préfixe
 * « Schéma refusé : ») ; le modèle reçu n'est jamais modifié ; le modèle rendu est `next` (copie superficielle), jamais la
 * copie neuve du noyau.
 */
import { describe, expect, it } from 'vitest';
import { checkWhiteboard, DIAGRAM_LIMITS, WHITEBOARD_LIMITS, type WhiteboardModel } from '../../src/core/diagrams';
import {
  addElement,
  addStroke,
  cleanNoteText,
  eraseStroke,
  linkElements,
  moveElement,
  placeElement,
  removeElement,
  renameElement,
  resizeElement,
  setArrowLabel,
  setElementColor,
  setNoteItem,
  unlinkElements,
  type WhiteboardOpResult,
} from '../../src/renderer/features/diagrams/whiteboard-ops';
import { sampleWhiteboard, strokePoints } from '../fixtures/tableau-blanc/models';

const ok = (r: WhiteboardOpResult) => {
  if (!r.ok) throw new Error(`refus inattendu : ${r.message}`);
  return r;
};
const ko = (r: WhiteboardOpResult) => {
  if (r.ok) throw new Error('accord inattendu');
  return r.message;
};
const node = (m: WhiteboardModel, id: string) => m.nodes.find((n) => n.id === id)!;
const frozen = () => {
  const m = sampleWhiteboard();
  return { m, before: JSON.stringify(m) };
};

describe('TABLEAU-BLANC TB-4 — formes, notes et textes', () => {
  it('ajoute chaque forme, revalidée ; le modèle reçu ne change pas ; l’élément ajouté est choisi', () => {
    for (const shape of ['rect', 'ellipse', 'diamond', 'note', 'text'] as const) {
      const { m, before } = frozen();
      const r = ok(addElement(m, 'x1', shape, 40.4, -20.6, shape === 'note' ? 'Ligne 1\nLigne 2' : 'Bonjour'));
      expect(JSON.stringify(m)).toBe(before);
      expect(r.selected).toBe('x1');
      expect(node(r.model, 'x1')).toEqual({ id: 'x1', label: shape === 'note' ? 'Ligne 1\nLigne 2' : 'Bonjour', shape, x: 40, y: -21 });
      expect(checkWhiteboard(r.model)).toEqual(r.model);
      expect(r.message).toContain('ajouté');
    }
  });

  it('libellé d’une forme ou d’un texte : une ligne (cleanLabel) ; note : lignes gardées, lignes vides des bouts retirées par l’écran', () => {
    const m = sampleWhiteboard();
    expect(node(ok(addElement(m, 'x1', 'rect', 0, 0, '  A\nB\tC  ')).model, 'x1').label).toBe('A B C');
    expect(node(ok(addElement(m, 'x1', 'text', 0, 0, 'A B')).model, 'x1').label).toBe('A B');
    expect(node(ok(addElement(m, 'x1', 'note', 0, 0, '\n \nA\n\nB\n  \n')).model, 'x1').label).toBe('A\n\nB');
    expect(cleanNoteText('\n\n')).toBe('');
  });

  it('note : la règle du noyau s’applique telle quelle (31 lignes, retour chariot, tabulation refusés, phrase du noyau)', () => {
    const m = sampleWhiteboard();
    expect(ko(addElement(m, 'x1', 'note', 0, 0, Array.from({ length: 31 }, (_, k) => `l${k}`).join('\n')))).toBe(`Note : plus de ${WHITEBOARD_LIMITS.noteLines} lignes.`);
    expect(ok(addElement(m, 'x1', 'note', 0, 0, Array.from({ length: 30 }, (_, k) => `l${k}`).join('\n'))).ok).toBe(true);
    expect(ko(addElement(m, 'x1', 'note', 0, 0, 'A\r\nB'))).toMatch(/^Note : retour chariot refusé/);
    expect(ko(addElement(m, 'x1', 'note', 0, 0, 'A\tB'))).toBe('Note : tabulation refusée.');
    expect(ko(addElement(m, 'x1', 'note', 0, 0, 'x'.repeat(WHITEBOARD_LIMITS.noteChars + 1)))).toBe(`Note : texte de plus de ${WHITEBOARD_LIMITS.noteChars} signes.`);
  });

  it('identifiant : en double, déjà porté par un tracé, ou invalide → refus du noyau, rien ne change', () => {
    const m = sampleWhiteboard();
    expect(ko(addElement(m, 'e1', 'rect', 0, 0, 'A'))).toBe('Élément « e1 » en double.');
    expect(ko(addElement(m, 't1', 'rect', 0, 0, 'A'))).toBe('Tracé « t1 » : identifiant déjà porté par un élément.');
    expect(ko(addElement(m, 'é', 'rect', 0, 0, 'A'))).toMatch(/^Élément : identifiant invalide/);
  });

  it('position hors des bornes ou non finie : refusée (noyau, ou position non valide)', () => {
    const m = sampleWhiteboard();
    expect(ko(addElement(m, 'x1', 'rect', DIAGRAM_LIMITS.coord + 1, 0, 'A'))).toMatch(/^Élément : position hors des bornes/);
    expect(ko(addElement(m, 'x1', 'rect', Number.NaN, 0, 'A'))).toBe('Position non valide.');
    expect(ko(placeElement(m, 'e1', 0, Number.POSITIVE_INFINITY))).toBe('Position non valide.');
    expect(ko(placeElement(m, 'e1', -DIAGRAM_LIMITS.coord - 1, 0))).toMatch(/^Élément : position hors des bornes/);
  });

  it('nombre d’éléments : la borne du noyau (2 000) refuse le 2 001e', () => {
    const base: WhiteboardModel = { ...sampleWhiteboard(), edges: [], nodes: Array.from({ length: DIAGRAM_LIMITS.nodes }, (_, k) => ({ id: `n${k}`, label: '', shape: 'rect' as const, x: 0, y: 0 })) };
    expect(ko(addElement(base, 'z', 'rect', 0, 0, ''))).toBe(`Tableau blanc : plus de ${DIAGRAM_LIMITS.nodes} éléments.`);
  });

  it('renommer, déplacer, poser, redimensionner, colorer ; inchangé et introuvable dits', () => {
    const m = sampleWhiteboard();
    expect(node(ok(renameElement(m, 'e1', 'Guichet')).model, 'e1').label).toBe('Guichet');
    expect(node(ok(renameElement(m, 'e4', 'Une\nDeux\n')).model, 'e4').label).toBe('Une\nDeux');
    expect(ko(renameElement(m, 'e1', 'Accueil'))).toBe('Texte inchangé.');
    expect(ko(renameElement(m, 'zz', 'A'))).toBe('Élément introuvable.');
    const moved = ok(moveElement(m, 'e2', 20, 0));
    expect(node(moved.model, 'e2')).toMatchObject({ x: 320, y: 0 });
    expect(moved.message).toContain('vers la droite');
    expect(node(ok(placeElement(m, 'e2', 10.6, 20.4)).model, 'e2')).toMatchObject({ x: 11, y: 20 });
    const resized = ok(resizeElement(m, 'e3', { x: 290.4, y: 190, w: 240.6, h: 120 }));
    expect(node(resized.model, 'e3')).toMatchObject({ x: 290, y: 190, w: 241, h: 120 });
    expect(ko(resizeElement(m, 'e3', { x: 0, y: 0, w: DIAGRAM_LIMITS.minSize - 1, h: 50 }))).toMatch(/^Élément : taille hors des bornes/);
    expect(ko(resizeElement(m, 'e3', { x: 0, y: 0, w: 50, h: DIAGRAM_LIMITS.maxSize + 1 }))).toMatch(/^Élément : taille hors des bornes/);
    expect(node(ok(setElementColor(m, 'e1', 'green')).model, 'e1').color).toBe('green');
    expect('color' in node(ok(setElementColor(m, 'e2', null)).model, 'e2')).toBe(false);
    expect(ko(setElementColor(m, 'e1', 'pink' as never))).toBe('Élément : couleur inconnue (liste fermée).');
  });

  it('supprimer un élément retire ses flèches ; les tracés restent les mêmes objets', () => {
    const m = sampleWhiteboard();
    const r = ok(removeElement(m, 'e2'));
    expect(r.model.nodes.map((n) => n.id)).toEqual(['e1', 'e3', 'e4', 'e5']);
    expect(r.model.edges).toEqual([]);
    expect(r.model.strokes).toBe(m.strokes);
    expect(ko(removeElement(m, 'zz'))).toBe('Élément introuvable.');
  });
});

describe('TABLEAU-BLANC TB-4 — flèches entre deux éléments', () => {
  it('relier, libellé, délier ; vers soi-même, en double, absent : refusés', () => {
    const m = sampleWhiteboard();
    const linked = ok(linkElements(m, 'e4', 'e1'));
    expect(linked.model.edges).toContainEqual({ from: 'e4', to: 'e1' });
    expect(ok(linkElements(m, 'e4', 'e1', ' oui\n ')).model.edges).toContainEqual({ from: 'e4', to: 'e1', label: 'oui' });
    expect(ko(linkElements(m, 'e1', 'e1'))).toBe('Un élément ne se relie pas à lui-même.');
    expect(ko(linkElements(m, 'e1', 'e2'))).toContain('déjà reliés');
    expect(ko(linkElements(m, 'e1', 'zz'))).toBe('Élément introuvable.');
    expect(ok(setArrowLabel(m, 'e1', 'e2', 'puis')).model.edges[0]).toEqual({ from: 'e1', to: 'e2', label: 'puis' });
    expect(ok(setArrowLabel(m, 'e2', 'e3', '')).model.edges[1]).toEqual({ from: 'e2', to: 'e3' });
    expect(ok(unlinkElements(m, 'e1', 'e2')).model.edges).toEqual([{ from: 'e2', to: 'e3', label: 'ensuite' }]);
    expect(ko(unlinkElements(m, 'e3', 'e1'))).toBe('Aucune flèche entre ces deux éléments.');
  });
});

describe('TABLEAU-BLANC TB-4 — note reliée à une tâche', () => {
  it('une note se relie et se délie ; une forme est refusée par le noyau ; seul l’identifiant est rangé', () => {
    const m = sampleWhiteboard();
    expect(node(ok(setNoteItem(m, 'e4', 'tache-42')).model, 'e4').itemId).toBe('tache-42');
    expect('itemId' in node(ok(setNoteItem(m, 'e4', null)).model, 'e4')).toBe(false);
    expect(ko(setNoteItem(m, 'e1', 'tache-42'))).toBe('Élément « e1 » : seule une note peut désigner une tâche.');
    expect(ko(setNoteItem(m, 'e4', 'tâche invalide'))).toBe('Élément : identifiant de tâche invalide.');
  });
});

describe('TABLEAU-BLANC TB-4 — tracés', () => {
  it('ajoute un tracé validé ; les autres tracés gardent leur identité ; effacer retire le tracé entier', () => {
    const m = sampleWhiteboard();
    const r = ok(addStroke(m, 't3', [0, 0, 10.5, 10], 'blue', 'thick', true));
    expect(r.model.strokes.at(-1)).toEqual({ id: 't3', color: 'blue', width: 'thick', points: [0, 0, 10.5, 10], arrow: true });
    expect(r.model.strokes[0]).toBe(m.strokes[0]);
    expect(r.model.nodes).toBe(m.nodes);
    const erased = ok(eraseStroke(r.model, ['t1']));
    expect(erased.model.strokes.map((s) => s.id)).toEqual(['t2', 't3']);
    expect(erased.model.strokes[0]).toBe(m.strokes[1]);
    expect(ko(eraseStroke(m, ['zz']))).toBe('Tracé introuvable.');
  });

  it('un tracé non arrondi, ou au-delà d’une borne, est refusé avec la phrase du noyau et n’est jamais rangé', () => {
    const m = sampleWhiteboard();
    expect(ko(addStroke(m, 't3', [0, 0, 1.25, 1], 'blue', 'thin'))).toBe('Tracé « t3 » : point 2 : position non arrondie au dixième.');
    expect(ko(addStroke(m, 't3', strokePoints(WHITEBOARD_LIMITS.pointsPerStroke + 1), 'blue', 'thin'))).toBe(`Tracé « t3 » : plus de ${WHITEBOARD_LIMITS.pointsPerStroke} points.`);
    // Total : 20 tracés de 5 000 points (100 000 en tout), un point de plus est de trop.
    const full: WhiteboardModel = { ...m, strokes: Array.from({ length: 20 }, (_, k) => ({ id: `s${k}`, color: 'neutral' as const, width: 'thin' as const, points: strokePoints(WHITEBOARD_LIMITS.pointsPerStroke, k) })) };
    expect(ko(addStroke(full, 'x', [0, 0, 1, 1], 'blue', 'thin'))).toBe(`Tableau blanc : plus de ${WHITEBOARD_LIMITS.totalPoints} points en tout.`);
    // Nombre de tracés : 2 000 au plus.
    const many: WhiteboardModel = { ...m, strokes: Array.from({ length: WHITEBOARD_LIMITS.strokes }, (_, k) => ({ id: `s${k}`, color: 'neutral' as const, width: 'thin' as const, points: [0, 0, 1, 1] })) };
    expect(ko(addStroke(many, 'x', [0, 0, 1, 1], 'blue', 'thin'))).toBe(`Tableau blanc : plus de ${WHITEBOARD_LIMITS.strokes} tracés.`);
  });

  it('un geste refusé ne change rien et ne rend aucun modèle', () => {
    const { m, before } = frozen();
    const r = addStroke(m, 't1', [0, 0, 1, 1], 'blue', 'thin');
    expect(r).toEqual({ ok: false, message: 'Tracé « t1 » en double.' });
    expect(JSON.stringify(m)).toBe(before);
  });
});

describe('TABLEAU-BLANC TB-4 — modèle rendu', () => {
  it('le modèle rendu n’est pas la copie neuve du noyau : éléments non touchés gardés par référence', () => {
    const m = sampleWhiteboard();
    const r = ok(moveElement(m, 'e2', 0, 20));
    expect(r.model.nodes[0]).toBe(m.nodes[0]);
    expect(r.model.edges).toBe(m.edges);
    expect(r.model.strokes).toBe(m.strokes);
  });

  it('chaque opération revalide : un modèle reçu déjà invalide reste refusé (rien n’est rangé sans le noyau)', () => {
    const bad = { ...sampleWhiteboard(), strokes: [{ id: 't1', color: 'blue', width: 'thin', points: [0, 0, Number.NaN, 1] }] } as WhiteboardModel;
    expect(ko(moveElement(bad, 'e1', 20, 0))).toBe('Tracé « t1 » : point 2 : nombre fini attendu.');
    const badNode = { ...sampleWhiteboard(), nodes: [...sampleWhiteboard().nodes, { id: 'e9', label: '<b>\n', shape: 'rect', x: 0, y: 0 }] } as WhiteboardModel;
    expect(ko(eraseStroke(badNode, ['t1']))).toBe('Élément : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.');
  });
});
