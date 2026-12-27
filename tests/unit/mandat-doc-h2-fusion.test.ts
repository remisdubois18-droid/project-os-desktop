/**
 * D-288, tranche doc-h2 (S15-b, reste) — fusionner deux versions **déjà enregistrées** d'un livrable, sans brouillon, à partir d'une
 * version commune choisie (`alignSavedVersion`, `mergeSavedVersions`, fonctions pures). Même règle que la fusion d'un brouillon
 * (Doc-H) : changé d'un seul côté → repris ; changé des deux côtés → conflit laissé au choix ; passages verrouillés gardés, jamais
 * proposés au choix. Versions non consécutives : la version commune n'est pas forcément la précédente.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { alignSavedVersion, compareNativeVersions, mergeSavedVersions, missingChoices, nativeMergeEdits, type NativeMergeMine, type NativeMergePiece } from '../../src/core/documents/native-merge';

const title = (text: string): NativeBlock => ({ kind: 'title', text, links: [] });
const field = (label: string, text: string, linked = false): NativeBlock => ({ kind: 'field', label, text, links: linked ? [{ key: label.toLowerCase(), text, missing: false }] : [] });
const para = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [] });
const table = (columns: string[], rows: string[][]): NativeBlock => ({ kind: 'table', columns, rows: rows.map((cells) => ({ cells, links: cells.map(() => []) })) });
const locked = (preview: string): NativeBlock => ({ kind: 'locked', reason: 'image ou objet', preview });
const v = (version: number, blocks: NativeBlock[]) => ({ version, blocks });

/** Demande d'un bloc de la version reprise (comme l'écran : réécrit avec son rang dans la version gardée, ou sans rang). */
const mineEditOf = (mine: readonly NativeMergeMine[]) => (i: number, from: number | null): NativeEditBlock => {
  const b = mine[i]!.block;
  const f = from === null ? {} : { from };
  if (b.kind === 'field') return { kind: 'field', label: b.label, text: b.text, ...f };
  if (b.kind === 'table') return { kind: 'table', columns: b.columns, rows: b.rows.map((r, n) => ({ cells: r.cells, ...(from !== null && mine[i]!.rowsFrom?.[n] != null ? { from: mine[i]!.rowsFrom![n]! } : {}) })), ...f };
  if (b.kind === 'locked' || b.kind === 'divider' || b.kind === 'image' || b.kind === 'live') throw new Error('un passage verrouillé n’est jamais réécrit');
  return { kind: b.kind, text: b.text, ...f };
};

const kinds = (pieces: NativeMergePiece[]) => pieces.map((p) => (p.kind === 'theirs' ? `T${p.theirs}:${p.status}` : p.kind === 'mine' ? `M${p.mine}${p.from === null ? '' : `@${p.from}`}` : p.kind === 'removed' ? `-${p.side}:${p.base}` : p.kind === 'conflict' ? `?${p.id}` : `${p.kind}@${p.theirs}`));

