/**
 * D-288, tranche natif-vues (CH-389, vague 11) — une seule vue de comparaison pour l'éditeur natif et la page du document.
 *
 * 1. `NativeCompare.tsx` porte seul la lecture d'un bloc, la lecture d'une version entière et la comparaison en lecture seule de
 *    deux versions ; `NativeEditor.tsx` (« Comparer avec la version N-1 », lecture, fusion d'un brouillon) et `NativeMergePanel.tsx`
 *    (page du document, fusion de deux versions) n'en gardent aucune copie.
 * 2. Rendu réel de la comparaison telle que chaque écran l'appelle : champ dont la valeur reliée est absente (« (à compléter) »),
 *    passage verrouillé, ligne de tableau modifiée, version illisible, résumé.
 * 3. `draftEdit` : un passage verrouillé sans rang dans la version de départ lève une erreur au lieu de garder le rang 0.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeDocument } from '../../src/core/contracts/api/documents';
import { NativeBlockView, NativeReadView, NativeVersionsCompare } from '../../src/renderer/features/documents/NativeCompare';
import { draftEdit, type DraftBlock } from '../../src/renderer/features/documents/NativeEditor';
import { ToastProvider } from '../../src/renderer/components/toast';
import * as mergePanel from '../../src/renderer/features/documents/NativeMergePanel';
// Sources lues en texte par Vite (`?raw`) : le projet TypeScript de l'interface n'a pas les types de Node.
import editorSource from '../../src/renderer/features/documents/NativeEditor.tsx?raw';
import panelSource from '../../src/renderer/features/documents/NativeMergePanel.tsx?raw';


const marker = '[Valeur absente : signataires]';
const field = (text: string, missing: boolean): NativeBlock => ({ kind: 'field', label: 'Signataires', text, links: [{ key: 'signataires', text, missing }] });
const para = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [] });
const table = (rows: string[][]): NativeBlock => ({ kind: 'table', columns: ['Réf.', 'Intitulé'], rows: rows.map((cells) => ({ cells, links: cells.map(() => []) })) });
const locked: NativeBlock = { kind: 'locked', reason: 'image ou objet', preview: 'Schéma de la paie' };
const doc = (version: number, blocks: NativeBlock[], refusal: string | null = null): NativeDocument =>
  ({ documentId: 'd1', versionId: `v${version}`, version, latestVersion: 3, fileName: 'pv.docx', editable: refusal === null, refusal, blocks }) as unknown as NativeDocument;

const BEFORE = doc(1, [{ kind: 'title', text: 'Procès-verbal de recette', links: [] }, field('Marie Martin', false), table([['R1', 'Bulletin à revoir'], ['R2', 'Export à vérifier']]), para('Introduction.')]);
const AFTER = doc(2, [{ kind: 'title', text: 'Procès-verbal de recette', links: [] }, field(marker, true), table([['R1', 'Bulletin corrigé'], ['R2', 'Export à vérifier']]), para('Introduction.'), locked]);

describe('natif-vues — une seule implémentation des vues de lecture et de comparaison', () => {
  it('l’éditeur et l’écran de fusion ne définissent plus leur propre vue de bloc, de version ni de comparaison', () => {
    const editor = editorSource;
    const panel = panelSource;
    for (const name of ['NativeReadView', 'NativeCompareView', 'CompareRows', 'LockedBlock', 'isMarker']) expect(editor).not.toMatch(new RegExp(`(function|const) ${name}\\b`));
    for (const name of ['NativeBlockView', 'NativeVersionsCompare', 'VersionsCompareRows', 'isMarker']) expect(panel).not.toMatch(new RegExp(`(function|const) ${name}\\b`));
    for (const text of [editor, panel]) {
      expect(text).not.toContain('COMPARE_LABEL');
      expect(text).not.toContain('compareNativeVersions');
      expect(text).toMatch(/from '\.\/NativeCompare'/);
    }
  });

  it('fusion : la demande est construite dans l’exécution gardée (`run`), un bloc refusé est dit à l’écran, jamais un rejet muet', () => {
    const save = panelSource.slice(panelSource.indexOf('const save = async'), panelSource.indexOf('const headingId'));
    expect(save.indexOf('nativeMergeEdits(')).toBeGreaterThan(save.indexOf('await run('));
    expect(save.indexOf('await run(')).toBeGreaterThan(-1);
  });

  it('écran de fusion, sans rendu fourni : le bloc est lu par la vue partagée (titre en gras, passage verrouillé dit)', () => {
    const base = doc(1, [{ kind: 'title', text: 'Procès-verbal de recette', links: [] }, para('Introduction.'), locked]);
    const theirs = doc(2, [{ kind: 'title', text: 'Procès-verbal de recette', links: [] }, para('Introduction relue.'), locked]);
    const mine = base.blocks.map((block, i) => ({ from: i, block }));
    const panel = createElement(mergePanel.NativeMergePanel, { base, mine, theirs, mineEdit: () => ({ kind: 'keep' as const, from: 0 }), note: '', writable: false, onSaved: () => undefined, onCompareAgain: () => undefined, onCancel: () => undefined });
    const html = renderToStaticMarkup(createElement(ToastProvider, null, panel));
    expect(html).toContain('data-testid="native-merge"');
    expect(html).toContain('<strong>Procès-verbal de recette</strong>');
    expect(html).not.toMatch(/<h3/);
    expect(html).toContain('Introduction relue.');
    expect(html).toContain('Passage verrouillé</strong> (image ou objet) : gardé tel quel.');
  });

  it('la page du document lit encore les vues partagées par `NativeMergePanel` (même composant, pas une copie)', () => {
    expect(mergePanel.NativeBlockView).toBe(NativeBlockView);
    expect(mergePanel.NativeVersionsCompare).toBe(NativeVersionsCompare);
  });
});

describe('natif-vues — rendu de la comparaison, appelée comme dans chaque écran', () => {
  const screens = [
    { name: 'éditeur (« Comparer avec la version N-1 »)', props: { testId: 'native-compare' }, id: 'native-compare' },
    { name: 'page du document (deux versions quelconques)', props: {}, id: 'native-versions-compare' },
  ] as const;

  for (const screen of screens) {
    it(`${screen.name} : résumé, « (à compléter) », ligne de tableau modifiée, passage verrouillé`, () => {
      const html = renderToStaticMarkup(createElement(NativeVersionsCompare, { before: BEFORE, after: AFTER, onClose: () => undefined, ...screen.props }));
      expect(html).toContain(`data-testid="${screen.id}"`);
      expect(html).toContain(`data-testid="${screen.id}-summary"`);
      expect(html).toContain('Comparer la version 1 et la version 2 (lecture seule)');
      expect(html).toMatch(/2 modifiés · 1 ajouté · 0 retiré · 2 identiques \(non montrés\)/);
      // Champ dont la valeur reliée est absente : jamais le marqueur brut.
      expect(html).toContain('(à compléter)');
      expect(html).not.toContain(marker);
      // Ligne de tableau modifiée : avant barré, après inséré.
      expect(html).toMatch(/<tr data-compare-row="changed">.*<del title="Version 1">Bulletin à revoir<\/del> <ins title="Version 2">Bulletin corrigé<\/ins>/);
      // Passage verrouillé ajouté : son motif, gardé tel quel, sans saisie.
      expect(html).toContain('data-native-locked="true"');
      expect(html).toContain('Passage verrouillé');
      expect(html).toContain('image ou objet');
      expect(html).toContain('Schéma de la paie');
      expect(html).not.toContain('<input');
    });

    it(`${screen.name} : une seule différence identique dite au singulier ; version illisible : refus, aucune comparaison`, () => {
      const one = renderToStaticMarkup(createElement(NativeVersionsCompare, { before: doc(1, [para('A'), para('B')]), after: doc(2, [para('A'), para('C')]), onClose: () => undefined, ...screen.props }));
      expect(one).toMatch(/1 modifié · 0 ajouté · 0 retiré · 1 identique \(non montré\)/);
      for (const [before, after] of [[doc(1, [], 'Fichier protégé.'), AFTER], [BEFORE, doc(2, [], 'Fichier protégé.')]] as const) {
        const refused = renderToStaticMarkup(createElement(NativeVersionsCompare, { before, after, onClose: () => undefined, ...screen.props }));
        expect(refused).toContain('data-native-compare-refusal="true"');
        expect(refused).toContain('ne peut pas être lue en blocs : Fichier protégé.');
        expect(refused).not.toContain(`${screen.id}-summary`);
      }
    });
  }

  it('lecture d’une version entière (éditeur) : titres en titres, paragraphe vide omis ; un bloc seul (comparaison, fusion) : titre en gras, paragraphe vide dit', () => {
    const whole = renderToStaticMarkup(createElement(NativeReadView, { blocks: [{ kind: 'title', text: 'Note de cadrage', links: [] }, para(''), field(marker, true), locked] }));
    expect(whole).toContain('data-testid="native-read"');
    expect(whole).toContain('<h3>Note de cadrage</h3>');
    expect(whole).not.toContain('(paragraphe vide)');
    expect(whole).toContain('(à compléter)');
    expect(whole).toContain('Passage verrouillé</strong> (image ou objet) : gardé tel quel.');
    const title = renderToStaticMarkup(createElement(NativeBlockView, { block: { kind: 'title', text: 'Note de cadrage', links: [] } }));
    expect(title).not.toMatch(/<h\d/);
    expect(title).toContain('<strong>Note de cadrage</strong>');
    expect(renderToStaticMarkup(createElement(NativeBlockView, { block: para('') }))).toContain('(paragraphe vide)');
    expect(renderToStaticMarkup(createElement(NativeBlockView, { block: locked }))).toContain('Passage verrouillé</strong> (image ou objet) : gardé tel quel.');
  });
});

describe('natif-vues — durcissement de `draftEdit` (passage verrouillé)', () => {
  const lockedDraft = (from: number | null): DraftBlock => ({ key: 'b3', from, block: locked, marks: null, dirty: false });

  it('fusion sans rang dans la version arrivée : erreur, jamais le passage du rang 0 à sa place', () => {
    expect(() => draftEdit(lockedDraft(3), null)).toThrow(/Passage verrouillé.*jamais/);
  });

  it('bloc verrouillé sans rang de départ (hors fusion) : erreur', () => {
    expect(() => draftEdit(lockedDraft(null))).toThrow(/Passage verrouillé.*jamais/);
  });

  it('avec un rang : gardé à l’octet à ce rang (fusion) ou à son rang de départ (enregistrement)', () => {
    expect(draftEdit(lockedDraft(3), 5)).toEqual({ kind: 'keep', from: 5 });
    expect(draftEdit(lockedDraft(3))).toEqual({ kind: 'keep', from: 3 });
    expect(draftEdit({ ...lockedDraft(3), dirty: true })).toEqual({ kind: 'keep', from: 3 });
  });
});
