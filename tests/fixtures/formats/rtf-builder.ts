/**
 * Fichiers RTF d'essai (mission 4 de L, FMT-5) : écrits à la main dans la forme que produit Word (groupes de mise en
 * forme, identifiants de révision `\insrsid`, lignes de tableau `\trowd` … `\row` répétées dans un groupe final, bloc
 * `\info`, en-tête, image `\pict`). Aucun fichier n'est produit par Word ou LibreOffice eux-mêmes (recette).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const HEAD =
  '{\\rtf1\\adeflang1025\\ansi\\ansicpg1252\\uc1\\adeff0\\deff0\\stshfdbch0\\stshfloch0\\stshfhich0\\stshfbi0\\deflang1036\\deflangfe1036' +
  '{\\fonttbl{\\f0\\fbidi \\froman\\fcharset0\\fprq2{\\*\\panose 02020603050405020304}Times New Roman;}{\\f1\\fbidi \\fswiss\\fcharset0\\fprq2 Arial;}}' +
  '{\\colortbl;\\red0\\green0\\blue0;\\red255\\green255\\blue0;}' +
  '{\\stylesheet{\\ql \\li0\\ri0\\widctlpar\\wrapdefault\\aspalpha\\aspnum\\faauto\\adjustright\\rin0\\lin0\\itap0 \\rtlch\\fcs1 \\af0\\afs24\\alang1025 \\ltrch\\fcs0 \\fs24\\lang1036\\langfe1036\\cgrid\\langnp1036\\langfenp1036 \\snext0 \\sqformat \\spriority0 Normal;}}' +
  '{\\*\\rsidtbl \\rsid1181985\\rsid9045123}{\\*\\generator Microsoft Word 16.0;}';

/** Bloc des métadonnées identifiantes (auteur, dernier auteur, société, responsable). */
export const RTF_INFO =
  '{\\info{\\title Note de cadrage}{\\author Camille Martin}{\\operator Dominique Durand}{\\manager Alex Leroy}{\\*\\company Exemple SA}' +
  '{\\creatim\\yr2026\\mo9\\dy30\\hr10\\min0}{\\version1}{\\edmins0}{\\nofpages1}}';

const PARA = '\\pard\\plain \\ltrpar\\ql \\li0\\ri0\\widctlpar\\wrapdefault\\aspalpha\\aspnum\\faauto\\adjustright\\rin0\\lin0\\itap0 \\rtlch\\fcs1 \\af0\\afs24 \\ltrch\\fcs0 \\fs24\\lang1036 ';
const CELL_PARA = '\\pard\\plain \\ltrpar\\ql \\li0\\ri0\\widctlpar\\intbl\\wrapdefault\\aspalpha\\aspnum\\faauto\\adjustright\\rin0\\lin0 \\rtlch\\fcs1 \\af0\\afs24 \\ltrch\\fcs0 \\fs24\\lang1036 ';
const ROW_DEF = '\\trowd \\irow1\\irowband1\\lastrow \\ltrrow\\ts11\\trgaph108\\trleft-108\\trftsWidth1\\tblind0\\tblindtype3 \\clvertalt\\clbrdrt\\brdrs\\brdrw10 \\cltxlrtb\\clftsWidth3\\clwWidth3070 \\cellx2962\\clvertalt\\cltxlrtb\\clftsWidth3\\clwWidth3070 \\cellx6032\\clvertalt\\cltxlrtb\\clftsWidth3\\clwWidth3070 \\cellx9102';
const HEAD_ROW_DEF = ROW_DEF.replace('\\irow1\\irowband1\\lastrow ', '\\irow0\\irowband0 ');

/** Image PNG 1 × 1 (hexadécimal), comme l'écrit Word. */
const PICT = '{\\*\\shppict{\\pict{\\*\\picprop}\\picscalex100\\picscaley100\\piccropl0\\piccropr0\\piccropt0\\piccropb0\\picw26\\pich26\\picwgoal15\\pichgoal15\\pngblip\\bliptag1\n89504e470d0a1a0a0000000d4948445200000001000000010806000000\n1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082}}';

/** Corps de la note : mêmes emplacements que les autres formats de texte (`NOTE_SLOTS`). */
export function rtfNoteBody(): string {
  return [
    // En-tête : emplacement dans une destination d'en-tête.
    `{\\header ${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 R\\'e9f\\'e9rence \\{\\{reference\\}\\}}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 \\par }}`,
    // Titre : emplacement coupé par un identifiant de révision (même groupe) ; tiret long en \\u.
    `${PARA}{\\rtlch\\fcs1 \\ab\\af0 \\ltrch\\fcs0 \\b\\insrsid1181985 Note \\u8212\\'97 \\{\\{pro\\insrsid9045123 jet\\}\\}}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 \\par }`,
    // Mise en forme à l'intérieur de l'emplacement (gras) : gardée après la valeur.
    `${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 Objectif : \\{\\{\\b objectif\\b0 \\}\\}\\par }`,
    `${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 Responsable : \\{\\{responsable\\}\\}\\par }`,
    `${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 R\\'e9dacteur : \\{\\{redacteur\\}\\} \\u8212\\'97 statut \\{\\{statut\\}\\}\\par }`,
    `${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 Texte fixe\\tab avec tabulation, accolades \\{ \\} et barre \\\\ oblique.\\par }`,
    `${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 Logo : }{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 ${PICT}}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 \\par }`,
    // Tableau : ligne d'en-tête, puis ligne répétée de la liste (forme de Word : définition avant, et dans le groupe final).
    `${HEAD_ROW_DEF}${CELL_PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\b\\insrsid1181985 R\\'e9f.\\cell Action\\cell \\'c9ch\\'e9ance\\cell }${CELL_PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 ${HEAD_ROW_DEF}\\row }`,
    `${ROW_DEF}${CELL_PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 \\{\\{actions.ref\\}\\}\\cell \\{\\{actions.titre\\}\\}\\cell \\{\\{actions.echeance\\}\\}\\cell }${CELL_PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 ${ROW_DEF}\\row }`,
    `${PARA}{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\insrsid1181985 G\\'e9n\\'e9r\\'e9 le \\{\\{date\\}\\}.\\par }`,
  ].join('\n');
}

export function rtfDocument(body = rtfNoteBody(), info = RTF_INFO, extra = ''): string {
  return `${HEAD}${info}${extra}\n\\paperw11906\\paperh16838\\margl1417\\margr1417\\margt1417\\margb1417\\sectd \\ltrsect\\linex0\\headery708\\footery708\\colsx708\\endnhere\\sectlinegrid360\\sectdefaultcl\n${body}\n}`;
}

export function writeRtf(path: string, content = rtfDocument()): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(content, 'latin1'));
  return path;
}
