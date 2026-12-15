/**
 * Documents — reprise de valeurs d'un autre document et divergences avec la donnée de référence (US-053).
 */
import type { Binding, Divergence, DivergenceReport, TemplateSlot } from '../../../core/contracts/api/documents';
import type { FieldValue, FieldValues, Item, Project } from '../../../core/contracts/entities';
import { type Issue, PosError } from '../../../core/contracts/errors';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { buildRenderModel, parseColumn, parseDerivedSource, parseDocumentValue, parseSource, PHASES_LIST, sameText, valueKey, type BuiltModel } from '../../../core/documents/sources';
import type { ReadControl } from '../../../core/documents/wordml';
import { findType } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { adapterFor } from './adapters';
import { whereMissing } from './folder';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { generationStartValues } from '../../../core/documents/generation-fields';
import { checkOtherProjectSource, OTHER_PROJECT_NOTE, planFields, planSlots, REUSE_LIMITS, slotsAvailability, UNSAVED_SOURCE_NOTE, unsavedCopySentence, type CarryOverTrace, type CarryOverValue } from '../../../core/documents/reuse';
import { normalizeFieldValue } from '../../../core/domain/fields';
import type { ReusePlan, ReuseSourceProject, ReuseSources } from '../../../core/contracts/api/documents';
import { type CarryOverParam, DOCUMENT_ENTITY, REUSE_SOURCE_LIMITS, type ReferenceValues, projectDeletedAt, restrictionMap, storedRestriction } from './service-support';
import { DocumentNative } from './service-native';
import { storedMerge } from '../../../core/documents/merge-list';

/** Couche de la reprise et des divergences du service des documents (voir `service.ts`). */
export abstract class DocumentReuse extends DocumentNative {
  divergences(documentId: string, versionId?: string): DivergenceReport {
    return this.divergenceReport(documentId, versionId).report;
  }

  /* ============================================================ Reprise des valeurs d'un document (B3) */

  /**
   * Vérifie une demande de reprise avant toute écriture et rend ce qu'elle écrira : les textes d'emplacements lus **par le
   * serveur** dans la version d'origine (jamais ceux du client) et la trace (références et libellés, aucune valeur).
   */
  protected prepareCarryOver(p: { projectId: string; templateId: string; templateVersion?: number | undefined; documentId?: string | undefined; fields?: FieldValues | undefined }, c: CarryOverParam): { slotValues: Record<string, string>; trace: CarryOverTrace } {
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
    const plan = this.reusePlan({ projectId: p.projectId, templateId: p.templateId, templateVersion: p.templateVersion, fromDocumentId: c.fromDocumentId, fromVersionId: c.fromVersionId, documentId: p.documentId });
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
   * Le compte de l'appel lit-il cet élément ? Même décision « à blanc » que `assertReadsEveryUsedItem` (`items.get`, aucune
   * écriture ni trace). Mode individuel : toute lecture accordée.
   */
  protected callerReads(it: Item): boolean {
    const info = this.s.callInfo();
    const actor = this.s.actor;
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    const operation = {
      kind: 'document' as string as WriteCheck['operation']['kind'],
      operationId: info.operationId ?? it.id,
      accountId: actor.id,
      accountName: actor.name,
      label: `Plan de reprise des valeurs du document ${it.ref}`,
    };
    return this.s.checkServiceWrite({
      operation,
      action: 'update',
      method: 'items.get',
      target: { projectId: it.projectId, typeKey: it.typeKey, objectId: it.id, subject: { title: it.title, state: it.state, fields: it.fields } },
    }).allowed;
  }

