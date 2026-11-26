/**
 * TABLEAU-BLANC, relance 1 (règle CH-12) — parité, tant que les aides ne sont pas partagées (demandes TB-D8 et TB-D9, premier
 * geste de TB-3) : `whiteboard-model.ts` réécrit des aides privées de `model.ts`, `whiteboard-svg.ts` réécrit trois mesures
 * de `svg-writer.ts`. Ces essais présentent le même défaut, ou le même dessin, des deux côtés et exigent le même résultat :
 * une dérive d'un seul côté les rend rouges.
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram, diagramSvg } from '../../src/core/diagrams';
import { PosError } from '../../src/core/contracts/errors';
import { checkWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';

type Extra = Record<string, unknown>;

/** Carte d'idées et tableau blanc faits des mêmes éléments (un rectangle du tableau blanc pour un nœud de la carte). */
const mindmap = (nodes: Extra[], edges: Extra[] = []) => ({ schemaVersion: 1, kind: 'mindmap', nodes, edges });
const whiteboard = (nodes: Extra[], edges: Extra[] = []) => ({ schemaVersion: 2, kind: 'whiteboard', nodes: nodes.map((n) => ({ shape: 'rect', ...n })), edges, strokes: [] });
const base = (extra: Extra = {}): Extra => ({ id: 'a', label: 'A', x: 0, y: 0, ...extra });

/** Message du refus, ou `null` si la valeur est admise. */
function refusalOf(check: (value: unknown) => unknown, value: unknown): string | null {
  try {
    check(value);
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(PosError);
    expect((error as PosError).code).toBe('VALIDATION');
    return (error as PosError).message;
  }
}

/** Message sans « Schéma refusé : » ni le nom de l'objet (`prefix`), exigé en tête. */
function bare(message: string | null, prefix: string): string {
  expect(message).not.toBeNull();
  const start = `Schéma refusé : ${prefix}`;
  expect(message!.startsWith(start), `« ${message} » devrait commencer par « ${start} »`).toBe(true);
  return message!.slice(start.length);
}

