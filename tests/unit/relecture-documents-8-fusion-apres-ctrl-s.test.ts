/**
 * documents-8, relu par un second agent : après un Ctrl + S, « Comparer et fusionner » part de la version enregistrée en cours
 * d'écriture. Les rangs du brouillon suivent : une valeur reliée reste sous sa donnée, un passage verrouillé se déplace toujours.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { draftEdit, draftForMerge, initialDraft, mergeDraft, rebaseDraft, type DraftBlock } from '../../src/core/documents/native-draft';
import { mergeNativeVersions, missingChoices, nativeMergeEdits } from '../../src/core/documents/native-merge';

const T = (text: string, links: { key: string; text: string; missing: boolean }[] = []) => ({ kind: 'text', text, links, spans: text ? [{ kind: 'text', text }] : [] }) as unknown as NativeBlock;
const locked = { kind: 'locked', reason: 'image', preview: '[image]' } as unknown as NativeBlock;
const table = (columns: string[], rows: string[][]) => ({ kind: 'table', columns, rows: rows.map((cells) => ({ cells, links: cells.map(() => []) })) }) as unknown as NativeBlock;
const picture = (id: string, alt = '') => ({ kind: 'image', picture: id, alt, width: 10, height: 10 }) as unknown as NativeBlock;
const start = (blocks: NativeBlock[]) => initialDraft({ blocks });

function merge(saved: NativeBlock[], written: DraftBlock[], draft: DraftBlock[], theirs: NativeBlock[]) {
  const mine = mergeDraft(rebaseDraft(draft, written, saved)!);
  const m = mergeNativeVersions(saved, draftForMerge(mine), theirs);
  expect(missingChoices(m, {})).toEqual([]);
  const r = nativeMergeEdits(m, {}, (i, at) => draftEdit(mine[i]!, at));
  if (!('edits' in r)) throw new Error('choix manquant');
  return r.edits;
}

describe('fusion après un Ctrl + S', () => {
  const v1 = [T('Un'), table(['Coût', 'Responsable'], [['12 500', 'Nadia'], ['300', 'Paul']]), T('Fin')];

  it('colonnes interverties ou ajoutées : chaque valeur garde sa colonne de départ', () => {
    const written = start(v1);
    const theirs = [T('Un changé ailleurs'), v1[1]!, T('Fin')];
    const swapped = written.map((d, i) => (i === 1 ? { ...d, dirty: true, block: table(['Responsable', 'Coût'], [['Nadia', '12 500'], ['Paul', '300']]), columnsFrom: [1, 0] } : d));
    expect(merge(v1, written, swapped, theirs)[1]).toMatchObject({ kind: 'table', from: 1, columnsFrom: [1, 0] });
    const added = written.map((d, i) => (i === 1 ? { ...d, dirty: true, block: table(['Coût', 'Date', 'Responsable'], [['12 500', '', 'Nadia'], ['300', '', 'Paul']]), columnsFrom: [0, null, 1] } : d));
    expect(merge(v1, written, added, theirs)[1]).toMatchObject({ from: 1, columnsFrom: [0, null, 1] });
  });

  it('ligne ajoutée avant le Ctrl + S et retouchée après : ni doublon, ni conflit', () => {
    const grown = table(['Coût', 'Responsable'], [['12 500', 'Nadia'], ['300', 'Paul'], ['', '']]);
    const written = start(v1).map((d, i) => (i === 1 ? { ...d, dirty: true, block: grown, rowsFrom: [0, 1, null] } : d));
    const saved = [T('Un'), grown, T('Fin')];
    const draft = written.map((d, i) => (i === 1 ? { ...d, block: table(['Coût', 'Responsable'], [['12 500', 'Nadia'], ['300', 'Paul'], ['40', 'Lou']]) } : d));
    const out = merge(saved, written, draft, [T('Un bis'), grown, T('Fin')])[1] as unknown as { rows: { cells: string[] }[] };
    expect(out.rows.map((r) => r.cells[1])).toEqual(['Nadia', 'Paul', 'Lou']);
  });

  it('passage verrouillé ou valeur reliée déplacés : la fusion passe', () => {
    const blocks = [T('Un'), T('Deux'), locked, T('Coût 12', [{ key: 'k', text: '12', missing: false }]), T('Trois')];
    const written = start(blocks);
    const moved = [written[2]!, written[0]!, written[1]!, written[4]!, written[3]!];
    const theirs = [T('Un'), T('Deux changé ailleurs'), locked, blocks[3]!, T('Trois')];
    const out = merge(blocks, written, moved, theirs);
    expect(out.filter((e) => e.kind === 'keep' && e.from === 2)).toHaveLength(1);
    expect(out.filter((e) => e.kind === 'keep' && e.from === 3)).toHaveLength(1);
  });

  it('image ajoutée avant le Ctrl + S : non touchée depuis, l’autre personne peut la retirer ou la légender', () => {
    const base = start([T('Un'), T('Deux')]);
    const written: DraftBlock[] = [base[0]!, { key: 'n7', from: null, dirty: true, block: picture('new-1') }, base[1]!];
    const saved = [T('Un'), picture('empreinte'), T('Deux')];
    expect(merge(saved, written, written, [T('Un'), T('Deux bis')])).toHaveLength(2);
    expect(merge(saved, written, written, [T('Un'), picture('empreinte', 'Plan'), T('Deux')])[1]).toEqual({ kind: 'keep', from: 1 });
  });

  it('rien de touché depuis : tout vient de la version arrivée ; listes qui ne se répondent pas : aucun rang deviné', () => {
    const written = start(v1);
    expect(rebaseDraft(written, written, v1)!.every((d) => !d.dirty)).toBe(true);
    expect(rebaseDraft(written, written, v1.slice(1))).toBeNull();
  });
});
