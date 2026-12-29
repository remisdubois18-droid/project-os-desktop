/**
 * TABLEAU-BLANC TB-3 (R9) — une seule règle de libellé pour la carte d'idées, la procédure et les formes du tableau blanc
 * (`labelProblem` de `model-rules.ts`) : 300 **signes** au plus (un caractère hors du plan de base compte pour un, comme
 * dans l'écrivain SVG), ni saut de ligne ni caractère de contrôle. Les messages sont ceux d'avant, au mot près.
 *
 * Effet nommé : un libellé de 300 signes hors du plan de base (600 unités UTF-16), refusé avant TB-3, est admis.
 * La note du tableau blanc garde sa règle propre (`noteTextProblem`, essai `tableau-blanc-1-note-lignes`).
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram, DIAGRAM_LIMITS } from '../../src/core/diagrams';
import { PosError } from '../../src/core/contracts/errors';

const FACE = '😀';
const TOO_LONG = 'libellé de plus de 300 caractères.';
const CONTROL = 'le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.';

/** Chaque porteur d'un libellé sur une ligne : préfixe du message et valeur qui le porte. */
const CARRIERS: [string, string, (label: string) => unknown][] = [
  ['carte d’idées, nœud', 'Nœud', (label) => ({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'a', label, x: 0, y: 0 }], edges: [] })],
  ['carte d’idées, lien', 'Lien', (label) => ({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 0, y: 0 }], edges: [{ from: 'a', to: 'b', label }] })],
  ['procédure, étape', 'Nœud', (label) => ({ schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'a', label, shape: 'step', x: 0, y: 0 }], edges: [] })],
  ['procédure, couloir', 'Couloir', (label) => ({ schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'a', label: 'A', x: 0, y: 0, lane: 'l1' }], edges: [], lanes: [{ id: 'l1', label }] })],
  ['tableau blanc, rectangle', 'Élément', (label) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label, shape: 'rect', x: 0, y: 0 }], edges: [], strokes: [] })],
  ['tableau blanc, ellipse', 'Élément', (label) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label, shape: 'ellipse', x: 0, y: 0 }], edges: [], strokes: [] })],
  ['tableau blanc, losange', 'Élément', (label) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label, shape: 'diamond', x: 0, y: 0 }], edges: [], strokes: [] })],
  ['tableau blanc, texte', 'Élément', (label) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label, shape: 'text', x: 0, y: 0 }], edges: [], strokes: [] })],
  ['tableau blanc, flèche', 'Flèche', (label) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label: 'A', shape: 'rect', x: 0, y: 0 }, { id: 'b', label: 'B', shape: 'rect', x: 0, y: 0 }], edges: [{ from: 'a', to: 'b', label }], strokes: [] })],
];

const refusalOf = (value: unknown): string => {
  try {
    checkDiagram(value);
  } catch (e) {
    if (PosError.is(e)) return e.message;
    throw e;
  }
  return '';
};

describe.each(CARRIERS)('TB-3, R9 — libellé compté en signes : %s', (_name, what, make) => {
  it('la borne est de 300', () => {
    expect(DIAGRAM_LIMITS.labelChars).toBe(300);
  });

  it('300 caractères ordinaires admis, 301 refusés (comme avant)', () => {
    expect(refusalOf(make('x'.repeat(300)))).toBe('');
    expect(refusalOf(make('x'.repeat(301)))).toBe(`Schéma refusé : ${what} : ${TOO_LONG}`);
  });

  it('300 signes hors du plan de base (600 unités) admis ; 301 refusés avec le même message', () => {
    expect(FACE.repeat(300)).toHaveLength(600);
    expect(refusalOf(make(FACE.repeat(300)))).toBe('');
    expect(refusalOf(make(FACE.repeat(301)))).toBe(`Schéma refusé : ${what} : ${TOO_LONG}`);
  });

  it('un caractère hors du plan de base en 300e position est compté pour un', () => {
    const at300 = `${'x'.repeat(299)}${FACE}`;
    expect(at300).toHaveLength(301);
    expect(refusalOf(make(at300))).toBe('');
    expect(refusalOf(make(`${'x'.repeat(300)}${FACE}`))).toBe(`Schéma refusé : ${what} : ${TOO_LONG}`);
    // Mélange : 150 signes ordinaires et 150 hors du plan de base (450 unités) admis ; un de plus refusé.
    expect(refusalOf(make(`${'x'.repeat(150)}${FACE.repeat(150)}`))).toBe('');
    expect(refusalOf(make(`${'x'.repeat(151)}${FACE.repeat(150)}`))).toBe(`Schéma refusé : ${what} : ${TOO_LONG}`);
  });

  it('un libellé géant est refusé (sans dépendre de son contenu)', () => {
    expect(refusalOf(make('x'.repeat(1_000_000)))).toBe(`Schéma refusé : ${what} : ${TOO_LONG}`);
    expect(refusalOf(make(FACE.repeat(500_000)))).toBe(`Schéma refusé : ${what} : ${TOO_LONG}`);
  });

  it.each([
    ['saut de ligne', 'a\nb'],
    ['retour chariot', 'a\rb'],
    ['tabulation', 'a\tb'],
    ['sonnerie', 'a\u0007b'],
    ['caractère nul', 'a\u0000b'],
    ['contrôle C1', 'a\u0085b'],
    ['séparateur de ligne Unicode', 'a\u2028b'],
    ['séparateur de paragraphe Unicode', 'a\u2029b'],
  ])('contrôle et saut de ligne refusés comme avant : %s', (_case, label) => {
    // D-1086 : une forme ou un texte du tableau blanc admet plusieurs lignes, dans un format à lui.
    if (what === 'Élément' && label === 'a\nb') return expect(refusalOf(make(label))).toMatch(/s’écrit en version 5/);
    expect(refusalOf(make(label))).toBe(`Schéma refusé : ${what} : ${CONTROL}`);
  });

  it('une valeur qui n’est pas un texte est refusée par son message', () => {
    expect(refusalOf(make(42 as never))).toBe(`Schéma refusé : ${what} : texte attendu.`);
  });
});

describe('TB-3, R9 — la note garde sa règle propre', () => {
  const note = (label: string) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label, shape: 'note', x: 0, y: 0 }], edges: [], strokes: [] });

  it('une note de 301 signes sur plusieurs lignes est admise ; sa borne est de 2 000 signes', () => {
    expect(refusalOf(note(`${'x'.repeat(200)}\n${'y'.repeat(200)}`))).toBe('');
    expect(refusalOf(note(FACE.repeat(2000)))).toBe('');
    expect(refusalOf(note(FACE.repeat(2001)))).toBe('Schéma refusé : Note : texte de plus de 2000 signes.');
  });
});