describe('TB relance 1, CH-12 — même défaut, même message que le modèle des schémas', () => {
  it('les deux modèles de départ sont admis (sans quoi la comparaison ne prouverait rien)', () => {
    expect(refusalOf(checkDiagram, mindmap([base()]))).toBeNull();
    expect(refusalOf(checkWhiteboard, whiteboard([base()]))).toBeNull();
  });

  const nodeDefects: [string, Extra, string][] = [
    ['identifiant hostile', { id: '"/><script>' }, ' : identifiant invalide (lettres sans accent, chiffres, « _ » ou « - », 40 signes au plus).'],
    ['identifiant de 41 signes', { id: 'a'.repeat(41) }, ' : identifiant invalide (lettres sans accent, chiffres, « _ » ou « - », 40 signes au plus).'],
    ['identifiant qui n’est pas un texte', { id: 5 }, ' : identifiant attendu.'],
    ['position non finie (NaN)', { x: Number.NaN }, ' : nombre attendu.'],
    ['position non finie (infini)', { y: Number.POSITIVE_INFINITY }, ' : nombre attendu.'],
    ['position en chaîne', { x: '5' }, ' : nombre attendu.'],
    ['position hors borne', { x: 100_000.5 }, ' : position hors des bornes (entre -100000 et 100000).'],
    ['position hors borne, négative', { y: -1e9 }, ' : position hors des bornes (entre -100000 et 100000).'],
    ['largeur sous la borne', { w: 19 }, ' : taille hors des bornes (entre 20 et 2000).'],
    ['hauteur au-delà de la borne', { h: 2001 }, ' : taille hors des bornes (entre 20 et 2000).'],
    ['taille non finie', { w: Number.NaN }, ' : nombre attendu.'],
    ['caractère de contrôle dans le libellé', { label: 'A\u0001B' }, ' : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.'],
    ['saut de ligne dans le libellé', { label: 'A\nB' }, ' : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.'],
    ['séparateur de ligne Unicode dans le libellé', { label: 'A B' }, ' : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.'],
    ['libellé de 301 caractères', { label: 'x'.repeat(301) }, ' : libellé de plus de 300 caractères.'],
    ['libellé qui n’est pas un texte', { label: 5 }, ' : texte attendu.'],
    ['identifiant de tâche hostile', { itemId: '<img src=x>' }, ' : identifiant de tâche invalide.'],
    ['identifiant de tâche avec une espace', { itemId: 'a b' }, ' : identifiant de tâche invalide.'],
    ['identifiant de tâche de 65 signes', { itemId: 'a'.repeat(65) }, ' : identifiant de tâche invalide.'],
    ['identifiant de tâche qui n’est pas un texte', { itemId: 5 }, ' : identifiant de tâche attendu.'],
    ['couleur hors liste', { color: '#ff0000' }, ' : couleur inconnue (liste fermée).'],
    ['champ inconnu', { style: 'x' }, ' : champ inconnu « style ».'],
  ];

  it.each(nodeDefects)('élément (rectangle) et nœud : %s', (_name, defect, written) => {
    const fromDiagram = bare(refusalOf(checkDiagram, mindmap([base(defect)])), 'Nœud');
    const fromWhiteboard = bare(refusalOf(checkWhiteboard, whiteboard([base(defect)])), 'Élément');
    expect(fromWhiteboard).toBe(fromDiagram);
    // Écrit à la main aussi : les deux côtés ne peuvent pas dériver ensemble sans que l'essai le voie.
    expect(fromWhiteboard).toBe(written);
  });

  const edgeDefects: [string, Extra, string, string, string][] = [
    ['départ hostile', { from: '<a>', to: 'b' }, 'Lien (départ)', 'Flèche (départ)', ' : identifiant invalide (lettres sans accent, chiffres, « _ » ou « - », 40 signes au plus).'],
    ['arrivée qui n’est pas un texte', { from: 'a', to: 7 }, 'Lien (arrivée)', 'Flèche (arrivée)', ' : identifiant attendu.'],
    ['caractère de contrôle dans le libellé', { from: 'a', to: 'b', label: 'x\u0007' }, 'Lien', 'Flèche', ' : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.'],
    ['libellé de 301 caractères', { from: 'a', to: 'b', label: 'x'.repeat(301) }, 'Lien', 'Flèche', ' : libellé de plus de 300 caractères.'],
    ['champ inconnu', { from: 'a', to: 'b', href: 'x' }, 'Lien', 'Flèche', ' : champ inconnu « href ».'],
  ];

  it.each(edgeDefects)('flèche et lien : %s', (_name, edge, diagramPrefix, whiteboardPrefix, written) => {
    const nodes = [base(), base({ id: 'b', x: 300 })];
    const fromDiagram = bare(refusalOf(checkDiagram, mindmap(nodes, [edge])), diagramPrefix);
    const fromWhiteboard = bare(refusalOf(checkWhiteboard, whiteboard(nodes, [edge])), whiteboardPrefix);
    expect(fromWhiteboard).toBe(fromDiagram);
    expect(fromWhiteboard).toBe(written);
  });

  it('écart voulu, nommé : une note dit son propre refus du caractère de contrôle (et admet le saut de ligne, D-263)', () => {
    const note = (label: string) => whiteboard([base({ shape: 'note', label })]);
    expect(refusalOf(checkWhiteboard, note('A\u0001B'))).toBe('Schéma refusé : Note : caractère de contrôle refusé.');
    expect(refusalOf(checkDiagram, mindmap([base({ label: 'A\u0001B' })]))).toBe('Schéma refusé : Nœud : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.');
    expect(refusalOf(checkWhiteboard, note('A\nB'))).toBeNull();
    // Borne du texte : 300 caractères pour un libellé, 2 000 signes pour une note.
    expect(refusalOf(checkWhiteboard, note('x'.repeat(301)))).toBeNull();
    expect(refusalOf(checkWhiteboard, note('x'.repeat(2001)))).toBe('Schéma refusé : Note : texte de plus de 2000 signes.');
  });

  it('écart voulu, nommé : un refus de structure parle d’« élément » et de « flèche », pas de « nœud » ni de « lien »', () => {
    expect(refusalOf(checkWhiteboard, whiteboard([base(), base()]))).toBe('Schéma refusé : Élément « a » en double.');
    expect(refusalOf(checkDiagram, mindmap([base(), base()]))).toBe('Schéma refusé : Nœud « a » en double.');
  });
});

