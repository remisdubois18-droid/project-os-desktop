/**
 * `documents.exportRegister` (D-572 à D-574) : risques, décisions, changements ou livrables d'un projet, en PDF (A4 paysage) ou en
 * classeur. Le contenu est relu ici, jamais envoyé par l'écran. Lecture seule. Registre vide : refus, aucun fichier.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { resolveChangesConfig } from '../../../core/changes/config';
import { changeEffect, changeFollowUps, envelopeOutlook, REPORTED_LINK_KIND, sortChanges } from '../../../core/changes/follow-up';
import { computeChangeImpacts } from '../../../core/changes/impacts';
import { resolveDeliverablesConfig } from '../../../core/deliverables/config';
import { deliverableRows, RESERVE_LINK_KIND } from '../../../core/deliverables/follow-up';
import { DELIVERABLE_LINK_KIND } from '../../../core/documents/deliverable-item';
import { printedBy, type PrintTable } from '../../../core/documents/print-html';
import { changesTables, decisionsTables, deliverablesSummary, deliverablesTables, plainRisksTable, REGISTER_TITLES, registerDocument, risksTables } from '../../../core/documents/register-print';
import { findState, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

type Params = ApiParams<'documents.exportRegister'>;
interface Content {
  rows: number;
  summary: string;
  tables: PrintTable[];
}

async function read(ctx: ModuleContext, p: Params): Promise<Content> {
  const session = ctx.requireSession();
  const { projectId, today } = p;
  if (p.register === 'decisions') {
    const { entries } = await ctx.app.call('decisions.register', { projectId });
    return { rows: entries.length, summary: `${plural(entries.length, 'décision', 'décisions')}.`, tables: decisionsTables(entries, today) };
  }
  const project = session.projects.get(projectId);
  const def = session.methods.get(project.methodKey, project.methodVersion).definition;
  const budget = resolveFinanceConfig(def).config?.budget;
  const currency = budget?.currency ?? '€';
  if (p.register === 'risks') {
    const first = await ctx.app.call('risks.register', { projectId, scope: 'all' });
    const registers = first.configured ? [first] : [];
    for (const t of first.types) if (t.typeKey !== first.typeKey) registers.push(await ctx.app.call('risks.register', { projectId, typeKey: t.typeKey, scope: 'all' }));
    const kept = registers.filter((r) => r.rows.length > 0);
    // Types portant l'usage « risque » que la méthode ne cote pas : écrits sans niveau, jamais tus.
    const plain = typesWithTrait(def, 'risk')
      .filter((t) => !registers.some((r) => r.typeKey === t.key))
      .map((type) => ({ type, items: session.items.list({ projectId, typeKeys: [type.key] }) }))
      .filter((x) => x.items.length > 0);
    const rows = kept.reduce((n, r) => n + r.rows.length, 0) + plain.reduce((n, x) => n + x.items.length, 0);
    return { rows, summary: `${plural(rows, 'risque', 'risques')}.`, tables: [...risksTables(kept, currency), ...plain.map((x) => plainRisksTable(def, x.type, x.items))] };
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
    const tables = changesTables({
      rows: sortChanges(impacts.rows, follow),
      follow,
      effect,
      stateLabel: (r) => findState(findWorkflow(def, r.typeKey), r.state)?.label ?? r.state ?? '(sans état)',
      envelope: typeof envelope === 'number' ? envelopeOutlook(impacts, envelope, reported, targets, new Set((budget?.types ?? []).map((t) => t.typeKey))) : null,
      currency,
    });
    return { rows: impacts.rows.length, summary: `${plural(impacts.rows.length, 'demande', 'demandes')}, ${effect.pending} à décider.`, tables: config ? tables : tables.slice(-1) };
  }
  const rows = deliverableRows(def, resolveDeliverablesConfig(def).config, items, links(DELIVERABLE_LINK_KIND, RESERVE_LINK_KIND), today);
  return { rows: rows.length, summary: `${deliverablesSummary(rows)}.`, tables: deliverablesTables(rows) };
}

export async function exportRegister(ctx: ModuleContext, p: Params): Promise<ApiResult<'documents.exportRegister'>> {
  const title = REGISTER_TITLES[p.register];
  const target = screenExportTarget(ctx, p, 'Le fichier du registre', 'registre');
  const project = ctx.requireSession().projects.get(p.projectId);
  const content = await read(ctx, p);
  if (content.rows === 0) throw new PosError('VALIDATION', 'Ce registre est vide : rien à exporter.');
  const doc = registerDocument({ register: p.register, project: project.code ? `${project.code} — ${project.name}` : project.name, today: p.today, summary: content.summary, tables: content.tables, footer: printedBy(new Date()) });
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: title,
    failure: 'Le fichier du registre n’a pas pu être écrit à cet emplacement.',
    notPdf: 'L’impression du registre n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, rows: content.rows };
}
