/**
 * Page écrite dans Project OS (D-590) : un vrai document Word, lisible sans Project OS. Paquet de départ (police, interligne, langue)
 * et points de départ proposés à la création. Logique pure.
 */
import type { NativeEditBlock } from '../contracts/api/documents-native';
import { MAIN_PART_NAME, minimalPackageParts, W_NS } from './wordml-build';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const STYLES_PART = 'word/styles.xml';
/** Texte en 11 points, un peu d'air après chaque paragraphe : réglages de tout le document, modifiables dans Word. */
const STYLES = `${HEAD}<w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
const RELS = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
const BLANK = `${HEAD}<w:document xmlns:w="${W_NS}"><w:body><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;

/** Parties d'une page vide. */
export function blankPageParts(): { name: string; text: string }[] {
  const override = `<Override PartName="/${STYLES_PART}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`;
  return [
    ...minimalPackageParts(BLANK).map((p) => (p.name === '[Content_Types].xml' ? { ...p, text: p.text.replace('</Types>', `${override}</Types>`) } : p)),
    { name: STYLES_PART, text: STYLES },
    { name: MAIN_PART_NAME.replace('word/', 'word/_rels/') + '.rels', text: RELS },
  ];
}

export interface PageStarter {
  key: string;
  label: string;
  /** Ce que la page contient au départ, en une phrase. */
  hint: string;
  blocks: NativeEditBlock[];
}

const p = (text = ''): NativeEditBlock => ({ kind: 'text', text });
const h = (text: string): NativeEditBlock => ({ kind: 'heading', text, level: 1 });
const role = (r: 'bullet' | 'number' | 'todo' | 'callout', text = ''): NativeEditBlock => ({ kind: 'text', text, role: r });

/** Points de départ neutres : des titres et une forme, jamais une règle propre à une organisation. */
export const PAGE_STARTERS: readonly PageStarter[] = [
  { key: 'vide', label: 'Page vide', hint: 'Un titre, puis une page blanche.', blocks: [p()] },
  { key: 'note', label: 'Note', hint: 'Contexte, ce qu’il faut retenir, suite à donner.', blocks: [role('callout', 'En une phrase : '), h('Contexte'), p(), h('Ce qu’il faut retenir'), role('bullet'), h('Suite à donner'), role('todo')] },
  { key: 'procedure', label: 'Mode d’emploi', hint: 'But, étapes numérotées, points à vérifier.', blocks: [h('But'), p(), h('Avant de commencer'), role('bullet'), h('Étapes'), role('number'), h('À vérifier à la fin'), role('todo')] },
  { key: 'comparaison', label: 'Comparaison', hint: 'Un tableau de solutions et une conclusion.', blocks: [h('Besoin'), p(), h('Solutions comparées'), { kind: 'table', columns: ['Critère', 'Solution A', 'Solution B'], rows: [{ cells: ['', '', ''] }, { cells: ['', '', ''] }] }, h('Conclusion'), p()] },
  { key: 'controle', label: 'Liste de contrôle', hint: 'Des cases à cocher, par étape.', blocks: [h('Avant'), role('todo'), h('Pendant'), role('todo'), h('Après'), role('todo')] },
];
