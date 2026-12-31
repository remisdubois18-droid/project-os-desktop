/** Fiche du registre (D-1433) → paquet Word, avec les styles de départ d'une page du produit. Passages à compléter surlignés. Fonction pure. */
import { blankPageParts } from '../documents/page-docx';
import { MAIN_PART_NAME, NATIVE_RUN_PROPS, NATIVE_SPACING, outlineProps, spacingProps, tableXml, textRuns } from '../documents/wordml-build';
import { blanksOf, type RegisterBlock } from './register';

const HIGHLIGHT = '<w:highlight w:val="yellow"/>';
const runs = (text: string, rPr = '') =>
  blanksOf(text)
    .map((x) => textRuns(x.text, x.blank ? rPr + HIGHLIGHT : rPr))
    .join('');
const para = (inner: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${inner}</w:p>`;

function blockXml(b: RegisterBlock): string {
  switch (b.kind) {
    case 'title':
      return para(textRuns(b.text, NATIVE_RUN_PROPS.title), spacingProps(NATIVE_SPACING.title) + outlineProps('title'));
    case 'heading':
      return para(textRuns(b.text, NATIVE_RUN_PROPS.heading), `<w:keepNext/>${spacingProps(NATIVE_SPACING.heading)}${outlineProps('heading')}`);
    case 'field':
      return para(textRuns(`${b.label} : `, NATIVE_RUN_PROPS.label) + runs(b.text));
    case 'bullet':
      return para(textRuns('•\t', '') + runs(b.text), '<w:ind w:left="284" w:hanging="284"/>');
    case 'text':
      return para(runs(b.text));
    case 'table':
      return tableXml(b.columns.length, [b.columns.map((c) => para(textRuns(c, NATIVE_RUN_PROPS.label))), ...b.rows.map((r) => r.map((c) => para(runs(c))))]);
  }
}

export const registerDocxParts = (blocks: readonly RegisterBlock[]): { name: string; text: string }[] =>
  blankPageParts().map((p) => (p.name === MAIN_PART_NAME ? { name: p.name, text: p.text.replace('<w:body>', () => `<w:body>${blocks.map(blockXml).join('')}`) } : p));
