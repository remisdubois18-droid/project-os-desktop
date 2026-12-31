/**
 * Documents — rendu : données d'un projet pour un modèle, aperçus, comptes rendus et contrôle des lectures (US-053).
 */
import { readFileSync } from '../../util/fs';
import { join } from 'node:path';
import type { Binding, BindingIssue, GenerationReport, TemplatePreview, TemplateSlot } from '../../../core/contracts/api/documents';
import type { Item, ModuleCell, Project } from '../../../core/contracts/entities';
import { type Issue, PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { buildRenderModel, sampleRenderModel, validateBindings, type BudgetTotals, type DataContext } from '../../../core/documents/sources';
import { computeCockpit } from '../../../core/domain/cockpit';
import { rollupCells } from '../../../core/domain/rollups';
import { reportEditionsOf } from '../../../core/reports/edition-port';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { projectBudget } from '../../../core/finance/project-budget';
import type { RenderModel, RenderReport } from '../../../core/documents/wordml';
import { toIsoDate } from '../../../core/domain/dates';
import { phaseMilestoneLabel } from '../../../core/domain/phases';
import { pushTo } from '../../../core/domain/grouping';
import { parseJson } from '../../util/json';
import { adapterOf } from './adapters';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { buildMinutesRenderModel, minutesDataOf, minutesTemplateOutputs, type MinutesOutputFormat } from '../../../core/documents/minutes-sources';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { type TemplateRow, type TemplateVersionRow } from './service-support';
import { macroNotices, reproducibleZip } from './copy-io';
import { DocumentTemplates } from './service-templates';
import { sha256 } from '../../util/hash';
import { removeWhatCan, temporaryFolder } from '../../util/private-dir';
import { markAiFile } from '../../workspace/ai-mark';

/** Couche du rendu du service des documents (voir `service.ts`). */
export abstract class DocumentRendering extends DocumentTemplates {
  previewTemplate(versionId: string, projectId?: string): TemplatePreview {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const adapter = adapterOf(t.format);
    if (!projectId) {
      const out = adapter.preview(this.templateFile(v), this.sampleModel(v));
      return { versionId, mode: 'sample', paragraphs: out.paragraphs, report: this.report(t, v, null, out.report, [], {}, []) };
    }
    const { built, def, type } = this.projectModel(t, v, projectId);
    const out = adapter.preview(this.templateFile(v), built.model);
    const issues = validateBindings(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, []), { def, docTypeKey: type });
    return { versionId, mode: 'project', paragraphs: out.paragraphs, report: this.report(t, v, def.version, out.report, issues, built.rows, built.missing) };
  }

  private sampleModel(v: TemplateVersionRow): RenderModel {
    return sampleRenderModel(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, []));
  }

  /** Données d'un projet que ce modèle sert. */
  private projectModel(t: TemplateRow, v: TemplateVersionRow, projectId: string) {
    const project = this.s.projects.get(projectId);
    this.requireAssociation(t, 'le prévisualiser avec les données d’un projet');
    if (!this.serving(t, project)) throw new PosError('VALIDATION', 'Ce modèle n’est pas rattaché à la méthode de ce projet.');
    const def = this.s.projects.methodOf(project);
    const bindings = keptBindings(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, []));
    return { built: buildRenderModel(bindings, this.dataContext(project, def, this.documentType(def, t.type_key), null, null)), def, type: t.type_key };
  }

  /**
   * D-675 : le fichier de l'aperçu, rempli avec les données de `source` et écrit dans `dir` (temporaire). C'est le document que le modèle
   * produirait ; rien n'est gardé dans l'espace.
   */
  previewFileOf(versionId: string, source: { projectId?: string | undefined; meeting?: MeetingDetail; minutesVersion?: number | undefined }, dir: string): { path: string; fileName: string } {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const adapter = adapterOf(t.format);
    const model = source.meeting ? this.previewedMinutes(t, v, source.meeting, source.minutesVersion).model : source.projectId ? this.projectModel(t, v, source.projectId).built.model : this.sampleModel(v);
    const fileName = `apercu${adapter.outputExtension}`;
    const path = join(dir, fileName);
    adapter.render(this.templateFile(v), model, path);
    return { path, fileName };
  }

  /**
   * CR-MODELE (point 5, service) : aperçu d'une version de modèle de compte rendu (brouillon compris) sur une réunion **déjà
   * lue par l'API** (`meetings.get`, au module), avec une version **publiée** de son compte rendu
   * (la dernière par défaut). Seules les sources de la liste fermée sont lues ; les problèmes sont rendus dans le rapport.
   */
  previewMinutes(versionId: string, meeting: MeetingDetail, minutesVersion?: number): TemplatePreview {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const built = this.previewedMinutes(t, v, meeting, minutesVersion);
    const out = adapterOf(t.format).preview(this.templateFile(v), built.model);
    return { versionId, mode: 'meeting', paragraphs: out.paragraphs, report: this.report(t, v, null, out.report, this.minutesIssuesFor(v, t), built.rows, built.missing) };
  }

  private previewedMinutes(t: TemplateRow, v: TemplateVersionRow, meeting: MeetingDetail, minutesVersion?: number) {
    if (this.association(t) || !this.minutesMarked(t)) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est pas un modèle de compte rendu de réunion : prévisualisez-le avec les données d’un projet.`);
    }
    return this.minutesModel(v, meeting, this.publishedMinutes(meeting, minutesVersion));
  }

  /** Version publiée du compte rendu d'une réunion lue : celle demandée, ou la dernière ; jamais le brouillon. */
  protected publishedMinutes(meeting: MeetingDetail, number?: number): MeetingDetail['minutesVersions'][number] {
    const versions = meeting.minutesVersions;
    const version = number === undefined ? versions[versions.length - 1] : versions.find((x) => x.version === number);
    if (!version) {
      throw new PosError('NOT_FOUND', number === undefined ? 'Le compte rendu de cette réunion n’a aucune version publiée : publiez-le d’abord.' : `La version ${number} du compte rendu n’est pas publiée : publiez le compte rendu avant de l’utiliser.`, { version: number ?? null });
    }
    return version;
  }

  protected minutesModel(v: TemplateVersionRow, meeting: MeetingDetail, version: MeetingDetail['minutesVersions'][number]) {
    const m = this.meetingFieldDefs(meeting);
    const data = minutesDataOf(meeting, version, { project: { name: m.project.name, code: m.project.code || null }, fieldDefs: m.fields, stateLabel: m.stateLabel });
    return buildMinutesRenderModel(keptBindings(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, [])), data);
  }

  /**
   * CR-MODELE (point 7, rendu natif) : remplit la **dernière version publiée** d'un modèle de compte rendu avec une version
   * publiée du compte rendu d'une réunion **déjà lue par l'API**. Contrôles avant toute lecture de
   * données : modèle marqué (C-d), sans rattachement, publié, au format admis (`docx`, `odt` : jamais `docm`), format demandé
   * permis par celui du modèle ; correspondances revalidées contre la liste fermée. Rendu reproductible à l'octet (entrées
   * datées 1980-01-01 comme CH-154, ordre et compression gardés) : l'empreinte du nom de la pièce en dépend. Rien n'est
   * écrit dans l'espace ni enregistré ; la conversion PDF est faite au module (convertisseur facultatif).
   */
  minutesTemplateCheck(templateId: string, format: MinutesOutputFormat): { t: TemplateRow; v: TemplateVersionRow } {
    const t = this.templateRow(templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    if (this.association(t) || !this.minutesMarked(t)) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est pas un modèle de compte rendu de réunion (sources de la réunion et de sa version publiée seulement).`);
    }
    const outputs = minutesTemplateOutputs(t.format);
    if (!outputs) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est au format « ${t.format} » : un modèle de compte rendu est un document Word (.docx) ou OpenDocument texte (.odt), sans macros.`, { format: t.format });
    if (!outputs.includes(format)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » (${t.format}) donne un fichier ${outputs.join(' ou ').toUpperCase()} : le format « ${format} » n’est pas possible avec lui.`, { format, outputs });
    const published = this.templateVersions(t.id).filter((x) => x.status === 'published');
    const v = published[published.length - 1];
    if (!v) throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’a aucune version publiée : publiez-le avant de l’utiliser.`);
    const errors = this.minutesIssuesFor(v, t).filter((i) => i.severity === 'error');
    if (errors.length) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » (version ${v.version}) ne respecte pas la liste de sources fermée du compte rendu.`, errors.map<Issue>((i) => ({ path: i.slot ?? undefined, message: i.message })));
    }
    return { t, v };
  }

  renderMinutesNative(checked: { t: TemplateRow; v: TemplateVersionRow }, meeting: MeetingDetail, number: number): { bytes: Buffer; extension: 'docx' | 'odt'; templateName: string; templateVersion: number; digest: string; report: GenerationReport } {
    const { t, v } = checked;
    const version = this.publishedMinutes(meeting, number);
    const built = this.minutesModel(v, meeting, version);
    const adapter = adapterOf(t.format);
    const extension = t.format as 'docx' | 'odt';
    const dir = temporaryFolder('project-os-compte-rendu-');
    let raw: Buffer;
    let rendered: RenderReport;
    try {
      const out = join(dir, `rendu.${extension}`);
      rendered = adapter.render(this.templateFile(v), built.model, out);
      raw = readFileSync(out);
    } finally {
      removeWhatCan(dir);
    }
    const bytes = markAiFile(this.s, reproducibleZip(raw));
    return {
      bytes,
      extension,
      templateName: t.name,
      templateVersion: Number(v.version),
      digest: sha256(bytes).slice(0, 8),
      report: this.report(t, v, null, rendered, [], built.rows, built.missing),
    };
  }

  protected report(
    t: TemplateRow | null,
    v: TemplateVersionRow | null,
    methodVersion: string | null,
    rendered: { filled: string[]; missing: { slot: string; rowKey: string | null; column: string | null; label: string }[]; unbound: string[]; leftover?: string[]; parts?: { condition: string; shown: boolean }[]; hidden?: string[] },
    issues: BindingIssue[],
    rows: Record<string, string[]>,
    missingWithReasons: GenerationReport['missing'],
  ): GenerationReport {
    const missing = rendered.missing.map((m) => ({
      ...m,
      reason:
        missingWithReasons.find((x) => x.slot === m.slot && x.rowKey === m.rowKey && x.column === m.column)?.reason ??
        (rendered.unbound.includes(m.slot) ? 'Emplacement sans correspondance' : 'Valeur absente'),
    }));
    const bindings = v ? parseJson<Binding[]>(v.bindings, []) : [];
    return {
      templateId: t?.id ?? null,
      templateVersion: v ? Number(v.version) : null,
      methodVersion,
      filled: rendered.filled,
      missing,
      issues: [
        ...issues.filter((i) => i.severity === 'error'),
        ...(rendered.leftover ?? []).map<BindingIssue>((x) => ({
          slot: null,
          severity: 'error',
          message: `Emplacement non remplacé, laissé tel quel dans le document : ${x} (lien, révision, champ ou saut de ligne dans le modèle).`,
        })),
      ],
      // Une liste restée dans une partie cachée n'a aucune ligne dans le document.
      lists: Object.entries(rows).filter(([slot]) => rendered.filled.includes(slot) || !(rendered.hidden ?? []).some((h) => h.startsWith(`${slot}.`))).map(([slot, r]) => ({ slot, label: bindings.find((b) => b.slot === slot)?.label ?? slot, rows: r.length })),
      notices: macroNotices(v ? parseJson<string[]>(v.notices, []) : []),
      ...(rendered.parts ? { parts: rendered.parts, hidden: rendered.hidden ?? [] } : rendered.hidden ? { hidden: rendered.hidden } : {}),
    };
  }

  /* ============================================================ Données de référence */

  /**
   * Données d'un remplissage. Étapes, nombres d'éléments et budget sont lus **à la demande**, une seule fois (D-274), par les
   * calculs des écrans (`phases.overview`, `computeCockpit`, `projectBudget`) : le document dit les mêmes chiffres qu'eux.
   */
  protected dataContext(project: Project, def: MethodDefinition, docType: ObjectTypeDef, doc: Item | null, version: number | null, restrict?: ReadonlyMap<string, ReadonlySet<string>>): DataContext {
    const items = this.s.items.list({ projectId: project.id });
    const date = toIsoDate(new Date(this.s.now()));
    const once = <T,>(f: () => T): (() => T) => {
      let done = false;
      let value: T;
      return () => {
        if (!done) {
          value = f();
          done = true;
        }
        return value;
      };
    };
    const live = items.filter((it) => !it.deletedAt);
    return {
      def,
      project,
      methodName: def.name,
      doc,
      docType,
      items,
      generation: { date, author: this.s.actor.name, version },
      ...(restrict ? { restrict } : {}),
      ...(def.phases.length > 0
        ? {
            phases: once(() => {
              const ov = this.s.phases.overview(project.id);
              const rows = ov.phases.map((p) => {
                const m = def.phases.find((x) => x.key === p.key);
                return { key: p.key, label: p.label, status: p.status, milestone: phaseMilestoneLabel(p.label, m?.exit?.label), plannedEnd: p.plannedEnd, exitedAt: p.exitedAt };
              });
              return { rows, current: ov.phases.find((p) => p.key === ov.current)?.label ?? null, milestone: ov.milestoneLabel };
            }),
          }
        : {}),
      counts: once(() => {
        // MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : comptes du tableau de bord, éditions diffusées hors de la méthode retirées,
        // comme le tableau de bord.
        const editions = reportEditionsOf(this.s);
        const ids = editions ? editions.editionIdsOf(project.id) : [];
        const c = computeCockpit(def, items, date, editionsOutOfProgress(def, items, ids));
        return { overdue: c.overdue.length, done: c.progress.reduce((n, p) => n + p.done, 0), open: c.progress.reduce((n, p) => n + p.open, 0) };
      }),
      budget: once((): BudgetTotals => {
        const b = projectBudget(def, items, project.fields);
        if (!b.configured) return { configured: false };
        const words: Record<string, string> = { planned: 'prévu', committed: 'commandé', actual: 'payé' };
        const amounts = b.measures.filter((m) => m.available).map((m) => ({ label: words[m.key] ?? m.label, value: b.totals[m.key] }));
        return { configured: true, currency: b.currency, amounts };
      }),
      // x-e (P-1) : éléments reliés par un lien simple (`relates`, deux sens), lus à la demande.
      related: (() => {
        const ends = once(() => {
          const byItem = new Map<string, string[]>();
          const add = (from: string, to: string) => pushTo(byItem, from, to);
          for (const l of this.s.links.list({ projectId: project.id, kind: CHAIN_LINK_KIND })) {
            add(l.fromId, l.toId);
            add(l.toId, l.fromId);
          }
          return byItem;
        });
        return (itemId: string, typeKey: string) => {
          return [...new Set(ends().get(itemId) ?? [])].map((id) => live.find((it) => it.id === id)).filter((it): it is Item => !!it && it.typeKey === typeKey);
        };
      })(),
      // Totaux de la méthode (D-611) : même calcul que la fiche et les listes, une fois par colonne ; un document qui se crée y est.
      totals: (() => {
        const links = once(() => this.s.links.list({ projectId: project.id }));
        const known = new Map<string, Record<string, ModuleCell>>();
        const all = doc && !items.some((it) => it.id === doc.id) ? [...items, doc] : items;
        return (column: string) => {
          const cells = known.get(column) ?? rollupCells(def, column, all, links());
          known.set(column, cells);
          return cells;
        };
      })(),
    };
  }

  /* ============================================================ Documents */
}
