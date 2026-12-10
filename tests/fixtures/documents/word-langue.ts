/**
 * D-288, tranche word-langue : corps d'un DOCX dont le texte n'est pas dans la langue par défaut du document : `w:lang` sur chaque run
 * et sur chaque marque de paragraphe, et marques de révision `w:rsid…` sur une partie des paragraphes et des runs, comme Word les écrit.
 * Fabriqué, pas enregistré par Word : un vrai fichier porte souvent aussi `w:szCs`, des styles de titre, des polices (`w:rFonts`), qui
 * gardent ces paragraphes verrouillés (hors de cette tranche ; corpus réel : Q12). Données fictives.
 */
export const EN = '<w:lang w:val="en-US" w:eastAsia="en-US"/>';
export const FR = '<w:lang w:val="fr-FR"/>';
export const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
export const mark = `<w:pPr><w:rPr>${EN}</w:rPr></w:pPr>`;
export const cell = (text: string, rPr: string) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>${mark}${run(text, rPr)}</w:p></w:tc>`;
/** Run avec marque de révision (`w:rsidRPr`), comme Word l'écrit ; la réécriture ne la recopie pas (elle ne porte aucun contenu). */
export const rsidRun = (text: string, rPr: string) => `<w:r w:rsidRPr="00B4C2D1"><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
export const MIXED = `<w:p w:rsidR="00B4C2D1" w:rsidRDefault="00B4C2D1">${rsidRun('Le comité valide le ', FR)}${rsidRun('go-live', EN)}</w:p>`;
/** Tous les runs d'une partie, attributs compris. */
export const runsOf = (xml: string) => xml.match(/<w:r(?: [^>]*)?>.*?<\/w:r>/g) ?? [];

/** Corps « en anglais » : chaque run et chaque marque de paragraphe portent la langue, comme Word l'écrit. */
export function englishBody(): string {
  return [
    `<w:p><w:pPr><w:spacing w:after="240"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Steering committee', `<w:b/><w:sz w:val="32"/>${EN}`)}</w:p>`,
    `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Decisions', `<w:b/><w:sz w:val="26"/>${EN}`)}</w:p>`,
    `<w:p>${mark}${run('Owner : ', `<w:b/>${EN}`)}${run('Claire', EN)}</w:p>`,
    `<w:p>${mark}${run('The budget is ', EN)}<w:proofErr w:type="spellStart"/>${run('approved', `<w:b/>${EN}`)}<w:proofErr w:type="spellEnd"/>${run('.', EN)}</w:p>`,
    `<w:p w:rsidR="00B4C2D1" w:rsidRDefault="00B4C2D1">${mark}${rsidRun('Next meeting ', EN)}${rsidRun('in January.', EN)}</w:p>`,
    MIXED,
    `<w:tbl><w:tblPr><w:tblW w:w="6000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${cell('Action', `<w:b/>${EN}`)}${cell('Owner', `<w:b/>${EN}`)}</w:tr><w:tr>${cell('Test plan', EN)}${cell('Marie Martin', EN)}</w:tr></w:tbl>`,
    `<w:p>${mark}</w:p>`,
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
}