const V1: NativeBlock[] = [title('PV de recette'), field('Décision', 'à prononcer', true), field('Signataires', 'à compléter', true), para('Recette menée en octobre.'), table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier']])];

describe('doc-h2 — une version enregistrée repérée dans la version commune', () => {
  it('blocs gardés, modifiés, ajoutés et retirés : rangs croissants dans la version commune, `null` pour un ajout', () => {
    const v3 = [V1[0]!, field('Décision', 'prononcée', true), para('Note ajoutée.'), V1[3]!, V1[4]!];
    const mine = alignSavedVersion(V1, v3);
    expect(mine.map((m) => m.from)).toEqual([0, 1, null, 3, 4]);
    expect(mine[1]!.block).toBe(v3[1]);
  });

  it('tableau : chaque ligne repérée dans le tableau commun (ligne modifiée gardée à son rang, ligne ajoutée sans rang)', () => {
    const v2 = [...V1.slice(0, 4), table(['Réf.', 'Intitulé'], [['R1', 'Bulletin corrigé'], ['R2', 'Export à vérifier'], ['R3', 'Virement en retard']])];
    expect(alignSavedVersion(V1, v2)[4]!.rowsFrom).toEqual([0, 1, null]);
    // Tableau ajouté : aucune ligne n'a de rang.
    const added = alignSavedVersion(V1.slice(0, 4), v2)[4]!;
    expect(added).toMatchObject({ from: null, rowsFrom: [null, null, null] });
  });
});

describe('doc-h2 — fusion de deux versions enregistrées, versions non consécutives', () => {
  // V1 commune ; V2 (Claire) change la décision et corrige une réserve ; V3 (sans rapport) ; V4 (prestataire, parti de V1)
  // change les signataires et ajoute une réserve.
  const V2 = [V1[0]!, field('Décision', 'prononcée avec une réserve', true), V1[2]!, V1[3]!, table(['Réf.', 'Intitulé'], [['R1', 'Bulletin corrigé'], ['R2', 'Export à vérifier']])];
  const V4 = [V1[0]!, V1[1]!, field('Signataires', 'Marie Martin', true), V1[3]!, table(['Réf.', 'Intitulé'], [['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier'], ['R3', 'Virement en retard']])];

  it('changé d’un seul côté : repris sans choix ; la version la plus récente est gardée à l’octet, l’autre reprise bloc par bloc', () => {
    const plan = mergeSavedVersions(v(1, V1), v(2, V2), v(4, V4));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.kept).toBe('second');
    expect(plan.merge.conflicts).toEqual([]);
    expect(kinds(plan.merge.pieces)).toEqual(['T0:same', 'M1@1', 'T2:theirs', 'T3:same', 'table@4']);
    const result = nativeMergeEdits(plan.merge, {}, mineEditOf(plan.mine));
    expect(result).toEqual({
      edits: [
        { kind: 'keep', from: 0 },
        { kind: 'field', label: 'Décision', text: 'prononcée avec une réserve', from: 1 },
        { kind: 'keep', from: 2 },
        { kind: 'keep', from: 3 },
        { kind: 'table', from: 4, columns: ['Réf.', 'Intitulé'], rows: [{ cells: ['R1', 'Bulletin corrigé'], from: 0 }, { cells: ['R2', 'Export à vérifier'], from: 1 }, { cells: ['R3', 'Virement en retard'], from: 2 }] },
      ],
    });
  });

  it('changé des deux côtés : conflit, aucune demande sans choix ; le choix de la personne est appliqué, rien n’est deviné', () => {
    const V4b = V4.map((b, i) => (i === 1 ? field('Décision', 'ajournée', true) : b));
    const plan = mergeSavedVersions(v(1, V1), v(2, V2), v(4, V4b));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.merge.conflicts).toEqual(['b1']);
    expect(missingChoices(plan.merge, {})).toEqual(['b1']);
    expect(nativeMergeEdits(plan.merge, {}, mineEditOf(plan.mine))).toEqual({ missing: ['b1'] });
    const mine = nativeMergeEdits(plan.merge, { b1: 'mine' }, mineEditOf(plan.mine));
    // Repris au terme d'un conflit : réécrit sans rang (le lien n'est jamais rattaché à l'autre texte).
    expect('edits' in mine && mine.edits[1]).toEqual({ kind: 'field', label: 'Décision', text: 'prononcée avec une réserve' });
    const theirs = nativeMergeEdits(plan.merge, { b1: 'theirs' }, mineEditOf(plan.mine));
    expect('edits' in theirs && theirs.edits[1]).toEqual({ kind: 'keep', from: 1 });
  });

  it('version commune plus ancienne que la précédente : ce qui est commun aux deux versions n’est pas pris pour un changement', () => {
    // V2 et V3 partagent un changement fait après V1 (titre) ; comparées depuis V1, ce changement identique est repris une fois.
    const V2t = V2.map((b, i) => (i === 0 ? title('PV de recette (v2)') : b));
    const V4t = V4.map((b, i) => (i === 0 ? title('PV de recette (v2)') : b));
    const plan = mergeSavedVersions(v(1, V1), v(2, V2t), v(4, V4t));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.merge.conflicts).toEqual([]);
    expect(kinds(plan.merge.pieces)[0]).toBe('T0:same');
  });

  it('ordre des versions sans effet sur le résultat retenu (la plus récente reste celle gardée à l’octet)', () => {
    const a = mergeSavedVersions(v(1, V1), v(2, V2), v(4, V4));
    const b = mergeSavedVersions(v(1, V1), v(4, V4), v(2, V2));
    if ('refusal' in a || 'refusal' in b) throw new Error('refus inattendu');
    expect(b.kept).toBe('first');
    expect(nativeMergeEdits(b.merge, {}, mineEditOf(b.mine))).toEqual(nativeMergeEdits(a.merge, {}, mineEditOf(a.mine)));
  });

  it('la comparaison en lecture seule de deux versions quelconques ne dépend pas de leur rang (V2 et V4)', () => {
    const c = compareNativeVersions(V2, V4);
    expect(c.counts).toEqual({ same: 2, changed: 3, added: 0, removed: 0 });
  });
});

