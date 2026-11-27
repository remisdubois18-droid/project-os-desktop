/**
 * TABLEAU-BLANC, relance 2 (TB-D10) — temps de dessin d'une note linéaire : avant `wrapLabel`, `noteLines`
 * (`whiteboard-svg.ts`) découpe tout mot de plus de `L` signes en tronçons de `L` signes séparés par une espace (le dernier
 * tronçon garde le reste), `L = max(4, ⌊maxChars⌋)` étant la largeur effective de `wrapLabel`. `wrapLabel` ne reçoit donc
 * plus aucun mot qu'il devrait couper lui-même (c'est cette coupe, qui recopie le reste du mot à chaque ligne, qui était
 * quadratique). Le dessin ne change pas : voir le différentiel de `tableau-blanc-r1-notes`, étendu par cette relance.
 *
 * Aucune mesure de durée : la sonde lit les mots reçus par `wrapLabel` (le SVG rendu est le même avec ou sans découpage).
 * La sonde vaut pour un dessin fait de notes seulement : les autres formes passent leur libellé entier à `wrapLabel`, borné
 * par `DIAGRAM_LIMITS.labelChars` (300).
 * « Signe » : au sens de `Array.from`, comme `splitSigns` de `svg-writer.ts` (un caractère hors du plan de base compte pour un).
 */
import { describe, expect, it, vi } from 'vitest';
import { checkWhiteboard, type WhiteboardModel } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';

/** Sonde : texte et largeur reçus par `wrapLabel`, à chaque appel. `wrapLabel` lui-même n'est pas remplacé. */
const probe = vi.hoisted(() => ({ calls: [] as { text: string; maxChars: number }[] }));
vi.mock('../../src/core/diagrams/svg-writer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/diagrams/svg-writer')>();
  return {
    ...actual,
    wrapLabel: (text: string, maxChars: number, maxLines: number) => {
      probe.calls.push({ text, maxChars });
      return actual.wrapLabel(text, maxChars, maxLines);
    },
  };
});

const board = (nodes: unknown[]): WhiteboardModel => checkWhiteboard({ schemaVersion: 2, kind: 'whiteboard', nodes, edges: [], strokes: [] });
const note = (label: string, w: number, h: number, id = 'n1') => ({ id, label, shape: 'note', x: 0, y: 0, w, h });

/** Mesures d'une note, écrites à la main : 10 de marge intérieure, 7 par signe, 16 par ligne. */
const widthOf = (w: number) => Math.max(4, Math.floor((w - 20) / 7));

/** Pour chaque appel de `wrapLabel` pendant le dessin : le mot le plus long reçu (en signes) et la largeur effective de l'appel. */
function probed(model: WhiteboardModel): { longest: number; width: number; text: string }[] {
  probe.calls.length = 0;
  whiteboardSvg(model);
  return probe.calls.map(({ text, maxChars }) => ({
    longest: Math.max(...text.split(' ').map((word) => Array.from(word).length)),
    width: Math.max(4, Math.floor(maxChars)),
    text,
  }));
}

/** Lignes dessinées d'un tableau fait d'une seule note (textes sans `&`, `<`, `>` ni `"` : rien à déséchapper). */
const drawn = (label: string, w: number, h: number): string[] => [...whiteboardSvg(board([note(label, w, h)])).svg.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1]!);

