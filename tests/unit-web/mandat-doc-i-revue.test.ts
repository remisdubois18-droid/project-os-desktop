/**
 * D-288, tranche Doc-I (S14-a, partie DOCX ; L2.3-k) — écran, preuves unitaires (rendu statique) : liste des commentaires (auteur,
 * date, passage visé, texte) et des révisions (nommées, jamais par une couleur seule) d'un DOCX reçu ; lecture seule dite (ni
 * acceptées ni refusées) ; paragraphe verrouillé qui le dit ; en-tête et pied montrés ; rien pour un document sans annotation ;
 * aucun « (s) ». Le geste réel se prouve à l'e2e (`tests/e2e/mandat-doc-i.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NativeDocument } from '../../src/core/contracts/api/documents';
import { formatDateTime } from '../../src/renderer/components/ui';
import nativeEditorSource from '../../src/renderer/features/documents/NativeEditor.tsx?raw';
import { DraftBlockEditor } from '../../src/renderer/features/documents/NativeEditor';
import { NativeReviewNotes, NativeReviewResult, NativeReviewSection, pdfRefusal, runningLabel } from '../../src/renderer/features/documents/NativeReviewNotes';
import documentViewSource from '../../src/renderer/features/documents/DocumentView.tsx?raw';
import reviewSource from '../../src/renderer/features/documents/NativeReviewNotes.tsx?raw';

/** Réponse de `documents.readNative` pour `writeAnnotatedDocx` (extrait ; la lecture est prouvée par l'intégration). */
const annotated: Pick<NativeDocument, 'comments' | 'revisions' | 'reviewOmitted' | 'header' | 'footer'> = {
  comments: [
    { id: '0', author: 'Marie Martin', date: '2026-11-03T09:15:00Z', text: 'Préciser la date de fin.', passage: 'délai de six semaines', block: 1 },
    { id: '1', author: 'Paul Durand', date: '2026-11-04T16:40:00Z', text: 'Qui valide ce point ?\nVoir avec Claire.', passage: '', block: 4 },
  ],
  revisions: [
    { kind: 'insertion', author: 'Marie Martin', date: '2026-11-03T09:20:00Z', text: 'après la recette', block: 2 },
    { kind: 'deletion', author: 'Paul Durand', date: '2026-11-04T16:45:00Z', text: 'en janvier', block: 2 },
    { kind: 'insertion', author: '', date: null, text: '', block: 3 },
  ],
};
const html = (doc: typeof annotated) => renderToStaticMarkup(createElement(NativeReviewNotes, { doc }));
const visible = (markup: string) => markup.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

