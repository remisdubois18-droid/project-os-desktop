/**
 * TABLEAU-BLANC, relance 1 (B1) — le dessin d'une note est borné : `noteLines` (`whiteboard-svg.ts`) ne passe jamais à
 * `wrapLabel` plus de `(L + 1) × (maxLines + 1)` signes par ligne du texte, `L = max(4, ⌊maxChars⌋)` étant la largeur
 * effective de `wrapLabel` ; les suites d'espaces sont réduites à une espace avant la coupe. Le dessin reste, au signe près,
 * celui d'avant la borne (copie de l'ancienne `noteLines` gardée ici).
 *
 * Relance 2 (TB-D10) : le même différentiel, étendu au cas `L = 15` de la relecture, aux largeurs effectives de 4 à 60 et à
 * des signes hors du plan de base, garde que le découpage des mots longs (avant `wrapLabel`) ne change aucun dessin.
 *
 * Aucune mesure de durée : la sonde compte les signes reçus par `wrapLabel` (le SVG rendu ne dit rien de la troncature).
 */
import { describe, expect, it, vi } from 'vitest';
import { checkWhiteboard, type WhiteboardModel } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';

/** Sonde : nombre de signes du texte reçu par `wrapLabel`, à chaque appel. `wrapLabel` lui-même n'est pas remplacé. */
const probe = vi.hoisted(() => ({ signs: [] as number[] }));
vi.mock('../../src/core/diagrams/svg-writer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/diagrams/svg-writer')>();
  return {
    ...actual,
    wrapLabel: (text: string, maxChars: number, maxLines: number) => {
      probe.signs.push(Array.from(text).length);
      return actual.wrapLabel(text, maxChars, maxLines);
    },
  };
});
const { wrapLabel } = await vi.importActual<typeof import('../../src/core/diagrams/svg-writer')>('../../src/core/diagrams/svg-writer');

const board = (nodes: unknown[]): WhiteboardModel => checkWhiteboard({ schemaVersion: 2, kind: 'whiteboard', nodes, edges: [], strokes: [] });
const note = (label: string, w: number, h: number, id = 'n1') => ({ id, label, shape: 'note', x: 0, y: 0, w, h });

/** Signes reçus par `wrapLabel` pendant le dessin de ce tableau. */
function probed(model: WhiteboardModel): number[] {
  probe.signs.length = 0;
  whiteboardSvg(model);
  return [...probe.signs];
}

/** Mesures d'une note, écrites à la main : 10 de marge intérieure, 7 par signe, 16 par ligne. */
const maxCharsOf = (w: number) => (w - 20) / 7;
const maxLinesOf = (h: number) => Math.max(1, Math.floor((h - 20) / 16));
const capOf = (w: number, h: number) => (Math.max(4, Math.floor(maxCharsOf(w))) + 1) * (maxLinesOf(h) + 1);

/** Copie de `noteLines` telle que livrée en TB-2 (`9219ad284`), avant la borne : la référence du dessin. */
function oldNoteLines(text: string, maxChars: number, maxLines: number): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const wrapped = wrapLabel(line, maxChars, maxLines + 1);
    if (wrapped.length === 0) out.push('');
    else for (const w of wrapped) out.push(w);
    if (out.length > maxLines) break;
  }
  if (out.length <= maxLines) return out;
  const kept = out.slice(0, maxLines);
  kept[maxLines - 1] = `${Array.from(kept[maxLines - 1]!).slice(0, Math.max(1, Math.floor(maxChars) - 1)).join('')}…`;
  return kept;
}

