/** Défauts G-planning-5 à 10 : textes de l'import (profil d'outil, référence du projet, avancement, bases Access et ODB, liste des lots, annulation). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ImportBatch, ImportPreview } from '../../src/core/contracts/api/imports';
import { applyToolProfile, TOOL_PROFILES } from '../../src/core/imports/profiles';
import { progressText } from '../../src/core/imports/progress';
import { ToastProvider } from '../../src/renderer/components/toast';
import { BatchEntry, revertText } from '../../src/renderer/features/imports/BatchReport';
import { SourceSummary } from '../../src/renderer/features/imports/ImportWizard';
import { ToolProfileBar } from '../../src/renderer/features/imports/SavedMappingBar';

const profile = (key: string) => TOOL_PROFILES.find((p) => p.key === key)!;
/** Texte montré d'emblée : sans les balises, ni ce que replie un bloc « Détails techniques ». */
const shown = (html: string) => html.replace(/<details[^>]*>.*?<\/details>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('profil d’outil', () => {
  it('G-planning-5 : le nom du profil vaut pour tous les fichiers de Microsoft Project', () => {
    expect(profile('microsoft-project').label).toBe('Microsoft Project');
  });
  it('G-planning-6 : l’écran dit quoi faire, pas comment le profil a été essayé', () => {
    const text = shown(renderToStaticMarkup(createElement(ToolProfileBar, { preview: { columns: [], targets: [] } as unknown as ImportPreview, settings: {}, busy: false, onApply: () => undefined })));
    expect(text).toContain('Vérifiez les noms de colonnes avant d’importer.');
    expect(text).not.toContain('fichier fabriqué');
  });
  it('G-planning-7 : la colonne de référence se reconnaît comme l’écran l’écrit, et sous son ancien nom', () => {
    const targets = [{ key: 'ref', label: 'Référence' }, { key: 'title', label: 'Titre' }] as unknown as ImportPreview['targets'];
    for (const p of TOOL_PROFILES) for (const header of ['Référence Project OS', 'Référence ProjectOS', 'Project OS ref']) expect([p.key, applyToolProfile(p, [header], targets).mapping]).toEqual([p.key, ['ref']]);
  });
});

it('G-planning-8 : l’avancement écrit ses dates comme le reste de l’aperçu', () => {
  expect(progressText({ percentComplete: 100, actualStart: '2026-01-05', actualEnd: '2026-01-08' })).toBe('100 %, début réel 05/01/2026, fin réelle 08/01/2026');
});

describe('G-planning-9 : bases Access et ODB, liste des lots', () => {
  const summary = (source: Record<string, unknown>) =>
    renderToStaticMarkup(
      createElement(SourceSummary, {
        preview: { source: { fileName: 'suivi', dataRows: 3, headerLine: 0, emptyLines: 0, sheets: ['Actions'], sheet: 'Actions', sha256: 'ab'.repeat(32), encoding: null, delimiter: null, ...source }, problems: [], project: { name: 'Essai', isNew: false }, type: { label: 'Action' } } as unknown as ImportPreview,
        settings: {},
        onChange: () => undefined,
      }),
    );
  it.each([
    ['accdb', { access: { fileFormat: 'V2010 [VERSION_14]', engineVersion: '5.0.3', diagnostics: [] } }, 'Jackcess 5.0.3'],
    ['odb', { odb: { fileFormat: 'odb-firebird', libreOfficeVersion: '25.2', databaseVersion: 'Firebird 4.0', diagnostics: [] } }, 'LibreOffice 25.2'],
  ])('%s : phrases simples ; le lecteur et l’empreinte sont dans les détails techniques', (format, extra, reader) => {
    const html = summary({ format, ...extra });
    expect(shown(html)).not.toMatch(/NULL|Jackcess|Java|LibreOffice|SHA-256/);
    expect(shown(html)).toContain('ne vide jamais un champ déjà rempli');
    expect(html).toContain('<summary>Détails techniques</summary>');
    expect(html).toContain(reader);
    expect(html).toContain('abababab');
  });
  it('la liste des lots ne montre pas d’empreinte', () => {
    const batch = { id: 'b', kind: 'items', fileName: 'suivi.csv', typeLabel: 'Action', createdAt: '2026-01-05T08:00:00.000Z', createdBy: 'Alice Exemple', counts: { created: 1, updated: 0, unchanged: 0, skipped: 0, error: 0 }, fileSha256: 'ab'.repeat(32), revertedAt: null, revertible: { ok: true, reasons: [] } } as unknown as ImportBatch;
    expect(renderToStaticMarkup(createElement(ToastProvider, null, createElement(BatchEntry, { batch, writable: true })))).not.toMatch(/SHA-256|abab/);
  });
});

it('G-planning-10 : les documents retirés sont dans une rubrique, pas dans un onglet', () => {
  const text = revertText({ kind: 'documents', counts: { created: 2 }, revertible: { ok: true, reasons: [] } } as unknown as ImportBatch).join(' ');
  expect(text).toContain('rubrique « Éléments supprimés »');
  expect(text).not.toContain('onglet');
});
