/**
 * D-288, tranche doc-h2 (S15-b, reste) — passage réel de l'écran pour la version reprise d'une fusion de deux versions enregistrées
 * (`savedMergeEdit` de `DocumentView.tsx`, qui passe par `initialDraft` et `draftEdit` de l'éditeur) : rangs des blocs et des lignes de
 * tableau dans la version commune, marques d'un paragraphe mis en forme, passage verrouillé jamais réécrit.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeDocument } from '../../src/core/contracts/api/documents';
import { mergeSavedVersions, nativeMergeEdits } from '../../src/core/documents/native-merge';
import { savedMergeEdit } from '../../src/renderer/features/documents/DocumentView';
import { NativeBlockView, savedMergeRefusal } from '../../src/renderer/features/documents/NativeMergePanel';

const para = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: [{ kind: 'text', text }] });
const table = (rows: string[][]): NativeBlock => ({ kind: 'table', columns: ['Réf.', 'Intitulé'], rows: rows.map((cells) => ({ cells, links: cells.map(() => []) })) });
const doc = (version: number, blocks: NativeBlock[]): NativeDocument => ({ documentId: 'd1', versionId: `v${version}`, version, fileName: 'pv.docx', editable: true, refusal: null, blocks } as unknown as NativeDocument);

const COMMON = [para('Introduction.'), { kind: 'text', text: 'Important : à relire', links: [], spans: [{ kind: 'strong', text: 'Important' }, { kind: 'text', text: ' : à relire' }] } as NativeBlock, table([['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier']]), { kind: 'locked', reason: 'image ou objet', preview: 'Schéma' } as NativeBlock];

describe('doc-h2 — demande d’un bloc de la version reprise, par le passage de l’éditeur', () => {
  // V2 (reprise) : paragraphe mis en forme changé, réserve corrigée et ajoutée ; V3 (gardée, plus récente) : introduction changée.
  const v2 = doc(2, [COMMON[0]!, { kind: 'text', text: 'Important : relu', links: [], spans: [{ kind: 'strong', text: 'Important' }, { kind: 'text', text: ' : relu' }] }, table([['R1', 'Bulletin corrigé'], ['R2', 'Export à vérifier'], ['R3', 'Virement en retard']]), COMMON[3]!]);
  const v3 = doc(3, [para('Introduction relue.'), COMMON[1]!, COMMON[2]!, COMMON[3]!]);

  it('paragraphe mis en forme repris avec ses marques ; tableau repris avec le rang de chaque ligne dans le tableau commun', () => {
    const plan = mergeSavedVersions(doc(1, COMMON), v2, v3);
    if ('refusal' in plan) throw new Error(plan.refusal);
    expect(plan.kept).toBe('second');
    const result = nativeMergeEdits(plan.merge, {}, savedMergeEdit(v2, plan.mine));
    if (!('edits' in result)) throw new Error('aucun choix attendu');
    expect(result.edits[0]).toEqual({ kind: 'keep', from: 0 });
    expect(result.edits[1]).toEqual({ kind: 'text', text: 'Important : relu', spans: [{ kind: 'strong', text: 'Important' }, { kind: 'text', text: ' : relu' }], from: 1 });
    expect(result.edits[2]).toEqual({ kind: 'table', from: 2, columns: ['Réf.', 'Intitulé'], rows: [{ cells: ['R1', 'Bulletin corrigé'], from: 0 }, { cells: ['R2', 'Export à vérifier'], from: 1 }, { cells: ['R3', 'Virement en retard'] }] });
    expect(result.edits[3]).toEqual({ kind: 'keep', from: 3 });
  });

  it('bloc repris sans rang (au terme d’un conflit) : aucune ligne ne garde de rang ; passage verrouillé : jamais réécrit', () => {
    const plan = mergeSavedVersions(doc(1, COMMON), v2, v3);
    if ('refusal' in plan) throw new Error(plan.refusal);
    const edit = savedMergeEdit(v2, plan.mine);
    expect(edit(2, null)).toEqual({ kind: 'table', columns: ['Réf.', 'Intitulé'], rows: [{ cells: ['R1', 'Bulletin corrigé'] }, { cells: ['R2', 'Export à vérifier'] }, { cells: ['R3', 'Virement en retard'] }] });
    expect(() => edit(3, null)).toThrow(/jamais recopié/);
  });
});

describe('doc-h2 (relance 1) — rendu d’un champ à compléter, refus dits sans brouillon', () => {
  it('champ dont la valeur reliée est absente : « (à compléter) », jamais le marqueur brut', () => {
    const marker = '[Valeur absente : signataires]';
    const html = renderToStaticMarkup(createElement(NativeBlockView, { block: { kind: 'field', label: 'Signataires', text: marker, links: [{ key: 'signataires', text: marker, missing: true }] } }));
    expect(html).toContain('(à compléter)');
    expect(html).not.toContain(marker);
    const filled = renderToStaticMarkup(createElement(NativeBlockView, { block: { kind: 'field', label: 'Signataires', text: 'Marie Martin', links: [{ key: 'signataires', text: 'Marie Martin', missing: false }] } }));
    expect(filled).toContain('Marie Martin');
  });

  it('refus de l’enregistrement d’une fusion : version arrivée, copie relevée comme version, copie changée sans numéro ; jamais « brouillon »', () => {
    const arrived = savedMergeRefusal({ code: 'CONFLICT', details: { baseVersion: 4, latestVersion: 5, latestVersionId: 'v5' } });
    expect(arrived).toEqual({ latest: { version: 5, versionId: 'v5' }, text: expect.stringContaining('La version 5 est arrivée pendant la fusion : rien n’a été enregistré.') });
    const external = savedMergeRefusal({ code: 'CONFLICT', details: { baseVersion: 4, latestVersion: 5, latestVersionId: 'v5', external: true } });
    expect(external).toEqual({ latest: { version: 5, versionId: 'v5' }, text: expect.stringContaining('elle vient d’être enregistrée comme version 5') });
    // Copie de travail changée hors de Project OS pendant l'enregistrement (service, sans `latestVersion`).
    const copy = savedMergeRefusal({ code: 'CONFLICT', details: { baseVersion: 4 } });
    expect(copy).toEqual({ latest: null, text: expect.stringContaining('modifiée hors de Project OS (éditeur du poste) : rien n’a été enregistré') });
    for (const r of [arrived, external, copy]) expect(r!.text).not.toMatch(/brouillon/i);
    expect(savedMergeRefusal({ code: 'FORBIDDEN', details: {} })).toBeNull();
  });
});
