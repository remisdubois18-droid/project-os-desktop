/**
 * TABLEAU-BLANC TB-5 — identifiant libre d'un élément ou d'un tracé (TB-D17 accordée) : `newWhiteboardId` de
 * `whiteboard-ops.ts` passe à `freeId` (exporté par `model-ops.ts`, jamais recopié) l'**union** des identifiants des
 * éléments et des tracés ; le noyau refuse un tracé qui porte l'identifiant d'un élément, et réciproquement.
 */
import { describe, expect, it } from 'vitest';
import { freeId } from '../../src/renderer/features/diagrams/model-ops';
import { addElement, addStroke, newWhiteboardId } from '../../src/renderer/features/diagrams/whiteboard-ops';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
// Modules de Node chargés par leur nom (la configuration de types de l'écran ne connaît pas Node), comme `bao8-export-ecran`.
const nodeFs = 'node:fs';
const { readFileSync } = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

describe('TB-5 — identifiants libres', () => {
  it('`freeId` est l’aide commune : premier `préfixe + k` libre', () => {
    expect(freeId(new Set(['n1', 'n2', 'n4']), 'n')).toBe('n3');
    expect(freeId(new Set(), 's')).toBe('s1');
  });

  it('un élément et un tracé ne reçoivent jamais un identifiant déjà porté par l’autre sorte', () => {
    const m = { ...sampleWhiteboard(), nodes: [{ id: 'n1', label: '', shape: 'rect' as const, x: 0, y: 0 }], strokes: [{ id: 'n2', color: 'red' as const, width: 'thin' as const, points: [0, 0, 10, 10] }], edges: [] };
    const id = newWhiteboardId(m);
    expect(id).toBe('n3');
    const s = newWhiteboardId(m, 's');
    expect(s).toBe('s1');
    const withStroke = { ...m, strokes: [...m.strokes, { id: 's1', color: 'red' as const, width: 'thin' as const, points: [0, 0, 5, 5] }] };
    expect(newWhiteboardId(withStroke, 's')).toBe('s2');
    // Les identifiants rendus sont admis par le noyau, l'un après l'autre.
    const a = addElement(m, id, 'note', 10, 10, 'Note');
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = addStroke(a.model, newWhiteboardId(a.model, 's'), [0, 0, 20, 20], 'blue', 'medium');
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    expect(newWhiteboardId(b.model)).toBe('n4');
  });

  it('un tableau blanc où les tracés portent `n1`… : l’élément suivant les évite', () => {
    const m = { ...sampleWhiteboard(), nodes: [], edges: [], strokes: [1, 2, 3].map((k) => ({ id: `n${k}`, color: 'red' as const, width: 'thin' as const, points: [0, 0, k, k] })) };
    expect(newWhiteboardId(m)).toBe('n4');
  });

  it('`freeId` n’est pas recopié dans le fichier du tableau blanc (CH-12) ; l’en-tête ne dit plus qu’il est privé', () => {
    const src = readFileSync('src/renderer/features/diagrams/whiteboard-ops.ts', 'utf8');
    expect(src).toMatch(/import \{[^}]*\bfreeId\b[^}]*\} from '\.\/model-ops'/);
    expect(src).not.toMatch(/function freeId|for \(let k = 1; ; k\+\+\)/);
    expect(src).not.toMatch(/est privée/);
  });
});