describe('doc-h2 — passages verrouillés', () => {
  const C = [title('CR fournisseur'), locked('Image du schéma'), para('Statut : à relire.'), para('Paragraphe simple.')];

  it('passage verrouillé commun : gardé tel quel, jamais proposé au choix, même si l’autre version change tout autour', () => {
    const A = [C[0]!, C[1]!, para('Statut : relu.'), C[3]!];
    const B = [C[0]!, C[1]!, C[2]!, para('Paragraphe simple, complété.')];
    const plan = mergeSavedVersions(v(1, C), v(2, A), v(3, B));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.merge.conflicts).toEqual([]);
    expect(kinds(plan.merge.pieces)).toEqual(['T0:same', 'T1:locked', 'M2@2', 'T3:theirs']);
  });

  it('passage verrouillé ajouté par la plus ancienne seulement : elle devient la version gardée à l’octet (rien n’est perdu)', () => {
    const A = [C[0]!, C[1]!, locked('Image ajoutée par le prestataire'), C[2]!, C[3]!];
    const B = [C[0]!, C[1]!, C[2]!, para('Paragraphe simple, complété.')];
    const plan = mergeSavedVersions(v(1, C), v(2, A), v(3, B));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.kept).toBe('first');
    expect(plan.merge.conflicts).toEqual([]);
    expect(kinds(plan.merge.pieces)).toEqual(['T0:same', 'T1:locked', 'T2:locked', 'T3:same', 'M3@4']);
  });

  it('passage verrouillé remplacé par la plus ancienne seulement (image changée) : elle est gardée à l’octet, son image n’est pas perdue', () => {
    const A = [C[0]!, locked('Image du schéma, refaite'), C[2]!, C[3]!];
    const B = [C[0]!, C[1]!, C[2]!, para('Paragraphe simple, complété.')];
    const plan = mergeSavedVersions(v(1, C), v(2, A), v(3, B));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.kept).toBe('first');
    expect(kinds(plan.merge.pieces)).toEqual(['T0:same', 'T1:locked', 'T2:same', 'M3@3']);
  });

  it('passage verrouillé retiré par la plus ancienne seulement : elle est gardée, le retrait n’est pas annulé en silence', () => {
    const A = [C[0]!, C[2]!, C[3]!];
    const B = [C[0]!, C[1]!, C[2]!, para('Paragraphe simple, complété.')];
    const plan = mergeSavedVersions(v(1, C), v(2, A), v(3, B));
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.kept).toBe('first');
    expect(kinds(plan.merge.pieces)).toEqual(['T0:same', '-theirs:1', 'T1:same', 'M3@2']);
  });

  it('passages verrouillés touchés des deux côtés (l’un remplacé, l’autre ajouté) : fusion refusée', () => {
    const A = [C[0]!, locked('Image refaite'), C[2]!, C[3]!];
    const B = [...C, locked('Image B')];
    expect(mergeSavedVersions(v(1, C), v(2, A), v(3, B))).toEqual({ refusal: expect.stringContaining('versions 2 et 3') });
  });

  it('passage verrouillé ajouté des deux côtés : fusion refusée, dite (aucun passage perdu ni deviné)', () => {
    const A = [...C, locked('Image A')];
    const B = [locked('Image B'), ...C];
    const plan = mergeSavedVersions(v(1, C), v(2, A), v(3, B));
    expect(plan).toEqual({ refusal: expect.stringContaining('versions 2 et 3') });
  });
});
