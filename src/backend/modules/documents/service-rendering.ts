/**
 * Documents — rendu : données d'un projet pour un modèle, aperçus, comptes rendus et contrôle des lectures (US-053).
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Binding, BindingIssue, GenerationReport, TemplatePreview, TemplateSlot } from '../../../core/contracts/api/documents';
import type { FieldValue, FieldValues, Item, Project } from '../../../core/contracts/entities';
import { type Issue, PosError } from '../../../core/contracts/errors';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { buildRenderModel, parseColumn, parseDerivedSource, parseSource, PHASES_LIST, sampleRenderModel, validateBindings, type BudgetTotals, type DataContext } from '../../../core/documents/sources';
import { computeCockpit } from '../../../core/domain/cockpit';
import { reportEditionsOf } from '../../../core/reports/edition-port';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { projectBudget } from '../../../core/finance/project-budget';
import type { RenderReport } from '../../../core/documents/wordml';
import { toIsoDate } from '../../../core/domain/dates';
import { phaseMilestoneLabel } from '../../../core/domain/phases';
import { findType } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { adapterOf } from './adapters';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { buildMinutesRenderModel, minutesDataOf, minutesTemplateOutputs, type MinutesOutputFormat } from '../../../core/documents/minutes-sources';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { type TemplateRow, type TemplateVersionRow, UNRESOLVED_REFERENCE } from './service-support';
import { macroNotices, reproducibleZip } from './copy-io';
import { DocumentTemplates } from './service-templates';

/** Couche du rendu du service des documents (voir `service.ts`). */
export abstract class DocumentRendering extends DocumentTemplates {
  previewTemplate(versionId: string, projectId?: string): TemplatePreview {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const adapter = adapterOf(t.format);
    const bindings = parseJson<Binding[]>(v.bindings, []);
    const slots = parseJson<TemplateSlot[]>(v.slots, []);
    if (!projectId) {
      const out = adapter.preview(this.templateFile(v), sampleRenderModel(bindings, slots));
      return { versionId, mode: 'sample', paragraphs: out.paragraphs, report: this.report(t, v, null, out.report, [], {}, []) };
    }
    const project = this.s.projects.get(projectId);
    this.requireAssociation(t, 'le prévisualiser avec les données d’un projet');
    if (!this.serving(t, project)) throw new PosError('VALIDATION', 'Ce modèle n’est pas rattaché à la méthode de ce projet.');
    const def = this.s.projects.methodOf(project);
    const type = this.documentType(def, t.type_key);
    const built = buildRenderModel(keptBindings(bindings, slots), this.dataContext(project, def, type, null, null));
    const out = adapter.preview(this.templateFile(v), built.model);
    return { versionId, mode: 'project', paragraphs: out.paragraphs, report: this.report(t, v, def.version, out.report, validateBindings(bindings, slots, { def, docTypeKey: t.type_key }), built.rows, built.missing) };
  }

