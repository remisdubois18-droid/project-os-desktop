/**
 * Documents — reprise de valeurs d'un autre document et divergences avec la donnée de référence (US-053).
 */
import type { Binding, Divergence, DivergenceReport, GenerationReport, TemplateSlot } from '../../../core/contracts/api/documents';
import type { FieldValue, FieldValues, Item, Project } from '../../../core/contracts/entities';
import { type Issue, PosError } from '../../../core/contracts/errors';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { restated } from '../../../core/spreadsheets/typed-cells';
import { buildRenderModel, isMarkedField, isRollupSource, parseColumn, parseDocumentValue, parseSource, sameData, sameText, sameWritten, valueKey, type BuiltModel, type WrittenValue } from '../../../core/documents/sources';
import type { LinkedData, ReadControl, RenderCell } from '../../../core/documents/wordml';
import { findType } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import { adapterFor } from './adapters';
import { missingRefusal } from './folder';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { generationStartValues } from '../../../core/documents/generation-fields';
import { checkOtherProjectSource, OTHER_PROJECT_NOTE, planFields, planSlots, REUSE_LIMITS, slotsAvailability, UNSAVED_SOURCE_NOTE, unsavedCopySentence, type CarryOverTrace, type CarryOverValue } from '../../../core/documents/reuse';
import { generationBehind } from '../../../core/documents/lineage';
import { shownField, shownProjectField } from '../../../core/domain/amount-fields';
import { normalizeFieldValue } from '../../../core/domain/fields';
import type { ReusePlan, ReuseSourceProject, ReuseSources } from '../../../core/contracts/api/documents';
import { type CarryOverParam, DOCUMENT_ENTITY, REUSE_SOURCE_LIMITS, type ReferenceValues, type TemplateRow, type TemplateVersionRow, projectDeletedAt, restrictionMap, storedRestriction, versionRead, type VersionRow } from './service-support';
import { DocumentTemplateEditor } from './service-template-editor';
import { storedMerge } from '../../../core/documents/merge-list';
import { marksBack } from '../../../core/documents/written-marks';

/** Motif d'un total (D-611) : calculé sur les éléments reliés, il se lit et ne s'écrit pas. */
const TOTAL_READ_ONLY = 'Un total se calcule : modifiez les éléments qu’il compte.';

/** Couche de la reprise et des divergences du service des documents (voir `service.ts`). */
export abstract class DocumentReuse extends DocumentTemplateEditor {
  divergences(documentId: string, versionId?: string): DivergenceReport {
    return this.divergenceReport(documentId, versionId).report;
  }

  /* ============================================================ Reprise des valeurs d'un document (B3) */

  /** Version publiée du modèle à utiliser : la dernière, ou celle que la personne a choisie (projet resté sur une ancienne version). */
  protected publishedVersion(t: TemplateRow, p: { templateVersion?: number | undefined; templateVersionId?: string | undefined }): TemplateVersionRow {
    const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
    const chosen = p.templateVersion !== undefined || p.templateVersionId !== undefined;
    const tv = chosen ? versionRead(published, p.templateVersion ?? 0, p.templateVersionId) : published.at(-1);
    if (tv) return tv;
    if (p.templateVersionId !== undefined) throw new PosError('VALIDATION', `La version choisie du modèle « ${t.name} » n’est pas publiée, ou n’existe plus.`);
    throw new PosError('VALIDATION', chosen ? `Le modèle « ${t.name} » n’a pas de version publiée ${p.templateVersion}.` : `Le modèle « ${t.name} » n’a aucune version publiée.`);
  }

