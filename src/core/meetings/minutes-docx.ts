/**
 * Compte rendu publié → paquet Word (UC-32, SCR-A6). Fonction pure : réutilise l'espace de noms et le paquet minimal
 * de `wordml-build` (aucun second moteur) et les titres de `minutes-print`. Source : version publiée seulement. Les
 * sections `items` (SCR-A3) deviennent un tableau d'une ligne par objet ; les autres, un paragraphe par ligne.
 */
import type { MinutesSection, MinutesVersion } from '../contracts/api/meetings';
import { W_NS, minimalPackageParts, outlineProps } from '../documents/wordml-build';
import { escapeXml } from '../documents/xml';
import { EMPTY_SECTION } from './minutes';
import { minutesPrintDocument, type MinutesHead } from './minutes-print';

type Version = Pick<MinutesVersion, 'version' | 'publishedAt' | 'publishedBy' | 'reason'>;

const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
const para = (runs: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runs}</w:p>`;
const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`;

const lines = (body: string): string[] => {
  const l = body.split(/\r?\n/).filter((x) => x.trim() !== '');
  return l.length > 0 ? l : [EMPTY_SECTION];
};

/** Tableau d'une colonne : en-tête puis une ligne par entrée (le tiret de liste du brouillon est retiré). */
function listTable(header: string, rows: string[]): string {
  const cell = (content: string) => `<w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/></w:tcPr>${content}</w:tc>`;
  const borders = `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/>${borders}</w:tblPr><w:tblGrid><w:gridCol w:w="9000"/></w:tblGrid>` +
    `<w:tr>${cell(para(run(header, '<w:b/>')))}</w:tr>` +
    rows.map((r) => `<w:tr>${cell(para(run(r.replace(/^\s*-\s+/, ''))))}</w:tr>`).join('') +
    `</w:tbl>` +
    para('')
  );
}

function sectionXml(s: MinutesSection): string {
  const heading = para(run(s.title, '<w:b/><w:sz w:val="26"/>'), `<w:keepNext/><w:spacing w:before="240" w:after="120"/>${outlineProps('heading')}`);
  const body = s.kind === 'items' && s.body.trim() !== '' ? listTable('Éléments', lines(s.body)) : lines(s.body).map((l) => para(run(l))).join('');
  return heading + body;
}

export function minutesDocumentXml(head: MinutesHead, version: Version, sections: MinutesSection[]): string {
  const doc = minutesPrintDocument(head, version, sections);
  const body =
    para(run(doc.title, '<w:b/><w:sz w:val="32"/>'), `<w:spacing w:after="120"/>${outlineProps('title')}`) +
    para(run(doc.subtitle ?? '', '<w:i/>'), '<w:spacing w:after="240"/>') +
    sections.map(sectionXml).join('') +
    para(run(doc.footer, '<w:i/><w:sz w:val="18"/>'), '<w:spacing w:before="360"/>');
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${W_NS}"><w:body>${body}` +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
  );
}

/** Parties du paquet DOCX (types de contenu, relations, corps), sans métadonnée d'auteur. */
export function minutesDocxParts(head: MinutesHead, version: Version, sections: MinutesSection[]): { name: string; text: string }[] {
  return minimalPackageParts(minutesDocumentXml(head, version, sections));
}