  /**
   * CR-MODELE (point 5, service) : aperçu d'une version de modèle de compte rendu (brouillon compris) sur une réunion **déjà
   * lue par l'API sous le compte de l'appel** (`meetings.get`, au module), avec une version **publiée** de son compte rendu
   * (la dernière par défaut). Seules les sources de la liste fermée sont lues ; les problèmes sont rendus dans le rapport.
   */
  previewMinutes(versionId: string, meeting: MeetingDetail, minutesVersion?: number): TemplatePreview {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    if (this.association(t) || !this.minutesMarked(t)) {
      throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’est pas un modèle de compte rendu de réunion : prévisualisez-le avec les données d’un projet.`);
    }
    const version = this.publishedMinutes(meeting, minutesVersion);
    const built = this.minutesModel(v, meeting, version);
    const out = adapterOf(t.format).preview(this.templateFile(v), built.model);
    return { versionId, mode: 'meeting', paragraphs: out.paragraphs, report: this.report(t, v, null, out.report, this.minutesIssuesFor(v, t), built.rows, built.missing) };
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
   * publiée du compte rendu d'une réunion **déjà lue par l'API sous le compte de l'appel**. Contrôles avant toute lecture de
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
    const dir = mkdtempSync(join(tmpdir(), 'project-os-compte-rendu-'));
    let raw: Buffer;
    let rendered: RenderReport;
    try {
      const out = join(dir, `rendu.${extension}`);
      rendered = adapter.render(this.templateFile(v), built.model, out);
      raw = readFileSync(out);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const bytes = reproducibleZip(raw);
    return {
      bytes,
      extension,
      templateName: t.name,
      templateVersion: Number(v.version),
      digest: createHash('sha256').update(bytes).digest('hex').slice(0, 8),
      report: this.report(t, v, null, rendered, [], built.rows, built.missing),
    };
  }

  protected report(
    t: TemplateRow | null,
    v: TemplateVersionRow | null,
    methodVersion: string | null,
    rendered: { filled: string[]; missing: { slot: string; rowKey: string | null; column: string | null; label: string }[]; unbound: string[]; leftover?: string[] },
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
      lists: Object.entries(rows).map(([slot, r]) => ({ slot, label: bindings.find((b) => b.slot === slot)?.label ?? slot, rows: r.length })),
      notices: macroNotices(v ? parseJson<string[]>(v.notices, []) : []),
    };
  }

  /* ============================================================ Données de référence */

  /**
   * Données d'un remplissage. BAO-13 étape 2 (D-274, réponse 6 ; règle des fuites D-267) : les données dérivées sont lues
   * **à la demande** (une seule fois) et **sous les droits du compte de l'appel**, décisions à blanc (`checkServiceWrite`,
   * aucune écriture ni trace), quel que soit l'usage (génération, aperçu avec un projet, écarts, reprise) :
   * - étapes (`phases.overview` sur le projet, lecture synchrone `this.s.phases`) : rangées, étape en cours et son jalon de
   *   sortie, comme les rend `phases.overview` ; méthode sans étape : aucune ;
   * - nombres d'éléments (`computeCockpit` à la date de génération, aucun second calcul) : seulement si le compte lit
   *   **chaque** élément vivant du projet (décisions `items.get`, raccourci par type) ;
   * - totaux du budget (`projectBudget`, la recette unique du module Finance, CH-12) : seulement si le compte a « Lire le
   *   budget » **et** lit sans condition **chaque type de ligne configuré du budget** (décision sur le type entier, jamais
   *   élément par élément) ; sinon `null` : rien n'est repris, sans refus ni trace. Décision par les droits seuls (relance 1,
   *   B1) : aucune ligne existante n'est lue pour décider — un lecteur par objet n'a jamais les totaux, qu'une ligne qu'il
   *   ne lit pas existe ou non. Les pièces d'achat liées n'entrent dans aucun total (`computeBudget`, `extra`).
   * Le refus d'une génération qui reprend des étapes ou des nombres illisibles reste celui d'`assertReadsEveryUsedItem`.
   */
  protected dataContext(project: Project, def: MethodDefinition, docType: ObjectTypeDef, doc: Item | null, version: number | null, restrict?: ReadonlyMap<string, ReadonlySet<string>>): DataContext {
    const items = this.s.items.list({ projectId: project.id });
    const date = toIsoDate(new Date(this.s.now()));
    // Décision à blanc (aide commune avec `assertReadsEveryUsedItem`), prise à la demande ; toute erreur : non lu.
    type DryRead = (method: string, target: Parameters<WorkspaceSession['checkServiceWrite']>[0]['target']) => boolean;
    let decide: DryRead | undefined;
    const reads: DryRead = (method, target) => {
      try {
        return (decide ??= this.dryRead(project, doc, `Lecture des données du document ${doc?.ref ?? ''}`.trim()))(method, target);
      } catch {
        return false;
      }
    };
    const typeRead = new Map<string, boolean>();
    // Lecture sans condition de tout le type dans le projet (cible sans objet).
    const readsType = (typeKey: string) => {
      let r = typeRead.get(typeKey);
      if (r === undefined) typeRead.set(typeKey, (r = reads('items.get', { projectId: project.id, typeKey })));
      return r;
    };
    const readsEach = (list: readonly Item[]): boolean =>
      list.every((it) => readsType(it.typeKey) || reads('items.get', { projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } }));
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
              if (!reads('phases.overview', { projectId: project.id })) return null;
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
        if (!readsEach(live)) return null;
        // MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : comptes du tableau de bord, éditions diffusées hors de la méthode retirées — si le
        // compte lit les points du projet (`report.list`, à blanc), comme le tableau de bord ; sinon rien n'est retiré.
        const editions = reportEditionsOf(this.s);
        const ids = editions && reads('report.list', { projectId: project.id }) ? editions.editionIdsOf(project.id) : [];
        const c = computeCockpit(def, items, date, editionsOutOfProgress(def, items, ids));
        return { overdue: c.overdue.length, done: c.progress.reduce((n, p) => n + p.done, 0), open: c.progress.reduce((n, p) => n + p.open, 0) };
      }),
      budget: once((): BudgetTotals | null => {
        if (!reads('finance.budget', { projectId: project.id })) return null;
        // B1 (D-267) : types de ligne pris dans la configuration de la méthode, jamais sur les lignes présentes ; type entier
        // (`readsType`), jamais un repli élément par élément.
        const lineTypes = resolveFinanceConfig(def).config?.budget?.types ?? [];
        if (!lineTypes.every((t) => readsType(t.typeKey))) return null;
        const b = projectBudget(def, items, project.fields);
        if (!b.configured) return { configured: false };
        const words: Record<string, string> = { planned: 'prévu', committed: 'commandé', actual: 'payé' };
        const amounts = b.measures.filter((m) => m.available).map((m) => ({ label: words[m.key] ?? m.label, value: b.totals[m.key] }));
        return { configured: true, currency: b.currency, amounts };
      }),
      // x-e (P-1) : éléments reliés par un lien simple (`relates`, deux sens), lus à la demande sous les droits du compte de l'appel
      // (même décision à blanc que les nombres : type entier, sinon élément par élément) ; ceux qu'il ne lit pas sont comptés, jamais repris.
      related: (() => {
        const ends = once(() => {
          const byItem = new Map<string, string[]>();
          const add = (from: string, to: string) => byItem.set(from, [...(byItem.get(from) ?? []), to]);
          for (const l of this.s.links.list({ projectId: project.id, kind: CHAIN_LINK_KIND })) {
            add(l.fromId, l.toId);
            add(l.toId, l.fromId);
          }
          return byItem;
        });
        return (itemId: string, typeKey: string) => {
          const linked = [...new Set(ends().get(itemId) ?? [])].map((id) => live.find((it) => it.id === id)).filter((it): it is Item => !!it && it.typeKey === typeKey);
          const readable = linked.filter((it) => readsEach([it]));
          return { items: readable, unread: linked.length - readable.length };
        };
      })(),
    };
  }

  /**
   * Décision de lecture « à blanc » pour le compte de l'appel (`checkServiceWrite`, aucune écriture ni trace) : aide privée
   * commune à `dataContext` et à `assertReadsEveryUsedItem` (une seule construction de l'opération). Nature « document » :
   * absente de `ServiceOperationKind` (même construction qu'`applyDivergence`).
   */
  protected dryRead(project: Project, doc: Item | null, label: string): (method: string, target: Parameters<WorkspaceSession['checkServiceWrite']>[0]['target']) => boolean {
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    const info = this.s.callInfo();
    const actor = this.s.actor;
    const operation = {
      kind: 'document' as string as WriteCheck['operation']['kind'],
      operationId: info.operationId ?? doc?.id ?? project.id,
      accountId: actor.id,
      accountName: actor.name,
      label,
    };
    return (method, target) => this.s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  }

  /**
   * Sources d'une régénération (`documents.generate` avec `documentId`), résolues **sans rien écrire** comme le fait la
   * transaction de `generate` (dernière version publiée du modèle ou version demandée, projet, document), pour décider
   * la lecture de chaque élément repris avant la conservation de la copie de travail (`syncOne`). Toute validation qui
   * échoue rend `null` : la transaction rend alors son propre refus, ou décide elle-même la lecture si elle continue.
   */
  protected regenerationSources(p: { projectId: string; templateId: string; documentId: string; templateVersion?: number | undefined }): { bindings: Binding[]; ctx: DataContext } | null {
    try {
      const t = this.templateRow(p.templateId);
      if (t.archived_at) return null;
      this.requireAssociation(t, 'générer un document');
      const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
      const tv = p.templateVersion ? published.find((v) => Number(v.version) === p.templateVersion) : published[published.length - 1];
      if (!tv) return null;
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      if (!this.serving(t, project)) return null;
      const def = this.s.projects.methodOf(project);
      const type = this.documentType(def, t.type_key);
      const c = this.docContext(p.documentId);
      if (c.item.projectId !== project.id || c.item.typeKey !== t.type_key) return null;
      this.assertDocWritable(c);
      return { bindings: keptBindings(parseJson<Binding[]>(tv.bindings, []), parseJson<TemplateSlot[]>(tv.slots, [])), ctx: this.dataContext(project, def, type, c.item, null) };
    } catch (e) {
      if (PosError.is(e)) return null;
      throw e;
    }
  }

  /**
   * UC08-REGEN (REV-DR-8, REV-DO-3 (a)) : « celui qui génère le CDC complet doit tout voir ». Une génération qui remplit
   * un modèle avec les objets du projet n'est permise qu'au compte de l'appel qui **lit chaque élément que le
   * remplissage reprend** — jamais « portée `entire` » (détenir « Lire un projet ») ni « lit tout l'espace ». Éléments
   * repris, déduits des correspondances comme le fait `buildRenderModel` :
   * - la fiche du projet si une correspondance lit `project.*` (`projects.get`) ;
   * - le document si une correspondance lit `doc.*` (`items.get` ; création : l'élément créé dans la transaction) ;
   * - pour chaque liste, **tous** les éléments vivants du type listé, quel que soit le filtre ouverts/terminés (un élément
   *   écarté par le filtre dirait son état par son absence) ;
   * - tout identifiant d'un champ « référence » repris (fiche, document, colonne d'un élément du type listé), que
   *   l'élément soit vivant, supprimé, d'un autre projet ou inconnu (aucun oracle d'existence) : un élément vivant du
   *   projet est rendu « réf. — titre » (`fieldText`) ;
   * - correspondance d'une sorte inconnue (calcul impossible) : la fiche et tous les éléments vivants du projet ;
   * - BAO-13 étape 2 : étapes (`phases.*`, liste `@etapes`) → « Lire les étapes et jalons » (`phases.overview`) ; nombres
   *   d'éléments (`stats.*`) → tous les éléments vivants du projet ; totaux du budget : jamais un refus (voir `dataContext`).
   * Chaque lecture est décidée **à blanc** (`checkServiceWrite`, aucune écriture ni trace) pour le compte de l'appel :
   * même décision qu'un appel direct de cette lecture, permissions dérivées comprises (`authorizeServiceWrite`).
   * Charge : par type listé, une décision sur le type dans le projet (cible sans objet), accordée seulement à une lecture
   * sans condition de tout le type ; sinon une décision par élément. Refus : `FORBIDDEN`, un seul message qui ne nomme ni
   * l'élément illisible, ni son type, ni leur nombre (aucun oracle). Rejeu reçu : sauté (voir le saut ci-dessous). Mode
   * individuel : toute lecture accordée, comportement inchangé.
   */
  protected assertReadsEveryUsedItem(bindings: Binding[], ctx: DataContext): void {
    const info = this.s.callInfo();
    // Rejeu reçu : saut par principe, comme les autres modules (`attachmentCheckedHere`) — aujourd'hui sans effet,
    // `documents.*` n'étant ni capté ni rejoué. Il est plus large que la règle d'`access` (`receivedReplayCovers` : seule
    // une portée transmise qui couvre la cible dispense de la décision) ; à revoir si `documents.*` devient répliqué.
    if (info.replayed && info.replaySource === 'received') return;
    const actor = this.s.actor;
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    const reads = this.dryRead(ctx.project, ctx.doc, `Génération du document ${ctx.doc?.ref ?? ''}`.trim());
    const itemTarget = (it: Item): WriteCheck['target'] => ({ projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } });
    const live = ctx.items.filter((it) => !it.deletedAt);
    const byId = new Map(live.map((it) => [it.id, it]));
    let sheet = false;
    let everything = false;
    const types = new Set<string>();
    const designated = new Set<string>();
    const designate = (f: FieldDef | undefined, raw: FieldValue | undefined) => {
      if (f?.type === 'reference' && typeof raw === 'string' && raw !== '') designated.add(raw);
    };
    let usesDoc = false;
    // BAO-13 étape 2 (règle des fuites D-267) : étapes (`phases.*`, liste `@etapes`) → « Lire les étapes et jalons »
    // (`phases.overview`, à blanc) ; nombres (`stats.*`) → chaque élément vivant du projet, comme le cas « tout ». Totaux du
    // budget (`budget.totals`) : jamais refusés — repris seulement pour un compte qui lit tout le budget (`dataContext`),
    // sinon rien, sans refus ni trace (D-274, réponse 6).
    let usesPhases = false;
    let usesCounts = false;
    for (const b of bindings as readonly { kind: string }[]) {
      if (b.kind === 'scalar') {
        const source = (b as Extract<Binding, { kind: 'scalar' }>).source;
        const derived = parseDerivedSource(source);
        if (derived) {
          if (derived.scope === 'phases') usesPhases = true;
          else if (derived.scope === 'stats') usesCounts = true;
          continue;
        }
        const p = parseSource(source);
        if (!p) continue;
        if (p.scope === 'project') {
          sheet = true;
          if ('field' in p) designate(ctx.def.projectFields.find((f) => f.key === p.field), ctx.project.fields[p.field]);
        } else if (p.scope === 'doc' && ctx.doc) {
          usesDoc = true;
          if ('field' in p) designate(ctx.docType.fields.find((f) => f.key === p.field), ctx.doc.fields[p.field]);
        }
      } else if (b.kind === 'list') {
        const lb = b as Extract<Binding, { kind: 'list' }>;
        // Liste réservée des étapes : aucun type de la méthode ne porte cette clé ; jamais sautée sans contrôle.
        if (lb.typeKey === PHASES_LIST) {
          usesPhases = true;
          continue;
        }
        const type = findType(ctx.def, lb.typeKey);
        if (!type) continue;
        types.add(lb.typeKey);
        const refColumns = lb.columns
          .map((c) => parseColumn(c.source))
          .flatMap((pc) => (pc && 'field' in pc ? [type.fields.find((f) => f.key === pc.field)] : []))
          .filter((f): f is FieldDef => f?.type === 'reference');
        if (refColumns.length === 0) continue;
        for (const it of live) if (it.typeKey === lb.typeKey) for (const f of refColumns) designate(f, it.fields[f.key]);
      } else {
        everything = true;
      }
    }
    if (everything) {
      sheet = true;
      for (const it of live) types.add(it.typeKey);
    }
    if (usesCounts) for (const it of live) types.add(it.typeKey);
    const typeRead = new Map<string, boolean>();
    const readsType = (typeKey: string) => {
      let r = typeRead.get(typeKey);
      if (r === undefined) typeRead.set(typeKey, (r = reads('items.get', { projectId: ctx.project.id, typeKey })));
      return r;
    };
    const decided = new Set<string>();
    const readsItem = (it: Item) => {
      if (decided.has(it.id) || readsType(it.typeKey)) return true;
      if (!reads('items.get', itemTarget(it))) return false;
      decided.add(it.id);
      return true;
    };
    // Identifiant brut d'un champ « référence » repris : décidé comme `items.get` sur lui, qu'il désigne un élément vivant
    // du projet (texte rendu « réf. — titre »), supprimé, d'un autre projet ou inconnu (rendu tel quel) — la décision ne
    // dépend que de l'identifiant, jamais du texte rendu (même règle que `filterDivergences`) : accepter la génération
    // pour un élément supprimé et la refuser pour un élément vivant dirait au compte, qui ne le lit pas, s'il existe.
    // Hors des éléments vivants du projet : ligne lue par SQL (comme `checkReferences`, sans la validation complète de
    // `items.get`), décidée comme `items.get` sur elle. Ligne absente ou champs illisibles : cible non résolue, comme
    // `items.get`. Toute erreur pendant la décision : refus, même message unique.
    // Raccourci : un lecteur sans condition de tout l'espace lit tout élément, même introuvable ; il est reconnu par une
    // seule décision sur une cible non résolue (aucune règle, invitation ni copie partielle ne la couvre :
    // `authorizeServiceWrite`, `copyReadGranted`).
    const unresolved = (id: string): WriteCheck['target'] => ({ projectId: null, objectId: id });
    let everyObject: boolean | undefined;
    const readsDesignated = (id: string) => {
      const it = byId.get(id);
      if (it) return readsItem(it);
      if (everyObject === undefined) everyObject = reads('items.get', unresolved(UNRESOLVED_REFERENCE));
      if (everyObject) return true;
      const row = this.s.db.get<{ project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
        'SELECT project_id, type_key, title, state, fields FROM items WHERE id = ?',
        id,
      );
      let target = unresolved(id);
      if (row) {
        try {
          const fields = JSON.parse(row.fields) as unknown;
          if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
            target = { projectId: row.project_id, typeKey: row.type_key, objectId: id, subject: { title: row.title, state: row.state, fields: fields as FieldValues } };
          }
        } catch {
          // Champs illisibles : cible non résolue.
        }
      }
      try {
        return reads('items.get', target);
      } catch {
        // Décision impossible sur un élément altéré (type disparu de la méthode, champs illisibles…) : refus prudent,
        // avec le même message — jamais une autre erreur qui dirait l'état de cet élément.
        return false;
      }
    };
    const unread =
      (usesPhases && !reads('phases.overview', { projectId: ctx.project.id })) ||
      (sheet && !reads('projects.get', { projectId: ctx.project.id })) ||
      (usesDoc && ctx.doc !== null && !readsItem(ctx.doc)) ||
      [...types].some((t) => !readsType(t) && live.some((it) => it.typeKey === t && !readsItem(it))) ||
      [...designated].some((id) => !readsDesignated(id));
    if (unread) {
      throw new PosError(
        'FORBIDDEN',
        `Génération refusée : le modèle reprend des éléments que le compte « ${actor.name} » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu’il reprend. Demandez cette lecture à une personne qui gère les droits de l’espace.`,
        { capability: 'documents.generate', reason: 'generation_unread' },
      );
    }
  }

  /* ============================================================ Documents */
}
