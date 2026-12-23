/**
 * A2-METHODES-DOCUMENT, étape 2 : geste « Ajouter un document… » — aides pures de `add-document.ts` et rendu statique
 * (`react-dom/server`) de la fenêtre. Les clics, la fenêtre du système et la visionneuse se prouvent à l'e2e
 * (`a2-documents-premier-projet.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PROGRAM_EXTENSIONS as CORE_PROGRAM_EXTENSIONS } from '../../src/core/documents/program-files';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { ToastProvider } from '../../src/renderer/components/toast';
import { AddDocumentDialog } from '../../src/renderer/features/documents/AddDocumentDialog';
import {
  ADD_COPY_NOTE,
  ADD_LEGACY_NOTE,
  ADD_PROGRAM_REFUSAL,
  addDocumentRefusal,
  isLegacyFormat,
  isProgramFile,
  LEGACY_EXTENSIONS,
  PROGRAM_EXTENSIONS,
  suggestTitle,
} from '../../src/renderer/features/documents/add-document';

const INTERNAL = /trait|type d['’]usage|workflow|statut documentaire|rattachement|association|empreinte|convertisseur|Studio|\(s\)/i;

describe('titre proposé d’après le nom du fichier', () => {
  it.each([
    ['/home/x/Plan 2026.final.pdf', 'Plan 2026.final'],
    ['C:\\Users\\x\\Rapport.docx', 'Rapport'],
    ['/tmp/LISEZMOI', 'LISEZMOI'],
    ['/tmp/.cache', 'cache'],
    ['/tmp/.env.local', 'env'],
    ['/tmp/CON.pdf', 'CON'],
    ['', ''],
    ['/tmp/', ''],
  ])('%s → « %s »', (path, title) => {
    expect(suggestTitle(path)).toBe(title);
  });
  it('un nom de 600 signes est ramené à 500', () => {
    expect(suggestTitle(`/tmp/${'a'.repeat(600)}.pdf`)).toHaveLength(500);
  });
});

describe('anciens formats', () => {
  it('la liste recopiée a huit extensions (comparée aux clés de LEGACY_FORMATS par tests/integration/a2-ajout-document.test.ts)', () => {
    expect([...LEGACY_EXTENSIONS].sort()).toEqual(['.doc', '.dot', '.pot', '.pps', '.ppt', '.xlsb', '.xlt', '.xls'].sort());
  });
  it('reconnus sans tenir compte de la casse, seulement par la dernière extension', () => {
    expect(isLegacyFormat('/a/b.DOC')).toBe(true);
    expect(isLegacyFormat('C:\\a\\b.xls')).toBe(true);
    expect(isLegacyFormat('/a/b.docx')).toBe(false);
    expect(isLegacyFormat('/a/b.doc.pdf')).toBe(false);
  });
});

describe('garde « fichier programme » (garde d’écran seulement)', () => {
  it('liste fermée, comparée sans tenir compte de la casse', () => {
    // Une seule liste (SEC-OUVERTURE-PROGRAMMES) : la fenêtre réexporte celle du noyau, sans copie.
    expect(PROGRAM_EXTENSIONS).toBe(CORE_PROGRAM_EXTENSIONS);
    expect(PROGRAM_EXTENSIONS).toEqual(expect.arrayContaining(['.exe', '.bat', '.lnk', '.js', '.appimage']));
    expect(isProgramFile('/a/Setup.EXE')).toBe(true);
    expect(isProgramFile('C:\\a\\run.Bat')).toBe(true);
    expect(isProgramFile('/a/x.AppImage')).toBe(true);
  });
  it('double extension : la dernière compte', () => {
    expect(isProgramFile('/a/facture.pdf.exe')).toBe(true);
    expect(isProgramFile('/a/facture.exe.pdf')).toBe(false);
  });
  it('un document ordinaire, une majuscule, un nom sans extension : acceptés', () => {
    expect(isProgramFile('/a/Plan.PDF')).toBe(false);
    expect(isProgramFile('/a/LISEZMOI')).toBe(false);
    expect(isProgramFile('/a/rapport.docx')).toBe(false);
    expect(isProgramFile('')).toBe(false);
  });
  it('la phrase de refus est claire et rien n’est refusé d’autre', () => {
    expect(ADD_PROGRAM_REFUSAL).toBe('Ce fichier est un programme : l’ouvrir le lancerait. Il ne peut pas être ajouté comme document.');
    expect(addDocumentRefusal('/a/x.exe')).toBe(ADD_PROGRAM_REFUSAL);
    expect(addDocumentRefusal('/a/x.pdf')).toBeNull();
  });
});

describe('fenêtre « Ajouter un document »', () => {
  const ctx = { method: { definition: simpleMethod_1_6_0 }, project: { id: 'p', status: 'active' } } as never;
  const render = (extra: object = {}) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(AddDocumentDialog, { ctx, onClose: () => undefined, onDone: () => undefined, ...extra })));

  it('libellés, « Ajouter » inactif sans fichier, un seul type : pas de choix de type', () => {
    const html = render();
    expect(html).toContain('Ajouter un document');
    expect(html).toContain('Fichier');
    expect(html).toContain('Parcourir…');
    expect(html).toContain('Titre du document');
    expect(html).toContain('Annuler');
    expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled)[^>]*>Ajouter<\/button>/);
    expect(html).not.toContain('Type de document');
    expect(html).toContain(ADD_COPY_NOTE);
    expect(ADD_COPY_NOTE).toBe('Le fichier est copié dans l’Espace de travail ; l’original n’est pas modifié.');
    expect(html).not.toContain(ADD_LEGACY_NOTE);
  });
  it('aucun mot interne, aucun « (s) »', () => {
    const html = render().replace(/<[^>]+>/g, ' ');
    expect(html).not.toMatch(INTERNAL);
    for (const t of [ADD_COPY_NOTE, ADD_LEGACY_NOTE, ADD_PROGRAM_REFUSAL]) expect(t).not.toMatch(INTERNAL);
  });
  it('la phrase des anciens formats est exacte', () => {
    expect(ADD_LEGACY_NOTE).toBe('Ce fichier est dans un ancien format : il est converti avant d’être rangé, ce qui demande Word, Excel, PowerPoint ou LibreOffice. Le fichier d’origine n’est pas modifié.');
  });
  it('plusieurs types de document : le choix du type apparaît', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const second = structuredClone(def.objectTypes.find((t) => t.key === 'document')!);
    second.key = 'note';
    second.label = 'Note';
    second.pluralLabel = 'Notes';
    second.refPrefix = 'NT';
    def.objectTypes.push(second);
    const html = render({ ctx: { method: { definition: def }, project: { id: 'p', status: 'active' } } as never });
    expect(html).toContain('Type de document');
    expect(html).toContain('Note');
  });
});
