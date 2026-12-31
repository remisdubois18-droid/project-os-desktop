/**
 * Export en XML de projet (MSPDI) d'une version de planning importée comme pièce (mission 4 de L, part de L dans FMT-6,
 * réponse L-13 (3)) : lecture unique de R (`readers.ts`, `planningOf`), écriture pure `core/formats/mspdi-writer.ts`,
 * fichier dérivé écrit par l'aide commune des exports (R-41, `util/export-target.ts`), jamais une nouvelle version.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { planningPrintDocument, printedBy, printHtml } from '../../../core/documents/print-html';
import { mspdiXml } from '../../../core/formats/mspdi-writer';
import { planningToMspdi } from '../../../core/formats/planning-mspdi';
import { parseMspdi } from '../../../core/imports/mspdi';
import { portableFileName } from '../../../core/domain/archive-paths';
import { toIsoDate } from '../../../core/domain/dates';
import { referenceSpans } from '../../../core/domain/reference-spans';
import { calendarsForProject } from '../../../core/domain/workcal-lent';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { DEPENDENCY_KIND } from '../../../core/portfolio/dependencies';
import { checkFileName } from './export-board';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { planningOf } from './readers';
import type { Documents } from './on-shares';
import { charterPrint, projectOfDocument } from './charter';

const WHAT = 'Export en XML de projet';

export async function exportProjectXml(ctx: ModuleContext, d: Documents, p: ApiParams<'documents.exportProjectXml'>): Promise<ApiResult<'documents.exportProjectXml'>> {
  const session = ctx.requireSession();
  // Destination : aide commune R-41 (jamais dans l'espace ; remplacement seulement s'il est confirmé ; dossier existant).
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier XML de projet exporté', example: 'C:\\Users\\vous\\Documents\\planning.xml' });
  const v = await d.versionFile(p.documentId, p.versionId);
  const model = planningOf(v.path, v.fileName, WHAT);
  const w = writeExportFile(target, mspdiXml(model), 'Le fichier XML de projet n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, tasks: model.tasks.length, resources: model.resources.length, replaced: w.replaced };
}

/**
 * Export en PDF d'une version de planning (décision Q-23, demande L-17) : même lecture que l'export en XML de projet,
 * document imprimable de Project OS (`planningPrintDocument`), impression par le port du processus principal
 * (`ctx.print`), bornes contrôlées avant l'impression, PDF jamais cru, écriture par l'aide commune R-41.
 */
export async function exportPlanningPdf(ctx: ModuleContext, d: Documents, p: ApiParams<'documents.exportPlanningPdf'>): Promise<ApiResult<'documents.exportPlanningPdf'>> {
  const what = 'Export du planning en PDF';
  const session = ctx.requireSession();
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier PDF du planning', example: 'C:\\Users\\vous\\Documents\\planning.pdf' });
  const v = await d.versionFile(p.documentId, p.versionId);
  const model = planningOf(v.path, v.fileName, what);
  const html = printHtml(planningPrintDocument(model, printedBy(new Date())));
  const pdf = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, html, projectOfDocument(session, p.documentId)), { orientation: 'landscape', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${what} : l’impression n’a pas produit un PDF ; rien n’a été écrit.`);
  const w = writeExportFile(target, pdf, 'Le fichier PDF du planning n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, tasks: model.tasks.length, resources: model.resources.length, replaced: w.replaced };
}

/**
 * Export du planning d'un projet vers Microsoft Project (XML de projet ; D-337) : `documents.exportProjectPlanXml`. Lecture seule sous les droits du
 * compte (`ctx.app.call`) : projet et vue, éléments de la vue, dépendances du projet, jours de l'équipe (`workcal.get`, facultatif : sans lui, aucune
 * durée écrite), parts de la charge (`resources.project`, D-1527), comparaison à la référence choisie (`baselines.compare`, seulement si `baselineId`). Modèle par la règle pure `planningToMspdi`, texte
 * par `mspdiXml`, **relu par la lecture unique de l'import** avant toute écriture (un fichier qu'elle ne relit pas n'est jamais écrit).
 */
export async function exportProjectPlanXml(ctx: ModuleContext, p: ApiParams<'documents.exportProjectPlanXml'>): Promise<ApiResult<'documents.exportProjectPlanXml'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu si elle est refusée.
  checkFileName(p.targetPath);
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier XML de projet exporté', example: 'C:\\Users\\vous\\Documents\\planning.xml', extension: '.xml', refuseTypedDirectory: true });
  checkFileName(target.path);

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const view = def.views.find((v) => v.key === p.viewKey);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${p.viewKey} » n’existe pas dans la méthode du projet.`, { viewKey: p.viewKey });
  session.items.requireWhole(p.projectId);
  const projectItems = (await ctx.app.call('items.list', { projectId: p.projectId })).filter((i) => !i.deletedAt);
  const viewItems = projectItems.filter((i) => view.typeKeys.includes(i.typeKey));
  const links = await ctx.app.call('links.list', { projectId: p.projectId, kind: DEPENDENCY_KIND });
  let calendar: WorkCalendar | null = null;
  try {
    calendar = calendarFor(null, calendarsForProject(await ctx.app.call('workcal.get'), p.projectId)).calendar;
  } catch {
    calendar = null;
  }
  const reference = p.baselineId ? referenceSpans(await ctx.app.call('baselines.compare', { projectId: p.projectId, baselineId: p.baselineId, typeKeys: view.typeKeys }), projectItems) : null;
  const shared = await ctx.app.call('resources.project', { projectId: p.projectId, cancelled: true });
  const parts = new Map(shared.items.flatMap((i) => (i.parts.length ? [[i.itemId, i.parts] as const] : [])));
  const plan = planningToMspdi({ def, viewItems, projectItems, links, calendar, reference, parts, today: toIsoDate(new Date(session.now())) });
  if (plan.tasks.length === 0) throw new PosError('VALIDATION', 'Aucune tâche datée à exporter.');
  const xml = mspdiXml({ name: `${portableFileName(detail.project.name, 'Planning', 120)}.xml`, title: detail.project.name, tasks: plan.tasks, resources: plan.resources, startDate: plan.startDate, calendar: plan.calendar });
  // Relecture par la lecture de l'import : le fichier écrit est celui que Project OS sait relire, tâche pour tâche.
  const reread = parseMspdi(xml);
  if (reread.issues.length > 0 || reread.tasks.length !== plan.tasks.length) {
    throw new PosError('INTERNAL', 'Le fichier XML de projet produit ne se relit pas : rien n’a été écrit.', { issues: reread.issues.map((i) => i.message).slice(0, 5) });
  }
  const w = writeExportFile(target, xml, 'Le fichier XML de projet n’a pas pu être écrit à cet emplacement.');
  return {
    path: w.path,
    sha256: w.sha256,
    size: w.size,
    tasks: plan.tasks.length,
    unplanned: plan.unplanned,
    links: plan.links,
    ignoredLinks: plan.ignoredLinks,
    resources: plan.resources.length,
    withReference: plan.withReference,
    replaced: w.replaced,
    ...(calendar === null ? { withoutWorkdays: true as const } : {}),
  };
}
