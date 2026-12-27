/**
 * D-288, tranche Doc-H (S15-b) — comparer et fusionner deux versions natives d'un livrable (`mergeNativeVersions`, fonction pure).
 * Bloc par bloc : identique ou changé d'un seul côté → repris ; changé des deux côtés → règle unique de `core/meetings/merge.ts`
 * (même modification, ou lignes distinctes d'un texte simple), sinon conflit laissé au choix (jamais deviné) ; tableaux ligne par
 * ligne et cellule par cellule ; passages verrouillés jamais fusionnés ni proposés au choix.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { compareNativeVersions, mergeNativeVersions, missingChoices, nativeMergeEdits, type NativeComparePiece, type NativeMergeMine, type NativeMergePiece } from '../../src/core/documents/native-merge';

const title = (text: string): NativeBlock => ({ kind: 'title', text, links: [] });
const field = (label: string, text: string, linked = false): NativeBlock => ({ kind: 'field', label, text, links: linked ? [{ key: label.toLowerCase(), text, missing: false }] : [] });
const para = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [] });
const bold = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: [{ kind: 'strong', text }] });
const table = (columns: string[], rows: string[][]): NativeBlock => ({ kind: 'table', columns, rows: rows.map((cells) => ({ cells, links: cells.map(() => []) })) });
const locked = (preview: string): NativeBlock => ({ kind: 'locked', reason: 'image ou objet', preview });

/** Brouillon : chaque bloc de `base` à son rang, sauf ceux remplacés (`changes`), retirés (`null`) ; ajouts après un rang. */
function draft(base: NativeBlock[], changes: Record<number, NativeBlock | null> = {}, added: Record<number, NativeBlock[]> = {}): NativeMergeMine[] {
  const out: NativeMergeMine[] = [];
  for (const b of added[-1] ?? []) out.push({ from: null, block: b });
  base.forEach((b, i) => {
    const c = changes[i];
    if (c !== null) {
      const block = c ?? b;
      out.push({ from: i, block, ...(block.kind === 'table' && b.kind === 'table' ? { rowsFrom: block.rows.map((_, n) => (n < b.rows.length ? n : null)) } : {}) });
    }
    for (const a of added[i] ?? []) out.push({ from: null, block: a });
  });
  return out;
}

/** Demande d'un bloc du brouillon (comme l'écran : réécrit avec son rang dans la version arrivée, ou sans rang). */
const mineEditOf = (mine: NativeMergeMine[]) => (i: number, from: number | null): NativeEditBlock => {
  const b = mine[i]!.block;
  const f = from === null ? {} : { from };
  if (b.kind === 'field') return { kind: 'field', label: b.label, text: b.text, ...f };
  if (b.kind === 'table') return { kind: 'table', columns: b.columns, rows: b.rows.map((r, n) => ({ cells: r.cells, ...(from !== null && mine[i]!.rowsFrom?.[n] != null ? { from: mine[i]!.rowsFrom![n]! } : {}) })), ...f };
  if (b.kind === 'locked' || b.kind === 'divider' || b.kind === 'image' || b.kind === 'live') throw new Error('un passage verrouillé ne vient jamais du brouillon');
  return { kind: b.kind, text: b.text, ...f };
};

const kinds = (pieces: NativeMergePiece[]) => pieces.map((p) => (p.kind === 'theirs' ? `T${p.theirs}:${p.status}` : p.kind === 'mine' ? `M${p.mine}${p.from === null ? '' : `@${p.from}`}` : p.kind === 'removed' ? `-${p.side}:${p.base}` : p.kind === 'conflict' ? `?${p.id}` : `${p.kind}@${p.theirs}`));

