/**
 * B1-VISIONNEUSE-DOCUMENTS, étape 5 : aide LibreOffice — rendu statique. Le titre est la phrase unique ; la marche à suivre
 * est une liste numérotée de quatre pas ; l'adresse s'écrit en clair, **sans lien** (l'application n'ouvre jamais de site) ;
 * LibreOffice incomplet : phrase du module manquant ; boutons « Vérifier de nouveau » et, si fourni, « Ouvrir dans l’éditeur
 * du poste » ; aucun mot interne ; le bloc « Types de fichiers lus » garde ses repères.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LIBREOFFICE_DOWNLOAD_URL, LIBREOFFICE_MISSING, OFFICE_CONVERTER_NAME, libreOfficeModuleMissing } from '../../src/core/documents/view-formats';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = {};

const { LIBREOFFICE_STILL_ABSENT, LibreOfficeHelp, helpAfterRecheck } = await import('../../src/renderer/components/viewer/LibreOfficeHelp');
import slidesSource from '../../src/renderer/features/meetings/SlidesPane.tsx?raw';
import exportSource from '../../src/renderer/features/documents/ExportPdfAction.tsx?raw';

const { ConverterStatusBlock } = await import('../../src/renderer/features/documents/ExportPdfAction');

const INTERNAL = /convertisseur|empreinte|fidélité|pdf\.js|base64|dérivé|\(s\)/i;
const noop = () => undefined;
const help = (props: Partial<Parameters<typeof LibreOfficeHelp>[0]> = {}) => renderToStaticMarkup(createElement(LibreOfficeHelp, { state: 'absent', family: 'text', onFound: noop, ...props }));

describe('aide LibreOffice — LibreOffice absent', () => {
  const html = help();
  it('le titre est exactement la phrase unique', () => {
    expect(html).toContain(`<h4>${LIBREOFFICE_MISSING}</h4>`);
  });
  it('explique ce qu’est LibreOffice et que les PDF et images s’affichent sans lui', () => {
    expect(html).toContain('LibreOffice est un logiciel libre et gratuit, à installer à part.');
    expect(html).toContain('Rien ne quitte votre ordinateur.');
    expect(html).toContain('Les PDF et les images s’affichent sans lui.');
  });
  it('marche à suivre : liste numérotée de quatre pas', () => {
    const items = html.match(/<li[ >]/g) ?? [];
    expect(html).toMatch(/<ol[ >]/);
    expect(items).toHaveLength(4);
    expect(html).toContain('Téléchargez LibreOffice (choisissez Windows, ou votre système), puis lancez le fichier téléchargé.');
    expect(html).toContain('Gardez les choix proposés par l’installation.');
    // Project OS ne livre plus LibreOffice (choix du propriétaire du 2026-12-22) : aucun renvoi à son installateur.
    expect(html).not.toMatch(/installation de Project OS|cochée/);
    expect(html).toContain('Revenez ici et cliquez sur « Vérifier de nouveau ». Il n’est pas nécessaire de fermer Project OS.');
  });
  it('l’adresse s’écrit en clair, sélectionnable d’un clic, sans aucun lien', () => {
    expect(html).toContain('Dans votre navigateur, ouvrez cette adresse : ');
    expect(html).toMatch(new RegExp(`<code[^>]*data-libreoffice-url[^>]*>${LIBREOFFICE_DOWNLOAD_URL.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}</code>`));
    expect(html).not.toMatch(/<a[\s>]/);
    expect(html).not.toMatch(/href=/);
    expect(html).not.toMatch(/target=/);
  });
  it('bouton « Vérifier de nouveau » ; « Ouvrir dans l’éditeur du poste » seulement s’il est fourni', () => {
    expect(html).toMatch(/<button[^>]*>Vérifier de nouveau<\/button>/);
    expect(html).not.toContain('Ouvrir dans l’éditeur du poste');
    expect(help({ onOpenInEditor: noop })).toMatch(/<button[^>]*>Ouvrir dans l’éditeur du poste<\/button>/);
  });
  it('aucun mot interne', () => {
    expect(html).not.toMatch(INTERNAL);
    expect(help({ onOpenInEditor: noop, state: 'incomplete', family: 'spreadsheet' })).not.toMatch(INTERNAL);
  });
});

describe('aide LibreOffice — LibreOffice incomplet', () => {
  it('le titre dit quel module manque, par famille', () => {
    for (const [family, module] of [['text', 'Writer'], ['spreadsheet', 'Calc'], ['presentation', 'Impress'], ['drawing', 'Draw']] as const) {
      const html = help({ state: 'incomplete', family });
      expect(html).toContain(`<h4>${libreOfficeModuleMissing(family)}</h4>`);
      expect(html).toContain(module);
      expect(html).not.toContain(`<h4>${LIBREOFFICE_MISSING}</h4>`);
    }
  });
});

describe('après « Vérifier de nouveau »', () => {
  it('toujours absent : phrase de la suite possible ; trouvé : la visionneuse reprend (rien à dire)', () => {
    expect(helpAfterRecheck({ state: 'absent', name: null, families: { text: false, spreadsheet: false, presentation: false, drawing: false } }, 'text')).toBe(
      'LibreOffice n’est toujours pas trouvé sur ce poste. S’il vient d’être installé, vérifiez qu’il l’est dans le dossier habituel (Program Files).',
    );
    expect(helpAfterRecheck({ state: 'incomplete', name: 'LibreOffice', families: { text: true, spreadsheet: false, presentation: true, drawing: true } }, 'spreadsheet')).toBe(libreOfficeModuleMissing('spreadsheet'));
    expect(helpAfterRecheck({ state: 'available', name: 'LibreOffice', families: { text: true, spreadsheet: true, presentation: true, drawing: true } }, 'text')).toBeNull();
    // incomplet, mais la famille voulue est là : la visionneuse peut reprendre
    expect(helpAfterRecheck({ state: 'incomplete', name: 'LibreOffice', families: { text: true, spreadsheet: false, presentation: true, drawing: true } }, 'text')).toBeNull();
  });
  it('Word, Excel et PowerPoint présents, dessin ouvert : LibreOffice est dit absent, jamais « installé, il lui manque un module »', () => {
    expect(helpAfterRecheck({ state: 'available', name: OFFICE_CONVERTER_NAME, families: { text: true, spreadsheet: true, presentation: true, drawing: false } }, 'drawing')).toBe(LIBREOFFICE_STILL_ABSENT);
  });
});

describe('bloc de « Types de fichiers lus »', () => {
  const html = renderToStaticMarkup(createElement(ConverterStatusBlock));
  it('garde son repère d’état et son bouton ; plus de message technique ni de mot interne dans son texte', () => {
    expect(html).toMatch(/data-converter-state="pending"/);
    expect(html).toContain('Détecter de nouveau');
    expect(html).toContain('LibreOffice est un logiciel libre et gratuit');
    expect(html).not.toMatch(/convertisseur/i);
  });
  it('les trois états gardent leurs mots (« disponible », « incomplet », « aucun »), cherchés par l’e2e documents-pdf', () => {
    const source = exportSource;
    expect(source).toContain("{ available: 'disponible', incomplete: 'incomplet', absent: 'aucun' }");
    expect(source).toContain('data-converter-state');
  });
});

describe('bandeau d’erreur de la séance', () => {
  it('montre la même aide (même composant) à la place du message technique', () => {
    const source = slidesSource;
    expect(source).toContain('LibreOfficeHelp');
    expect(source).not.toContain('ouvrez le fichier PowerPoint joint');
    expect(source).toContain('Ouvrir le .pptx');
  });
});
