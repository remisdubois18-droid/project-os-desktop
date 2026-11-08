/**
 * SM-11 — Écrans des versions, preuves unitaires (rendu statique + lecture des sources) : colonne « État » et « Archivée »,
 * « Archiver… » / « Restaurer », section « Brouillons archivés » et sa phrase, fenêtres d'archivage, note de version, clés des
 * brouillons archivés sautées, aucun ancien libellé. Les gestes (clic, clavier, relance) se prouvent à l'e2e (`sm11-versions.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ArchivedDraft, MethodVersionSummary } from '../../src/core/contracts/entities';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';
import archiveSource from '../../src/renderer/features/studio/ArchiveDialogs.tsx?raw';
import draftEditorSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';
import libraryDialogSource from '../../src/renderer/features/studio/LibraryDialog.tsx?raw';
import methodViewerSource from '../../src/renderer/features/studio/MethodViewer.tsx?raw';
import motsSource from '../../src/renderer/features/studio/mots-methodes.ts?raw';
import publishDialogSource from '../../src/renderer/features/studio/PublishDialog.tsx?raw';
import studioPageSource from '../../src/renderer/features/studio/StudioPage.tsx?raw';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ToastProvider } = await import('../../src/renderer/components/toast');
const archive = await import('../../src/renderer/features/studio/ArchiveDialogs');
const { versionAuthorship } = await import('../../src/renderer/features/studio/MethodViewer');
const { PublishDialog } = await import('../../src/renderer/features/studio/PublishDialog');
const { uniqueMethodKey } = await import('../../src/renderer/features/studio/CreateDialogs');
const { STATUS_LABELS } = await import('../../src/renderer/features/studio/labels');
const words = await import('../../src/renderer/features/studio/mots-methodes');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const flat = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
const inProvider = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ToastProvider, null, el));

const summary = (over: Partial<MethodVersionSummary> = {}): MethodVersionSummary => ({
  key: 'user.chantiers',
  version: '1.0.0',
  name: 'Méthode Chantiers',
  description: '',
  status: 'published',
  origin: 'user',
  createdAt: '2026-10-01T10:00:00.000Z',
  publishedAt: '2026-10-02T10:00:00.000Z',
  projectCount: 0,
  deprecation: null,
  ...over,
});
const draft = (over: Partial<ArchivedDraft> = {}): ArchivedDraft => ({
  id: '0192f3b0-0000-7000-8000-000000000001',
  key: 'user.chantiers',
  version: '2.3.0',
  name: 'Méthode Chantiers',
  createdBy: 'Paul',
  archivedAt: '2026-11-01T09:00:00.000Z',
  archivedBy: 'Paul',
  reason: null,
  restoreAs: '2.3.0',
  ...over,
});
const FORBIDDEN_WORDS = /Déprécier|Dépréciée|Remettre en service|Abandonner|mettre de côté|\(s\)/;

describe('libellés d’état (Q-MOT)', () => {
  it('« Archivée » remplace « Dépréciée » ; la colonne s’appelle « État »', () => {
    expect(STATUS_LABELS).toEqual({ draft: 'Brouillon', published: 'Publiée', deprecated: 'Archivée' });
    expect(studioPageSource).toContain('<th scope="col">État</th>');
    expect(studioPageSource).not.toContain('<th scope="col">Statut</th>');
  });
  it('« Nouvelle version » est offerte sur chaque version d’une méthode de l’espace, plus seulement sur la dernière', () => {
    expect(studioPageSource).not.toMatch(/isLibraryKey\(m\.key\) && i === 0/);
    expect(studioPageSource).toMatch(/aria-label=\{`Nouvelle version de \$\{label\}`\}/);
  });
});

describe('brouillons archivés', () => {
  it('section repliée avec le nombre, la phrase annoncée, le bouton nommé par sa version et sa méthode', () => {
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [draft()], methods: [summary({ version: '2.2.0' })], canRestore: true }));
    expect(plain(html)).toContain('Brouillons archivés (1)');
    expect(plain(html)).toContain('Il sera restauré en version 2.3.0.');
    expect(html).toMatch(/aria-label="Restaurer le brouillon 2\.3\.0 de « Méthode Chantiers », archivé le [^"]+"/);
    expect(html).toContain('<details');
  });
  it('version prise : la phrase annonce la mineure suivante', () => {
    const methods = [summary({ version: '2.2.0' }), summary({ version: '2.3.0', status: 'draft', publishedAt: null })];
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [draft({ restoreAs: '2.4.0' })], methods, canRestore: true }));
    expect(plain(html)).toContain('Il sera restauré en version 2.4.0 : la version 2.3.0 existe déjà.');
  });
  it('sans droit de restaurer : aucun bouton (jamais grisé) ; sans brouillon : aucune section', () => {
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [draft()], methods: [], canRestore: false }));
    expect(html).not.toContain('<button');
    expect(plain(html)).toContain('Brouillons archivés (1)');
    expect(plain(inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [], methods: [], canRestore: true })))).not.toContain('Brouillons archivés');
  });
  it('sans droit de lecture, l’écran n’appelle pas methods.archivedDrafts et ne montre pas la section (lecture du source)', () => {
    expect(studioPageSource).toMatch(/canViewArchived \? await call\('methods\.archivedDrafts'/);
    expect(studioPageSource).toMatch(/canViewArchived && <ArchivedDraftsSection/);
    expect(studioPageSource).toContain("useCan('methods.archivedDrafts')");
  });
});

describe('fenêtres d’archivage', () => {
  it('version : motif obligatoire, bouton désactivé tant qu’il est vide, texte de l’aperçu', () => {
    const html = inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary({ projectCount: 2 }), onClose: () => undefined }));
    expect(plain(html)).toContain('Archiver « Méthode Chantiers » v1.0.0');
    expect(plain(html)).toContain('Motif de l’archivage');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Archiver la version<\/button>/);
    expect(plain(html)).toContain('La version ne sera plus proposée pour les nouveaux projets ni comme cible d’un changement de version.');
    expect(plain(html)).toContain('2 projets qui l’utilisent continuent');
    expect(plain(html)).toContain('Vous pourrez la restaurer.');
    expect(plain(inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary({ projectCount: 1 }), onClose: () => undefined })))).toContain('1 projet qui l’utilise continue');
    expect(plain(inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary(), onClose: () => undefined })))).toContain('aucun projet ne l’utilise');
  });
  it('brouillon : motif facultatif, rien n’est effacé', () => {
    const html = renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { name: 'Essai', version: '1.0.0', busy: false, error: null, onConfirm: () => undefined, onClose: () => undefined }));
    expect(plain(html)).toContain('Motif (facultatif)');
    expect(plain(html)).toContain('rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées.');
    expect(plain(html)).toContain('Archiver le brouillon');
  });
});

describe('page d’une version et fenêtre de publication', () => {
  it('l’archivage et la restauration lisent leur droit, puis appellent sous le compte qui l’a décidé (D-121)', () => {
    expect(archiveSource).toMatch(/callIfAllowed\('methods\.deprecate'/);
    expect(studioPageSource).toMatch(/callIfAllowed\('methods\.reinstate'/);
    expect(studioPageSource).toContain("useCan('methods.deprecate')");
    expect(studioPageSource).toContain("useCan('methods.reinstate')");
    expect(studioPageSource).toMatch(/summary\.status === 'published' && canArchive/);
    expect(studioPageSource).toMatch(/summary\.status === 'deprecated' && canRestore/);
    expect(draftEditorSource).toMatch(/decisionFor\('methods\.archiveDraft'\)/);
    expect(studioPageSource).toContain('Archiver la version ${version} de « ${summary.name} »');
    expect(studioPageSource).toContain('La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.');
  });
  it('la page dit qui a publié et quand, la note de version, À quels projets, et le bandeau « Archivée le … par … : … »', () => {
    expect(methodViewerSource).toContain('Fournie avec Project OS');
    expect(methodViewerSource).toMatch(/Publiée le \$\{formatDateTime\(record\.publishedAt\)\}/);
    expect(methodViewerSource).toContain('Brouillon créé le');
    expect(methodViewerSource).toContain('Note de version : {record.releaseNote}');
    expect(methodViewerSource).toContain('À quels projets : {record.appliesTo}');
    expect(methodViewerSource).toMatch(/Archivée le \{formatDateTime\(record\.deprecation\.at\)\} par \{record\.deprecation\.by\} : \{record\.deprecation\.reason\}/);
    expect(methodViewerSource).toContain('data-deprecation');
  });
  it('fenêtre de publication : texte d’E11 sans « supprimée » ni « mettre de côté », champ « Note de version (facultatif) »', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const html = renderToStaticMarkup(
      createElement(PublishDialog, { def, issues: [], impact: [], impactError: null, report: simulateMethod(def), busy: false, error: null, reminder: false, onCancel: () => undefined, onConfirm: () => undefined, onTryFirst: () => undefined }),
    );
    expect(flat(html)).toContain('La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.');
    expect(plain(html)).toContain('Note de version (facultatif)');
    expect(words.PUBLISH_TEXT).not.toMatch(/supprimée|mettre de côté/);
    expect(publishDialogSource).toMatch(/onConfirm\(releaseNote\.trim\(\)\)/);
    expect(draftEditorSource).toMatch(/\.\.\.\(releaseNote \? \{ releaseNote \} : \{\}\)/);
  });
});

describe('relance 1 — auteur d’une version importée (constat 11)', () => {
  const rec = (over: Record<string, unknown>) =>
    ({ key: 'user.x', version: '1.0.0', status: 'published', origin: 'user', createdAt: '2026-11-08T10:00:00.000Z', createdBy: 'Camille', publishedAt: '2026-11-08T10:00:00.000Z', publishedBy: 'Camille', ...over }) as never;
  it('une version importée ou prête à l’emploi ne nomme jamais la personne qui l’a importée ; une version publiée ici garde « Publiée le … par … »', () => {
    const imported = versionAuthorship(rec({ origin: 'imported' }));
    expect(imported).toMatch(/^Ajoutée à cet espace le /);
    expect(imported).not.toContain('Camille');
    expect(imported).not.toContain('Publiée');
    expect(versionAuthorship(rec({ origin: 'user' }))).toMatch(/^Publiée le .* par Camille$/);
    expect(versionAuthorship(rec({ origin: 'builtin' }))).toBe('Fournie avec Project OS');
  });
});

describe('relance 1 — archiver un brouillon modifié (constat 12)', () => {
  it('modifications non enregistrées : la fenêtre le dit, propose d’enregistrer d’abord ; sinon ni phrase ni bouton', () => {
    const base = { name: 'Essai', version: '1.0.0', busy: false, error: null, onConfirm: () => undefined, onClose: () => undefined };
    const dirty = plain(renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { ...base, unsaved: true, onSaveAndConfirm: () => undefined })));
    expect(dirty).toContain('modifications non enregistrées ne seront pas gardées');
    expect(dirty).toContain('Enregistrer puis archiver');
    const clean = plain(renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { ...base, unsaved: false })));
    expect(clean).not.toContain('non enregistrées');
    expect(clean).not.toContain('Enregistrer puis archiver');
    expect(clean).toContain('Archiver le brouillon');
  });
  it('l’éditeur n’archive jamais en silence depuis l’essai quand le brouillon est modifié (lecture du source)', () => {
    expect(draftEditorSource).toMatch(/onAbandon=\{\(\) => \{[^}]*dirty[^}]*setArchiving\(true\)/s);
  });
});

describe('relance 1 — noms accessibles des restaurations (constats 16, 18)', () => {
  it('deux brouillons archivés de la même version ont deux noms différents (date d’archivage) ; chaque bouton est relié à sa phrase', () => {
    const a = draft({ id: '0192f3b0-0000-7000-8000-00000000000a', archivedAt: '2026-11-01T09:00:00.000Z' });
    const b = draft({ id: '0192f3b0-0000-7000-8000-00000000000b', archivedAt: '2026-11-02T15:30:00.000Z' });
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [a, b], methods: [summary({ version: '2.2.0' })], canRestore: true }));
    const names = [...html.matchAll(/aria-label="(Restaurer le brouillon[^"]*)"/g)].map((m) => m[1]);
    expect(names).toHaveLength(2);
    expect(new Set(names).size, `noms : ${names.join(' | ')}`).toBe(2);
    const described = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1]!);
    expect(described).toHaveLength(2);
    for (const id of described) expect(html, `phrase ${id}`).toMatch(new RegExp(`id="${id}"[^>]*>Il sera restauré`));
  });
  it('la page d’une version archivée et « Méthodes prêtes à l’emploi » relient le bouton à sa phrase ; la bibliothèque dit la version et la phrase d’ARB-R-08 (lecture du source)', () => {
    expect(studioPageSource).toMatch(/aria-describedby=\{`restore-version-note-/);
    expect(libraryDialogSource).toContain('La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.');
    expect(libraryDialogSource).toMatch(/aria-label=\{`Restaurer « \$\{def\.name\} » v\$\{def\.version\}`\}/);
    expect(libraryDialogSource).toMatch(/aria-describedby=/);
  });
});

describe('abandon devenu archivage', () => {
  it('les noms exportés gardent leur forme, les textes changent', () => {
    expect(words.ABANDON_LABEL).toBe('Archiver ce brouillon…');
    expect(words.ABANDON_CATALOG_LABEL).toBe('Archiver');
    expect(words.abandonCatalogName('Structure', '1.0.0')).toBe('Archiver le brouillon « Structure » v1.0.0');
    expect(words.abandonConfirm('Structure', '1.0.0')).toContain('rien n’est effacé');
    expect(words.RELEASE_NOTE_LABEL).toBe('Note de version (facultatif)');
  });
  it('plus aucun deleteDraft dans les écrans ; le catalogue relit l’empreinte avant d’archiver', () => {
    for (const [file, source] of [['StudioPage', studioPageSource], ['DraftEditor', draftEditorSource], ['ArchiveDialogs', archiveSource]] as const) expect(source, file).not.toContain('methods.deleteDraft');
    expect(studioPageSource).toMatch(/call\('methods\.get', \{ key: m\.key, version: m\.version \}\)[\s\S]*archiveDraft/);
    expect(draftEditorSource).toMatch(/checksum, \.\.\.\(methodUid \? \{ methodUid \} : \{\}\), \.\.\.\(reason \? \{ reason \} : \{\}\)/);
  });
  it('aucun ancien libellé (« Déprécier », « Dépréciée », « Remettre en service », « Abandonner », « mettre de côté », « (s) ») sur ces écrans', () => {
    for (const [file, source] of [
      ['StudioPage', studioPageSource],
      ['ArchiveDialogs', archiveSource],
      ['PublishDialog', publishDialogSource],
      ['mots-methodes', motsSource],
      ['LibraryDialog', libraryDialogSource],
    ] as const) {
      expect(source, file).not.toMatch(/Déprécier|Dépréciée|Remettre en service|Abandonner|mettre de côté/);
    }
    expect(studioPageSource).not.toMatch(/[a-zé]\(s\)/);
    expect(archiveSource).not.toMatch(/[a-zé]\(s\)/);
    expect(methodViewerSource).not.toMatch(/projet\(s\)/);
    const rendered = plain(inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary(), onClose: () => undefined })));
    expect(rendered).not.toMatch(FORBIDDEN_WORDS);
  });
});

describe('clés réservées par les brouillons archivés', () => {
  it('uniqueMethodKey saute une clé que ne porte plus qu’un brouillon archivé', () => {
    expect(uniqueMethodKey('Méthode X', [])).toBe('user.methode_x');
    expect(uniqueMethodKey('Méthode X', [], ['user.methode_x'])).toBe('user.methode_x_2');
    expect(uniqueMethodKey('Méthode X', [{ key: 'user.methode_x_2' }], ['user.methode_x'])).toBe('user.methode_x_3');
  });
  it('l’assistant ajoute les clés archivées à celles de methods.list (lecture du source)', async () => {
    const wizard = (await import('../../src/renderer/features/studio/CreateMethodWizard.tsx?raw')).default;
    expect(wizard).toContain("callIfAllowed('methods.archivedDrafts'");
  });
});
