/**
 * D-288, tranche Doc-I (S14-a partie DOCX, L2.3-k) — lecture pure des annotations d'un DOCX reçu et des en-têtes et pieds de page :
 * - commentaires de relecture : auteur, date, texte (plusieurs paragraphes), passage visé (plage sur plusieurs runs), bloc du corps ;
 *   commentaire posé sur un point (sans plage) ;
 * - révisions suivies : insertion, suppression, ligne de tableau insérée, mise en forme modifiée ; auteur, date, texte, bloc ;
 * - un bloc qui porte une révision est verrouillé et le dit (« révisions »), même un tableau dont seule une ligne est marquée ;
 * - DOCX sans annotation : rien (listes vides) ;
 * - en-tête et pied : texte, emplacements rendus (contrôles), champs PAGE / NUMPAGES (simple et complexe) lus comme numéros, résultat
 *   en cache ignoré ; référence « par défaut » de la dernière section.
 */
import { describe, expect, it } from 'vitest';
import { readDocxReview, readNativeBody, readRunningText, runningReferences } from '../../src/core/documents/wordml';
import { parseXml } from '../../src/core/documents/xml';
import { ANNOTATED_COMMENTS, annotatedBody, commentsXml, complexField, documentXml, p, RUNNING_FOOTER, RUNNING_HEADER, runningTemplateBody, simpleField } from '../fixtures/documents/docx-builder';

const bodyOf = (body: string) => readNativeBody(parseXml(documentXml(body)));