  /**
   * Vérifie une demande de reprise avant toute écriture et rend ce qu'elle écrira : les textes d'emplacements lus **par le
   * serveur** dans la version d'origine (jamais ceux du client) et la trace (références et libellés, aucune valeur).
   */
  protected prepareCarryOver(p: { projectId: string; templateId: string; templateVersion?: number | undefined; templateVersionId?: string | undefined; documentId?: string | undefined; fields?: FieldValues | undefined }, c: CarryOverParam): { slotValues: Record<string, string>; trace: CarryOverTrace } {
    const fieldKeys = c.fields ?? [];
    const slotKeys = c.slots ?? [];
    const total = fieldKeys.length + slotKeys.length;
    if (total === 0) throw new PosError('VALIDATION', 'Rien à reprendre : cochez au moins une valeur.');
    if (total > REUSE_LIMITS.values) throw new PosError('VALIDATION', `Une reprise porte au plus ${REUSE_LIMITS.values} valeurs.`);
    if (new Set(fieldKeys).size !== fieldKeys.length || new Set(slotKeys).size !== slotKeys.length) throw new PosError('VALIDATION', 'Une valeur à reprendre est demandée deux fois.');
    if (p.documentId) {
      if (c.fromDocumentId !== p.documentId) throw new PosError('VALIDATION', 'Pour régénérer un document, la version à reprendre est celle de ce même document.');
      if (fieldKeys.length) throw new PosError('VALIDATION', 'Une régénération ne reprend pas de champs : ils sont déjà ceux du document.');
    }
    if (slotKeys.length && !c.fromVersionId) throw new PosError('VALIDATION', 'Pour reprendre des valeurs du fichier, indiquez la version du document d’origine que vous avez vue.');
    const plan = this.reusePlan({ projectId: p.projectId, templateId: p.templateId, templateVersion: p.templateVersion, templateVersionId: p.templateVersionId, fromDocumentId: c.fromDocumentId, fromVersionId: c.fromVersionId, documentId: p.documentId });
    // Cas 3 : le plan est déjà décidé (lecture, méthode, document) ; ici seulement la forme de la demande.
    if (plan.mode === 'other_project' && slotKeys.length) throw new PosError('VALIDATION', 'Une reprise depuis un autre projet ne reprend que des champs du document.');
    if (plan.fromVersion === null) throw new PosError('VALIDATION', 'Ce document n’a encore aucune version : rien à reprendre.');
    const stale = 'actualisez la reprise pour voir ce qui peut être repris.';
    const slotValues: Record<string, string> = {};
    const values: CarryOverValue[] = [];
    const t = this.templateRow(p.templateId);
    const type = this.documentType(this.s.projects.methodOf(this.s.projects.get(p.projectId)), t.type_key);
    for (const key of fieldKeys) {
      const line = plan.fields.find((l) => l.key === key && l.carriable);
      const def = type.fields.find((f) => f.key === key);
      if (!line || !def) throw new PosError('VALIDATION', `Un champ à reprendre ne peut pas l’être : ${stale}`);
      const sent = normalizeFieldValue(def, p.fields?.[key]);
      if (sent.issue || JSON.stringify(sent.value) !== JSON.stringify(line.value)) {
        throw new PosError('VALIDATION', `Le champ « ${line.label} » n’a pas la valeur du document d’origine (le document a changé depuis l’affichage de la reprise, ou la valeur a été modifiée) : ${stale}`);
      }
      values.push({ key, label: line.label, kind: 'field' });
    }
    for (const key of slotKeys) {
      const line = plan.slots.find((l) => l.kind === 'slot' && l.key === key && l.carriable);
      if (!line || typeof line.value !== 'string') throw new PosError('VALIDATION', `Une valeur du fichier à reprendre ne peut pas l’être : ${stale}`);
      slotValues[key] = line.value;
      values.push({ key, label: line.label, kind: 'slot' });
    }
    if (plan.mode === 'other_project') {
      // Identifiants lus par le serveur (le client n'a envoyé que `fromDocumentId`), jamais la référence ni le titre.
      const source = this.s.items.get(plan.fromDocumentId);
      return { slotValues, trace: { kind: 'other_project', fromVersion: plan.fromVersion, values: values.map((v) => ({ key: v.key, label: v.label, kind: 'field' as const })), source: { projectId: source.projectId, documentId: source.id } } };
    }
    return { slotValues, trace: { fromRef: plan.fromRef, fromVersion: plan.fromVersion, values } };
  }

  /**
   * Documents d'autres projets de la même méthode que l'on peut reprendre (B4). **Lecture seule.** Un projet n'est listé que
   * s'il a au moins un document. Un projet clôturé ou archivé est une source valide. Le nombre de projets et de documents
   * examinés est borné (`REUSE_SOURCE_LIMITS.examined`) : au-delà, la liste est rendue partielle (`partial`).
   */
  reuseSources(p: { projectId: string }): ReuseSources {
    const target = this.s.projects.get(p.projectId);
    const lim = REUSE_SOURCE_LIMITS;
    let examined = 0;
    let partial = false;
    const examine = (): boolean => {
      if (examined >= lim.examined) {
        partial = true;
        return false;
      }
      examined += 1;
      return true;
    };
    const projects: ReuseSourceProject[] = [];
    let more = 0;
    const candidates = this.s.projects
      .list()
      .filter((x) => x.id !== target.id && x.methodKey === target.methodKey && !projectDeletedAt(x))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    for (const candidate of candidates) {
      if (!examine()) break;
      const def = this.s.projects.methodOf(candidate);
      let documents: Item[];
      try {
        documents = this.s.items
          .listReadable({ projectId: candidate.id })
          .filter((it) => !it.deletedAt && (findType(def, it.typeKey)?.traits.includes('document') || this.details(it.id)))
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
      } catch {
        // Un projet dont les éléments ne se relisent plus n'est pas une source : la liste des autres continue, sans message.
        continue;
      }
      const entry: ReuseSourceProject = { id: candidate.id, name: candidate.name, documents: [], more: 0 };
      const listed = projects.length < lim.projects;
      let found = false;
      for (const it of documents) {
        if (!examine()) break;
        found = true;
        if (!listed) break;
        if (entry.documents.length < lim.documentsPerProject) entry.documents.push({ id: it.id, ref: it.ref, title: it.title, updatedAt: it.updatedAt });
        else entry.more += 1;
      }
      if (found) {
        if (listed) projects.push(entry);
        else more += 1;
      }
      if (partial) break;
    }
    return { projects, more, partial };
  }

