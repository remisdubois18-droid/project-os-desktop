/** D-1000 à D-1002 — bloc de cases : tableau d'un tableur lu et écrit, répartition, ce que chaque case accepte ou refuse, recopie. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { isTable, readTable, spread, writeTable } from '../../src/core/domain/cell-block';
import { itemNames } from '../../src/core/domain/fields';
import { exactCellText } from '../../src/core/domain/view-table';
import { simpleMethod as def } from '../../src/core/methods/builtin/simple';
import { fillsColumn, planBlock, type BlockContext } from '../../src/renderer/features/projects/tasks/block-edit';

describe('tableau d’un tableur', () => {
  it('se lit : fin de ligne finale, case de plusieurs lignes, guillemets', () => {
    expect(readTable('a\tb\r\nc\t\r\n')).toEqual([['a', 'b'], ['c', '']]);
    expect(readTable('"deux\nlignes"\t"dit ""oui"""\nx')).toEqual([['deux\nlignes', 'dit "oui"'], ['x']]);
    // Un guillemet qui n'entoure pas toute la case est un signe comme un autre.
    expect(readTable('"A" et B\t12"')).toEqual([['"A" et B', '12"']]);
    expect(readTable('\n')).toEqual([['']]);
    expect(isTable('Camille\r\n')).toBe(false);
    expect(isTable('Camille\nZoé')).toBe(true);
  });
  it('s’écrit et se relit à l’identique ; une formule est protégée, un nombre ne l’est pas', () => {
    const rows = [['=1+1', '-12,5'], ['a\tb', 'dit "oui"\nnon'], ['', '- à voir']];
    const text = writeTable(rows);
    expect(text.startsWith("'=1+1\t-12,5\r\n")).toBe(true);
    expect(readTable(text)).toEqual(rows);
  });
  it('une colonne qui finit par des cases vides se relit entière, et les mêmes textes au hasard aussi (D-1324)', () => {
    expect(writeTable([['31/12/2026'], ['']])).toBe('31/12/2026\r\n\r\n');
    // Une ligne qui a plusieurs cases n'a pas besoin de cette fin de ligne : un champ de texte la montrerait.
    expect([writeTable([['Camille']]), writeTable([['a', ''], ['', '']])]).toEqual(['Camille', 'a\t\r\n\t']);
    const bouts = ['a', '"', '\t', '\n', '\r\n', '\r', '1', ',', ' ', 'é', ';', '=', '-', ''];
    let graine = 5;
    const hasard = (n: number) => ((graine = (graine * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    for (let i = 0; i < 5_000; i += 1) {
      const cols = 1 + hasard(3);
      const rows = Array.from({ length: 1 + hasard(4) }, () => Array.from({ length: cols }, () => Array.from({ length: hasard(5) }, () => bouts[hasard(bouts.length)]!).join('')));
      expect(readTable(writeTable(rows))).toEqual(rows);
    }
  });
  it('se répartit : une valeur ou un multiple remplit tout le choix, le reste garde sa taille, le trop-plein est compté', () => {
    const room = { rows: 10, cols: 5 };
    expect(spread([['x']], { rows: 4, cols: 2 }, room)).toMatchObject({ rows: 4, cols: 2, lostRows: 0 });
    const two = spread([['a'], ['b']], { rows: 4, cols: 1 }, room);
    expect([0, 1, 2, 3].map((r) => two.at(r, 0))).toEqual(['a', 'b', 'a', 'b']);
    expect(spread([['a'], ['b']], { rows: 3, cols: 1 }, room)).toMatchObject({ rows: 2 });
    expect(spread([['a', 'b'], ['c', 'd'], ['e', 'f']], { rows: 1, cols: 1 }, { rows: 2, cols: 1 })).toMatchObject({ rows: 2, cols: 1, lostRows: 1, lostCols: 1 });
    // Une ligne plus courte ne vide pas les cases d'à côté ; un très long tableau se mesure sans erreur.
    expect(spread([['a', 'b'], ['c']], { rows: 1, cols: 1 }, room).at(1, 1)).toBeUndefined();
    expect(spread(Array.from({ length: 300_000 }, () => ['x']), { rows: 1, cols: 1 }, { rows: 1_000_000, cols: 1 }).rows).toBe(300_000);
  });
});

const item = (n: number, fields: FieldValues = {}, more: Partial<Item> = {}) => ({ id: `i${n}`, ref: `A-${n}`, typeKey: 'action', title: `Tâche ${n}`, state: 'a_faire', phase: null, fields, ...more }) as Item;
const A = item(1, { responsable: 'Camille', priorite: 'haute', echeance: '2026-12-29', charge: 1.5 });
const B = item(2);
const ctx: BlockContext = {
  def,
  items: [A, B],
  people: [{ name: 'Camille' }, { name: 'Zoé Petit', aliases: ['Z. Petit'] }],
  textOf: (i, c) => exactCellText(def, i, c, null, itemNames([A, B])),
  canWrite: () => true,
};
const paste = (i: Item, values: Record<string, string>, c = ctx) => planBlock(c, Object.entries(values).map(([column, text]) => ({ item: i, column, text })));

describe('coller sur des lignes existantes', () => {
  it('chaque case lit son genre : personne connue, choix par son mot, date, nombre, statut', () => {
    const p = paste(B, { responsable: 'Z. Petit', priorite: 'HAUTE', echeance: '31/12/2026', charge: '1 250,5', state: 'En cours' });
    expect(p.problems).toEqual([]);
    expect(p.rows).toEqual([{ item: B, fields: { responsable: 'Zoé Petit', priorite: 'haute', echeance: '2026-12-31', charge: 1250.5 }, state: 'en_cours' }]);
    expect(p.cells).toBe(5);
  });
  it('ce qui ne se lit pas est dit, le reste est gardé', () => {
    const p = paste(B, { responsable: 'Inconnu', priorite: 'Folle', echeance: '31/02/2026', charge: '3', state: '' });
    expect(p.rows).toEqual([{ item: B, fields: { charge: 3 } }]);
    expect(p.problems.map((x) => x.column).sort()).toEqual(['echeance', 'priorite', 'responsable', 'state']);
    expect(p.problems.find((x) => x.column === 'responsable')!.why).toBe('« Inconnu » n’est pas dans la liste des personnes');
  });
  it('une case vide vide la case ; une ligne copiée puis recollée ne change rien, référence et titre compris', () => {
    expect(paste(A, { responsable: '' }).rows[0]!.fields).toEqual({ responsable: null });
    const all = Object.fromEntries(['ref', 'title', 'state', 'responsable', 'priorite', 'echeance', 'charge', 'description'].map((c) => [c, ctx.textOf(A, c)]));
    expect(paste(A, all)).toEqual({ rows: [], cells: 0, problems: [] });
  });
  it('listes liées en chaîne, dans tous les ordres de colonnes ; une personne d’avant se recolle', () => {
    const chain = structuredClone(def);
    const list = (key: string, from?: string) => ({ key, label: key, type: 'enum' as const, ...(from ? { optionsFrom: from } : {}), options: ['x', 'y'].map((o) => ({ key: `${key}${o}`, label: `${key}${o}`, ...(from ? { parents: [`${from}${o}`] } : {}) })) });
    chain.objectTypes.find((t) => t.key === 'action')!.fields.push(list('a'), list('b', 'a'), list('c', 'b'));
    const own = { ...ctx, def: chain, textOf: (i: Item, c: string) => exactCellText(chain, i, c, null, itemNames([])) };
    expect(paste(B, { c: 'cy', b: 'by', a: 'ay' }, own)).toMatchObject({ cells: 3, problems: [] });
    expect(paste(item(3, { responsable: 'Ancien' }), { responsable: 'Ancien' })).toMatchObject({ cells: 0, problems: [] });
  });
  it('un autre titre avertit du décalage ; une ligne sans droit n’est pas écrite', () => {
    expect(paste(B, { title: 'Tâche 1' }).problems[0]!.why).toBe('le titre collé n’est pas celui de la ligne');
    expect(paste(B, { charge: '3' }, { ...ctx, canWrite: () => false })).toMatchObject({ rows: [], problems: [{ why: 'vous ne pouvez pas modifier cette ligne' }] });
  });
  it('un élément présent dans deux groupes ne reçoit qu’une valeur', () => {
    const p = planBlock(ctx, ['3', '4'].map((text) => ({ item: B, column: 'charge', text })));
    expect(p.rows[0]!.fields).toEqual({ charge: 3 });
    expect(p.problems).toHaveLength(1);
  });
});

describe('recopier vers le bas', () => {
  it('reprend la valeur exacte de la ligne', () => {
    const p = planBlock(ctx, ['state', 'charge', 'echeance'].map((column) => ({ item: B, column, text: ctx.textOf(A, column), source: A })));
    expect(p).toMatchObject({ cells: 2, problems: [], rows: [{ fields: { charge: 1.5, echeance: '2026-12-29' } }] });
  });
  it('le titre et la référence ne se recopient pas', () => {
    expect(['ref', 'title', 'description', 'state', 'echeance'].map((c) => fillsColumn(def, c))).toEqual([false, false, false, true, true]);
  });
});