describe('Commentaires et révisions d’un DOCX reçu', () => {
  it('liste les commentaires : auteur, date, texte, passage visé et bloc ; commentaire posé sur un point', () => {
    const body = bodyOf(annotatedBody());
    const review = readDocxReview(body, parseXml(commentsXml(ANNOTATED_COMMENTS)));
    expect(review.comments).toEqual([
      { id: '0', author: 'Marie Martin', date: '2026-11-03T09:15:00Z', text: 'Préciser la date de fin.', passage: 'délai de six semaines', block: 1 },
      { id: '1', author: 'Paul Durand', date: '2026-11-04T16:40:00Z', text: 'Qui valide ce point ?\nVoir avec Claire.', passage: '', block: 4 },
    ]);
    expect(review.omitted).toEqual({ comments: 0, revisions: 0 });
  });

  it('liste les révisions : insertion, suppression, ligne de tableau insérée ; auteur, date, texte, bloc', () => {
    const review = readDocxReview(bodyOf(annotatedBody()), null);
    expect(review.comments).toEqual([]);
    expect(review.revisions).toEqual([
      { kind: 'insertion', author: 'Marie Martin', date: '2026-11-03T09:20:00Z', text: 'après la recette', block: 2 },
      { kind: 'deletion', author: 'Paul Durand', date: '2026-11-04T16:45:00Z', text: 'en janvier', block: 2 },
      { kind: 'insertion', author: 'Marie Martin', date: '2026-11-03T09:30:00Z', text: 'Recette Mars', block: 3 },
    ]);
  });

  it('mise en forme modifiée en révision (rPrChange) : listée avec le texte du passage', () => {
    const xml = `<w:p><w:r><w:rPr><w:b/><w:rPrChange w:id="5" w:author="Claire" w:date="2026-11-05T08:00:00Z"><w:rPr/></w:rPrChange></w:rPr><w:t>Important</w:t></w:r></w:p>`;
    const body = bodyOf(xml);
    expect(readDocxReview(body, null).revisions).toEqual([{ kind: 'format', author: 'Claire', date: '2026-11-05T08:00:00Z', text: 'Important', block: 0 }]);
    expect(body.blocks[0]!.parsed).toMatchObject({ kind: 'locked', reason: 'révisions (suivi des modifications)' });
  });

  it('un bloc qui porte une révision est verrouillé et le dit, y compris un tableau dont seule une ligne est marquée', () => {
    const body = bodyOf(annotatedBody());
    const kinds = body.blocks.map((b) => (b.parsed.kind === 'locked' ? `locked: ${b.parsed.reason}` : b.parsed.kind));
    expect(kinds).toEqual([
      'text',
      'locked: commentaire de relecture',
      'locked: révisions (suivi des modifications)',
      'locked: révisions (suivi des modifications)',
      'locked: commentaire de relecture',
      'text',
    ]);
    // Marque de paragraphe supprimée : la révision est dite, pas « mise en forme ».
    const mark = bodyOf('<w:p><w:pPr><w:rPr><w:del w:id="9" w:author="Claire" w:date="2026-11-05T08:00:00Z"/></w:rPr></w:pPr><w:r><w:t>Fusionné</w:t></w:r></w:p>');
    expect(mark.blocks[0]!.parsed).toMatchObject({ kind: 'locked', reason: 'révisions (suivi des modifications)' });
    expect(readDocxReview(mark, null).revisions).toEqual([{ kind: 'deletion', author: 'Claire', date: '2026-11-05T08:00:00Z', text: '', block: 0 }]);
  });

  it('zone de texte écrite deux fois par Word (mc:Choice, mc:Fallback) : révision listée une fois ; cellule insérée : texte de la cellule', () => {
    const ins = '<w:ins w:id="7" w:author="Claire" w:date="2026-11-05T08:00:00Z"><w:r><w:t>ajout</w:t></w:r></w:ins>';
    const box = (tag: string) => `<w:txbxContent><w:p>${ins}</w:p></w:txbxContent>`.replace('w:txbxContent', tag === 'v' ? 'w:txbxContent' : 'w:txbxContent');
    const xml = `<w:p><w:r><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="wps"><w:drawing>${box('wps')}</w:drawing></mc:Choice><mc:Fallback><w:pict>${box('v')}</w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>`;
    expect(readDocxReview(bodyOf(xml), null).revisions).toEqual([{ kind: 'insertion', author: 'Claire', date: '2026-11-05T08:00:00Z', text: 'ajout', block: 0 }]);
    const cell = '<w:tbl><w:tr><w:tc><w:tcPr><w:cellIns w:id="8" w:author="Claire" w:date="2026-11-05T08:00:00Z"/></w:tcPr><w:p><w:r><w:t>Nouvelle cellule</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
    expect(readDocxReview(bodyOf(cell), null).revisions).toEqual([{ kind: 'insertion', author: 'Claire', date: '2026-11-05T08:00:00Z', text: 'Nouvelle cellule', block: 0 }]);
  });

  it('relance 2 : élément nommé constructor, toString ou __proto__ : lu comme un autre élément inconnu, jamais une erreur', () => {
    const body = bodyOf('<w:p><w:r><w:t>a</w:t></w:r><constructor/></w:p><toString/><w:p><__proto__/></w:p>');
    expect(body.blocks.map((b) => b.parsed)).toMatchObject([
      { kind: 'locked', reason: 'contenu non pris en charge (constructor)' },
      { kind: 'locked', reason: 'contenu non pris en charge (toString)' },
      { kind: 'locked', reason: 'contenu non pris en charge (__proto__)' },
    ]);
    expect(readDocxReview(body, null).revisions).toEqual([]);
  });

  it('relance 1 (m1), essai de la relance 2 : auteur, date et identifiant coupés à 200 caractères avec « … »', () => {
    const long = 'a'.repeat(300);
    const body = bodyOf(`<w:p><w:commentRangeStart w:id="${long}"/><w:ins w:id="1" w:author="${long}" w:date="${long}"><w:r><w:t>x</w:t></w:r></w:ins><w:commentRangeEnd w:id="${long}"/></w:p>`);
    const review = readDocxReview(body, parseXml(commentsXml([{ id: long, author: long, date: long, paragraphs: ['c'] }])));
    const cut = `${'a'.repeat(200)}…`;
    expect(review.revisions[0]).toMatchObject({ author: cut, date: cut });
    expect(review.comments[0]).toMatchObject({ id: cut, author: cut, date: cut, passage: 'x' });
  });

  it('DOCX sans annotation : rien', () => {
    const body = bodyOf(p('Un paragraphe.') + p('Un autre.'));
    expect(readDocxReview(body, null)).toEqual({ comments: [], revisions: [], omitted: { comments: 0, revisions: 0 }, textReads: 0, work: 0 });
    expect(readDocxReview(body, parseXml(commentsXml([])))).toEqual({ comments: [], revisions: [], omitted: { comments: 0, revisions: 0 }, textReads: 0, work: 0 });
  });

  it('textes bornés ; au-delà du nombre lu, le reste est compté', () => {
    const long = 'x'.repeat(5000);
    const many = Array.from({ length: 2005 }, (_, i) => `<w:ins w:id="${i}" w:author="A" w:date="2026-01-01T00:00:00Z"><w:r><w:t>${i}</w:t></w:r></w:ins>`).join('');
    const review = readDocxReview(bodyOf(`<w:p><w:r><w:t>${long}</w:t></w:r></w:p><w:p>${many}</w:p>`), parseXml(commentsXml([{ id: '0', author: 'A', date: '2026-01-01T00:00:00Z', paragraphs: [long] }])));
    expect(review.revisions).toHaveLength(2000);
    expect(review.omitted.revisions).toBe(5);
    expect(review.comments[0]!.text.length).toBeLessThanOrEqual(2001);
    expect(review.comments[0]!.block).toBeNull();
  });
});

