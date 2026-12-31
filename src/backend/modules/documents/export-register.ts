/**
 * `documents.exportRegister` (D-572 à D-574) : risques, décisions, changements ou livrables d'un projet, en PDF (A4 paysage) ou en
 * classeur ; les autres listes du projet : `project-lists.ts` (D-636). Le contenu est relu ici, jamais envoyé par l'écran. Lecture seule. Registre vide : refus, aucun fichier.
 */
import { basisCurrency, vatOf } from '../../../core/vat';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { resolveChangesConfig } from '../../../core/changes/config';
import { changeEffect, changeFollowUps, envelopeOutlook, REPORTED_LINK_KIND, sortChanges } from '../../../core/changes/follow-up';
import { computeChangeImpacts } from '../../../core/changes/impacts';
import { DECISION_SOURCE_ARBITRATION, DECISION_SOURCE_REQUEST } from '../../../core/decisions';
import { resolveDeliverablesConfig } from '../../../core/deliverables/config';
import { deliverableRows, RESERVE_LINK_KIND } from '../../../core/deliverables/follow-up';
import { DELIVERABLE_LINK_KIND } from '../../../core/documents/deliverable-item';
import { printedBy, type PrintDocument, type PrintTable } from '../../../core/documents/print-html';
import { build, type ProjectList } from '../../../core/documents/project-lists-print';
import { changesTables, decisionsTables, deliverablesSummary, deliverablesTables, plainRisksTable, REGISTER_TITLES, registerDocument, risksTables } from '../../../core/documents/register-print';
import { typesWithTrait } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { PROJECT_LIST_KEYS, type ProjectListKey } from '../../../core/contracts/api/documents-exports';
import type { PrintWorkbookTyped } from '../../../core/documents/print-workbook';
import type { ModuleContext } from '../types';
import { lateCounterOf, portfolioSharingOf, riskRegisters, screenExportTarget, writeScreenExport } from './bao16-common';
import { readProjectList } from './project-lists';

type Params = ApiParams<'documents.exportRegister'>;
interface Content {
  rows: number;
  summary: string;
  tables: PrintTable[];
  typed?: PrintWorkbookTyped;
  layout?: Partial<PrintDocument>;
  /** Décisions du portefeuille laissées de côté. */
  portfolio?: true;
}

/**
 * D-543 : dans une équipe, les demandes et les arbitrages restent entre administrateurs ; ce fichier peut aller à tout membre du projet. Il
 * n'en dit rien, et l'écran le dit à qui l'écrit.
 */
const FROM_PORTFOLIO: ReadonlySet<string> = new Set([DECISION_SOURCE_ARBITRATION, DECISION_SOURCE_REQUEST]);
/** Qui n'a jamais administré l'équipe n'apprend pas ici que les administrateurs ont leurs décisions : il s'agit des siennes. */
const stays = (ctx: ModuleContext): string => (portfolioSharingOf(ctx) === 'none' ? 'elles restent sur cet ordinateur' : 'elles restent entre administrateurs de l’équipe');
const portfolioLeftOut = (ctx: ModuleContext): string => `Vos décisions du portefeuille n’y sont pas, et le fichier n’en dit rien : ${stays(ctx)}.`;
const onlyPortfolio = (ctx: ModuleContext): string => `Ce registre n’a que vos décisions du portefeuille : ${stays(ctx)}. Rien à exporter.`;

const isList = (key: Params['register']): key is ProjectListKey => (PROJECT_LIST_KEYS as readonly string[]).includes(key);

const listed = (list: ProjectList, currency = ''): Pick<Content, 'tables' | 'typed'> => ({ tables: list.tables, typed: { currency, tables: list.typed } });

