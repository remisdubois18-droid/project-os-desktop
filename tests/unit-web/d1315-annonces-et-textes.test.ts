/** D-1315 et D-1316 : une attente se dit une fois ; une case de « Types de fichiers lus » s'écrit en mots, sans nom de code ni mention de fabrication. */
import { describe, expect, it } from 'vitest';
import { SAME_WAIT_MS, waitEnds, waitStarts } from '../../src/renderer/components/live-region';
import { personText } from '../../src/renderer/features/documents/FormatsPage';
import { buildMatrix, cellFullLabel, type MatrixCell } from '../../src/core/formats/matrix';

describe('« Chargement… » (D-1315)', () => {
  it('l’écran puis ses données, ensemble ou à la suite : dit une fois', () => {
    expect(waitStarts('A', 0)).toBe(true);
    expect(waitStarts('A', 10)).toBe(false); // deux parties attendent ensemble
    waitEnds('A', 200);
    expect(waitStarts('A', 210)).toBe(false); // l'autre attend encore
    waitEnds('A', 300);
    waitEnds('A', 300);
    expect(waitStarts('A', 300 + SAME_WAIT_MS)).toBe(false); // les données après l'écran
    waitEnds('A', 2000);
  });
  it('une attente plus tard, ou sous un autre mot, se dit', () => {
    expect(waitStarts('B', 0)).toBe(true);
    waitEnds('B', 100);
    expect(waitStarts('C', 110)).toBe(true);
    expect(waitStarts('B', 101 + SAME_WAIT_MS)).toBe(true);
  });
  it('une fin sans début ne casse pas la suite', () => {
    waitEnds('D', 0);
    expect(waitStarts('D', 0)).toBe(true);
    waitEnds('D', 5);
    waitEnds('D', 5);
    expect(waitStarts('D', 6 + SAME_WAIT_MS)).toBe(true);
  });
});

describe('« Types de fichiers lus » (D-1316)', () => {
  it('la fidélité est écrite en mots, jamais en code', () => {
    const cell = (c: Partial<MatrixCell>) => cellFullLabel(c as MatrixCell);
    expect(cell({ state: 'covered', fidelity: 2 })).not.toMatch(/\bF[123]\b/);
    expect(cell({ state: 'covered', fidelity: 2 })).toMatch(/ : .{5,}/);
    expect(cell({ state: 'todo', target: 1 })).toMatch(/\(visé : .{5,}\)$/);
    expect(cell({ state: 'na' })).toBe('sans objet');
  });
  it('un code de fidélité collé à un nom s’en va seul, une parenthèse ou une phrase bâtie dessus s’en va avec lui', () => {
    expect(personText('Normalisation F3 des classeurs : les formules sont reprises.')).toBe('Normalisation des classeurs : les formules sont reprises.');
    expect(personText('Texte des cellules (F1) ; l’aperçu fidèle passe par un PDF.')).toBe('Texte des cellules ; l’aperçu fidèle passe par un PDF.');
    expect(personText('Filtres refusés. F2 s’applique uniquement à la structure.')).toBe('Filtres refusés.');
  });
  it('aucune case de la vraie liste ne montre un code, un chemin ou un nom entre accents graves', () => {
    for (const row of buildMatrix()) {
      for (const cell of Object.values(row.cells)) {
        const shown = [cellFullLabel(cell), personText(cell.detail ?? '')].join(' ');
        expect(shown, shown).not.toMatch(/`|\bF[123]\b|\.tsx?\b|\bw:|core\//);
      }
      for (const limit of row.limits) expect(personText(limit), limit).not.toMatch(/`|\.tsx?\b|\bw:|core\//);
    }
  });
});
