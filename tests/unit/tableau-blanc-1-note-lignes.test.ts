/**
 * TABLEAU-BLANC TB-1 — note sur plusieurs lignes (réponse D-263) : borne propre aux notes (2 000 signes, 30 lignes, `\n`
 * seul). La règle des libellés (aucun saut de ligne) ne change ni pour les formes, les textes et les flèches du tableau
 * blanc, ni pour la carte d'idées et la procédure.
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram } from '../../src/core/diagrams';
import { checkWhiteboard, noteTextProblem, WHITEBOARD_LIMITS, whiteboardModelSchema } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardOutline } from '../../src/core/diagrams/whiteboard-outline';
import { whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';

const note = (label: unknown) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'e1', label, shape: 'note', x: 0, y: 0 }], edges: [], strokes: [] });
const shaped = (shape: string, label: string) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'e1', label, shape, x: 0, y: 0 }], edges: [], strokes: [] });
const lines = (n: number) => Array.from({ length: n }, (_, k) => `ligne ${k + 1}`).join('\n');
const refused = (value: unknown, message: RegExp) => {
  expect(() => checkWhiteboard(value)).toThrowError(message);
  expect(whiteboardModelSchema.safeParse(value).success).toBe(false);
};

describe('TB-1 — note sur plusieurs lignes', () => {
  it('30 lignes acceptées, 31 refusées', () => {
    expect(WHITEBOARD_LIMITS.noteLines).toBe(30);
    expect(checkWhiteboard(note(lines(30))).nodes[0]!.label.split('\n')).toHaveLength(30);
    refused(note(lines(31)), /^Schéma refusé : Note : plus de 30 lignes\.$/);
  });

  it('2 000 signes acceptés, 2 001 refusés ; les sauts de ligne comptent ; un caractère hors du plan de base compte pour un', () => {
    expect(WHITEBOARD_LIMITS.noteChars).toBe(2000);
    expect(checkWhiteboard(note('x'.repeat(2000))).nodes[0]!.label).toHaveLength(2000);
    refused(note('x'.repeat(2001)), /^Schéma refusé : Note : texte de plus de 2000 signes\.$/);
    expect(checkWhiteboard(note(`${'x'.repeat(999)}\n${'y'.repeat(1000)}`)).nodes[0]!.label).toHaveLength(2000);
    refused(note(`${'x'.repeat(1000)}\n${'y'.repeat(1000)}`), /plus de 2000 signes/);
    expect(Array.from(checkWhiteboard(note('😀'.repeat(2000))).nodes[0]!.label)).toHaveLength(2000);
    refused(note('😀'.repeat(2001)), /plus de 2000 signes/);
    // Un texte géant est refusé à sa longueur, sans être parcouru signe par signe.
    refused(note('x'.repeat(3_000_000)), /plus de 2000 signes/);
  });

  it.each([
    ['retour chariot seul', 'a\rb', /^Schéma refusé : Note : retour chariot refusé \(seul le saut de ligne simple sépare les lignes\)\.$/],
    ['retour chariot et saut de ligne (Windows)', 'a\r\nb', /Note : retour chariot refusé/],
    ['séparateur de ligne U+2028', 'a\u2028b', /^Schéma refusé : Note : séparateur de ligne Unicode refusé \(seul le saut de ligne simple sépare les lignes\)\.$/],
    ['séparateur de paragraphe U+2029', 'a\u2029b', /Note : séparateur de ligne Unicode refusé/],
    ['tabulation', 'a\tb', /^Schéma refusé : Note : tabulation refusée\.$/],
    ['caractère nul', 'a\u0000b', /^Schéma refusé : Note : caractère de contrôle refusé\.$/],
    ['tabulation verticale', 'a\u000bb', /Note : caractère de contrôle refusé/],
    ['saut de page', 'a\u000cb', /Note : caractère de contrôle refusé/],
    ['échappement', 'a\u001bb', /Note : caractère de contrôle refusé/],
    ['contrôle C1 (saut de ligne U+0085)', 'a\u0085b', /Note : caractère de contrôle refusé/],
    ['effacement', 'a\u007fb', /Note : caractère de contrôle refusé/],
    ['ligne vide en tête', '\na', /^Schéma refusé : Note : ligne vide en tête ou en fin\.$/],
    ['ligne vide en fin', 'a\n', /Note : ligne vide en tête ou en fin/],
    ['saut de ligne seul', '\n', /Note : ligne vide en tête ou en fin/],
    ['texte qui n’est pas un texte', ['a', 'b'], /texte attendu/],
  ])('%s : refus nommé', (_name, label, message) => refused(note(label), message));

  it('rien n’est corrigé en silence : la note acceptée est rendue à l’identique', () => {
    for (const label of ['', 'une ligne', 'a\nb', 'a\n\nb', '  retrait gardé\nfin  ', 'é\nà\nœ']) expect(checkWhiteboard(note(label)).nodes[0]!.label).toBe(label);
  });

  it('`<script>` sur deux lignes : gardé en texte', () => {
    const label = '<script>\nalert(1)</script>';
    expect(checkWhiteboard(note(label)).nodes[0]!.label).toBe(label);
  });

  it('la règle d’une note est une fonction du noyau (l’écran la réemploie)', () => {
    expect(noteTextProblem('a\nb')).toBeNull();
    expect(noteTextProblem('')).toBeNull();
    expect(noteTextProblem('a\tb')).toBe('Note : tabulation refusée.');
    expect(noteTextProblem('a\n')).toBe('Note : ligne vide en tête ou en fin.');
  });
});

describe('TB-1 — la règle des libellés ne change pas ailleurs', () => {
  it.each(['rect', 'ellipse', 'diamond', 'text'])('plusieurs lignes dans un élément « %s » (D-1086) : format 5, mêmes règles qu’une note', (shape) => {
    refused(shaped(shape, 'a\nb'), /ce tableau blanc s’écrit en version 5/);
    const lines = (label: string) => ({ ...shaped(shape, label), schemaVersion: 5 });
    const model = checkWhiteboard(lines('a\nb'));
    expect(model.nodes[0]!.label).toBe('a\nb');
    expect(whiteboardSvg(model).svg).toMatch(/>a<\/tspan><tspan[^>]*>b</);
    expect(whiteboardOutline(model)).toMatch(/ : a\n {2}b/);
    refused(lines('ab'), /ce tableau blanc s’écrit en version 2/);
    refused(lines('a\n'), /Élément : ligne vide en tête ou en fin/);
    refused(lines('a\r\nb'), /Élément : retour chariot refusé/);
    refused(lines(`${'x'.repeat(300)}\nb`), /Élément : texte de plus de 300 signes/);
    refused(shaped(shape, 'a\u2028b'), /ni saut de ligne ni caractère de contrôle/);
    refused(shaped(shape, 'x'.repeat(301)), /plus de 300 caractères/);
  });

  it('saut de ligne refusé dans le libellé d’une flèche', () => {
    const value = { schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label: 'A', shape: 'note', x: 0, y: 0 }, { id: 'b', label: 'B', shape: 'note', x: 0, y: 0 }], edges: [{ from: 'a', to: 'b', label: 'oui\nnon' }], strokes: [] };
    refused(value, /^Schéma refusé : Flèche : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle\.$/);
  });

  it('saut de ligne toujours refusé dans un libellé de carte d’idées et de procédure (`model.ts` inchangé)', () => {
    for (const kind of ['mindmap', 'procedure']) {
      expect(() => checkDiagram({ schemaVersion: 1, kind, nodes: [{ id: 'n1', label: 'a\nb', x: 0, y: 0 }], edges: [] })).toThrowError(/ni saut de ligne ni caractère de contrôle/);
    }
  });
});