async function read(ctx: ModuleContext, p: Params): Promise<Content> {
  const sheet = p.format === 'xlsx';
  const session = ctx.requireSession();
  const { projectId, today, register } = p;
  if (isList(register)) return readProjectList(ctx, register, p);
  if (p.register === 'decisions') {
    const { entries: all } = await ctx.app.call('decisions.register', { projectId });
    const shared = (session.teamRightsOf?.(session, projectId) ?? null) !== null;
    const entries = shared ? all.filter((e) => !FROM_PORTFOLIO.has(e.source)) : all;
    return { rows: entries.length, summary: `${plural(entries.length, 'décision', 'décisions')}.`, ...listed(decisionsTables(entries, today, await lateCounterOf(ctx, today))), ...(entries.length < all.length ? { portfolio: true } : {}) };
  }
  const project = session.projects.get(projectId);
  const def = session.methods.get(project.methodKey, project.methodVersion).definition;
  const budget = resolveFinanceConfig(def).config?.budget;
  // Risques et demandes de changement : montants écrits sans précision (D-1152, D-1154).
  const vat = vatOf(project.fields);
  const currency = vat ? basisCurrency(budget?.currency ?? '€', vat.entered) : (budget?.currency ?? '€');
  if (p.register === 'risks') {
    const registers = await riskRegisters(ctx, projectId);
    const kept = registers.filter((r) => r.rows.length > 0);
    // Types portant l'usage « risque » que la méthode ne cote pas : écrits sans niveau, jamais tus.
    const plain = typesWithTrait(def, 'risk')
      .filter((t) => !registers.some((r) => r.typeKey === t.key))
      .map((type) => ({ type, items: session.items.list({ projectId, typeKeys: [type.key] }) }))
      .filter((x) => x.items.length > 0);
    const rows = kept.reduce((n, r) => n + r.rows.length, 0) + plain.reduce((n, x) => n + x.items.length, 0);
    return { rows, summary: `${plural(rows, 'risque', 'risques')}.`, ...listed(build([...risksTables(kept, currency), ...plain.map((x) => plainRisksTable(def, x.type, x.items))]), currency) };
  }
  const items = session.items.list({ projectId });
  const links = (...kinds: string[]) => kinds.flatMap((kind) => session.links.list({ projectId, kind }));
  if (p.register === 'changes') {
    const config = resolveChangesConfig(def).config;
    const impacts = computeChangeImpacts(def, config, items);
    const follow = changeFollowUps(def, config, impacts.rows, items, links(CHAIN_LINK_KIND), today);
    const envelope = budget?.envelopeField ? project.fields[budget.envelopeField] : null;
    const effect = changeEffect(impacts, follow);
    // Cible à la corbeille comprise : son type dit si la trace est celle d'une ligne du budget, comme à l'écran.
    const reported = links(REPORTED_LINK_KIND);
    const targets = reported.length > 0 ? session.items.list({ projectId, ids: reported.map((l) => l.toId), includeDeleted: true }) : [];
    const all = changesTables({
      def,
      rows: sortChanges(impacts.rows, follow),
      follow,
      effect,
      envelope: typeof envelope === 'number' ? envelopeOutlook(impacts, envelope, reported, targets, new Set((budget?.types ?? []).map((t) => t.typeKey))) : null,
      currency,
      today,
      count: await lateCounterOf(ctx, today, projectId),
      sheet,
    });
    // Sans suivi réglé dans la méthode : la seule liste des demandes.
    const from = config ? 0 : -1;
    return { rows: impacts.rows.length, summary: `${plural(impacts.rows.length, 'demande', 'demandes')}, ${effect.pending} à décider.`, ...listed({ tables: all.tables.slice(from), typed: all.typed.slice(from) }, currency) };
  }
  const rows = deliverableRows(def, resolveDeliverablesConfig(def).config, items, links(DELIVERABLE_LINK_KIND, RESERVE_LINK_KIND), today);
  return { rows: rows.length, summary: `${deliverablesSummary(rows)}.`, ...listed(deliverablesTables(rows, today, await lateCounterOf(ctx, today, projectId), sheet)) };
}

export async function exportRegister(ctx: ModuleContext, p: Params): Promise<ApiResult<'documents.exportRegister'>> {
  const title = REGISTER_TITLES[p.register];
  const target = screenExportTarget(ctx, p, 'Le fichier du registre', 'registre');
  const project = ctx.requireSession().projects.get(p.projectId);
  ctx.requireSession().items.requireWhole(p.projectId);
  const content = await read(ctx, p);
  if (content.rows === 0) throw new PosError('VALIDATION', content.portfolio ? onlyPortfolio(ctx) : `${isList(p.register) ? 'Cette liste est vide' : 'Ce registre est vide'} : rien à exporter.`);
  const doc: PrintDocument = { ...registerDocument({ register: p.register, project: project.code ? `${project.code} — ${project.name}` : project.name, today: p.today, summary: content.summary, tables: content.tables, footer: printedBy(new Date()) }), ...content.layout };
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: p.visit ? 'Compte rendu de visite' : title,
    project,
    typed: content.typed,
    failure: 'Le fichier n’a pas pu être écrit à cet emplacement.',
    notPdf: 'L’impression n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, rows: content.rows, ...(content.portfolio ? { leftOut: portfolioLeftOut(ctx) } : {}) };
}