const BASE: NativeBlock[] = [title('PV de recette'), field('Décision', '[Valeur absente : décision]', true), field('Signataires', '[Valeur absente : signataires]', true), para('Recette menée en octobre.'), table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier']])];

describe('mandat-doc-h — identique, ou changé d’un seul côté : repris sans choix', () => {
  it('rien de changé : toute la version arrivée gardée à l’octet, aucun conflit', () => {
    const m = mergeNativeVersions(BASE, draft(BASE), BASE);
    expect(m.conflicts).toEqual([]);
    expect(kinds(m.pieces)).toEqual(['T0:same', 'T1:same', 'T2:same', 'T3:same', 'T4:same']);
    expect(nativeMergeEdits(m, {}, mineEditOf(draft(BASE)))).toEqual({ edits: BASE.map((_, i) => ({ kind: 'keep', from: i })) });
  });

  it('mon brouillon change la décision, la version arrivée change le paragraphe : les deux repris, mon bloc avec son rang dans la version arrivée', () => {
    const mine = draft(BASE, { 1: field('Décision', 'prononcée', true) });
    const theirs = BASE.map((b, i) => (i === 3 ? para('Recette menée en novembre.') : b));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual([]);
    expect(kinds(m.pieces)).toEqual(['T0:same', 'M1@1', 'T2:same', 'T3:theirs', 'T4:same']);
    const r = nativeMergeEdits(m, {}, mineEditOf(mine));
    expect(r).toEqual({ edits: [{ kind: 'keep', from: 0 }, { kind: 'field', label: 'Décision', text: 'prononcée', from: 1 }, { kind: 'keep', from: 2 }, { kind: 'keep', from: 3 }, { kind: 'keep', from: 4 }] });
  });

  it('même modification des deux côtés : gardée une fois (version arrivée), sans conflit', () => {
    const mine = draft(BASE, { 2: field('Signataires', 'Lucie Bernard', true) });
    const theirs = BASE.map((b, i) => (i === 2 ? field('Signataires', 'Lucie Bernard', true) : b));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual([]);
    expect(kinds(m.pieces)[2]).toBe('T2:same');
  });

  it('paragraphe simple de plusieurs lignes changé des deux côtés sur des lignes distinctes : fusionné ligne à ligne (règle des comptes rendus)', () => {
    const base = [para('ligne 1\nligne 2\nligne 3\nligne 4')];
    const mine = draft(base, { 0: para('ligne 1 revue\nligne 2\nligne 3\nligne 4') });
    const theirs = [para('ligne 1\nligne 2\nligne 3\nligne 4 revue')];
    const m = mergeNativeVersions(base, mine, theirs);
    expect(m.conflicts).toEqual([]);
    expect(m.pieces).toEqual([{ kind: 'merged', theirs: 0, block: { kind: 'text', text: 'ligne 1 revue\nligne 2\nligne 3\nligne 4 revue', links: [], spans: [{ kind: 'text', text: 'ligne 1 revue\nligne 2\nligne 3\nligne 4 revue' }] } }]);
    expect(nativeMergeEdits(m, {}, mineEditOf(mine))).toEqual({ edits: [{ kind: 'text', text: 'ligne 1 revue\nligne 2\nligne 3\nligne 4 revue', from: 0 }] });
  });

  it('ajout d’un seul côté et suppression d’un seul côté : repris', () => {
    const mine = draft(BASE, {}, { 0: [para('Paragraphe ajouté par moi.')] });
    const theirs = BASE.filter((_, i) => i !== 3);
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual([]);
    expect(kinds(m.pieces)).toEqual(['T0:same', 'M1', 'T1:same', 'T2:same', '-theirs:3', 'T3:same']);
  });
});

describe('mandat-doc-h — changé des deux côtés : choix explicite de la personne, jamais deviné', () => {
  const mine = draft(BASE, { 2: field('Signataires', 'Camille Martin', true) });
  const theirs = BASE.map((b, i) => (i === 2 ? field('Signataires', 'Lucie Bernard', true) : b));

  it('même champ, valeurs différentes : conflit ; aucune demande tant qu’il n’est pas tranché', () => {
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual(['b2']);
    const c = m.pieces[2]!;
    expect(c).toMatchObject({ kind: 'conflict', id: 'b2', reason: 'Modifié des deux côtés' });
    expect(c.kind === 'conflict' && c.options.map((o) => o.side)).toEqual(['mine', 'theirs']);
    expect(nativeMergeEdits(m, {}, mineEditOf(mine))).toEqual({ missing: ['b2'] });
    // Un choix inconnu ou invalide ne vaut pas choix.
    expect(nativeMergeEdits(m, { b2: 'both' }, mineEditOf(mine))).toEqual({ missing: ['b2'] });
  });

  it('choix « mon brouillon » : mon bloc réécrit sans rang (lien jamais rattaché à l’autre texte) ; choix « version arrivée » : gardée à l’octet', () => {
    const m = mergeNativeVersions(BASE, mine, theirs);
    const mineChoice = nativeMergeEdits(m, { b2: 'mine' }, mineEditOf(mine));
    expect('edits' in mineChoice && mineChoice.edits[2]).toEqual({ kind: 'field', label: 'Signataires', text: 'Camille Martin' });
    const theirsChoice = nativeMergeEdits(m, { b2: 'theirs' }, mineEditOf(mine));
    expect('edits' in theirsChoice && theirsChoice.edits[2]).toEqual({ kind: 'keep', from: 2 });
  });

  it('mise en forme : un paragraphe mis en gras d’un côté et réécrit de l’autre est un conflit (jamais fusionné ligne à ligne)', () => {
    const base = [para('Recette menée.')];
    const m = mergeNativeVersions(base, draft(base, { 0: bold('Recette menée.') }), [para('Recette menée et close.')]);
    expect(m.conflicts).toEqual(['b0']);
  });

  it('ajouts différents au même endroit : conflit à trois choix (mien, sien, les deux dans cet ordre)', () => {
    const mineAdd = draft(BASE, {}, { 3: [para('Mon ajout.')] });
    const theirsAdd = [...BASE.slice(0, 4), para('Son ajout.'), BASE[4]!];
    const m = mergeNativeVersions(BASE, mineAdd, theirsAdd);
    expect(m.conflicts).toEqual(['b4']);
    const r = nativeMergeEdits(m, { b4: 'both' }, mineEditOf(mineAdd));
    expect('edits' in r && r.edits.slice(4, 6)).toEqual([{ kind: 'text', text: 'Mon ajout.' }, { kind: 'keep', from: 4 }]);
  });

  it('supprimé d’un côté, modifié de l’autre : conflit (supprimer ou garder la modification)', () => {
    const m1 = mergeNativeVersions(BASE, draft(BASE, { 3: null }), BASE.map((b, i) => (i === 3 ? para('Recette menée en novembre.') : b)));
    expect(m1.pieces[3]).toMatchObject({ kind: 'conflict', reason: 'Supprimé dans mon brouillon, modifié dans la version arrivée' });
    const m2 = mergeNativeVersions(BASE, draft(BASE, { 3: para('Recette menée en novembre.') }), BASE.filter((_, i) => i !== 3));
    expect(m2.pieces[3]).toMatchObject({ kind: 'conflict', reason: 'Modifié dans mon brouillon, supprimé dans la version arrivée' });
  });
});

describe('mandat-doc-h — tableaux : ligne par ligne, cellule par cellule', () => {
  it('ligne ajoutée par la version arrivée, cellule modifiée par moi dans une autre ligne : les deux repris, rangs de lignes gardés', () => {
    const mine = draft(BASE, { 4: table(['Réf.', 'Intitulé'], [['R1', 'Bulletin corrigé'], ['R2', 'Export à vérifier']]) });
    const theirs = BASE.map((b, i) => (i === 4 ? table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier'], ['R3', 'Virement en retard']]) : b));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual([]);
    const r = nativeMergeEdits(m, {}, mineEditOf(mine));
    expect('edits' in r && r.edits[4]).toEqual({
      kind: 'table',
      from: 4,
      columns: ['Réf.', 'Intitulé'],
      rows: [{ cells: ['R1', 'Bulletin corrigé'], from: 0 }, { cells: ['R2', 'Export à vérifier'], from: 1 }, { cells: ['R3', 'Virement en retard'], from: 2 }],
    });
  });

  it('même cellule changée des deux côtés : conflit de cellule seulement, le reste de la ligne fusionné', () => {
    const mine = draft(BASE, { 4: table(['Réf.', 'Intitulé'], [['R1-a', 'Bulletin corrigé'], ['R2', 'Export à vérifier']]) });
    const theirs = BASE.map((b, i) => (i === 4 ? table(['Réf.', 'Intitulé'], [['R1', 'Bulletin refait'], ['R2', 'Export vérifié']]) : b));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual(['b4.l0.c1']);
    expect(nativeMergeEdits(m, {}, mineEditOf(mine))).toEqual({ missing: ['b4.l0.c1'] });
    const r = nativeMergeEdits(m, { 'b4.l0.c1': 'theirs' }, mineEditOf(mine));
    expect('edits' in r && r.edits[4]).toEqual({
      kind: 'table',
      from: 4,
      columns: ['Réf.', 'Intitulé'],
      rows: [{ cells: ['R1-a', 'Bulletin refait'], from: 0 }, { cells: ['R2', 'Export vérifié'], from: 1 }],
    });
  });

  it('lignes ajoutées des deux côtés au même endroit : conflit de lignes ; colonnes de largeur différente : conflit du tableau entier', () => {
    const mine = draft(BASE, { 4: table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier'], ['R3', 'Mon ajout']]) });
    const theirs = BASE.map((b, i) => (i === 4 ? table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier'], ['R3', 'Son ajout']]) : b));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual(['b4.l2']);
    const r = nativeMergeEdits(m, { 'b4.l2': 'both' }, mineEditOf(mine));
    expect('edits' in r && r.edits[4]).toMatchObject({ rows: [{ cells: ['R1', 'Bulletin à revoir'], from: 0 }, { cells: ['R2', 'Export à vérifier'], from: 1 }, { cells: ['R3', 'Mon ajout'] }, { cells: ['R3', 'Son ajout'], from: 2 }] });
    const wide = BASE.map((b, i) => (i === 4 ? table(['Réf.', 'Intitulé', 'État'], [['R1', 'Bulletin à revoir', 'ouvert'], ['R2', 'Export à vérifier', 'ouvert']]) : b));
    const m2 = mergeNativeVersions(BASE, mine, wide);
    expect(m2.pieces[4]).toMatchObject({ kind: 'conflict', id: 'b4', reason: 'Modifié des deux côtés' });
  });
});

describe('mandat-doc-h — lignes de tableau ajoutées ou supprimées d’un seul côté : jamais devinées', () => {
  const R = (rows: string[][]) => table(['Réf.', 'Intitulé'], rows);
  const withTable = (t: NativeBlock) => BASE.map((b, i) => (i === 4 ? t : b));

  it('ligne supprimée dans mon brouillon, modifiée dans la version arrivée : conflit de ligne (la modification de l’autre auteur n’est jamais perdue)', () => {
    const mine = draft(BASE, { 4: R([['R1', 'Bulletin à revoir']]) });
    const theirs = withTable(R([['R1', 'Bulletin à revoir'], ['R2', 'Export vérifié par Lucie']]));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual(['b4.l1']);
    const t = m.pieces[4]!;
    expect(t.kind === 'table' && t.rows[1]).toMatchObject({ kind: 'conflict', id: 'b4.l1', reason: 'Ligne supprimée dans mon brouillon, modifiée dans la version arrivée' });
    expect(nativeMergeEdits(m, {}, mineEditOf(mine))).toEqual({ missing: ['b4.l1'] });
    const kept = nativeMergeEdits(m, { 'b4.l1': 'theirs' }, mineEditOf(mine));
    expect('edits' in kept && kept.edits[4]).toMatchObject({ rows: [{ cells: ['R1', 'Bulletin à revoir'], from: 0 }, { cells: ['R2', 'Export vérifié par Lucie'], from: 1 }] });
    const removed = nativeMergeEdits(m, { 'b4.l1': 'mine' }, mineEditOf(mine));
    expect('edits' in removed && removed.edits[4]).toMatchObject({ rows: [{ cells: ['R1', 'Bulletin à revoir'], from: 0 }] });
  });

  it('ligne modifiée dans mon brouillon, supprimée dans la version arrivée : conflit de ligne (ma correction n’est jamais perdue)', () => {
    const mine = draft(BASE, { 4: R([['R1', 'Bulletin à revoir'], ['R2', 'Export corrigé par moi']]) });
    const theirs = withTable(R([['R1', 'Bulletin à revoir']]));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual(['b4.l1']);
    const t = m.pieces[4]!;
    expect(t.kind === 'table' && t.rows[1]).toMatchObject({ kind: 'conflict', id: 'b4.l1', reason: 'Ligne modifiée dans mon brouillon, supprimée dans la version arrivée' });
    expect(nativeMergeEdits(m, {}, mineEditOf(mine))).toEqual({ missing: ['b4.l1'] });
    const mineKept = nativeMergeEdits(m, { 'b4.l1': 'mine' }, mineEditOf(mine));
    // Ma ligne reprise au terme du conflit : réécrite sans rang (aucun lien rattaché à une ligne supprimée).
    expect('edits' in mineKept && mineKept.edits[4]).toEqual({ kind: 'table', from: 4, columns: ['Réf.', 'Intitulé'], rows: [{ cells: ['R1', 'Bulletin à revoir'], from: 0 }, { cells: ['R2', 'Export corrigé par moi'] }] });
  });

  it('ligne ajoutée par mon seul brouillon, la version arrivée changeant une autre ligne : ma ligne gardée, état « mine »', () => {
    const mine = draft(BASE, { 4: R([['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier'], ['R3', 'Virement ajouté par moi']]) });
    const theirs = withTable(R([['R1', 'Bulletin refait'], ['R2', 'Export à vérifier']]));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(m.conflicts).toEqual([]);
    const t = m.pieces[4]!;
    expect(t.kind === 'table' && t.rows[2]).toEqual({ kind: 'row', cells: [{ text: 'R3', status: 'mine' }, { text: 'Virement ajouté par moi', status: 'mine' }], theirs: null, status: 'mine' });
    const r = nativeMergeEdits(m, {}, mineEditOf(mine));
    expect('edits' in r && r.edits[4]).toEqual({ kind: 'table', from: 4, columns: ['Réf.', 'Intitulé'], rows: [{ cells: ['R1', 'Bulletin refait'], from: 0 }, { cells: ['R2', 'Export à vérifier'], from: 1 }, { cells: ['R3', 'Virement ajouté par moi'] }] });
  });
});

describe('mandat-doc-h — passages verrouillés : jamais fusionnés, jamais au choix', () => {
  const base = [title('CR fournisseur'), locked('Chapitre stylé'), para('Paragraphe simple.'), locked('')];

  it('passage verrouillé de la version arrivée toujours gardé à l’octet, une fois, quel que soit le choix', () => {
    const mine = draft(base, { 2: para('Paragraphe revu par moi.') }, { 1: [para('Mon ajout.')] });
    const theirs = [title('CR fournisseur'), locked('Chapitre stylé'), locked('Image ajoutée'), para('Paragraphe revu par lui.'), locked('')];
    const m = mergeNativeVersions(base, mine, theirs);
    // L'image ajoutée au même endroit que mon paragraphe n'est pas en conflit : les deux sont gardés.
    expect(kinds(m.pieces)).toEqual(['T0:same', 'T1:locked', 'M2', 'T2:locked', '?b3', 'T4:locked']);
    for (const side of ['mine', 'theirs'] as const) {
      const r = nativeMergeEdits(m, { b3: side }, mineEditOf(mine));
      if (!('edits' in r)) throw new Error('choix attendu');
      const keeps = r.edits.filter((e) => e.kind === 'keep').map((e) => (e as { from: number }).from);
      for (const l of [1, 2, 4]) expect(keeps.filter((k) => k === l), `${side} : bloc verrouillé ${l}`).toHaveLength(1);
    }
    // Aucune option de conflit ne contient un passage verrouillé à choisir ou à écarter.
    for (const p of m.pieces) if (p.kind === 'conflict') for (const o of p.options) for (const t of o.pieces) if (t.kind === 'theirs') expect(theirs[t.theirs]!.kind).not.toBe('locked');
  });

  it('passage verrouillé retiré par la version arrivée : retiré (la version arrivée fait foi) ; ajouté par elle à côté de mon ajout : les deux gardés', () => {
    const mine = draft(base, {}, { 2: [para('Mon ajout.')] });
    const theirs = [title('CR fournisseur'), para('Paragraphe simple.'), locked('Révision'), locked('')].filter((b) => !(b.kind === 'locked' && b.preview === 'Chapitre stylé'));
    const m = mergeNativeVersions(base, mine, theirs);
    expect(m.conflicts).toEqual([]);
    expect(kinds(m.pieces)).toEqual(['T0:same', '-theirs:1', 'T1:same', 'M3', 'T2:locked', 'T3:locked']);
  });

  it('paragraphe devenu verrouillé dans la version arrivée et modifié par moi : le passage verrouillé est gardé hors du choix ; mon texte, à garder ou non', () => {
    const b2 = [para('Texte simple.')];
    const m = mergeNativeVersions(b2, draft(b2, { 0: para('Texte revu.') }), [locked('Texte simple.')]);
    expect(kinds(m.pieces)).toEqual(['T0:locked', '?b1']);
    expect(m.pieces[1]).toMatchObject({ kind: 'conflict', options: [{ side: 'mine', pieces: [{ kind: 'mine', mine: 0, from: null }] }, { side: 'theirs', pieces: [] }] });
  });
});

describe('mandat-doc-h — repérage et garde-fous', () => {
  it('paragraphe inséré par la version arrivée devant un paragraphe qu’elle modifie : chacun apparié à son voisin le plus proche', () => {
    const base = [title('T'), para('Le comité valide le budget.\nLe calendrier suit.\nFin.')];
    const mine = draft(base, { 1: para('Le comité valide le budget 2031.\nLe calendrier suit.\nFin.') });
    const theirs = [title('T'), para('Nouveau préambule sans rapport.'), para('Le comité valide le budget.\nLe calendrier suit.\nFin du relevé.')];
    const m = mergeNativeVersions(base, mine, theirs);
    // Le paragraphe modifié des deux côtés sur des lignes distinctes est fusionné ; le préambule est un ajout de la version arrivée.
    expect(m.conflicts).toEqual([]);
    expect(kinds(m.pieces)).toEqual(['T0:same', 'T1:theirs', 'merged@2']);
    expect(m.pieces[2]).toMatchObject({ block: { text: 'Le comité valide le budget 2031.\nLe calendrier suit.\nFin du relevé.' } });
  });

  it('résultat déterministe et identique pour les mêmes entrées ; brouillon dans le désordre refusé', () => {
    const mine = draft(BASE, { 1: field('Décision', 'prononcée', true) });
    expect(mergeNativeVersions(BASE, mine, BASE)).toEqual(mergeNativeVersions(BASE, mine, BASE));
    expect(() => mergeNativeVersions(BASE, [{ from: 2, block: BASE[2]! }, { from: 1, block: BASE[1]! }], BASE)).toThrow(/n'est pas dans l'ordre/);
  });

  it('missingChoices liste blocs, lignes et cellules à trancher dans l’ordre', () => {
    const mine = draft(BASE, { 2: field('Signataires', 'A', true), 4: table(['Réf.', 'Intitulé'], [['R1', 'x'], ['R2', 'Export à vérifier']]) });
    const theirs = BASE.map((b, i) => (i === 2 ? field('Signataires', 'B', true) : i === 4 ? table(['Réf.', 'Intitulé'], [['R1', 'y'], ['R2', 'Export à vérifier']]) : b));
    const m = mergeNativeVersions(BASE, mine, theirs);
    expect(missingChoices(m, {})).toEqual(['b2', 'b4.l0.c1']);
    expect(missingChoices(m, { b2: 'theirs' })).toEqual(['b4.l0.c1']);
    expect(missingChoices(m, { b2: 'theirs', 'b4.l0.c1': 'mine' })).toEqual([]);
  });
});

/** Comparaison en lecture seule de deux versions enregistrées (version reçue et version précédente), sans brouillon. */
describe('mandat-doc-h — comparer une version et la précédente (lecture seule, sans version commune)', () => {
  const states = (pieces: NativeComparePiece[]) => pieces.map((p) => `${p.status}:${p.before ?? '-'}>${p.after ?? '-'}`);

  it('versions identiques : tout identique, rien de modifié', () => {
    const c = compareNativeVersions(BASE, BASE);
    expect(states(c.pieces)).toEqual(['same:0>0', 'same:1>1', 'same:2>2', 'same:3>3', 'same:4>4']);
    expect(c.counts).toEqual({ same: 5, changed: 0, added: 0, removed: 0 });
  });

  it('champ modifié, paragraphe ajouté, paragraphe retiré : chacun à sa place, avant et après', () => {
    const after = [BASE[0]!, field('Décision', 'prononcée avec réserves', true), BASE[2]!, BASE[4]!, para('Paragraphe ajouté par le prestataire.')];
    const c = compareNativeVersions(BASE, after);
    expect(states(c.pieces)).toEqual(['same:0>0', 'changed:1>1', 'same:2>2', 'removed:3>-', 'same:4>3', 'added:->4']);
    // Un paragraphe remplacé au même endroit est apparié à son voisin : « modifié » (avant, après), comme dans la fusion.
    expect(states(compareNativeVersions(BASE, BASE.map((b, i) => (i === 3 ? para('Autre texte.') : b))).pieces)[3]).toBe('changed:3>3');
    expect(c.counts).toEqual({ same: 3, changed: 1, added: 1, removed: 1 });
  });

  it('mise en forme seule changée : modifié (jamais dit identique)', () => {
    const c = compareNativeVersions([para('Recette menée.')], [bold('Recette menée.')]);
    expect(states(c.pieces)).toEqual(['changed:0>0']);
  });

  it('tableau : ligne modifiée, ligne retirée, ligne ajoutée, ligne par ligne', () => {
    const before = [table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier'], ['R3', 'Virement en retard']])];
    const after = [table(['Réf.', 'Intitulé'], [['R1', 'Bulletin refait'], ['R3', 'Virement en retard'], ['R4', 'Nouvelle réserve']])];
    const c = compareNativeVersions(before, after);
    expect(states(c.pieces)).toEqual(['changed:0>0']);
    expect(c.pieces[0]!.rows).toEqual([
      { status: 'changed', before: ['R1', 'Bulletin à revoir'], after: ['R1', 'Bulletin refait'] },
      { status: 'removed', before: ['R2', 'Export à vérifier'], after: null },
      { status: 'same', before: ['R3', 'Virement en retard'], after: ['R3', 'Virement en retard'] },
      { status: 'added', before: null, after: ['R4', 'Nouvelle réserve'] },
    ]);
  });

  it('tableau dont le nombre de colonnes change : comparé en entier (avant, après), sans détail de lignes deviné', () => {
    const before = [table(['Réf.', 'Intitulé'], [['R1', 'x']])];
    const after = [table(['Réf.', 'Intitulé', 'État'], [['R1', 'x', 'ouvert']])];
    const c = compareNativeVersions(before, after);
    expect(c.pieces).toEqual([{ status: 'changed', before: 0, after: 0, rows: null }]);
  });

  it('passage verrouillé : identique s’il n’a pas bougé, modifié sinon ; rien n’est écrit (fonction pure, déterministe)', () => {
    const before = [title('CR'), locked('Image')];
    expect(states(compareNativeVersions(before, before).pieces)).toEqual(['same:0>0', 'same:1>1']);
    expect(states(compareNativeVersions(before, [title('CR'), locked('Image remplacée')]).pieces)).toEqual(['same:0>0', 'changed:1>1']);
    expect(compareNativeVersions(BASE, BASE.slice(1))).toEqual(compareNativeVersions(BASE, BASE.slice(1)));
  });
});
