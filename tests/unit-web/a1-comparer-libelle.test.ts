/**
 * Chantier A1-MENU-SIMPLE, étape 4 : le bouton « Comparer » de la table des versions d'un document ne comparait pas
 * deux versions : il change seulement la version dont on lit les écarts avec les données de référence. Libellé corrigé.
 * Le geste est maintenant dans le menu « … » de la ligne (`VersionGestures.tsx`), rendu ici menu ouvert.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { withoutTags } from '../helpers/texte-html';
import type { DocumentVersion } from '../../src/core/contracts/api/documents';
import source from '../../src/renderer/features/documents/DocumentView.tsx?raw';
import { VersionGestures } from '../../src/renderer/features/documents/VersionGestures';

const runner = { run: async () => undefined, busy: false, error: null, setError: () => undefined } as never;
const noop = () => undefined;
interface Options { version?: number; fileName?: string; shown?: boolean; intact?: boolean; original?: string; native?: boolean }
/** Ligne d'une version, menu « … » ouvert. */
const ligne = ({ version = 2, fileName = 'Note.docx', shown = false, intact = true, original, native = true }: Options = {}) =>
  renderToStaticMarkup(
    createElement(VersionGestures, {
      target: { documentId: 'd1', versionId: 'v1', version, fileName, title: 'Note', runner },
      v: { id: 'v1', version, fileName, intact, ...(original ? { original: { fileName: original, size: 10 } } : {}) } as unknown as DocumentVersion,
      shown,
      native,
      defaultOpen: true,
      onView: noop,
      onConsult: noop,
      onReadNative: noop,
      onShowGaps: noop,
    }),
  );
/** Entrées du menu, dans l'ordre : texte et état. */
const entrees = (html: string) =>
  [...html.matchAll(/<button[^>]*role="menuitem"([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => `${withoutTags(m[2]!)}${m[1]!.includes('aria-disabled') ? ' (inactif)' : ''}`);

describe('gestes de la table des versions (A1)', () => {
  it('le geste qui change la version lue existe et ne dit plus « Comparer »', () => {
    const html = ligne();
    expect(entrees(html)).toContain('Voir les écarts avec les données');
    expect(entrees(html).join(' ')).not.toMatch(/Comparer/);
    expect(source).toContain('onShowGaps={() => setSelectedVersion(v.id)}');
  });

  it('le menu dit sa version ; « Voir » reste visible, avec son numéro', () => {
    const html = ligne();
    expect(html).toContain('aria-label="Autres gestes de la version 2"');
    expect(html).toContain('aria-label="Voir ici la version 2"');
    expect(source).toContain('Écarts avec les données de référence (version');
  });

  it('tous les gestes d’un document Word, dans l’ordre : lire, comparer, exporter', () => {
    expect(entrees(ligne({ original: 'note.doc' }))).toEqual([
      'Ouvrir la version 2 dans l’éditeur du poste',
      'Lire la version 2 dans Project OS',
      'Aperçu du texte',
      'Ce qui a changé depuis la version 1',
      'Voir les écarts avec les données',
      'Exporter une copie (.docx)…',
      'Exporter l’original (.doc)…',
      'Exporter dans un autre format…',
      'Aperçu fidèle (PDF)',
      'Exporter en PDF…',
      'PDF sans LibreOffice…',
    ]);
    // La première version n'a rien à comparer ; la version dont les écarts sont affichés le dit.
    expect(entrees(ligne({ version: 1, shown: true }))).not.toContain('Ce qui a changé depuis la version 0');
    expect(entrees(ligne({ shown: true }))).toContain('Voir les écarts avec les données (inactif)');
  });

  it('planning : ses deux exports ; fichier altéré : rien ne se lit ni ne s’exporte, sauf l’original gardé', () => {
    expect(entrees(ligne({ fileName: 'Planning.mpx', native: false }))).toEqual(expect.arrayContaining(['Exporter en XML de projet…', 'Exporter le planning en PDF…']));
    const html = ligne({ intact: false, original: 'note.doc' });
    expect(entrees(html)).toEqual(['Ouvrir la version 2 dans l’éditeur du poste (inactif)', 'Voir les écarts avec les données', 'Exporter l’original (.doc)…']);
    expect(html).toContain('Le fichier de cette version a été altéré.');
  });
});
