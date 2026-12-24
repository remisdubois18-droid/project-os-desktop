/**
 * Relecture « Documents » (G-documents-10 à 17) : ce que les écrans disent des versions, des images, des présentations, du dossier
 * réseau et des types de fichiers.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SLIDE_LOSSES } from '../../src/core/presentations/slide-text';
import { versionOrigin } from '../../src/renderer/features/documents/common';
import { pdfEntries } from '../../src/renderer/features/documents/ExportPdfAction';
import { FormatsPage, personText } from '../../src/renderer/features/documents/FormatsPage';

vi.stubGlobal('window', { projectOS: { invoke: () => new Promise(() => undefined), on: () => () => undefined } });

const source = (name: string) => readFileSync(join(__dirname, '../../src/renderer/features/documents', name), 'utf8');

describe('G-documents-10 : l’origine d’une version', () => {
  const v = (over: Partial<Parameters<typeof versionOrigin>[0]>) => versionOrigin({ source: 'imported', note: null, fileName: 'v2.docx', ...over } as Parameters<typeof versionOrigin>[0]);

  it('écrite ou fusionnée ici : dite telle ; un fichier apporté reste « Ajoutée »', () => {
    expect(v({ note: 'Modifiée dans Project OS, depuis la version 1' })).toBe('Écrite dans Project OS');
    expect(v({ note: 'Page créée dans Project OS' })).toBe('Écrite dans Project OS');
    expect(v({ merged: { versions: [2, 3], common: 1 } } as never)).toBe('Fusionnée');
    expect(v({ note: 'Reçue du prestataire' })).toBe('Ajoutée');
    expect(v({})).toBe('Ajoutée');
    expect(v({ source: 'generated' })).toBe('Générée depuis le modèle');
  });
});

it('G-documents-11 : « PDF sans LibreOffice… » n’annonce plus le refus de toute image', () => {
  const entry = pdfEntries({ documentId: 'd', versionId: 'v', version: 1, fileName: 'note.docx', title: 'Note', runner: { run: vi.fn(), busy: false } as never }).find((e) => e.key === 'pdf-internal')!;
  const tip = /title="([^"]*)"/.exec(renderToStaticMarkup(createElement('div', null, entry.label)))![1]!;
  expect(tip).not.toMatch(/document avec image/);
  expect(tip).toMatch(/images seules sur leur ligne/);
});

it('G-documents-12 : l’aperçu fidèle d’une présentation cite LibreOffice et PowerPoint', () => {
  const line = SLIDE_LOSSES.find((l) => /aperçu fidèle/i.test(l))!;
  expect(line).toContain('LibreOffice');
  expect(line).toContain('PowerPoint');
});

it('G-documents-16 : un chemin réseau Windows : un essai conseillé, plus « pas vérifiés »', () => {
  const page = source('FolderSettings.tsx');
  expect(page).not.toMatch(/n’ont pas été vérifiés/);
  expect(page).toMatch(/essayez d’abord avec un dossier vide/);
});

describe('G-documents-17 : « Types de fichiers lus » sans texte de fabrication', () => {
  it('aucune mention d’essai automatique, de recette, de lot, de chantier ni de système précis', () => {
    const text = renderToStaticMarkup(createElement(FormatsPage)).replace(/<[^>]*>/g, ' ');
    expect(text).not.toMatch(/test automatisé|recette|Debian|chantier|coordination|FMT-|EC-31|\.test\.ts|\.spec\.ts|tests\/|non qualifié|npm run/i);
    expect(text).not.toMatch(/\bLot\b/);
    // Ce qui sert reste dit.
    expect(text).toContain('LibreOffice Calc');
    expect(text).toContain('Limite : ');
  });

  it('un détail garde ses phrases utiles, sans les mentions retirées', () => {
    expect(personText('texte lu en entier (mission 3, FMT-4) ; mise en page (colonnes) non rendue. Relecture à vérifier en recette.')).toBe('Texte lu en entier ; mise en page (colonnes) non rendue.');
    expect(personText('Ouverture réelle dans Word non vérifiée (recette Windows).')).toBe('Ouverture réelle dans Word non vérifiée.');
    expect(personText('Recette Linux seulement.')).toBe('');
    expect(personText('('.repeat(50_000)).length).toBeLessThanOrEqual(50_000);
  });
});

it('G-documents-9 : fenêtre étroite, la liste passe au-dessus et les gestes d’une version restent visibles', () => {
  const css = source('documents-frise.css');
  const wide = css.indexOf('.documents-layout { grid-template-columns: 280px minmax(0, 1fr)');
  const narrow = css.search(/@media \(max-width: 1180px\) \{\s*\.documents-layout \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  // Même couche que la règle large, et après elle : sinon la règle large gagne (défaut d'origine).
  expect(wide).toBeGreaterThan(-1);
  expect(narrow).toBeGreaterThan(wide);
  expect(css).toMatch(/\.documents-versions tr > :last-child \{ position: sticky; right: 0;/);
});