describe('Commentaires et révisions d’un DOCX reçu, à l’écran', () => {
  it('liste les commentaires : auteur, date, passage visé, texte', () => {
    const text = visible(html(annotated));
    expect(text).toContain('2 commentaires');
    expect(text).toContain(`Commentaire de Marie Martin, ${formatDateTime('2026-11-03T09:15:00Z')} sur « délai de six semaines » — bloc 2, verrouillé :Préciser la date de fin.`);
    expect(text).toContain(`Commentaire de Paul Durand, ${formatDateTime('2026-11-04T16:40:00Z')} (posé sur un point) — bloc 5, verrouillé :Qui valide ce point ?\nVoir avec Claire.`);
  });

  it('liste les révisions, nommées (jamais une couleur seule) ; lecture seule dite', () => {
    const text = visible(html(annotated));
    expect(text).toContain('3 révisions non acceptées');
    expect(text).toContain(`Insertion de Marie Martin, ${formatDateTime('2026-11-03T09:20:00Z')} : « après la recette » — bloc 3, verrouillé`);
    expect(text).toContain(`Suppression de Paul Durand, ${formatDateTime('2026-11-04T16:45:00Z')} : « en janvier » — bloc 3, verrouillé`);
    expect(text).toContain('Insertion d’un auteur inconnu : marque de paragraphe ou de ligne, sans texte — bloc 4, verrouillé');
    expect(text).toContain('Project OS ne les accepte, ne les refuse ni ne les retire');
    expect(text).toContain('Les passages qui en portent restent verrouillés');
    expect(text).not.toMatch(/\(s\)/);
  });

  it('au-delà de la borne, le reste est compté', () => {
    const text = visible(html({ ...annotated, reviewOmitted: { comments: 0, revisions: 3 } }));
    expect(text).toContain('Et 3 autres révisions non listées.');
    expect(text).not.toContain('autre commentaire');
  });

  it('un paragraphe verrouillé par une révision le dit', () => {
    const markup = renderToStaticMarkup(
      createElement(DraftBlockEditor, { d: { key: 'b2', from: 2, block: { kind: 'locked', reason: 'révisions (suivi des modifications)', preview: 'La mise en service est prévue après la recette.' }, marks: null, dirty: false }, index: 2, onText: () => undefined, onMarks: () => undefined, onCell: () => undefined, onAddRow: () => undefined, onRemoveRow: () => undefined }),
    );
    expect(visible(markup)).toContain('Passage verrouillé (révisions (suivi des modifications)) : gardé tel quel.');
  });

  it('en-tête et pied montrés, numéros de page nommés ; rien pour un document sans annotation ni en-tête', () => {
    const running = { header: { part: 'word/header1.xml', lines: [[{ kind: 'text' as const, text: 'Portail agents — Réf. DOC-3' }]] }, footer: { part: 'word/footer1.xml', lines: [[{ kind: 'text' as const, text: 'Page ' }, { kind: 'page' as const }, { kind: 'text' as const, text: ' sur ' }, { kind: 'pages' as const }]] } };
    expect(runningLabel(running.footer)).toBe('Page [n° de page] sur [nombre de pages]');
    const text = visible(html(running));
    expect(text).toContain('En-tête : « Portail agents — Réf. DOC-3 ». Pied de page : « Page [n° de page] sur [nombre de pages] ». Imprimés sur chaque page');
    expect(text).not.toContain('Commentaires et révisions');
    expect(html({})).toBe('');
  });

  it('relance 1 (m2, m6) : refus de l’export PDF dit d’avance (passage verrouillé, en-tête révisé) ; section étiquetée', () => {
    const header = { part: 'word/header1.xml', lines: [[{ kind: 'text' as const, text: 'Portail agents' }]] };
    const locked = visible(renderToStaticMarkup(createElement(NativeReviewNotes, { doc: { header, blocks: [{ kind: 'locked', reason: 'commentaire de relecture', preview: '' }] } })));
    expect(locked).toContain('L’export PDF de Project OS est refusé : cette version contient un passage que Project OS n’imprime pas fidèlement (commentaire de relecture).');
    expect(locked).not.toContain('Imprimés sur chaque page');
    expect(pdfRefusal({ header: { ...header, revised: true } })).toMatch(/cette version porte une révision non acceptée dans son en-tête ou son pied de page/);
    // Relance 2 (R3) : même règle que le service (`nativePdfObstacle`), aucune seconde copie dans l'écran.
    expect(reviewSource).toContain('nativePdfObstacle(doc.blocks ?? [],');
    expect(reviewSource).not.toMatch(/b\.kind === 'locked'/);
    expect(pdfRefusal({ header, blocks: [{ kind: 'title', text: 'T', links: [] }] })).toBeNull();
    expect(html(annotated)).toMatch(/^<section [^>]*aria-label="Commentaires, révisions, en-tête et pied de page du fichier"/);
  });

  it('relance 1 (R5) : page du document — section lue à l’ouverture seulement ; liste, rien sans annotation, lecture refusée dite', () => {
    const closed = visible(renderToStaticMarkup(createElement(NativeReviewSection, { documentId: 'd', versionId: 'v', version: 2, projectId: 'p' })));
    expect(closed).toContain('Commentaires et révisions (version 2)');
    expect(closed).toContain('Lire les commentaires et révisions de la version 2');
    const base: NativeDocument = { documentId: 'd', versionId: 'v', version: 2, latestVersion: 2, fileName: 'cr.docx', title: 'CR', editable: true, refusal: null, blocks: [] };
    expect(visible(renderToStaticMarkup(createElement(NativeReviewResult, { doc: { ...base, ...annotated } })))).toContain('2 commentaires');
    expect(visible(renderToStaticMarkup(createElement(NativeReviewResult, { doc: base })))).toBe('Aucun commentaire ni aucune révision dans ce fichier, ni en-tête ou pied de page.');
    const refused = visible(renderToStaticMarkup(createElement(NativeReviewResult, { doc: { ...base, editable: false, refusal: 'Ce fichier ne peut pas être lu en blocs : partie des commentaires (word/comments.xml) illisible : …' } })));
    expect(refused).toContain('Commentaires et révisions non lus : Ce fichier ne peut pas être lu en blocs : partie des commentaires');
    // Branchement : version montrée, intacte, .docx seulement ; lecture par la seule `documents.readNative`.
    expect(documentViewSource).toContain('{version && version.intact && /\\.docx$/i.test(version.fileName) && <NativeReviewSection documentId={documentId} versionId={version.id}');
    expect(reviewSource.match(/call\('documents\.[a-zA-Z]+'/g)).toEqual(["call('documents.readNative'"]);
  });

  it('relance 2 (R3) : bouton du PDF nommé selon l’endroit — éditeur, ou ligne de la version sur la page', () => {
    const header = { part: 'word/header1.xml', lines: [[{ kind: 'text' as const, text: 'Portail agents' }]] };
    const editor = visible(renderToStaticMarkup(createElement(NativeReviewNotes, { doc: { header } })));
    expect(editor).toContain('Imprimés sur chaque page par l’export PDF de Project OS (« Exporter en PDF… » dans cet éditeur, ou « PDF sans LibreOffice… » sur la ligne d’une version).');
    const base: NativeDocument = { documentId: 'd', versionId: 'v', version: 2, latestVersion: 2, fileName: 'n.docx', title: 'N', editable: true, refusal: null, blocks: [], header };
    const pageText = visible(renderToStaticMarkup(createElement(NativeReviewResult, { doc: base })));
    expect(pageText).toContain('Imprimés sur chaque page par l’export PDF de Project OS (« PDF sans LibreOffice… » sur la ligne de la version).');
    expect(pageText).not.toContain('dans cet éditeur');
  });

  it('relance 3 (R4) : en-tête fait de texte supprimé seulement — dit, et le refus de l’export annoncé au lieu de « Imprimés »', () => {
    const header = { part: 'word/header1.xml', lines: [], revised: true as const };
    const footer = { part: 'word/footer1.xml', lines: [[{ kind: 'text' as const, text: 'Version 1' }]] };
    const text = visible(renderToStaticMarkup(createElement(NativeReviewNotes, { doc: { header, footer } })));
    expect(text).toContain('En-tête : « aucun texte imprimable : la partie porte une révision suivie sans texte lisible ».');
    expect(text).toContain('L’export PDF de Project OS est refusé : cette version porte une révision non acceptée dans son en-tête ou son pied de page');
    expect(text).not.toContain('Imprimés sur chaque page');
  });

  it('l’éditeur montre la liste pour un document Word lisible, en lecture comme en saisie (pas pour une présentation ni un classeur)', () => {
    expect(nativeEditorSource).toContain('{doc.editable && !office && <NativeReviewNotes doc={doc} />}');
  });
});
