/** `documents.exportMethod` (D-598, UC-07) : fiche d'une version de méthode en PDF ou en `.xlsx`. Lecture seule. */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { methodPrintDocument } from '../../../core/documents/method-print';
import { printedBy } from '../../../core/documents/print-html';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

export async function exportMethodSheet(ctx: ModuleContext, p: ApiParams<'documents.exportMethod'>): Promise<ApiResult<'documents.exportMethod'>> {
  const target = screenExportTarget(ctx, p, 'La fiche de la méthode', 'fiche-methode');
  const record = await ctx.app.call('methods.get', { key: p.key, version: p.version });
  return writeScreenExport(ctx, target, methodPrintDocument(record, printedBy(new Date())), p.format, {
    sheetName: 'Méthode',
    failure: 'La fiche de la méthode n’a pas pu être écrite à cet emplacement.',
    notPdf: 'L’impression de la fiche de la méthode n’a pas produit un PDF ; rien n’a été écrit.',
  });
}