/** Lignes dessinées d'un tableau fait d'une seule note (textes sans `&`, `<`, `>` ni `"` : rien à déséchapper). */
const drawn = (label: string, w: number, h: number): string[] => [...whiteboardSvg(board([note(label, w, h)])).svg.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((m) => m[1]!);
/** Lignes attendues : l'ancienne règle ; une note faite d'espaces n'écrit aucun texte. */
const expected = (label: string, w: number, h: number): string[] => (label.trim() === '' ? [] : oldNoteLines(label, maxCharsOf(w), maxLinesOf(h)));

describe('TB relance 1, B1 — sonde : signes passés à `wrapLabel` par le dessin d’une note', () => {
  it('cas de la relecture, réduit : notes de 2 000 « x » sans espace, larges de 20 et hautes de 2 000 — jamais plus de 620 signes par appel', () => {
    // Largeur effective 4 (maxChars nul), 123 lignes : (4 + 1) × (123 + 1) = 620.
    expect(capOf(20, 2000)).toBe(620);
    const model = board(Array.from({ length: 20 }, (_, k) => ({ ...note('x'.repeat(2000), 20, 2000, `n${k}`), x: k * 30 })));
    const signs = probed(model);
    expect(signs).toHaveLength(20);
    expect(Math.max(...signs)).toBe(620);
    expect(signs.every((n) => n === 620)).toBe(true);
  });

  it.each([
    ['note large et basse (une ligne dessinée)', 'y'.repeat(2000), 2000, 20],
    ['note de taille par défaut, mot unique', 'z'.repeat(2000), 200, 140],
    ['note étroite, plusieurs lignes de texte', `${'a'.repeat(900)}\n${'b'.repeat(900)}`, 27, 2000],
    ['note carrée, mots longs séparés', `${'m'.repeat(600)} ${'n'.repeat(600)} ${'o'.repeat(600)}`, 132, 132],
    ['caractères hors du plan de base (un signe chacun)', '😀'.repeat(2000), 20, 100],
  ])('%s : chaque appel reste sous la borne de la note', (_name, label, w, h) => {
    const signs = probed(board([note(label, w, h)]));
    expect(signs.length).toBeGreaterThan(0);
    for (const n of signs) expect(n).toBeLessThanOrEqual(capOf(w, h));
  });

  it('suites d’espaces réduites avant la coupe : 1 500 espaces ne comptent que pour une', () => {
    expect(probed(board([note(`ab${' '.repeat(1500)}cd ef`, 200, 140)]))).toEqual([8]);
    // Une ligne faite d'espaces au milieu : une espace passée, ligne vide dessinée.
    expect(probed(board([note(`ab\n${' '.repeat(500)}\ncd`, 200, 140)]))).toEqual([2, 1, 2]);
  });

  it('un texte court n’est pas touché : `wrapLabel` reçoit la ligne entière', () => {
    expect(probed(board([note('À faire lundi\nappeler la structure', 200, 140)]))).toEqual([13, 17]);
  });
});

describe('TB relance 1, B1 — le dessin est celui d’avant la borne', () => {
  const cases: [string, string, number, number][] = [
    ['largeur 20, mot de 2 000 signes, haute', 'x'.repeat(2000), 20, 2000],
    ['largeur 20, mot de 2 000 signes, basse', 'x'.repeat(2000), 20, 20],
    ['largeur 20, deux mots', 'abcdefghij klm', 20, 60],
    ['largeur 20, trois lignes', 'abcdefghi\njk\nlmnopqrstuvw', 20, 100],
    ['1 500 espaces entre deux mots, note par défaut', `ab${' '.repeat(1500)}cd ef`, 200, 140],
    ['1 500 espaces entre deux mots, note étroite et basse', `ab${' '.repeat(1500)}cd ef`, 20, 36],
    ['1 500 espaces entre deux mots, note étroite et haute', `ab${' '.repeat(1500)}cd ef`, 34, 500],
    ['20 espaces entre deux mots, sur une ligne permise', `ab${' '.repeat(20)}cd`, 200, 140],
    ['20 espaces entre deux mots, deuxième ligne du texte', `titre\nab${' '.repeat(20)}cd\nfin`, 200, 140],
    ['espaces en tête de ligne', `   ab cd\n      ef${' '.repeat(40)}gh`, 62, 68],
    ['espaces en fin de ligne', `ab cd${' '.repeat(300)}\nef`, 62, 68],
    ['mot long après un mot court', `mot ${'y'.repeat(700)} fin`, 132, 52],
    ['mot long, note de 16 signes par ligne et 123 lignes', 'w'.repeat(2000), 132, 2000],
    ['mots longs séparés, note carrée', `${'m'.repeat(600)} ${'n'.repeat(600)} ${'o'.repeat(600)}`, 132, 132],
    ['ligne vide au milieu, lignes d’espaces', `a\n\n   \nb ${'c'.repeat(90)}`, 90, 100],
    ['caractères hors du plan de base', `${'😀'.repeat(300)} é${'🧩'.repeat(200)}`, 48, 84],
    ['texte exactement à la borne de la note', `${'p'.repeat(9)} ${'q'.repeat(9)}`, 55, 37],
  ];

  it.each(cases)('%s', (_name, label, w, h) => {
    expect(drawn(label, w, h)).toEqual(expected(label, w, h));
  });

  it('les cas nommés par la relecture gardent leur dessin, écrit à la main', () => {
    expect(drawn(`ab${' '.repeat(1500)}cd ef`, 200, 140)).toEqual(['ab cd ef']);
    expect(drawn(`ab${' '.repeat(20)}cd`, 200, 140)).toEqual(['ab cd']);
    // Largeur 20 : lignes de 4 signes ; hauteur 60 : deux lignes, la suite devient « … » (un signe gardé, règle inchangée).
    expect(drawn('abcdefghij klm', 20, 60)).toEqual(['abcd', 'e…']);
    expect(drawn('x'.repeat(2000), 20, 20)).toEqual(['x…']);
  });

  it('balayage déterministe : textes engendrés, dix largeurs et huit hauteurs', () => {
    // Suite congruente écrite ici (aucun hasard) : textes de mots, d'espaces en suites, de sauts de ligne et de mots longs.
    let seed = 20261126;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const texts: string[] = [];
    for (let t = 0; t < 14; t++) {
      const lines: string[] = [];
      const count = 1 + next(4);
      for (let l = 0; l < count; l++) {
        let line = '';
        const words = 1 + next(12);
        for (let k = 0; k < words; k++) {
          line += ' '.repeat(next(3) === 0 ? next(40) : k === 0 ? next(2) : 1);
          line += 'abcdefghijklmnopqrstuvwxyzé'[next(27)]!.repeat(1 + next(next(4) === 0 ? 400 : 9));
        }
        lines.push(line + ' '.repeat(next(4) === 0 ? next(30) : 0));
      }
      texts.push(`a${lines.join('\n')}z`.slice(0, 1990));
    }
    let checked = 0;
    let truncated = 0;
    for (const label of texts) {
      for (const w of [20, 27, 34, 48, 55, 90, 132, 200, 500, 2000]) {
        for (const h of [20, 36, 37, 52, 68, 140, 500, 2000]) {
          expect(drawn(label, w, h), `largeur ${w}, hauteur ${h}, texte ${JSON.stringify(label.slice(0, 60))}`).toEqual(expected(label, w, h));
          checked++;
          if (label.split('\n').some((line) => Array.from(line.replace(/ {2,}/g, ' ')).length > capOf(w, h))) truncated++;
        }
      }
    }
    expect(checked).toBe(14 * 10 * 8);
    // Le balayage passe bien par la troncature (sans quoi il ne prouverait rien de la borne).
    expect(truncated).toBeGreaterThan(200);
  });
});

describe('TB relance 2, TB-D10 — le dessin est celui d’avant le découpage des mots longs', () => {
  const cases: [string, string, number, number][] = [
    ['cas de la relecture : L = 15, mot de 2 000 signes, haute', 'x'.repeat(2000), 125, 2000],
    ['L = 15, mot de 2 000 signes, basse', 'x'.repeat(2000), 125, 20],
    ['L = 15, mot de 2L + 1 signes', 'abcdefghijklmnopqrstuvwxyz01234', 125, 140],
    ['L = 15, mot de 2L signes après un mot court', `ab ${'c'.repeat(30)} de`, 125, 140],
    ['L = 15, mot de L + 1 signes entre deux mots', `ab ${'c'.repeat(16)} de`, 125, 140],
    ['L = 15, hors du plan de base : 2 000 signes de deux unités', '😀'.repeat(2000), 125, 2000],
    ['L = 15, hors du plan de base mêlé : mot de 2L + 1 signes', `é${'🧩'.repeat(15)}a${'😀'.repeat(14)} fin`, 125, 140],
    ['L = 4, hors du plan de base : mot de 2L + 1 signes', '🧩'.repeat(9), 48, 140],
    ['largeur non entière (maxChars = 15,57), mot long', `mot ${'k'.repeat(1000)} fin`, 129, 2000],
    ['mots longs sur plusieurs lignes du texte', `${'a'.repeat(47)}\n\n${'b'.repeat(46)} c\n${'d'.repeat(45)}`, 125, 500],
  ];

  it.each(cases)('%s', (_name, label, w, h) => {
    expect(drawn(label, w, h)).toEqual(expected(label, w, h));
  });

  it('balayage déterministe : largeurs effectives de 4 à 60, mots autour des multiples de L, signes hors du plan de base', () => {
    let checked = 0;
    let chunked = 0;
    const seen = new Set<number>();
    for (let L = 4; L <= 60; L++) {
      // Textes bâtis sur L : mots de L, L + 1, 2L − 1, 2L, 2L + 1, 3L, 3L + 1 signes, seuls ou entourés de mots courts.
      const word = (n: number, alphabet = 'abcdefghijklmnopqrstuvwxyz') => Array.from({ length: n }, (_, k) => alphabet[(k * 7 + n) % alphabet.length]!).join('');
      const astral = (n: number) => Array.from({ length: n }, (_, k) => ['😀', '🧩', 'é', 'z'][(k + n) % 4]!).join('');
      const texts = [
        word(L),
        word(L + 1),
        word(2 * L - 1),
        word(2 * L),
        word(2 * L + 1),
        word(3 * L),
        word(3 * L + 1),
        `ab ${word(2 * L + 1)}`,
        `${word(2 * L + 1)} cd`,
        `ab ${word(L + 1)} cd ${word(3 * L - 1)} ef`,
        `${word(L - 1)} ${word(L + 2)}  ${word(L)} ${word(1)}`,
        ` ${word(2 * L + 1)}   ${word(2 * L + 1)} `.trimEnd() + 'z',
        astral(2 * L + 1),
        `a ${astral(3 * L + 2)} ${astral(L)} b`,
        `${word(2 * L + 1)}\n${astral(L + 1)}\n\n${word(5 * L + 3)} fin`,
        word(Math.min(1990, 40 * L + 7)),
      ];
      // Largeur de note qui donne exactement L signes, et une largeur intermédiaire (maxChars non entier) ; L = 4 : aussi 20.
      const widths = L === 4 ? [20, 48, 51] : [20 + 7 * L, 23 + 7 * L];
      for (const w of widths) {
        seen.add(Math.max(4, Math.floor(maxCharsOf(w))));
        for (const h of [20, 36, 52, 68, 140, 2000]) {
          for (const label of texts) {
            expect(drawn(label, w, h), `L ${L}, largeur ${w}, hauteur ${h}, texte ${JSON.stringify(label.slice(0, 60))}`).toEqual(expected(label, w, h));
            checked++;
            if (label.split(/[ \n]/).some((part) => Array.from(part).length > L)) chunked++;
          }
        }
      }
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 57 }, (_, k) => k + 4));
    expect(checked).toBe((3 + 56 * 2) * 6 * 16);
    // Le balayage passe bien par le découpage (sans quoi il ne prouverait rien).
    expect(chunked).toBeGreaterThan(10_000);
  });
});