describe('TB relance 2, TB-D10 — sonde : aucun mot reçu par `wrapLabel` ne dépasse `L` signes (dessin fait de notes)', () => {
  it('cas de la relecture, réduit : notes de 2 000 « x » sans espace, larges de 125 (L = 15) et hautes de 2 000', () => {
    expect(widthOf(125)).toBe(15);
    const model = board(Array.from({ length: 20 }, (_, k) => ({ ...note('x'.repeat(2000), 125, 2000, `n${k}`), x: k * 130 })));
    const calls = probed(model);
    expect(calls).toHaveLength(20);
    for (const call of calls) {
      expect(call.width).toBe(15);
      expect(call.longest).toBe(15);
    }
  });

  it.each([
    ['cas de la relance 1 : largeur 20 (L = 4)', 'x'.repeat(2000), 20, 2000],
    ['note large et basse', 'y'.repeat(2000), 2000, 20],
    ['note de taille par défaut, mot unique', 'z'.repeat(2000), 200, 140],
    ['note étroite, plusieurs lignes de texte', `${'a'.repeat(900)}\n${'b'.repeat(900)}`, 27, 2000],
    ['mots longs séparés, mots courts autour', `un ${'m'.repeat(600)} deux ${'n'.repeat(600)} ${'o'.repeat(600)} fin`, 132, 2000],
    ['caractères hors du plan de base (un signe chacun)', '😀'.repeat(2000), 125, 2000],
    ['mot de L + 1 signes', `ab ${'c'.repeat(16)} de`, 125, 140],
    ['largeur non entière (maxChars = 15,57)', 'k'.repeat(1000), 129, 2000],
  ])('%s : chaque mot reçu tient dans la largeur de l’appel', (_name, label, w, h) => {
    const calls = probed(board([note(label, w, h)]));
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.width).toBe(widthOf(w));
      expect(call.longest).toBeLessThanOrEqual(call.width);
    }
  });

  it('un mot d’au plus L signes n’est pas touché : `wrapLabel` reçoit la ligne telle quelle', () => {
    // Largeur 125 : L = 15. Un mot de 15 signes exactement, un mot de 15 signes hors du plan de base (30 unités UTF-16).
    expect(probed(board([note(`ab ${'c'.repeat(15)} de\n${'🧩'.repeat(15)} fin`, 125, 140)])).map((c) => c.text)).toEqual([`ab ${'c'.repeat(15)} de`, `${'🧩'.repeat(15)} fin`]);
  });

  it('découpage écrit à la main : tronçons de L signes, le dernier garde le reste', () => {
    // Largeur 48 : L = 4. Mot de 2L + 1 = 9 signes ; mot de 2L = 8 signes (aucun tronçon vide) ; 9 signes hors du plan de base.
    expect(probed(board([note('abcdefghi', 48, 140)])).map((c) => c.text)).toEqual(['abcd efgh i']);
    expect(probed(board([note('ab abcdefgh cd', 48, 140)])).map((c) => c.text)).toEqual(['ab abcd efgh cd']);
    expect(probed(board([note('😀'.repeat(9), 48, 140)])).map((c) => c.text)).toEqual([`${'😀'.repeat(4)} ${'😀'.repeat(4)} 😀`]);
  });
});

describe('TB relance 2, TB-D10 — dessins écrits à la main (mot de 2L + 1 signes)', () => {
  it('L = 4 (largeur 48) : « abcdefghi » se dessine sur trois lignes, le reste d’un signe à la dernière', () => {
    expect(drawn('abcdefghi', 48, 140)).toEqual(['abcd', 'efgh', 'i']);
    // Le mot suivant rejoint le reste sur sa ligne, comme avant.
    expect(drawn('abcdefghi jk', 48, 140)).toEqual(['abcd', 'efgh', 'i jk']);
    // Mot court d'abord : il garde sa ligne, le mot long commence à la suivante.
    expect(drawn('zz abcdefghi', 48, 140)).toEqual(['zz', 'abcd', 'efgh', 'i']);
  });

  it('L = 15 (largeur 125) : mot de 31 signes, trois lignes de 15, 15 et 1 signes', () => {
    const word = 'abcdefghijklmnopqrstuvwxyz01234';
    expect(Array.from(word)).toHaveLength(31);
    expect(drawn(word, 125, 140)).toEqual(['abcdefghijklmno', 'pqrstuvwxyz0123', '4']);
  });

  it('L = 4, signes hors du plan de base : neuf « 🧩 » sur trois lignes, aucun signe coupé en deux', () => {
    expect(drawn('🧩'.repeat(9), 48, 140)).toEqual(['🧩🧩🧩🧩', '🧩🧩🧩🧩', '🧩']);
  });

  it('note trop basse : le reste devient « … », comme avant', () => {
    // Largeur 48, hauteur 52 : deux lignes ; la deuxième garde L − 1 = 3 signes puis « … ».
    expect(drawn('abcdefghi', 48, 52)).toEqual(['abcd', 'efg…']);
  });
});
