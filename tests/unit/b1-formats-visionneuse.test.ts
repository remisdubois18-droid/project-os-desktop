/**
 * B1-VISIONNEUSE-DOCUMENTS, étape 1 : liste unique des formats que la visionneuse de l'onglet Documents sait montrer,
 * phrase « LibreOffice manque » et adresse de téléchargement (une seule source pour le backend, l'écran et les essais).
 */
import { describe, expect, it } from 'vitest';
import { converterFamilyOf } from '../../src/backend/modules/documents/converter';
import {
  CONVERTED_EXTENSIONS,
  IMAGE_EXTENSIONS,
  LIBREOFFICE_DOWNLOAD_URL,
  LIBREOFFICE_MISSING,
  libreOfficeModuleMissing,
  viewKindOf,
} from '../../src/core/documents/view-formats';

describe('genre d’un fichier d’après son nom', () => {
  it('PDF', () => {
    expect(viewKindOf('rapport.pdf')).toBe('pdf');
    expect(viewKindOf('RAPPORT.PDF')).toBe('pdf');
    expect(viewKindOf('a.b.c.pdf')).toBe('pdf');
  });
  it('images : png jpg jpeg gif webp seulement', () => {
    for (const n of ['a.png', 'a.jpg', 'a.jpeg', 'a.gif', 'a.webp', 'PHOTO.JPG', 'x.y.PNG']) expect(viewKindOf(n), n).toBe('image');
    expect([...IMAGE_EXTENSIONS].sort()).toEqual(['.gif', '.jpeg', '.jpg', '.png', '.webp']);
  });
  it('formats convertis', () => {
    for (const n of ['a.docx', 'a.xlsx', 'a.pptx', 'a.odg', 'a.vsdx', 'a.rtf', 'A.ODP', 'x.y.ods']) expect(viewKindOf(n), n).toBe('converted');
  });
  it('hors liste, sans extension, majuscules', () => {
    for (const n of ['a.svg', 'a.bmp', 'a.tif', 'a.tiff', 'a.heic', 'a.one', 'a.eml', 'a.txt', 'a.zip', 'sansextension', '.pdf.txt', '']) expect(viewKindOf(n), n).toBeNull();
  });
});

describe('parité avec le convertisseur', () => {
  it('toute extension convertie a une famille, toute extension à famille y figure ; .one hors liste', () => {
    for (const e of CONVERTED_EXTENSIONS) expect(converterFamilyOf(`x${e}`), e).not.toBeNull();
    const all = ['.docx', '.dotx', '.docm', '.dotm', '.odt', '.ott', '.fodt', '.doc', '.dot', '.rtf', '.xlsx', '.xltx', '.xlsm', '.xltm', '.ods', '.ots', '.fods', '.xls', '.xlt', '.xlsb', '.pptx', '.potx', '.ppsx', '.pptm', '.potm', '.odp', '.otp', '.fodp', '.ppt', '.pot', '.pps', '.odg', '.otg', '.fodg', '.vsdx', '.vsd', '.pub'];
    for (const e of all) {
      expect(converterFamilyOf(`x${e}`), e).not.toBeNull();
      expect(CONVERTED_EXTENSIONS.has(e), e).toBe(true);
    }
    expect(CONVERTED_EXTENSIONS.size).toBe(all.length);
    expect(CONVERTED_EXTENSIONS.has('.one')).toBe(false);
  });
});

describe('aide LibreOffice', () => {
  it('phrase unique', () => {
    expect(LIBREOFFICE_MISSING).toBe('Pour voir ce fichier dans l’application, installez LibreOffice (gratuit).');
  });
  it('adresse unique, en https, sans paramètre ni fragment', () => {
    expect(LIBREOFFICE_DOWNLOAD_URL).toBe('https://www.libreoffice.org/download/download-libreoffice/');
    const u = new URL(LIBREOFFICE_DOWNLOAD_URL);
    expect(u.protocol).toBe('https:');
    expect(u.hostname).toBe('www.libreoffice.org');
    expect(u.search).toBe('');
    expect(u.hash).toBe('');
  });
  it('module manquant par famille', () => {
    expect(libreOfficeModuleMissing('text')).toContain('Writer');
    expect(libreOfficeModuleMissing('spreadsheet')).toContain('Calc');
    expect(libreOfficeModuleMissing('presentation')).toContain('Impress');
    expect(libreOfficeModuleMissing('drawing')).toContain('Draw');
    expect(libreOfficeModuleMissing('spreadsheet')).toBe('LibreOffice est installé, mais il lui manque le module des classeurs (Calc) : réinstallez-le avec l’installation complète.');
  });
});
