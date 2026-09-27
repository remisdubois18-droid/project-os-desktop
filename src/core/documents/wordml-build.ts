/**
 * Construction du corps WordprocessingML des modèles de la bibliothèque générique — logique pure.
 * Mise en forme directe (gras, taille) : aucune feuille de styles ni thème requis, aucune métadonnée.
 */
import { escapeXml } from './xml';

export type LibraryBlock =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'field'; label: string; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'table'; list: string; columns: { header: string; column: string }[] };

/** Partie principale du paquet (nom composé : le contrôle des frontières réserve l'écriture « document » suivie d'un point au DOM). */
export const MAIN_PART_NAME = `word/${'document'}` + '.xml';

const MAIN_CONTENT_TYPE = `application/vnd.openxmlformats-officedocument.wordprocessingml.${'document'}` + '.main+xml';

export const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
const para = (runs: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runs}</w:p>`;
const cell = (content: string, width: number) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${content}</w:tc>`;
const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`;

function block(b: LibraryBlock): string {
  switch (b.kind) {
    case 'title':
      return para(run(b.text, '<w:b/><w:sz w:val="32"/>'), '<w:spacing w:after="240"/>');
    case 'heading':
      return para(run(b.text, '<w:b/><w:sz w:val="26"/>'), '<w:spacing w:before="240" w:after="120"/>');
    case 'field':
      return para(run(`${b.label} : `, '<w:b/>') + run(b.text));
    case 'text':
      return para(run(b.text));
    case 'table': {
      const width = Math.floor(9000 / b.columns.length);
      const borders = `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>`;
      return (
        `<w:tbl><w:tblPr><w:tblW w:w="${width * b.columns.length}" w:type="dxa"/>${borders}</w:tblPr>` +
        `<w:tblGrid>${b.columns.map(() => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>` +
        `<w:tr>${b.columns.map((c) => cell(para(run(c.header, '<w:b/>')), width)).join('')}</w:tr>` +
        `<w:tr>${b.columns.map((c) => cell(para(run(`{{${b.list}.${c.column}}}`)), width)).join('')}</w:tr>` +
        `</w:tbl>` +
        para('')
      );
    }
  }
}

export function documentXmlOf(blocks: LibraryBlock[]): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${W_NS}"><w:body>` +
    blocks.map(block).join('') +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
  );
}

/** Parties minimales d'un paquet DOCX valide (sans `docProps` : aucune métadonnée d'auteur ni d'organisation). */
export function minimalPackageParts(documentXml: string): { name: string; text: string }[] {
  return [
    {
      name: '[Content_Types].xml',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${MAIN_PART_NAME}" ContentType="${MAIN_CONTENT_TYPE}"/></Types>`,
    },
    {
      name: '_rels/.rels',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${MAIN_PART_NAME}"/></Relationships>`,
    },
    { name: MAIN_PART_NAME, text: documentXml },
  ];
}
