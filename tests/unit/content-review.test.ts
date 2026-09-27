/**
 * Écart EC-33 (contrôle R-16) : aide à la relecture du contenu visible d'un modèle — texte hors emplacements, parties,
 * paragraphes vides ou réduits à des emplacements écartés, troncature, total.
 */
import { describe, expect, it } from 'vitest';
import { REVIEW_MAX_TEXTS, REVIEW_MAX_TEXT_LENGTH, partLabel, reviewContent, visibleText } from '../../src/core/documents/content-review';
import { parseXml } from '../../src/core/documents/xml';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const doc = (body: string) => parseXml(`<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`);
const hdr = (body: string) => parseXml(`<?xml version="1.0" encoding="UTF-8"?><w:hdr ${W}>${body}</w:hdr>`);

describe('aide à la relecture du contenu visible', () => {
  it('texte visible : emplacements remplacés, paragraphe fait seulement d’emplacements écarté', () => {
    expect(visibleText('Rédigé par Camille Martin pour {{projet}}.')).toBe('Rédigé par Camille Martin pour […].');
    expect(visibleText('{{actions.ref}}')).toBe('');
    expect(visibleText('  {{a}} — {{b}} ; ')).toBe('');
    expect(visibleText('   ')).toBe('');
    expect(visibleText('x'.repeat(REVIEW_MAX_TEXT_LENGTH + 10))).toHaveLength(REVIEW_MAX_TEXT_LENGTH);
  });

  it('libellés des parties', () => {
    expect(partLabel('word/document.xml')).toBe('Corps du document');
    expect(partLabel('word/header2.xml')).toBe('En-tête');
    expect(partLabel('word/footer1.xml')).toBe('Pied de page');
    expect(partLabel('word/footnotes.xml')).toBe('Notes de bas de page');
    expect(partLabel('word/endnotes.xml')).toBe('Notes de fin');
    expect(partLabel('word/comments.xml')).toBe('Commentaires');
  });

  it('zones de texte (DrawingML et VML) et commentaires de relecture listés', () => {
    const NS = `${W} xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:v="urn:schemas-microsoft-com:vml"`;
    const body =
      `<w:p><w:r><w:t>Avant</w:t></w:r><w:r><w:drawing><wps:txbx><w:txbxContent>${para('Société Exemple')}</w:txbxContent></wps:txbx></w:drawing></w:r></w:p>` +
      `<w:p><w:r><w:pict><v:shape><v:textbox><w:txbxContent>${para('Zone ancienne')}</w:txbxContent></v:textbox></v:shape></w:pict></w:r></w:p>`;
    const docXml = parseXml(`<?xml version="1.0" encoding="UTF-8"?><w:document ${NS}><w:body>${body}</w:body></w:document>`);
    const comments = parseXml(`<?xml version="1.0" encoding="UTF-8"?><w:comments ${W}><w:comment w:id="0" w:author="X">${para('À revoir avec Dominique')}</w:comment></w:comments>`);
    const r = reviewContent([{ name: 'word/document.xml', doc: docXml }, { name: 'word/comments.xml', doc: comments }], []);
    expect(r.texts).toEqual([
      { part: 'Corps du document', text: 'Avant' },
      { part: 'Zone de texte (corps du document)', text: 'Société Exemple' },
      { part: 'Zone de texte (corps du document)', text: 'Zone ancienne' },
      { part: 'Commentaires', text: 'À revoir avec Dominique' },
    ]);
  });

  it('relecture : parties dans l’ordre, images, total et liste bornée', () => {
    const r = reviewContent(
      [
        { name: 'word/document.xml', doc: doc(para('Objet : {{objet}}') + para('{{liste.ref}}') + para('Contact : 06 00 00 00 00')) },
        { name: 'word/header1.xml', doc: hdr(para('Société Exemple — confidentiel')) },
      ],
      [{ name: 'image1.png', bytes: 2048 }],
    );
    expect(r.texts).toEqual([
      { part: 'Corps du document', text: 'Objet : […]' },
      { part: 'Corps du document', text: 'Contact : 06 00 00 00 00' },
      { part: 'En-tête', text: 'Société Exemple — confidentiel' },
    ]);
    expect(r.totalTexts).toBe(3);
    expect(r.images).toEqual([{ name: 'image1.png', bytes: 2048 }]);
    const many = reviewContent([{ name: 'word/document.xml', doc: doc(Array.from({ length: REVIEW_MAX_TEXTS + 5 }, (_, i) => para(`Ligne ${i}`)).join('')) }], []);
    expect(many.texts).toHaveLength(REVIEW_MAX_TEXTS);
    expect(many.totalTexts).toBe(REVIEW_MAX_TEXTS + 5);
  });
});
