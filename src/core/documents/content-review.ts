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
  const texts: ContentReview['texts'] = [];
  let totalTexts = 0;
  const add = (part: string, paragraphs: string[]) => {
    for (const p of paragraphs) {
      const text = visibleText(p);
      if (!text) continue;
      totalTexts += 1;
      if (texts.length < REVIEW_MAX_TEXTS) texts.push({ part, text });
    }
  };
  for (const part of parts) {
    const label = partLabel(part.name);
    add(label, [...paragraphTexts(part.doc), ...commentParagraphTexts(part.doc)]);
    add(`Zone de texte (${label.toLowerCase()})`, textBoxParagraphTexts(part.doc));
  }
  return { texts, totalTexts, images };
}