describe('En-têtes et pieds de page', () => {
  it('référence par défaut de la dernière section', () => {
    expect(runningReferences(bodyOf(runningTemplateBody(1)))).toEqual({ header: 'rIdH1', footer: 'rIdF1' });
    expect(runningReferences(bodyOf(p('Sans section')))).toEqual({ header: null, footer: null });
    const firstOnly = `${p('x')}<w:sectPr><w:headerReference w:type="first" r:id="rIdA"/><w:headerReference w:type="default" r:id="rIdB"/></w:sectPr>`;
    expect(runningReferences(bodyOf(firstOnly))).toEqual({ header: 'rIdB', footer: null });
  });

  it('texte, champs PAGE (simple) et NUMPAGES (complexe) lus comme numéros, résultat en cache ignoré', () => {
    expect(readRunningText(parseXml(RUNNING_FOOTER))).toEqual([[{ kind: 'text', text: 'Version {{version}} — Page ' }, { kind: 'page' }, { kind: 'text', text: ' sur ' }, { kind: 'pages' }]]);
    expect(readRunningText(parseXml(RUNNING_HEADER))).toEqual([[{ kind: 'text', text: '{{nom}} — Réf. {{reference}}' }]]);
  });

  it('valeurs rendues (contrôles `pos:`), autre champ : son résultat ; tabulation ; paragraphe vide ignoré ; image ignorée', () => {
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const xml = `<w:hdr ${NS}><w:p><w:sdt><w:sdtPr><w:tag w:val="pos:nom"/></w:sdtPr><w:sdtContent><w:r><w:t>Portail agents</w:t></w:r></w:sdtContent></w:sdt><w:r><w:tab/><w:t>Imprimé le </w:t></w:r>${complexField('DATE \\@ "dd/MM/yyyy"', '10/12/2026')}</w:p><w:p/><w:p><w:r><w:drawing/></w:r>${simpleField('SECTIONPAGES', '3')}</w:p></w:hdr>`;
    expect(readRunningText(parseXml(xml))).toEqual([[{ kind: 'text', text: 'Portail agents\tImprimé le 10/12/2026' }], [{ kind: 'pages' }]]);
  });

  it('saut de ligne dans un en-tête : une espace, jamais des mots collés', () => {
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    expect(readRunningText(parseXml(`<w:hdr ${NS}><w:p><w:r><w:t>L1</w:t><w:br/><w:t>L2</w:t></w:r></w:p></w:hdr>`))).toEqual([[{ kind: 'text', text: 'L1 L2' }]]);
  });

  it('partie vide : aucune ligne', () => {
    expect(readRunningText(parseXml('<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p/></w:ftr>'))).toEqual([]);
  });
});
