/**
 * Texte d'un document Word à lire d'un trait (D-1571) : le corps, dans l'ordre. Une ligne de tableau reste une ligne (« Envoyer le plan |
 * Alice | 15 janvier ») : séparées, ses cellules ne diraient plus qui fait quoi. Ni en-têtes, ni pieds de page, ni notes, ni commentaires, ni texte
 * supprimé en suivi des modifications.
 */
import { elements, firstElement, innerText, rootElement, type XmlDocument, type XmlElement } from './xml';

/** Texte retiré ou déplacé (suivi des modifications), et copie d'une zone de texte pour un ancien Word. */
const SKIPPED = new Set(['w:del', 'w:moveFrom', 'mc:Fallback']);

/** Ce qu'un paragraphe porte sans l'écrire : mise en forme, code d'un champ, zone de texte (lue à part). */
const UNWRITTEN = new Set([...SKIPPED, 'w:pPr', 'w:rPr', 'w:sdtPr', 'w:sdtEndPr', 'w:instrText', 'w:delText', 'w:fldData', 'w:txbxContent', 'w:rt']);
const SIGNS: Readonly<Record<string, string>> = { 'w:tab': '\t', 'w:ptab': '\t', 'w:br': '\n', 'w:cr': '\n', 'w:noBreakHyphen': '-' };

/** Tout le texte visible d'un paragraphe, quelle que soit son enveloppe (lien, champ calculé, texte déplacé ici, formule…). */
function written(e: XmlElement): string {
  let out = '';
  for (const c of elements(e)) {
    if (UNWRITTEN.has(c.name)) continue;
    out += c.name === 'w:t' || c.name === 'm:t' ? innerText(c) : (SIGNS[c.name] ?? written(c));
  }
  return out;
}

function textBoxes(e: XmlElement, out: string[]): void {
  for (const c of elements(e)) {
    if (c.name === 'w:txbxContent') blocks(c, out);
    else if (!SKIPPED.has(c.name)) textBoxes(c, out);
  }
}

/** Lignes d'un tableau, ou cellules d'une ligne, même enveloppées (champ à remplir, suivi des modifications) ; un tableau contenu reste à part. */
function parts(e: XmlElement, name: 'w:tr' | 'w:tc'): XmlElement[] {
  return elements(e).flatMap((c) => (c.name === name ? [c] : SKIPPED.has(c.name) || c.name === 'w:tbl' || c.name === 'w:p' ? [] : parts(c, name)));
}

function blocks(e: XmlElement, out: string[]): void {
  for (const c of elements(e)) {
    if (SKIPPED.has(c.name)) continue;
    if (c.name === 'w:p') {
      out.push(written(c));
      textBoxes(c, out);
    } else if (c.name === 'w:tbl') {
      for (const row of parts(c, 'w:tr')) {
        const cells = parts(row, 'w:tc').flatMap((cell) => {
          const lines: string[] = [];
          blocks(cell, lines);
          const filled = lines.flatMap((l) => l.split('\n')).map((l) => l.trim()).filter(Boolean);
          return [filled];
        });
        // Une cellule de plusieurs lignes (tableau de mise en page, liste d'actions) garde ses lignes.
        if (cells.some((l) => l.length > 1)) out.push(...cells.flat());
        // Une case vide garde sa place : le nom d'après resterait sinon sous la mauvaise colonne.
        else if (cells.some((l) => l.length)) out.push(cells.map((l) => l[0] ?? '').join(' | '));
      }
    } else blocks(c, out);
  }
}

export function wordReadingText(doc: XmlDocument): string {
  const body = firstElement(rootElement(doc), 'w:body');
  const out: string[] = [];
  if (body) blocks(body, out);
  return out.join('\n');
}
