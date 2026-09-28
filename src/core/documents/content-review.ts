/**
 * Aide à la relecture du contenu visible d'un modèle (écart EC-33, contrôle R-16) : texte de chaque paragraphe, par
 * partie, emplacements remplacés par « […] ». Règle pure, sans garantie d'anonymat : rien n'est détecté ni modifié.
 */
import type { ContentReview } from '../contracts/api/documents';
import { PLACEHOLDER_RE, commentParagraphTexts, paragraphTexts, textBoxParagraphTexts } from './wordml';
import type { XmlDocument } from './xml';

/** Nombre maximal de paragraphes listés ; au-delà, seul le total est indiqué. */
export const REVIEW_MAX_TEXTS = 300;
/** Longueur maximale d'un paragraphe listé (caractères). */
export const REVIEW_MAX_TEXT_LENGTH = 400;

/** Libellé d'une partie d'un document Word (`word/header2.xml` → « En-tête »). */
export function partLabel(name: string): string {
  const base = name.replace(/^word\//, '').replace(/\.xml$/, '');
  if (base === 'document') return 'Corps du document';
  if (/^header\d*$/.test(base)) return 'En-tête';
  if (/^footer\d*$/.test(base)) return 'Pied de page';
  if (base === 'footnotes') return 'Notes de bas de page';
  if (base === 'endnotes') return 'Notes de fin';
  if (base === 'comments') return 'Commentaires';
  return base;
}

/** Texte visible d'un paragraphe sans ses emplacements ; vide s'il ne contient que des emplacements. */
export function visibleText(paragraph: string): string {
  const withMarks = paragraph.replace(PLACEHOLDER_RE, '[…]');
  const withoutMarks = withMarks.replace(/\[…\]/g, '').replace(/[\s\u00a0.,;:·—–-]+/g, '');
  if (withoutMarks === '') return '';
  const t = withMarks.replace(/\s+/g, ' ').trim();
  return t.length > REVIEW_MAX_TEXT_LENGTH ? `${t.slice(0, REVIEW_MAX_TEXT_LENGTH - 1)}…` : t;
}

/**
 * Relecture des parties d'un modèle (corps, en-têtes, pieds de page, notes, commentaires) et de ses images : texte des
 * paragraphes, puis texte des zones de texte de chaque partie.
 */
export function reviewContent(parts: { name: string; doc: XmlDocument }[], images: { name: string; bytes: number }[]): ContentReview {
  const groups: { label: string; paragraphs: string[] }[] = [];
  for (const part of parts) {
    const label = partLabel(part.name);
    groups.push({ label, paragraphs: [...paragraphTexts(part.doc), ...commentParagraphTexts(part.doc)] });
    groups.push({ label: `Zone de texte (${label.toLowerCase()})`, paragraphs: textBoxParagraphTexts(part.doc) });
  }
  return reviewParagraphs(groups, images);
}

/**
 * Règle commune à tous les formats (DOCX, ODF…) : paragraphes déjà extraits par l'adaptateur, groupés par libellé de
 * partie, dans l'ordre donné ; emplacements remplacés par « […] », liste bornée.
 */
export function reviewParagraphs(groups: { label: string; paragraphs: string[] }[], images: { name: string; bytes: number }[]): ContentReview {
  const texts: ContentReview['texts'] = [];
  let totalTexts = 0;
  for (const g of groups) {
    for (const p of g.paragraphs) {
      const text = visibleText(p);
      if (!text) continue;
      totalTexts += 1;
      if (texts.length < REVIEW_MAX_TEXTS) texts.push({ part: g.label, text });
    }
  }
  return { texts, totalTexts, images };
}