  /**
   * Le compte de l'appel lit-il ce projet ? Même décision « à blanc » que `callerReads`, pour `projects.get` (précédents :
   * `extensions/reads.ts`, `portfolio/reads.ts`). Mode individuel : toute lecture accordée. Une décision qui échoue vaut
   * « non lu », jamais une exception.
   */
  protected callerReadsProject(project: Project): boolean {
    const info = this.s.callInfo();
    const actor = this.s.actor;
    type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
    try {
      return this.s.checkServiceWrite({
        operation: { kind: 'document' as string as WriteCheck['operation']['kind'], operationId: info.operationId ?? project.id, accountId: actor.id, accountName: actor.name, label: 'Liste des documents d’autres projets à reprendre' },
        action: 'update',
        method: 'projects.get',
        target: { projectId: project.id },
      }).allowed;
    } catch {
      return false;
    }
  }

  /**
   * Documents d'autres projets de la même méthode que le compte peut reprendre (B4). **Lecture seule.** Filtrée ici, jamais
   * par un oracle : un projet n'est listé, avec son nom, que si le compte lit le projet lui-même et au moins un de ses
   * documents ; seuls les documents lus sont rendus. Ordre : filtrer d'abord (projet lu, document lu), borner ensuite ;
   * `more` ne compte que des éléments lus (sinon c'est un oracle d'existence). Un projet clôturé ou archivé est une source
   * valide. Un compte qui lit un document sans lire son projet ne le voit pas ici (il peut le reprendre par identifiant).
   */
  reuseSources(p: { projectId: string }): ReuseSources {
    const target = this.s.projects.get(p.projectId);
    const lim = REUSE_SOURCE_LIMITS;
    let decisions = 0;
    let partial = false;
    const decide = (f: () => boolean): boolean | null => {
      if (decisions >= lim.decisions) {
        partial = true;
        return null;
      }
      decisions += 1;
      return f();
    };
    const projects: ReuseSourceProject[] = [];
    let more = 0;
    const candidates = this.s.projects
      .list()
      .filter((x) => x.id !== target.id && x.methodKey === target.methodKey && !projectDeletedAt(x))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
    for (const candidate of candidates) {
      const readsProject = decide(() => this.callerReadsProject(candidate));
      if (readsProject === null) break;
      if (!readsProject) continue;
      const def = this.s.projects.methodOf(candidate);
      let documents: Item[];
      try {
        documents = this.s.items
          .list({ projectId: candidate.id })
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
        const reads = decide(() => this.callerReads(it));
        if (reads === null) break;
        if (!reads) continue;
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
   * Document d'origine d'une reprise. Aucun oracle : un identifiant inconnu, un document que le compte ne lit pas et un
   * élément qui n'existe pas donnent le même refus. Les refus clairs ne sont dits qu'à qui lit le document. Même projet :
   * ordre de B3 (supprimé, puis type) ; autre projet : pas un document, supprimé, projet supprimé, méthode.
   */
  protected reuseSource(documentId: string, target: Project): ReturnType<DocumentReuse['docContext']> {
    const notFound = () => new PosError('NOT_FOUND', 'Document d’origine introuvable.');
    let item: Item;
    try {
      item = this.s.items.get(documentId);
    } catch (e) {
      throw PosError.is(e) ? notFound() : e;
    }
    if (!this.callerReads(item)) throw notFound();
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
   * Plan de reprise : ce qui serait repris du document d'origine pour générer depuis un modèle. **Lecture seule** : rien
   * n'est écrit, ni ligne, ni fichier, ni événement. Mêmes droits que la génération (`assertReadsEveryUsedItem` sur le
   * modèle cible, appelé tel quel) ; la lecture du document d'origine est décidée ici. Les valeurs saisies dans le fichier
   * viennent de `divergenceReport` (une seule relecture, comparateur non copié) ; leur disponibilité est décidée d'après la
   * lignée de la version, jamais d'après le résultat des écarts (une version importée dirait « retiré » partout).
   */
  reusePlan(p: { projectId: string; templateId: string; templateVersion?: number | undefined; fromDocumentId: string; fromVersionId?: string | undefined; documentId?: string | undefined }): ReusePlan {
    const t = this.templateRow(p.templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    this.requireAssociation(t, 'générer un document');
    const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
    const tv = p.templateVersion ? published.find((v) => Number(v.version) === p.templateVersion) : published[published.length - 1];
    if (!tv) {
      throw new PosError('VALIDATION', p.templateVersion ? `Le modèle « ${t.name} » n’a pas de version publiée ${p.templateVersion}.` : `Le modèle « ${t.name} » n’a aucune version publiée.`);
    }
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
    // Mêmes droits que la génération : celui qui ne lit pas tout ce que lit le modèle cible n'a pas de plan.
    this.assertReadsEveryUsedItem(bindings, this.dataContext(project, def, type, mode === 'previous' ? src.item : null, null));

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
    if (this.workingStatus(src.details, latest, false) === 'modified') {
      if (mode === 'previous') throw new PosError('VALIDATION', unsavedCopySentence(Number(latest.version) + 1));
      notes.push(UNSAVED_SOURCE_NOTE);
    }
    let readsBack = false;
    try {
      readsBack = adapterFor(row.relative_path).readsBack;
    } catch {
      // Format inconnu de ce poste : valeurs du fichier non relues.
    }
    let availability = slotsAvailability(rows.map((r) => ({ version: Number(r.version), source: r.source })), Number(row.version), readsBack);
    let divergences: Divergence[] = [];
    let sourceBindings: Binding[] = [];
    if (availability.available) {
      const report = this.divergenceReport(src.item.id, row.id).report;
      if (report.unavailable !== null) availability = { available: false, reason: report.unavailable };
      else {
        divergences = report.divergences;
        const base = rows.filter((r) => r.source === 'generated' && Number(r.version) <= Number(row.version)).pop();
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
   * Écarts entre une version et les données de référence. Les valeurs sont relues dans le fichier de la version après
   * contrôle de ses octets (jamais une empreinte mémorisée) : une version altérée ou illisible ne fournit aucune valeur à
   * comparer ni à reporter dans les données (`fileRefusal`, levé par `applyDivergence`). Le contrôle précède la lecture
   * par l'adaptateur, qui relit le chemin : même intervalle résiduel que l'aperçu d'une version (`previewFile`).
   */
  protected divergenceReport(documentId: string, versionId?: string): { report: DivergenceReport; fileRefusal: PosError | null } {
    const DERIVED_UNAVAILABLE = 'Valeur actuelle indisponible : ce compte ne lit pas cette donnée du projet.';
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    const target = versionId ? rows.find((r) => r.id === versionId) : rows[rows.length - 1];
    if (!target) {
      if (versionId) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
      return { report: { documentId, versionId: '', version: 0, baseVersion: null, divergences: [], unavailable: 'Ce document n’a encore aucune version.' }, fileRefusal: null };
    }
    const head = { documentId, versionId: target.id, version: Number(target.version) };
    const base = rows.filter((r) => r.source === 'generated' && Number(r.version) <= Number(target.version)).pop();
    if (!base || !base.bindings || !base.reference_values) {
      return { report: { ...head, baseVersion: null, divergences: [], unavailable: 'Cette version n’est pas issue d’un modèle : aucune donnée de référence à comparer.' }, fileRefusal: null };
    }
    const unavailable = (message: string, fileRefusal: PosError | null = null) => ({ report: { ...head, baseVersion: Number(base.version), divergences: [], unavailable: message }, fileRefusal });
    let controls: ReadControl[];
    try {
      const adapter = adapterFor(target.relative_path);
      // Format sans relecture des valeurs générées (mission 2 de L) : dit, jamais des divergences inventées.
      if (!adapter.readsBack) {
        return unavailable(`La relecture des valeurs d’un document ${adapter.outputExtension} n’est pas prise en charge : une présentation ne reçoit aucun repère fiable pour retrouver les valeurs après une modification dans son éditeur, et deviner les valeurs inventerait des écarts. Comparez le document avec les données dans son éditeur, ou régénérez-le depuis le modèle pour reprendre les données actuelles.`);
      }
      const path = this.abs(target.relative_path);
      const check = this.checkFile(path, target, false);
      if (check === 'different') {
        const message = `Le fichier de la version ${target.version} a été altéré sur le disque : il ne correspond plus à son empreinte ; aucune de ses valeurs n’est comparée ni reportée.`;
        return unavailable(message, new PosError('WORKSPACE_INVALID', message, { path }));
      }
      if (check !== 'same') {
        const message = `Le fichier de la version ${target.version} est ${check === 'missing' ? 'introuvable' : 'illisible'} ${whereMissing(this.s.db)} : aucune de ses valeurs n’est comparée ni reportée.`;
        return unavailable(message, new PosError('NOT_FOUND', message, { path }));
      }
      controls = adapter.read(path).controls;
    } catch (e) {
      return unavailable(`Le fichier de la version ${target.version} n’a pas pu être relu : ${e instanceof Error ? e.message : String(e)}`);
    }
    const baseSlots = base.template_version_id ? this.s.db.get<{ slots: string }>('SELECT slots FROM document_template_versions WHERE id = ?', base.template_version_id) : undefined;
    const bindings = baseSlots ? keptBindings(parseJson<Binding[]>(base.bindings, []), parseJson<TemplateSlot[]>(baseSlots.slots, [])) : parseJson<Binding[]>(base.bindings, []);
    const generated = parseJson<ReferenceValues>(base.reference_values, {});
    // Même restriction que la génération de la version de base (BAO-14) : aucun élément hors restriction n'est une ligne « ajoutée ».
    const ctx = this.dataContext(c.project, c.def, c.type, c.item, Number(target.version), restrictionMap(storedRestriction(base.report)));
    const current = buildRenderModel(bindings, ctx);
    // BAO-13 étape 2 (règle des fuites D-267) : étapes, nombres ou totaux du budget que le compte de l'appel ne lit pas
    // (`dataContext` les rend `null`) — aucune valeur actuelle n'est rendue : la valeur de la génération (contenu du
    // document, déjà lu) tient lieu de valeur actuelle pour la comparaison, qui ne garde donc que les changements faits
    // dans le document ; la valeur de référence rendue est vide et dite « indisponible ». Aucune ligne ajoutée ni retirée.
    const withheld = new Set<string>();
    for (const b of bindings) {
      const scope = b.kind === 'list' ? (b.typeKey === PHASES_LIST ? 'phases' : null) : (parseDerivedSource(b.source)?.scope ?? null);
      if (!scope) continue;
      const unread = scope === 'phases' ? ctx.phases?.() === null : scope === 'stats' ? ctx.counts?.() === null : ctx.budget?.() === null;
      if (!unread) continue;
      withheld.add(b.slot);
      const keys = Object.keys(generated).filter((k) => k === b.slot || k.startsWith(`${b.slot}[`));
      for (const k of Object.keys(current.values)) if (k === b.slot || k.startsWith(`${b.slot}[`)) delete current.values[k];
      for (const k of keys) current.values[k] = { ...generated[k]!, provenance: DERIVED_UNAVAILABLE };
      if (b.kind === 'list') current.rows[b.slot] = [...new Set(keys.filter((k) => k !== b.slot).map((k) => k.slice(b.slot.length + 1, k.indexOf(']'))))];
    }
    const divergences = this.compare(c, bindings, generated, current, controls).map((d) => (withheld.has(d.slot) ? { ...d, referenceValue: null, provenance: DERIVED_UNAVAILABLE } : d));
    return { report: { ...head, baseVersion: Number(base.version), divergences, unavailable: null }, fileRefusal: null };
  }

  protected compare(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    generated: ReferenceValues,
    current: BuiltModel,
    controls: ReadControl[],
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
      docValues.get(key)!.push(ctl.text);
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
        const docs = docValues.get(b.slot);
        const base = { key: b.slot, slot: b.slot, rowKey: null, column: null, label: b.label || b.slot, source: b.source };
        if (!docs) {
          push({ ...base, kind: 'removed_from_document', provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? null, documentValue: null, referenceValue: cur?.text ?? null, generatedValue: gen.text });
          continue;
        }
        const doc = docs.find((d) => !sameText(d, gen.text)) ?? docs[0]!;
        const kind = this.kindOf(doc, gen.text, cur?.text ?? null);
        if (kind) push({ ...base, kind, provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? null, documentValue: doc, referenceValue: cur?.text ?? null, generatedValue: gen.text });
        continue;
      }
      // Listes : lignes générées, lignes actuelles, lignes présentes dans le document.
      const genRows = [...new Set(Object.keys(generated).filter((k) => k.startsWith(`${b.slot}[`)).map((k) => k.slice(b.slot.length + 1, k.indexOf(']'))))];
      const curRows = current.rows[b.slot] ?? [];
      const inDoc = docRows.get(b.slot) ?? new Set<string>();
      const itemOf = (ref: string) => this.s.items.list({ projectId: c.project.id }).find((i) => i.ref === ref && i.typeKey === b.typeKey) ?? null;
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
          const docs = docValues.get(key);
          const base = { key, slot: b.slot, rowKey: ref, column: col.column, label: cur?.label ?? gen.label, source: col.source };
          if (!docs) {
            push({ ...base, kind: 'removed_from_document', provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? gen.itemId, documentValue: null, referenceValue: cur?.text ?? null, generatedValue: gen.text });
            continue;
          }
          const doc = docs.find((d) => !sameText(d, gen.text)) ?? docs[0]!;
          const kind = this.kindOf(doc, gen.text, cur?.text ?? null);
          if (kind) push({ ...base, kind, provenance: cur?.provenance ?? gen.provenance, itemId: cur?.itemId ?? gen.itemId, documentValue: doc, referenceValue: cur?.text ?? null, generatedValue: gen.text });
        }
      }
    }
    return out;
  }

  protected kindOf(doc: string | null, gen: string | null, cur: string | null): Divergence['kind'] | null {
    const docChanged = !sameText(doc, gen);
    const dataChanged = !sameText(cur, gen);
    if (!docChanged && !dataChanged) return null;
    if (docChanged && !dataChanged) return 'document_changed';
    if (!docChanged && dataChanged) return 'data_changed';
    return sameText(doc, cur) ? null : 'both_changed';
  }

  /** Cible d'écriture d'une divergence (donnée de référence modifiable), ou raison du refus. */
  protected writeTarget(
    c: { item: Item; project: Project; def: MethodDefinition; type: ObjectTypeDef },
    bindings: Binding[],
    d: Pick<Divergence, 'slot' | 'rowKey' | 'column' | 'kind' | 'itemId'>,
  ): { kind: 'project'; attr?: 'name' | 'description'; field?: FieldDef } | { kind: 'item'; itemId: string; title?: true; field?: FieldDef } | { reason: string } {
    if (d.kind !== 'document_changed' && d.kind !== 'both_changed') {
      return { reason: d.kind === 'data_changed' ? 'La donnée de référence a évolué : régénérez le document pour la reprendre.' : 'Écart structurel : régénérez le document ou modifiez la donnée depuis sa fiche.' };
    }
    const b = bindings.find((x) => x.slot === d.slot);
    if (!b) return { reason: 'Correspondance introuvable.' };
    if (b.kind === 'scalar') {
      const p = parseSource(b.source);
      if (!p || p.scope === 'generation') return { reason: 'Donnée de génération : elle ne se modifie pas.' };
      if (p.scope === 'project') {
        if ('field' in p) {
          const f = c.def.projectFields.find((x) => x.key === p.field);
          return f ? { kind: 'project', field: f } : { reason: 'Ce champ n’existe plus dans la méthode du projet.' };
        }
        if (p.attr === 'name' || p.attr === 'description') return { kind: 'project', attr: p.attr };
        return { reason: p.attr === 'method' ? 'La méthode du projet se change par une migration.' : 'Le code du projet se modifie depuis la fiche du projet.' };
      }
      if ('field' in p) {
        const f = c.type.fields.find((x) => x.key === p.field);
        return f ? { kind: 'item', itemId: c.item.id, field: f } : { reason: 'Ce champ n’existe plus dans le type de document.' };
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
      return f ? { kind: 'item', itemId: d.itemId, field: f } : { reason: 'Ce champ n’existe plus dans la méthode du projet.' };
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
      const base = rows.filter((r) => r.source === 'generated' && Number(r.version) <= report.version).pop();
      const bindings = parseJson<Binding[]>(base?.bindings, []);
      // Report hors du document lui-même — fiche du projet (champ, nom, description) ou autre objet listé (chantier
      // `fuites-preparation-divergences`) : l'appel n'est contrôlé que sur le document, et la permission de l'écrire ne
      // vaut pas celle d'écrire le projet ou cet objet. L'écriture du noyau passe donc par la décision d'accès des
      // écritures (`runServiceOperation`, la décision du module `access` : `projects.update` ou `items.update` sur la
      // cible réelle, pour le compte de l'appel, ou son auteur au rejeu) — en mode individuel, toujours accordée. Refus :
      // `FORBIDDEN` lisible, sans nom de projet ni valeurs de la fiche (les détails du noyau portent la fiche entière) ;
      // la transaction est annulée, rien n'est écrit. Le report dans un champ du document lui-même reste couvert par
      // l'écriture du document (comportement inchangé).
      // Nature « document » : absente de `ServiceOperationKind` (contrat de la coordination, point ouvert) ; la décision
      // ne s'en sert que pour le libellé de son message, remplacé ici par celui du module.
      const actor = this.s.actor;
      const operation = {
        kind: 'document' as string as Parameters<WorkspaceSession['runServiceOperation']>[0]['kind'],
        operationId: this.s.callInfo().operationId ?? c.item.id,
        accountId: actor.id,
        accountName: actor.name,
        label: `Report d’un écart du document ${c.item.ref}`,
      };
      // Troisième tour : un élément listé doit être lisible **et** modifiable — même message pour l'une ou l'autre
      // permission manquante, et pour un élément introuvable (aucune existence n'est dite). Quatrième tour : la fiche du
      // projet aussi (« Lire un projet » et « Modifier un projet »), même message.
      const refusal = (where: string, capability: string) =>
        new PosError(
          'FORBIDDEN',
          `Report refusé : cette valeur irait dans ${where}, que le compte « ${actor.name} » ne peut pas à la fois lire et modifier — la permission d’écrire le document ne suffit pas. Demandez cette permission à une personne qui gère les droits de l’espace, ou modifiez la donnée depuis sa fiche.`,
          { capability, reason: 'divergence_target', key },
        );
      // Second tour : ce contrôle passe **avant** l'existence et l'applicabilité de l'écart. Sinon, la réponse (« écart
      // introuvable », « écart structurel », « la donnée a évolué ») dirait à un compte qui ne peut pas modifier un élément
      // listé — et souvent ne le lit pas : `filterResult` en retire les lignes — si cet élément existe et si sa valeur a
      // changé depuis la génération, en essayant des clés. La destination est déduite des correspondances de la
      // génération et de la clé seules (`destination`), décidée « à blanc » (`checkServiceWrite`, aucune écriture)
      // comme un appel direct de `projects.update` ou `items.update` sur elle ; refus : même message pour toute ligne de
      // cet élément, qu'elle existe ou non. L'écriture reste décidée ensuite sur ses valeurs finales (`onBehalf`).
      type WriteCheck = Parameters<WorkspaceSession['checkServiceWrite']>[0];
      // Liaison de la clé, déduite des correspondances de la génération et de la clé seules : correspondance scalaire
      // (`slot`), ou liste et élément listé, désigné par sa référence dans la clé (`liste[REF]` : ligne ;
      // `liste[REF].colonne` : cellule), cherché comme le fait la comparaison (`null` : introuvable).
      const scalar = bindings.find((b): b is Extract<Binding, { kind: 'scalar' }> => b.kind === 'scalar' && b.slot === key) ?? null;
      const listed = ((): { binding: Extract<Binding, { kind: 'list' }>; ref: string; item: Item | null; column: string | null } | null => {
        if (scalar) return null;
        for (const b of bindings) {
          if (b.kind !== 'list' || !key.startsWith(`${b.slot}[`)) continue;
          const end = key.indexOf(']', b.slot.length + 1);
          if (end < 0) continue;
          const ref = key.slice(b.slot.length + 1, end);
          const item = this.s.items.list({ projectId: c.project.id }).find((i) => i.ref === ref && i.typeKey === b.typeKey) ?? null;
          return { binding: b, ref, item, column: key[end + 1] === '.' ? key.slice(end + 2) : null };
        }
        return null;
      })();
      // Destination du report d'une clé : fiche du projet (liaison de portée projet : champ, nom, description, et aussi
      // code et méthode, non reportables) ou élément listé ; élément introuvable : décidé sur le type listé dans le projet
      // (aucune existence n'est dite). `null` : le document lui-même, une donnée de génération, une clé sans
      // correspondance.
      // Troisième tour : un élément listé est aussi décidé en lecture (`items.get`) — sans elle, la réponse (« écart
      // introuvable » contre « écart structurel ») dirait à un compte qui modifie tout le type listé sans le lire qu'un
      // élément illisible existe. Introuvable : lecture décidée sur le type listé dans le projet, sans objet ni valeurs —
      // seule une lecture sans condition de tous les éléments de ce type dans ce projet (type, projet ou espace) la
      // couvre ; ce compte connaît alors l'existence de chacun, et reçoit « écart introuvable » comme avant.
      // Quatrième tour : la fiche du projet est de même décidée en lecture (`projects.get`). Sans elle, un compte qui
      // modifie le projet sans le lire apprenait par la réponse (« écart introuvable », « la donnée a évolué ») ce que
      // vaut la fiche, et pouvait l'essayer en écrivant une valeur devinée dans le document (option prudente : un report
      // dans la fiche exige les deux permissions, comme pour un élément listé ; le compte garde « Modifier un projet »
      // depuis la fiche — point ouvert « écriture sans lecture »).
      const destination: { capability: string; read: string; target: WriteCheck['target']; where: string } | null = scalar
        ? parseSource(scalar.source)?.scope === 'project'
          ? { capability: 'projects.update', read: 'projects.get', target: { projectId: c.project.id }, where: 'la fiche du projet' }
          : null
        : listed && listed.item?.id !== c.item.id
          ? {
              capability: 'items.update',
              read: 'items.get',
              target: listed.item
                ? { projectId: listed.item.projectId, typeKey: listed.item.typeKey, objectId: listed.item.id, subject: { title: listed.item.title, state: listed.item.state, fields: listed.item.fields } }
                : { projectId: c.project.id, typeKey: listed.binding.typeKey },
              where: `l’élément « ${listed.ref} » de la liste « ${listed.binding.label || listed.binding.slot} »`,
            }
          : null;
      if (
        destination &&
        (!this.s.checkServiceWrite({ operation, action: 'update', method: destination.capability, target: destination.target }).allowed ||
          !this.s.checkServiceWrite({ operation, action: 'update', method: destination.read, target: destination.target }).allowed)
      ) {
        throw refusal(destination.where, destination.capability);
      }
      // Quatrième tour : champ « référence » dont la valeur actuelle désigne un élément que le compte ne lit pas. Le texte
      // comparé est « réf. — titre » de cet élément : la réponse (« écart introuvable » si la valeur du document l'égale,
      // « la donnée a évolué », « référence un objet » sinon) dirait son titre à un rédacteur du document, qui pourrait
      // l'essayer en écrivant une valeur devinée dans le document. Même refus, avant l'existence et l'applicabilité de
      // l'écart, quelle que soit la valeur du document. La décision ne dépend que de la valeur brute — l'identifiant
      // désigné par le champ de la fiche (lue : contrôle ci-dessus), du document ou de l'élément listé (lu et modifiable :
      // contrôle ci-dessus) — et des permissions du compte : celle d'un appel direct de `items.get` sur cet élément
      // (décision du module `access`, permissions dérivées comprises ; toujours accordée en mode individuel), jamais du
      // texte rendu (même règle que le filtrage des écarts, `filterResult`). Désigné lisible, ou champ vide : réponses du
      // module, inchangées — dont l'effacement d'une référence vidée dans le document.
      // Élément désigné supprimé : décidé sur sa ligne, comme `items.get`. Identifiant inconnu : cible non résolue, comme
      // `items.get` (seule une lecture de tout l'espace la couvre) — même refus que pour un élément illisible : la réponse
      // ne dit pas lequel existe.
      const designated = ((): { field: FieldDef; id: string } | null => {
        let field: FieldDef | undefined;
        let raw: FieldValue | undefined;
        if (scalar) {
          const p = parseSource(scalar.source);
          if (!p || !('field' in p)) return null;
          if (p.scope === 'project') {
            field = c.def.projectFields.find((f) => f.key === p.field);
            raw = c.project.fields[p.field];
          } else {
            field = c.type.fields.find((f) => f.key === p.field);
            raw = c.item.fields[p.field];
          }
        } else if (listed?.item && listed.column !== null) {
          const col = listed.binding.columns.find((x) => x.column === listed.column);
          const p = col ? parseColumn(col.source) : null;
          if (!p || !('field' in p)) return null;
          field = findType(c.def, listed.binding.typeKey)?.fields.find((f) => f.key === p.field);
          raw = listed.item.fields[p.field];
        }
        return field?.type === 'reference' && typeof raw === 'string' && raw !== '' ? { field, id: raw } : null;
      })();
      if (designated) {
        let found: Item | null = null;
        try {
          found = this.s.items.get(designated.id);
        } catch (e) {
          if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
        }
        const target: WriteCheck['target'] = found
          ? { projectId: found.projectId, typeKey: found.typeKey, objectId: found.id, subject: { title: found.title, state: found.state, fields: found.fields } }
          : { projectId: null, objectId: designated.id };
        if (!this.s.checkServiceWrite({ operation, action: 'update', method: 'items.get', target }).allowed) {
          throw new PosError(
            'FORBIDDEN',
            `Report refusé : « ${designated.field.label} » désigne un élément que le compte « ${actor.name} » ne peut pas lire — sa valeur actuelle n’est ni comparée ni reportée. Modifiez ce champ depuis sa fiche, ou demandez la permission de lire cet élément à une personne qui gère les droits de l’espace.`,
            { capability: 'items.get', reason: 'divergence_reference', key },
          );
        }
      }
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
      const onBehalf = (where: string, capability: string, write: () => void) => {
        try {
          this.s.runServiceOperation(operation, write);
        } catch (e) {
          if (!PosError.is(e) || e.code !== 'FORBIDDEN' || (e.details as { operation?: unknown } | null)?.operation !== operation) throw e;
          throw refusal(where, capability);
        }
      };
      if (t.kind === 'project') {
        const project = this.s.projects.get(c.project.id);
        onBehalf('la fiche du projet', 'projects.update', () => {
          if (t.field) this.s.projects.update({ id: project.id, rev: project.rev, fields: { [t.field.key]: value } });
          else if (t.attr === 'name') this.s.projects.update({ id: project.id, rev: project.rev, name: String(value ?? '').trim() });
          else this.s.projects.update({ id: project.id, rev: project.rev, description: String(value ?? '') });
        });
      } else {
        const item = this.s.items.get(t.itemId);
        const write = () => {
          if (t.field) this.s.items.update({ id: item.id, rev: item.rev, fields: { [t.field.key]: value } });
          else this.s.items.update({ id: item.id, rev: item.rev, title: String(value ?? '').trim() });
        };
        if (item.id === c.item.id) write();
        else onBehalf(`l’élément ${item.ref}`, 'items.update', write);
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
