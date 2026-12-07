import type { ApiParams } from '../contracts/api';
import type { ConverterFamily } from '../contracts/api/documents';

export type OfficeExportFormat = ApiParams<'documents.exportOfficeFile'>['format'];

/** Liste fermée partagée par l'interface et le module : aucun filtre fourni par l'appelant. */
export const OFFICE_EXPORTS: Readonly<Record<OfficeExportFormat, { family: ConverterFamily; label: string; filter: string; stream?: string }>> = {
  doc: { family: 'text', label: 'Word 97–2003 (.doc)', filter: 'doc:MS Word 97', stream: 'WordDocument' },
  dot: { family: 'text', label: 'Modèle Word 97–2003 (.dot)', filter: 'dot:MS Word 97 Vorlage', stream: 'WordDocument' },
  xls: { family: 'spreadsheet', label: 'Excel 97–2003 (.xls)', filter: 'xls:MS Excel 97', stream: 'Workbook' },
  xlt: { family: 'spreadsheet', label: 'Modèle Excel 97–2003 (.xlt)', filter: 'xlt:MS Excel 97 Vorlage/Template', stream: 'Workbook' },
  xlsb: { family: 'spreadsheet', label: 'Classeur Excel binaire (.xlsb) — export de données limité', filter: '' },
  ppt: { family: 'presentation', label: 'PowerPoint 97–2003 (.ppt)', filter: 'ppt:MS PowerPoint 97', stream: 'PowerPoint Document' },
  pot: { family: 'presentation', label: 'Modèle PowerPoint 97–2003 (.pot)', filter: 'pot:MS PowerPoint 97 Vorlage', stream: 'PowerPoint Document' },
  pps: { family: 'presentation', label: 'Diaporama PowerPoint 97–2003 (.pps)', filter: 'pps:MS PowerPoint 97 AutoPlay', stream: 'PowerPoint Document' },
  odg: { family: 'drawing', label: 'Dessin OpenDocument (.odg)', filter: 'odg:draw8' },
  otg: { family: 'drawing', label: 'Modèle de dessin OpenDocument (.otg)', filter: 'otg:draw8_template' },
  fodg: { family: 'drawing', label: 'Dessin OpenDocument XML (.fodg)', filter: 'fodg:OpenDocument Drawing Flat XML' },
};

export function officeExportsFor(fileName: string): OfficeExportFormat[] {
  const ext = fileName.toLowerCase().split('.').at(-1) ?? '';
  const family = /^(docx?|dotx?|docm|dotm|odt|ott|fodt|rtf)$/.test(ext) ? 'text'
    : /^(xlsx?|xltx?|xlsm|xltm|xlsb|ods|ots|fods)$/.test(ext) ? 'spreadsheet'
      : /^(pptx?|potx?|ppsx?|pptm|potm|odp|otp|fodp)$/.test(ext) ? 'presentation'
        : /^(odg|otg|fodg|vsdx?|pub)$/.test(ext) ? 'drawing' : null;
  return (Object.keys(OFFICE_EXPORTS) as OfficeExportFormat[]).filter((key) => OFFICE_EXPORTS[key].family === family &&
    (key !== 'xlsb' || ext === 'xlsx' || ext === 'xltx'));
}

/**
 * D-288 (Doc-C, ajout) — copie à l'identique d'une version (`documents.exportNative`, format `original`) : extension de la copie,
 * celle du fichier de la version, avec son point, en minuscules (`''` si le fichier n'en a pas). Règle unique partagée par l'écran
 * (nom proposé, filtre de la fenêtre) et le module (destination refusée si elle porte une autre extension).
 */
export function identicalCopyExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).at(-1) ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 && dot < base.length - 1 ? base.slice(dot).toLowerCase() : '';
}
