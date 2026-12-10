/**
 * D-288, tranche word-langue : corps d'un DOCX tel que Word l'écrit quand le texte n'est pas dans la langue par défaut du document
 * (`w:lang` sur chaque run et sur chaque marque de paragraphe), plus un paragraphe à deux langues. Données fictives.
 */
export const EN = '<w:lang w:val="en-US" w:eastAsia="en-US"/>';
export const FR = '<w:lang w:val="fr-FR"/>';
export const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
export const mark = `<w:pPr><w:rPr>${EN}</w:rPr></w:pPr>`;
export const cell = (text: string, rPr: string) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>${mark}${run(text, rPr)}</w:p></w:tc>`;
export const MIXED = `<w:p>${run('Le comité valide le ', FR)}${run('go-live', EN)}</w:p>`;

/** Corps « en anglais » : chaque run et chaque marque de paragraphe portent la langue, comme Word l'écrit. */
export function englishBody(): string {
  return [
    `<w:p><w:pPr><w:spacing w:after="240"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Steering committee', `<w:b/><w:sz w:val="32"/>${EN}`)}</w:p>`,
    `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Decisions', `<w:b/><w:sz w:val="26"/>${EN}`)}</w:p>`,
    `<w:p>${mark}${run('Owner : ', `<w:b/>${EN}`)}${run('Claire', EN)}</w:p>`,
    `<w:p>${mark}${run('The budget is ', EN)}<w:proofErr w:type="spellStart"/>${run('approved', `<w:b/>${EN}`)}<w:proofErr w:type="spellEnd"/>${run('.', EN)}</w:p>`,
    `<w:p>${mark}${run('Next meeting in January.', EN)}</w:p>`,
    MIXED,
    `<w:tbl><w:tblPr><w:tblW w:w="6000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${cell('Action', `<w:b/>${EN}`)}${cell('Owner', `<w:b/>${EN}`)}</w:tr><w:tr>${cell('Test plan', EN)}${cell('Marie Martin', EN)}</w:tr></w:tbl>`,
    `<w:p>${mark}</w:p>`,
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
}