  /**
   * Document d'origine d'une reprise. Un identifiant inconnu est refusé (« introuvable »). Même projet : ordre de B3
   * (supprimé, puis type) ; autre projet : pas un document, supprimé, projet supprimé, méthode.
   */
  protected reuseSource(documentId: string, target: Project): ReturnType<DocumentReuse['docContext']> {
    const notFound = () => new PosError('NOT_FOUND', 'Document d’origine introuvable.');
    let item: Item;
    try {
      item = this.s.items.get(documentId);
    } catch (e) {
      throw PosError.is(e) ? notFound() : e;
    }
    if (item.projectId === target.id) {
      if (item.deletedAt) throw new PosError('IMMUTABLE', 'Le document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.');
      return this.docContext(documentId);
    }
    const c = this.docContext(documentId);
    const refusal = checkOtherProjectSource({ targetMethodKey: target.methodKey, sourceMethodKey: c.project.methodKey, sourceProject: c.project, documentDeleted: Boolean(item.deletedAt) });
    if (refusal) throw new PosError(refusal.code, refusal.message);
    return c;
  }

  /**
   * Plan de reprise : ce qui serait repris du document d'origine pour générer depuis un modèle. **Lecture seule**. Les valeurs
   * saisies viennent de `divergenceReport` ; leur disponibilité dépend de la lignée de la version, jamais du résultat des écarts
   * (une version importée dirait « retiré » partout).
   */
  reusePlan(p: { projectId: string; templateId: string; templateVersion?: number | undefined; templateVersionId?: string | undefined; fromDocumentId: string; fromVersionId?: string | undefined; documentId?: string | undefined }): ReusePlan {
    const t = this.templateRow(p.templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    this.requireAssociation(t, 'générer un document');
    const tv = this.publishedVersion(t, p);
    const project = this.s.projects.get(p.projectId);
    if (!this.serving(t, project)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est rattaché à une autre méthode que celle du projet.`);
    const def = this.s.projects.methodOf(project);
    const type = this.documentType(def, t.type_key);

    const src = this.reuseSource(p.fromDocumentId, project);
    let mode: ReusePlan['mode'];
    if (p.documentId) {
      if (p.documentId !== p.fromDocumentId) throw new PosError('VALIDATION', 'Pour régénérer un document, la version à reprendre est celle de ce même document.');
      if (src.item.projectId !== project.id) throw new PosError('VALIDATION', 'Ce document appartient à un autre projet.');
      if (src.item.typeKey !== t.type_key) throw new PosError('VALIDATION', 'Ce modèle ne correspond pas au type de ce document.');
      this.assertDocWritable(src);
      mode = 'previous';
    } else if (src.item.projectId === project.id) {
      mode = 'project';
    } else {
      mode = 'other_project';
    }
    const bindings = keptBindings(parseJson<Binding[]>(tv.bindings, []), parseJson<TemplateSlot[]>(tv.slots, []));

    const rows = this.versionRows(src.item.id);
    const row = p.fromVersionId ? rows.find((r) => r.id === p.fromVersionId) : rows[rows.length - 1];
    if (p.fromVersionId && !row) throw new PosError('NOT_FOUND', 'Version introuvable.');
    if (mode === 'other_project') {
      // Champs seulement : on retourne avant toute lecture du fichier de l'autre document (copie de travail, version, emplacements).
      return {
        mode,
        fromDocumentId: src.item.id,
        fromRef: src.item.ref,
        fromVersionId: row?.id ?? null,
        fromVersion: row ? Number(row.version) : null,
        fields: planFields({ target: type.fields, source: src.type.fields, sourceValues: src.item.fields, current: generationStartValues(type.fields) }),
        slots: [],
        notes: [OTHER_PROJECT_NOTE],
      };
    }
    const notes: string[] = [];
    const out: ReusePlan = { mode, fromDocumentId: src.item.id, fromRef: src.item.ref, fromVersionId: row?.id ?? null, fromVersion: row ? Number(row.version) : null, fields: [], slots: [], notes };
    if (mode === 'project') {
      out.fields = planFields({ target: type.fields, source: src.type.fields, sourceValues: src.item.fields, current: generationStartValues(type.fields) });
    }
    if (!row) {
      if (mode === 'previous') throw new PosError('VALIDATION', 'Ce document n’a encore aucune version.');
      notes.push('Ce document n’a encore aucune version : seuls ses champs sont repris.');
      return out;
    }
    // La copie de travail modifiée hors application n'est pas une version : `generate` l'enregistrerait d'abord.
    const latest = rows[rows.length - 1]!;
    const copy = this.workingStatus(src.details, latest, false);
    if (copy === 'damaged' && mode === 'previous') throw this.damagedRefusal(src.item.id);
    if (copy === 'modified' || copy === 'damaged') {
      if (mode === 'previous') throw new PosError('VALIDATION', unsavedCopySentence(Number(latest.version) + 1));
      notes.push(UNSAVED_SOURCE_NOTE);
    }
    let readsBack = false;
    try {
      readsBack = adapterFor(row.relative_path).readsBack;
    } catch {
      // Format inconnu de ce poste : valeurs du fichier non relues.
    }
    let availability = slotsAvailability(rows.map((r) => ({ version: Number(r.version), source: r.source, startedFrom: this.startedFrom(rows, r) })), Number(row.version), readsBack);
    let divergences: Divergence[] = [];
    let sourceBindings: Binding[] = [];
    if (availability.available) {
      const report = this.divergenceReport(src.item.id, row.id).report;
      if (report.unavailable !== null) availability = { available: false, reason: report.unavailable };
      else {
        divergences = report.divergences;
        const base = rows.find((r) => Number(r.version) === report.baseVersion);
        // D-345 : un emplacement rempli par une ligne de liste ne porte pas la donnée du projet : jamais « déjà identique ».
        const merged = storedMerge(parseJson<Record<string, unknown> | null>(base?.report ?? null, null));
        sourceBindings = parseJson<Binding[]>(base?.bindings ?? null, []).filter((b) => !(merged && b.slot in merged.values));
      }
    }
    const slots = planSlots({ targetBindings: bindings, sourceBindings, divergences, availability });
    out.slots = slots.lines;
    notes.push(...slots.notes);
    return out;
  }

  /**
   * Numéro de la version dont le fichier de `row` est la suite : il en garde les repères du modèle. 0 : page écrite dans Project OS, sans
   * modèle ; `undefined` : fichier importé d'ailleurs, ou origine non prouvée. Une saisie dans Project OS se reconnaît à l'événement écrit au
   * même instant, qui dit sa version de départ (`from`) ; la note ne prouve rien, la personne peut l'écrire à l'import.
   */
  private startedFrom(rows: readonly VersionRow[], row: VersionRow): number | undefined {
    const at = rows.indexOf(row);
    const numberOf = (id: unknown) => rows.slice(0, at).find((r) => r.id === id)?.version;
    const before = Number(numberOf(row.made_from) ?? rows[at - 1]?.version ?? 0);
    if (row.source !== 'imported') return before;
    const events = this.s.db.all<{ action: string; data: string | null }>(
      `SELECT action, data FROM events WHERE entity_id = ? AND entity_kind = 'document' AND at = ? AND action IN ('documents.imported', 'documents.version_imported')`,
      row.document_id,
      row.created_at,
    );
    const said = events.length === 1 ? parseJson<{ summary?: unknown; from?: unknown; version?: unknown; merge?: { versions?: unknown; ids?: unknown } } | null>(events[0]!.data, null) : null;
    if (said?.summary === 'Page créée') return 0;
    if (!said || typeof said.from !== 'number') return undefined;
    // Fusion : les identifiants disent la version de départ, même si les numéros ont changé depuis.
    if (Array.isArray(said.merge?.versions) && Array.isArray(said.merge.ids)) {
      const from = numberOf((said.merge.ids as unknown[])[said.merge.versions.indexOf(said.from)]);
      return from === undefined ? undefined : Number(from);
    }
    if (said.from === Number(said.version) - 1) return before;
    return Number(said.version) === Number(row.version) ? said.from : undefined;
  }

  /**
   * Écarts entre une version et les données de référence. Les valeurs sont relues dans le fichier de la version après
   * contrôle de ses octets (jamais une empreinte mémorisée) : une version altérée ou illisible ne fournit aucune valeur à
   * comparer ni à reporter dans les données (`fileRefusal`, levé par `applyDivergence`). Le contrôle précède la lecture
   * par l'adaptateur, qui relit le chemin : même intervalle résiduel que l'aperçu d'une version (`previewFile`).
   */
  protected divergenceReport(documentId: string, versionId?: string): { report: DivergenceReport; fileRefusal: PosError | null } {
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    const target = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    if (!target) {
      if (versionId) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
      return { report: { documentId, versionId: '', version: 0, baseVersion: null, divergences: [], unavailable: 'Ce document n’a encore aucune version.' }, fileRefusal: null };
    }
    const head = { documentId, versionId: target.id, version: Number(target.version) };
    const base = generationBehind(rows, target, (r) => r.source === 'generated', (r) => this.mergeField(documentId, r.id).resumedFrom);
    if (!base || !base.bindings || !base.reference_values) {
      return { report: { ...head, baseVersion: null, divergences: [], unavailable: 'Cette version n’est pas issue d’un modèle : aucune donnée de référence à comparer.' }, fileRefusal: null };
    }
    const unavailable = (message: string, fileRefusal: PosError | null = null) => ({ report: { ...head, baseVersion: Number(base.version), divergences: [], unavailable: message }, fileRefusal });
    let controls: ReadControl[];
    try {
      const adapter = adapterFor(target.relative_path);
      // Format sans relecture des valeurs générées (mission 2 de L) : dit, jamais des divergences inventées.
      if (!adapter.readsBack) {
        return unavailable(`La relecture des valeurs d’un document ${adapter.outputExtension} n’est pas prise en charge : Project OS n’y pose aucun repère pour les retrouver après une modification. Parmi les présentations, seul le format .pptx les relit. Comparez le document avec les données dans son éditeur, ou régénérez-le depuis le modèle pour reprendre les données actuelles.`);
      }
      const path = this.contentPath(target, 'document_versions');
      const check = this.checkFile(path, target, false);
      if (check === 'different') {
        const message = `Le fichier de la version ${target.version} a été altéré sur le disque : il ne correspond plus à son empreinte ; aucune de ses valeurs n’est comparée ni reportée.`;
        return unavailable(message, new PosError('WORKSPACE_INVALID', message, { path }));
      }
      if (check !== 'same') {
        const refused = missingRefusal(this.s.db, path, `Le fichier de la version ${target.version}`, check, ' : aucune de ses valeurs n’est comparée ni reportée', { sha256: target.sha256, by: { source: 'document_versions', owner: target.id } });
        return unavailable(refused.message, refused);
      }
      controls = adapter.read(path).controls;
    } catch (e) {
      return unavailable(`Le fichier de la version ${target.version} n’a pas pu être relu : ${e instanceof Error ? e.message : String(e)}`);
    }
    const { bindings, generated, current, hidden } = this.dataBehind(c, base, Number(target.version));
    const divergences = this.compare(c, bindings, generated, current, controls, hidden);
    return { report: { ...head, baseVersion: Number(base.version), divergences, unavailable: null }, fileRefusal: null };
  }

  /** Correspondances d'une version issue d'un modèle, valeurs écrites à sa génération, et valeurs d'aujourd'hui. */
  private dataBehind(c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef }, base: VersionRow, version: number): { bindings: Binding[]; generated: ReferenceValues; current: BuiltModel; hidden: Set<string> } {
    const baseSlots = base.template_version_id ? this.s.db.get<{ slots: string }>('SELECT slots FROM document_template_versions WHERE id = ?', base.template_version_id) : undefined;
    const bindings = baseSlots ? keptBindings(parseJson<Binding[]>(base.bindings, []), parseJson<TemplateSlot[]>(baseSlots.slots, [])) : parseJson<Binding[]>(base.bindings, []);
    const generated = parseJson<ReferenceValues>(base.reference_values, {});
    // Même restriction que la génération de la version de base (BAO-14) : aucun élément hors restriction n'est une ligne « ajoutée ».
    const ctx = this.dataContext(c.project, c.def, c.type, c.item, version, restrictionMap(storedRestriction(base.report)));
    const current = buildRenderModel(bindings, ctx);
    const hidden = new Set(parseJson<GenerationReport | null>(base.report, null)?.hidden ?? []);
    return { bindings, generated, current, hidden };
  }

  protected linkedData(documentId: string, versionId: string): LinkedData {
    let cells: Map<string, RenderCell> | null = null;
    const read = (): Map<string, RenderCell> => {
      const rows = this.versionRows(documentId);
      const target = rows.find((r) => r.id === versionId);
      const base = target && generationBehind(rows, target, (r) => r.source === 'generated', (r) => this.mergeField(documentId, r.id).resumedFrom);
      if (!base?.bindings || !base.reference_values) return new Map();
      const { model } = this.dataBehind(this.docContext(documentId), base, Number(target!.version)).current;
      return new Map([
        ...Object.entries(model.scalars),
        ...Object.entries(model.lists).flatMap(([slot, list]) => list.rows.flatMap((r) => Object.entries(r.cells).map(([column, cell]): [string, RenderCell] => [valueKey(slot, r.key, column), cell]))),
      ]);
    };
    return (key) => (cells ??= read()).get(key);
  }

  protected compare(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    generated: ReferenceValues,
    current: BuiltModel,
    controls: ReadControl[],
    /** Emplacements qu'une condition du modèle a laissés hors du document (D-599) : comparés à la donnée seulement. */
    hidden: ReadonlySet<string>,
  ): Divergence[] {
    const docValues = new Map<string, (string | null)[]>();
    const docRows = new Map<string, Set<string>>();
    for (const ctl of controls) {
      const p = ctl.parsed;
      const key = p.kind === 'scalar' ? p.slot : p.kind === 'cell' ? valueKey(p.slot, p.rowKey, p.column) : null;
      if (p.kind === 'cell') {
        if (!docRows.has(p.slot)) docRows.set(p.slot, new Set());
        docRows.get(p.slot)!.add(p.rowKey);
      }
      if (key === null) continue;
      if (!docValues.has(key)) docValues.set(key, []);
      const was = ctl.bare && generated[key];
      docValues.get(key)!.push(was ? restated(ctl.text, was) : ctl.text);
    }
    const out: Divergence[] = [];
    const push = (d: Omit<Divergence, 'applicable' | 'notApplicableReason'>) => {
      const a = this.applicability(c, bindings, d);
      out.push({ ...d, ...a });
    };
    for (const b of bindings) {
      if (b.kind === 'scalar') {
        const gen = generated[b.slot];
        if (!gen) continue;
        const cur = current.values[b.slot];
        const docs = docValues.get(b.slot) ?? (hidden.has(b.slot) ? [gen.text] : undefined);
        const base = { key: b.slot, slot: b.slot, rowKey: null, column: null, label: b.label || b.slot, source: b.source };
        if (!docs) {
          push({ ...base, kind: 'removed_from_document', provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? null, documentValue: null, referenceValue: cur?.text ?? null, generatedValue: gen.text });
          continue;
        }
        const field = this.boundField(c, b, b.source);
        const doc = docs.find((d) => !sameWritten(field, { text: d }, gen)) ?? docs[0]!;
        const kind = this.kindOf(field, doc, gen, cur ?? { text: null }, this.isMarked(c, b, b.source));
        if (kind) push({ ...base, kind, provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? null, documentValue: doc, referenceValue: cur?.text ?? null, generatedValue: gen.text });
        continue;
      }
      // Listes : lignes générées, lignes actuelles, lignes présentes dans le document.
      const genRows = [...new Set(Object.keys(generated).filter((k) => k.startsWith(`${b.slot}[`)).map((k) => k.slice(b.slot.length + 1, k.indexOf(']'))))];
      const curRows = current.rows[b.slot] ?? [];
      const inDoc = docRows.get(b.slot) ?? new Set<string>();
      const itemOf = (ref: string) => this.s.items.listReadable({ projectId: c.project.id }).find((i) => i.ref === ref && i.typeKey === b.typeKey) ?? null;
      for (const ref of curRows) {
        if (!genRows.includes(ref)) {
          const it = itemOf(ref);
          push({
            key: `${b.slot}[${ref}]`, kind: 'row_added', slot: b.slot, rowKey: ref, column: null, label: `${b.label} — ${ref}${it ? ` « ${it.title} »` : ''}`,
            provenance: `${ref} fait désormais partie de la liste « ${b.label} » du projet`, source: null, itemId: it?.id ?? null, documentValue: null, referenceValue: it?.title ?? ref, generatedValue: null,
          });
        }
      }
      for (const ref of genRows) {
        if (!curRows.includes(ref)) {
          const it = itemOf(ref);
          push({
            key: `${b.slot}[${ref}]`, kind: 'row_removed', slot: b.slot, rowKey: ref, column: null, label: `${b.label} — ${ref}`,
            provenance: it ? `${ref} ne fait plus partie de la liste « ${b.label} » (état ou filtre)` : `${ref} n’existe plus dans le projet`,
            source: null, itemId: it?.id ?? null, documentValue: inDoc.has(ref) ? ref : null, referenceValue: null, generatedValue: ref,
          });
          continue;
        }
        for (const col of b.columns) {
          const key = valueKey(b.slot, ref, col.column);
          const gen = generated[key];
          if (!gen) continue;
          const cur = current.values[key];
          const docs = docValues.get(key) ?? (hidden.has(`${b.slot}.${col.column}`) ? [gen.text] : undefined);
          const base = { key, slot: b.slot, rowKey: ref, column: col.column, label: cur?.label ?? gen.label, source: col.source };
          if (!docs) {
            push({ ...base, kind: 'removed_from_document', provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? gen.itemId, documentValue: null, referenceValue: cur?.text ?? null, generatedValue: gen.text });
            continue;
          }
          const field = this.boundField(c, b, col.source);
          const doc = docs.find((d) => !sameWritten(field, { text: d }, gen)) ?? docs[0]!;
          const kind = this.kindOf(field, doc, gen, cur ?? { text: null }, this.isMarked(c, b, col.source));
          if (kind) push({ ...base, kind, provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? gen.itemId, documentValue: doc, referenceValue: cur?.text ?? null, generatedValue: gen.text });
        }
      }
    }
    return out;
  }

  /** Description d'un élément, écrite dans le document sans ses signes (D-1493). */
  protected isMarked(c: { def: MethodDefinition; type: ObjectTypeDef }, b: Binding, source: string): boolean {
    const type = b.kind === 'list' ? findType(c.def, b.typeKey) : c.type;
    const p = b.kind === 'list' ? parseColumn(source) : parseSource(source);
    const f = p && 'field' in p && !('scope' in p && p.scope === 'project') ? type?.fields.find((x) => x.key === p.field) : undefined;
    return !!type && !!f && isMarkedField(type, f);
  }

  /** Champ relié à un emplacement ou à une colonne, tel que le document l'écrit (« 1 250 € », « 5 j ») ; absent pour un titre, un statut, une donnée calculée ou un champ disparu. */
  protected boundField(c: { def: MethodDefinition; type: ObjectTypeDef }, b: Binding, source: string): FieldDef | undefined {
    if (b.kind === 'list') {
      const p = parseColumn(source);
      const f = p && 'field' in p ? findType(c.def, b.typeKey)?.fields.find((x) => x.key === p.field) : undefined;
      return f && shownField(c.def, b.typeKey, f);
    }
    const p = parseSource(source);
    if (!p || !('field' in p)) return undefined;
    const f = (p.scope === 'project' ? c.def.projectFields : c.type.fields).find((x) => x.key === p.field);
    return f && (p.scope === 'project' ? shownProjectField(c.def, f) : shownField(c.def, c.type.key, f));
  }

  /**
   * Nature de l'écart, sur les valeurs relues quand le champ a une définition : ni une autre écriture de la même valeur, ni un
   * arrondi d'affichage, ni une présentation nouvelle ne sont un écart. Description (`marked`) : pas d'écart si la reporter n'y changerait rien.
   */
  protected kindOf(field: FieldDef | undefined, doc: string | null, gen: WrittenValue, cur: WrittenValue, marked = false): Divergence['kind'] | null {
    if (sameText(doc, cur.text)) return null;
    const dataChanged = !sameData(field, gen, cur);
    if (sameWritten(field, { text: doc }, gen)) return dataChanged ? 'data_changed' : null;
    if (sameWritten(field, { text: doc }, cur)) return null;
    if (marked && field && typeof cur.raw === 'string') {
      const read = parseDocumentValue(field, doc);
      if ('value' in read && typeof read.value === 'string' && marksBack(read.value, cur.raw) === cur.raw) return null;
    }
    return dataChanged ? 'both_changed' : 'document_changed';
  }

  /** Cible d'écriture d'une divergence (donnée de référence modifiable), ou raison du refus. */
  protected writeTarget(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    d: Pick<Divergence, 'slot' | 'rowKey' | 'column' | 'kind' | 'itemId'>,
  ): { kind: 'project'; attr?: 'name' | 'description'; field?: FieldDef } | { kind: 'item'; itemId: string; title?: true; field?: FieldDef; /** Description, écrite sans ses signes (D-1493). */ marked?: boolean } | { reason: string } {
    if (d.kind !== 'document_changed' && d.kind !== 'both_changed') {
      return { reason: d.kind === 'data_changed' ? 'La donnée de référence a évolué : régénérez le document pour la reprendre.' : 'Écart structurel : régénérez le document ou modifiez la donnée depuis sa fiche.' };
    }
    const b = bindings.find((x) => x.slot === d.slot);
    if (!b) return { reason: 'Correspondance introuvable.' };
    if (isRollupSource(b.kind === 'scalar' ? b.source : (b.columns.find((x) => x.column === d.column)?.source ?? ''))) return { reason: TOTAL_READ_ONLY };
    if (b.kind === 'scalar') {
      const p = parseSource(b.source);
      if (!p || p.scope === 'generation') return { reason: 'Donnée de génération : elle ne se modifie pas.' };
      if (p.scope === 'project') {
        if ('field' in p) {
          const f = c.def.projectFields.find((x) => x.key === p.field);
          return f ? { kind: 'project', field: shownProjectField(c.def, f) } : { reason: 'Ce champ n’existe plus dans la méthode du projet.' };
        }
        if (p.attr === 'name' || p.attr === 'description') return { kind: 'project', attr: p.attr };
        return { reason: p.attr === 'method' ? 'La méthode du projet se change depuis la fiche du projet, par un changement de version.' : 'Le code du projet se modifie depuis la fiche du projet.' };
      }
      if ('field' in p) {
        const f = c.type.fields.find((x) => x.key === p.field);
        return f ? { kind: 'item', itemId: c.item.id, field: shownField(c.def, c.type.key, f), marked: isMarkedField(c.type, f) } : { reason: 'Ce champ n’existe plus dans le type de document.' };
      }
      if (p.attr === 'title') return { kind: 'item', itemId: c.item.id, title: true };
      return { reason: p.attr === 'state' ? 'Le statut se change depuis la fiche.' : 'La référence d’un élément est stable et ne se modifie pas.' };
    }
    const col = b.columns.find((x) => x.column === d.column);
    const type = findType(c.def, b.typeKey);
    if (!col || !type || !d.itemId) return { reason: 'Élément ou colonne introuvable.' };
    const p = parseColumn(col.source);
    if (!p) return { reason: 'Colonne inconnue.' };
    if ('field' in p) {
      const f = type.fields.find((x) => x.key === p.field);
      return f ? { kind: 'item', itemId: d.itemId, field: shownField(c.def, type.key, f), marked: isMarkedField(type, f) } : { reason: 'Ce champ n’existe plus dans la méthode du projet.' };
    }
    if (p.attr === 'title') return { kind: 'item', itemId: d.itemId, title: true };
    return { reason: p.attr === 'state' ? 'Le statut se change depuis la fiche de l’élément.' : 'La référence d’un élément est stable et ne se modifie pas.' };
  }

  protected applicability(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    d: Omit<Divergence, 'applicable' | 'notApplicableReason'>,
  ): { applicable: boolean; notApplicableReason: string | null } {
    if (c.project.status !== 'active') return { applicable: false, notApplicableReason: 'Le projet est clôturé ou archivé : ses données ne se modifient plus.' };
    if (this.s.handedBack(c.project.id)) return { applicable: false, notApplicableReason: 'Le projet a été rendu depuis ce poste : ses données ne s’y modifient plus.' };
    const t = this.writeTarget(c, bindings, d);
    if ('reason' in t) return { applicable: false, notApplicableReason: t.reason };
    if (t.field) {
      const parsed = parseDocumentValue(t.field, d.documentValue);
      if ('issue' in parsed) return { applicable: false, notApplicableReason: parsed.issue };
    } else if (d.documentValue === null || d.documentValue.trim() === '') {
      return { applicable: false, notApplicableReason: 'La valeur du document est vide : ce champ est obligatoire.' };
    }
    return { applicable: true, notApplicableReason: null };
  }

  applyDivergence(documentId: string, versionId: string, key: string): { divergences: DivergenceReport; issues: Issue[] } {
    this.s.tx(() => {
      const { report, fileRefusal } = this.divergenceReport(documentId, versionId);
      // Version altérée ou illisible : refus explicite, jamais « écart introuvable » (aucune valeur n'en est reportée).
      if (fileRefusal) throw fileRefusal;
      const c = this.docContext(documentId);
      const rows = this.versionRows(documentId);
      const base = rows.find((r) => Number(r.version) === report.baseVersion);
      const bindings = parseJson<Binding[]>(base?.bindings, []);
      const d = report.divergences.find((x) => x.key === key);
      if (!d) throw new PosError('NOT_FOUND', 'Cet écart n’existe plus (données ou document déjà alignés).', { key });
      if (!d.applicable) throw new PosError('VALIDATION', d.notApplicableReason ?? 'Cette valeur ne peut pas être reportée.');
      const t = this.writeTarget(c, bindings, d);
      if ('reason' in t) throw new PosError('VALIDATION', t.reason);
      let value: FieldValue = d.documentValue;
      if (t.field) {
        const parsed = parseDocumentValue(t.field, d.documentValue);
        if ('issue' in parsed) throw new PosError('VALIDATION', parsed.issue);
        value = parsed.value;
      }
      if (t.kind === 'project') {
        const project = this.s.projects.get(c.project.id);
        if (t.field) this.s.projects.update({ id: project.id, rev: project.rev, fields: { [t.field.key]: value } });
        else if (t.attr === 'name') this.s.projects.update({ id: project.id, rev: project.rev, name: String(value ?? '').trim() });
        else this.s.projects.update({ id: project.id, rev: project.rev, description: String(value ?? '') });
      } else {
        const item = this.s.items.get(t.itemId);
        // D-1493 : les lignes que la personne n'a pas changées gardent leur mise en forme.
        if (t.field && t.marked && typeof value === 'string') value = marksBack(value, String(item.fields[t.field.key] ?? ''));
        if (t.field) this.s.items.update({ id: item.id, rev: item.rev, fields: { [t.field.key]: value } });
        else this.s.items.update({ id: item.id, rev: item.rev, title: String(value ?? '').trim() });
      }
      this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'divergence_applied', `Valeur du document v${report.version} reportée dans la donnée de référence : ${d.label} (${d.provenance})`, {
        ref: c.item.ref,
        version: report.version,
        key,
        from: d.referenceValue,
        to: d.documentValue,
      });
    });
    return { divergences: this.divergences(documentId, versionId), issues: [] };
  }
}