describe('TB relance 1, CH-12 — mesures locales de `whiteboard-svg.ts` égales à celles de `svg-writer.ts`', () => {
  const all = (svg: string, pattern: RegExp) => [...svg.matchAll(pattern)].map((m) => m[0]);
  const texts = (svg: string) => all(svg, /<text [^>]*>.*?<\/text>/g);
  const both = (nodes: Extra[], edges: Extra[] = []) => ({ diagram: diagramSvg(checkDiagram(mindmap(nodes, edges))), board: whiteboardSvg(checkWhiteboard(whiteboard(nodes, edges))) });

  it('`MARGIN` : cadre du document et position du premier élément', () => {
    const { diagram, board } = both([base({ w: 180, h: 60 })]);
    expect([board.width, board.height]).toEqual([diagram.width, diagram.height]);
    expect([board.width, board.height]).toEqual([180 + 2 * 24, 60 + 2 * 24]);
    const corner = (svg: string) => /<g><rect x="([^"]*)" y="([^"]*)"/.exec(svg)!.slice(1, 3);
    expect(corner(board.svg)).toEqual(corner(diagram.svg));
    expect(corner(board.svg)).toEqual(['24', '24']);
  });

  it('`CHAR_W`, `LINE_HEIGHT` et `MARGIN` : flèche à libellé de deux lignes — trait, pointe, fond et texte du libellé écrits à l’identique', () => {
    const nodes = [base({ w: 180, h: 60 }), base({ id: 'b', x: 500, y: 240, w: 180, h: 60 })];
    const { diagram, board } = both(nodes, [{ from: 'a', to: 'b', label: 'validation du dossier par le service instructeur' }]);
    const line = /<line [^>]*\/>/g;
    const background = /<rect [^>]*fill="#ffffff" stroke="none"\/>/g;
    expect(all(board.svg, line)).toEqual(all(diagram.svg, line));
    expect(all(board.svg, line)).toHaveLength(1);
    expect(all(board.svg, /<polygon [^>]*\/>/g)).toEqual(all(diagram.svg, /<polygon [^>]*\/>/g));
    // Fond du libellé : largeur = signes de la plus longue ligne (« validation du dossier par le », 28) × CHAR_W + 10 ; hauteur = lignes × LINE_HEIGHT + 4.
    expect(all(board.svg, background)).toEqual(all(diagram.svg, background));
    expect(/width="([^"]*)" height="([^"]*)"/.exec(all(board.svg, background)[0]!)!.slice(1, 3)).toEqual([String(28 * 7 + 10), String(2 * 16 + 4)]);
    expect(texts(board.svg)).toEqual(texts(diagram.svg));
    expect(texts(board.svg)).toHaveLength(3);
  });

  it('`CHAR_W` : coupe d’un libellé, pour chaque largeur d’élément de 20 à 2 000', () => {
    const label = 'x'.repeat(300);
    for (let w = 20; w <= 2000; w++) {
      const { diagram, board } = both([base({ label, w, h: 400 })]);
      expect(texts(board.svg), `largeur ${w}`).toEqual(texts(diagram.svg));
    }
    // Repère écrit à la main : largeur 180, (180 − 16) / 7 = 23 signes par ligne.
    expect(/<tspan[^>]*>(x+)<\/tspan>/.exec(whiteboardSvg(checkWhiteboard(whiteboard([base({ label, w: 180, h: 400 })]))).svg)![1]).toHaveLength(23);
  });

  it('`LINE_HEIGHT` : nombre de lignes dessinées, pour chaque hauteur d’élément de 20 à 2 000', () => {
    // 150 mots d'un signe : lignes de 2 mots dans un élément de largeur 20 (4 signes), 75 lignes au plus.
    const label = Array.from({ length: 150 }, () => 'x').join(' ');
    const lines = (svg: string) => (svg.match(/<tspan /g) ?? []).length;
    for (let h = 20; h <= 2000; h++) {
      const { diagram, board } = both([base({ label, w: 20, h })]);
      expect(texts(board.svg), `hauteur ${h}`).toEqual(texts(diagram.svg));
    }
    // Repères écrits à la main : (100 − 8) / 16 = 5 lignes ; (104 − 8) / 16 = 6 lignes.
    expect(lines(whiteboardSvg(checkWhiteboard(whiteboard([base({ label, w: 20, h: 100 })]))).svg)).toBe(5);
    expect(lines(whiteboardSvg(checkWhiteboard(whiteboard([base({ label, w: 20, h: 104 })]))).svg)).toBe(6);
  });
});
