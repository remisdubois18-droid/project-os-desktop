/**
 * Impression d'un tableau en colonnes (T9c, UC-16 partiel) : `documents.exportBoardPdf`. Lecture seule : aucune écriture dans une table, aucun
 * événement. Le document vient de la règle pure `core/domain/board-print.ts` ; il est imprimé par le port d'impression du processus principal
 * (`ctx.print.htmlToPdf`, comme `documents.exportView`) ; le PDF est contrôlé (`%PDF-`) avant toute écriture.
 *
 * Les cartes viennent de `items.list` sous contrôle d'accès (`ctx.app.call`) : l'écran envoie des identifiants, le serveur ne garde que ceux
 * que le compte lit (précédent de TL3B) ; un identifiant inconnu, d'un autre projet, supprimé ou illisible disparaît sans le dire, et **aucun
 * titre d'une carte non lue n'atteint le document**. Le serveur ne filtre pas l'archive : seul l'écran exclut les cartes archivées.
 * Destination : mêmes refus que `projectfile.build` (`checkDestination`), que `prepareExportTarget` ne fait pas à lui seul.
 */
import { existsSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { isWindowsReservedName } from '../../../core/domain/archive-paths';
import { boardPrintDocument, printedCardCount, type PrintCard } from '../../../core/domain/board-print';
import { roleDate, findType } from '../../../core/domain/method-model';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { isProgramFile } from '../../../core/documents/program-files';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';

const PDF_EXTENSION = '.pdf';

/**
 * Nom de fichier utilisable : ni « : » (flux), ni nom réservé de Windows, ni nom de programme (même règle que le fichier du projet).
 * Aide unique des exports PDF (tableau, frise : `timeline-pdf.ts`), CH-12.
 */
export function checkFileName(path: string): void {
  const name = basename(path);
  const stem = extname(name).toLowerCase() === PDF_EXTENSION ? name.slice(0, -PDF_EXTENSION.length) : name;
  if (/:/.test(name) || isWindowsReservedName(name) || isWindowsReservedName(stem) || isProgramFile(stem) || isProgramFile(name))
    throw new PosError('VALIDATION', 'Ce nom de fichier n’est pas utilisable : évitez les « : », les noms réservés de Windows et les noms de programmes.');
}

export async function exportBoard(ctx: ModuleContext, p: ApiParams<'documents.exportBoardPdf'>): Promise<ApiResult<'documents.exportBoardPdf'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  checkFileName(p.targetPath);
  // Un dossier n'est jamais complété en « dossier.pdf » à côté de lui : l'extension imposée ne vaut que pour un nom de fichier.
  if (existsSync(p.targetPath) && statSync(p.targetPath).isDirectory()) throw new PosError('VALIDATION', 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.', { path: p.targetPath });
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le PDF du tableau', example: 'C:\\Users\\vous\\Documents\\tableau.pdf', extension: PDF_EXTENSION });
  checkFileName(target.path);

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const view = def.views.find((v) => v.key === p.viewKey);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${p.viewKey} » n’existe pas dans la méthode du projet.`, { viewKey: p.viewKey });
  const listed = await ctx.app.call('items.list', { projectId: p.projectId, typeKeys: view.typeKeys });
  const readable = new Map(listed.filter((i) => !i.deletedAt).map((i) => [i.id, i]));

  // Croisement en mémoire : une carte n'est imprimée qu'une fois, dans la première colonne qui la cite.
  const seen = new Set<string>();
  const columns = p.columns.map((c) => ({
    label: c.label,
    cards: c.itemIds.flatMap((id): PrintCard[] => {
      const item = readable.get(id);
      if (!item || seen.has(id)) return [];
      seen.add(id);
      return [{ ref: item.ref, title: item.title, due: roleDate(findType(def, item.typeKey), item.fields, 'due', 'date') }];
    }),
  }));
  const cards = printedCardCount(columns);
  if (cards === 0) throw new PosError('VALIDATION', 'Aucune carte à imprimer.');

  const doc = boardPrintDocument({ projectName: detail.project.name, viewLabel: view.label, columns, footer: printedBy(new Date()) });
  const pdf = Buffer.from(await ctx.print.htmlToPdf(printHtml(doc), { orientation: 'landscape', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression n’a pas produit un PDF ; rien n’a été écrit.');

  let written;
  try {
    written = writeExportFile(target, pdf, 'Le PDF du tableau n’a pas pu être écrit à cet emplacement.');
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', 'Le PDF du tableau n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, columns: columns.length, cards, tables: doc.tables.length, sha256: written.sha256, replaced: written.replaced };
}
