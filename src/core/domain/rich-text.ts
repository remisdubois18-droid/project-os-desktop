/**
 * Texte riche minimal d'une description de carte (T7c, D-109, P6) : une façon d'écrire et d'afficher un texte, jamais un format.
 * Le texte reste du texte (marques `**gras**`, `*italique*`, `## Titre`, `- puce`, `1. numéro`) : il voyage tel quel dans le fichier du
 * projet, les exports et les documents. Fonctions pures, sans importation hors du noyau.
 *
 * Garanties : la sortie ne contient que des blocs et des passages de TEXTE (jamais un lien, une image ni une balise interprétée : une
 * balise écrite reste du texte) ; aucune imbrication (structure plate, profondeur constante) ; une marque non fermée reste du texte ;
 * temps linéaire (un passage fermant introuvable n'est plus cherché) ; au-delà de `MAX_RICH_BLOCKS` blocs, le reste est gardé tel quel
 * dans un dernier paragraphe (rien n'est perdu, rien ne s'emballe).
 */

export type RichSpan = { kind: 'text' | 'strong' | 'em'; text: string };
export type RichBlock =
  | { kind: 'paragraph'; spans: RichSpan[] }
  | { kind: 'heading'; spans: RichSpan[] }
  | { kind: 'list'; ordered: boolean; items: RichSpan[][] };

/** Nombre de blocs au plus ; le reste du texte est gardé en un dernier paragraphe. */
export const MAX_RICH_BLOCKS = 2000;

// Contrôles C0 (sauf \n et \t), DEL, C1, et marques de direction du texte (usurpation de l'affichage).
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f‪-‮⁦-⁩]/g;

/** Texte normalisé : fins de ligne `\n`, caractères de contrôle retirés. Idempotent ; un texte ordinaire ressort identique. */
export function normalizeRichText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(CONTROLS, '');
}

/** Passages d'une ligne ou d'un paragraphe : `**gras**` puis `*italique*`, sans imbrication ; une marque non fermée reste du texte. */
function parseSpans(s: string): RichSpan[] {
  const out: RichSpan[] = [];
  let buf = '';
  let strongGone = false;
  let emGone = false;
  const flush = (): void => {
    if (buf) out.push({ kind: 'text', text: buf });
    buf = '';
  };
  let i = 0;
  while (i < s.length) {
    if (s.startsWith('**', i) && !strongGone) {
      const close = s.indexOf('**', i + 2);
      if (close < 0) strongGone = true;
      else if (close > i + 2) {
        flush();
        out.push({ kind: 'strong', text: s.slice(i + 2, close) });
        i = close + 2;
        continue;
      }
    } else if (s[i] === '*' && s[i + 1] !== '*' && !emGone) {
      let close = -1;
      for (let j = s.indexOf('*', i + 1); j >= 0; j = s.indexOf('*', j + (s[j + 1] === '*' ? 2 : 1))) {
        if (s[j + 1] !== '*' && s[j - 1] !== '*') {
          close = j;
          break;
        }
      }
      if (close < 0) emGone = true;
      else if (close > i + 1) {
        flush();
        out.push({ kind: 'em', text: s.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }
    buf += s[i];
    i++;
  }
  flush();
  return out;
}

const HEADING = /^## (.*)$/;
const BULLET = /^- (.*)$/;
const NUMBER = /^\d{1,9}\. (.*)$/;

/** Découpe un texte en blocs (paragraphe, titre, liste) et en passages. */
export function parseRichText(text: string): RichBlock[] {
  const lines = normalizeRichText(text).split('\n');
  const blocks: RichBlock[] = [];
  let para: string[] = [];
  let list: Extract<RichBlock, { kind: 'list' }> | null = null;
  const flushPara = (): void => {
    if (para.length) blocks.push({ kind: 'paragraph', spans: parseSpans(para.join('\n')) });
    para = [];
  };
  for (let n = 0; n < lines.length; n++) {
    if (blocks.length >= MAX_RICH_BLOCKS) {
      // Borne atteinte : le reste (lignes non lues comprises) est gardé tel quel, sans interprétation.
      const rest = [...para, ...lines.slice(n)].join('\n');
      if (rest.trim()) blocks.push({ kind: 'paragraph', spans: [{ kind: 'text', text: rest }] });
      return blocks;
    }
    const line = lines[n]!;
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    if (!line.trim()) {
      flushPara();
      list = null;
    } else if (heading) {
      flushPara();
      list = null;
      blocks.push({ kind: 'heading', spans: parseSpans(heading[1]!) });
    } else if (bullet || number) {
      flushPara();
      const ordered = !bullet;
      if (!list || list.ordered !== ordered) {
        list = { kind: 'list', ordered, items: [] };
        blocks.push(list);
      }
      list.items.push(parseSpans((bullet ?? number)![1]!));
    } else {
      list = null;
      para.push(line);
    }
  }
  flushPara();
  return blocks;
}

const plain = (spans: readonly RichSpan[]): string => spans.map((s) => s.text).join('');

/** Le texte sans marques (`**`, `*`, `## `) ; les puces `- ` et les numéros de liste sont gardés (numérotés de 1). Rien ne l'utilise encore : il attend une demande (P6). */
export function renderPlain(text: string): string {
  return parseRichText(text)
    .map((b) => {
      if (b.kind === 'list') return b.items.map((it, i) => `${b.ordered ? `${i + 1}.` : '-'} ${plain(it)}`).join('\n');
      return plain(b.spans);
    })
    .join('\n\n');
}
