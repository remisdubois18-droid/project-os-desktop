/**
 * Service des extensions déclaratives (UC-38).
 *
 * - `inspect` : lit l'archive choisie (copie en mémoire, empreinte), contrôle le manifeste, la compatibilité et les
 *   empreintes, puis fait inspecter chaque contribution par son responsable : packs par `studio.readPack`, modèles par
 *   `documents.inspectFile` (fichiers extraits dans un dossier temporaire hors de l'espace). Rien n'est écrit dans
 *   l'espace.
 * - `install` : refait l'inspection ; refus si le fichier a changé depuis (empreinte) ou si un constat est bloquant.
 *   Méthodes importées UNIQUEMENT par `studio.importPack` (versions immuables, aucun remplacement), modèles versés dans
 *   la bibliothèque de l'espace par `documents.importTemplate` (métadonnées identifiantes retirées, sans association). Chaque contribution
 *   installée est enregistrée avec son origine ; la même version réinstallée ne crée aucun doublon.
 * - `disable` / `enable` : `methods.deprecate` / `methods.reinstate` et archivage des modèles
 *   (`documents.updateTemplate`), seulement pour ce que l'extension a apporté et qu'elle a elle-même mis hors service.
 * - `uninstall` : l'extension est marquée désinstallée ; aucune méthode, version, modèle ni donnée n'est retiré.
 * - `create` : packs par `studio.exportPack`, fichiers de modèles par `documents.exportTemplateFile` (retrait des
 *   métadonnées identifiantes par l'adaptateur de D), archive par l'utilitaire ZIP partagé.
 *
 * Extensions à code (R-17, R-29 ; lot X2, ADR-N1 à N4 de la fiche du chantier N) : signature vérifiée à l'inspection
 * (`signature.ts`) et politique de l'espace ; installation sur accord explicite des permissions (portée comprise) et,
 * pour une extension non signée, sur consentement ; exécution uniquement par l'hôte isolé branché par le processus
 * principal (`host-port.ts`), sinon échec explicite ; courtier en lecture seule (`broker.ts`) ; exécutions et appels
 * tracés ; retrait d'un accord, désactivation, désinstallation et « Arrêter » détruisent les exécutions en cours.
 *
 * Les autres modules sont appelés par l'API (`app.call`), jamais importés (frontières d'architecture).
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts`) → inspection, installation, politique et accords
 * (`service-install.ts`) → ce fichier (planification, exécutions, panneaux, journal d'activité, création d'une
 * extension). Aides sans état : `service-support.ts`.
 */
import { parseGrantScope } from './grant-scope';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExtensionContributionDecl, ExtensionCallRecord, ExtensionAppliedWrites, ExtensionPanelPlacement, ExtensionPanelView, ExtensionManifest, ExtensionRunOutcome, ExtensionRunRecord, IsolationReport } from '../../../core/contracts/api/extensions';
import { PosError } from '../../../core/contracts/errors';
import { METHOD_FORMAT, METHOD_FORMAT_VERSION, METHOD_FORMAT_VERSION_MAX } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { scopeCovers } from '../../../core/extensions/scope';
import { withinCeiling } from './ceiling';
import { avoidReservedName } from '../../../core/domain/archive-paths';
import { plural, slugify } from '../../../core/domain/text';
import { EXTENSION_FORMAT, EXTENSION_FORMAT_VERSION, EXTENSION_MANIFEST_FILE, EXTENSION_MAX_BYTES, CONTRIBUTION_FILES, DEFAULT_RUN_LIMITS, panelDescriptionSchema, panelElementCount, panelLinkedItems, panelValuesProblem, type PanelDescription, EXTENSION_CODE_MAX_BYTES, capabilityPermission, checkPlannedEntries, uniqueContributionIds, checkNewManifestFields, normalizeAppVersion, parseManifest, serializeManifest, type PlannedEntry } from '../../../core/extensions';
import { METHOD_PACK_FORMAT, METHOD_PACK_FORMAT_VERSION, METHOD_PACK_FORMAT_VERSION_MAX, METHOD_PACK_MAX_BYTES, buildPack, serializePack } from '../../../core/studio/pack';
import { METHOD_WRITE_LIMITS } from '../../../core/domain/method-validation';
import { jsonByteLength } from '../../../core/contracts/api/common';
import { copyExportFile, prepareExportTarget, type ExportWritten } from '../../util/export-target';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { ZipReader, ZipWriter } from '../../util/zip';
import { workspacePaths } from '../../workspace/layout';
import { RunBroker } from './broker';
import { parseGrantHosts } from './grant-hosts';
import { codeRuleFor } from './code-rule';
import { readDecider, UNKNOWN_TARGET_ID, type ReadDecider } from './reads';
import { callDesignation, type CallDesignation } from './call-targets';
import { type CallRow, EXTENSION_ENTITY, EXTENSION_PATH_EXAMPLE, type ExtensionRow, type GrantRow, NEUTRAL_CALL_CAPABILITY, NEUTRAL_CALL_MESSAGE, NEUTRAL_CALL_TARGET, NEUTRAL_RUN_MESSAGE, type PanelEntry, type RunRow, addMinutes, message, safeRunMessage, storedSignature, technicalDetail } from './service-support';
import { ExtensionInstall } from './service-install';


export class ExtensionService extends ExtensionInstall {
  /**
   * Code de la version courante, vérifié : copie conservée dans l'espace conforme à l'empreinte enregistrée à
   * l'installation (paquet altéré depuis : refus), fichier de code conforme à son empreinte déclarée.
   */
  private loadCode(r: ExtensionRow, manifest: ExtensionManifest): string {
    const v = this.versionRows(r.id).find((x) => x.version === r.current_version)!;
    const altered = () => new PosError('VALIDATION', 'Le paquet de l’extension conservé dans l’espace a été modifié ou est illisible depuis son installation : exécution refusée. Réinstallez l’extension depuis son fichier.');
    if (!v.stored_path) throw altered();
    const abs = join(workspacePaths(this.s.info.directory).files, v.stored_path);
    let bytes: Buffer;
    try {
      bytes = readFileSync(abs);
    } catch {
      throw altered();
    }
    if (sha256(bytes) !== v.sha256) throw altered();
    const tmp = mkdtempSync(join(tmpdir(), 'pos-extension-run-'));
    try {
      const copy = join(tmp, 'archive.zip');
      writeFileSync(copy, bytes);
      const zip = ZipReader.open(copy);
      try {
        const entry = zip.find(manifest.execution!.entry);
        if (!entry || entry.size > EXTENSION_CODE_MAX_BYTES) throw altered();
        const code = zip.read(entry);
        if (sha256(code) !== manifest.execution!.sha256) throw altered();
        return code.toString('utf8');
      } finally {
        zip.close();
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  /**
   * Échéances des exécutions planifiées (mission 3, ADR-N7), vérifiées pendant que l'application est ouverte (appelé par
   * le planificateur, `scheduler.ts`). Pour chaque accord `schedule` en vigueur et échu : prochaine échéance fixée à
   * maintenant + intervalle (aucun rattrapage) ; exécution lancée par le dispatcher (contrôle d'accès du compte) si le
   * compte actif est celui qui a accordé la planification, que l'extension est active et qu'aucune de ses exécutions
   * n'est en cours ; sinon, report tracé dans l'historique. Rend les exécutions lancées et les reports.
   */
  async scheduleTick(now: string = this.s.now()): Promise<{ started: string[]; skipped: { extensionId: string; reason: string }[] }> {
    const out = { started: [] as string[], skipped: [] as { extensionId: string; reason: string }[] };
    if (this.ticking || this.s.isClosed) return out;
    this.ticking = true;
    try {
      const rows = this.s.db.all<GrantRow & { next_due_at: string | null }>(
        `SELECT g.*, st.next_due_at FROM extension_grants g LEFT JOIN extension_schedule_state st ON st.grant_id = g.id
         WHERE g.permission = 'schedule' AND g.revoked_at IS NULL ORDER BY g.granted_at, g.id`,
      );
      const ceiling = this.policy().ceiling;
      const launches: Promise<void>[] = [];
      for (const g of rows) {
        if (g.node !== null) continue;
        const sched = this.grantSchedule(g);
        if (!sched) continue;
        const due = g.next_due_at ?? addMinutes(g.granted_at, sched.everyMinutes);
        if (now < due) continue;
        // Échéance consommée d'abord : un échec ou un report ne relance rien avant l'intervalle suivant.
        this.s.tx(() =>
          this.s.db.run(
            'INSERT INTO extension_schedule_state (grant_id, next_due_at) VALUES (?, ?) ON CONFLICT(grant_id) DO UPDATE SET next_due_at = excluded.next_due_at',
            g.id, addMinutes(now, sched.everyMinutes),
          ),
        );
        const r = this.row(g.extension_id);
        const skip = (reason: string) => {
          out.skipped.push({ extensionId: g.extension_id, reason });
          if (this.s.isClosed) return;
          this.s.tx(() =>
            this.s.record({
              projectId: null,
              entityKind: EXTENSION_ENTITY,
              entityId: g.extension_id,
              action: 'extensions.schedule_skipped',
              data: { summary: `Exécution planifiée de l’extension ${g.extension_id} non lancée : ${reason}`, grantId: g.id, reason },
            }),
          );
        };
        if (!r || r.state !== 'active') continue; // désactivée ou désinstallée : rien (l'accord est retiré à la désinstallation)
        // REV-IA-5 (a) : plateforme où le code est désactivé — report sans créer d'exécution ; une seule trace par accord.
        const codeRefusal = this.codePlatformRefusal();
        if (codeRefusal) {
          out.skipped.push({ extensionId: g.extension_id, reason: codeRefusal });
          if (!this.s.isClosed && !this.platformSkipTraced(g.id)) {
            this.s.tx(() =>
              this.s.record({
                projectId: null,
                entityKind: EXTENSION_ENTITY,
                entityId: g.extension_id,
                action: 'extensions.schedule_skipped',
                data: { summary: `Exécutions planifiées de l’extension ${g.extension_id} non lancées sur ce poste : ${codeRefusal}`, grantId: g.id, reason: codeRefusal, platformDisabled: true },
              }),
            );
          }
          continue;
        }
        if (!withinCeiling(this.s, ceiling, 'schedule', { kind: 'workspace' })) {
          skip('planification hors du plafond des accords de l’espace');
          continue;
        }
        if (g.granted_by_id === null || g.granted_by_id !== this.s.actor.id) {
          skip(`le compte actif (${this.s.actor.name}) n’est pas celui qui a accordé la planification (${g.granted_by})`);
          continue;
        }
        if ([...this.active.values()].some((x) => x.extensionId === g.extension_id)) {
          skip('une exécution de cette extension est déjà en cours');
          continue;
        }
        const marker = { extensionId: g.extension_id, runId: null as string | null };
        out.started.push(g.extension_id);
        launches.push(
          this.scheduledCall
            .run(marker, () => this.app.call('extensions.run', { id: g.extension_id }))
            .then(() => undefined)
            .catch((e: unknown) => {
              // Aucune exécution créée (refus du contrôle d'accès, exécution lancée entre-temps à la main…) : report
              // tracé. Les autres issues sont déjà tracées par l'exécution elle-même (isolation, politique, limites).
              if (marker.runId === null) skip(`refusée : ${message(e)}`);
            }),
        );
      }
      await Promise.all(launches);
      return out;
    } finally {
      this.ticking = false;
    }
  }

  /** Report d'un accord de planification pour la règle de plateforme déjà tracé (une trace au plus par accord). */
  private platformSkipTraced(grantId: string): boolean {
    return (
      this.s.db.get<{ one: number }>(
        "SELECT 1 AS one FROM events WHERE action = 'extensions.schedule_skipped' AND entity_kind = ? AND json_extract(data, '$.grantId') = ? AND json_extract(data, '$.platformDisabled') = 1 LIMIT 1",
        EXTENSION_ENTITY, grantId,
      ) !== undefined
    );
  }

  async run(id: string, input: { projectId?: string | undefined } | undefined): Promise<{ run: ExtensionRunRecord; result: unknown }> {
    return this.runInternal(id, { projectId: input?.projectId ?? null }, null);
  }

  /**
   * Exécution (lancée à la main, planifiée ou depuis un panneau). `panel` : panneau d'où l'exécution est lancée par une
   * personne (`trigger: 'panel'`, ADR-N8) ; sa description est publiée à l'issue `completed` seulement.
   */
  private async runInternal(
    id: string,
    runInput: unknown,
    panel: { placement: ExtensionPanelPlacement; projectId: string | null; accountId: string } | null,
  ): Promise<{ run: ExtensionRunRecord; result: unknown; draft: PanelDescription | null }> {
    const r = this.requireRow(id);
    // REV-IA-5 (a), reprise SEC-2d (C-3, m-3) : la règle de plateforme passe AVANT tout (état, politique) et avant toute
    // inscription : aucune exécution « refusée » n'est créée pour une extension à code sur un poste qui la refuse.
    const codeRefusal = r.state !== 'uninstalled' ? this.codePlatformRefusal() : null;
    if (codeRefusal && this.installedHasCode(r)) throw new PosError('UNSUPPORTED', `Exécution impossible : ${codeRefusal}`);
    if (r.state !== 'active') throw new PosError('VALIDATION', r.state === 'disabled' ? 'Cette extension est désactivée : réactivez-la pour l’exécuter.' : 'Cette extension est désinstallée.');
    const manifest = this.currentManifest(r);
    if (!manifest.execution) throw new PosError('VALIDATION', 'Cette extension n’exécute pas de code : elle apporte seulement du contenu.');
    if (this.disabling.has(id)) throw new PosError('VALIDATION', 'Cette extension est en cours de désactivation : elle n’est pas exécutée.');
    if ([...this.active.values()].some((x) => x.extensionId === id)) throw new PosError('CONFLICT', 'Cette extension est déjà en cours d’exécution.');
    const runId = newId();
    const who = this.s.actor.name;
    // Lancement par la planification : porté par l'appel de `scheduleTick` (passé par le contrôle d'accès), M3-N-5.
    const scheduled = panel ? undefined : this.scheduledCall.getStore();
    const trigger = panel ? 'panel' : scheduled && scheduled.extensionId === id && scheduled.runId === null ? 'schedule' : 'manual';
    if (trigger === 'schedule') scheduled!.runId = runId;
    this.s.tx(() =>
      this.s.db.run(
        "INSERT INTO extension_runs (id, extension_id, version, started_at, started_by, outcome, trigger, node) VALUES (?, ?, ?, ?, ?, 'running', ?, ?)",
        runId, id, r.current_version, this.s.now(), who, trigger, null,
      ),
    );
    // Politique de signature réappliquée à chaque exécution (elle a pu changer depuis l'installation).
    const policyProblem = this.policyViolation(r);
    if (policyProblem) {
      this.finishRun(runId, r, { outcome: 'failed', message: policyProblem, isolation: null }, { calls: 0, refused: 0 });
      throw new PosError('VALIDATION', policyProblem, { runId });
    }
    const { host, status } = codeRuleFor(this.app);
    if (!host || !status.available) {
      // Échec explicite, tracé, sans aucun repli (RC-02 corrigée).
      const message = `Exécution impossible : ${status.reason}`;
      this.finishRun(runId, r, { outcome: 'isolation_unavailable', message, isolation: null }, { calls: 0, refused: 0 });
      throw new PosError('UNSUPPORTED', message, { runId, platform: status.platform });
    }
    let code: string;
    try {
      code = this.loadCode(r, manifest);
    } catch (e) {
      this.finishRun(runId, r, { outcome: 'failed', message: PosError.is(e) ? e.message : 'Code illisible.', isolation: null }, { calls: 0, refused: 0 });
      throw e;
    }
    const limits = { ...DEFAULT_RUN_LIMITS };
    const token = randomBytes(32).toString('hex');
    const actorId = this.s.actor.id;
    const broker = new RunBroker(this.app, this.s, { id: runId, extensionId: id, extensionName: r.name, version: r.current_version, permissions: manifest.permissions, token, limits, actorId, network: manifest.network ?? null, relaysAiOutput: manifest.relaysAiOutput === true, trigger, panel: panel ? { placement: panel.placement, projectId: panel.projectId } : null }, (why) => {
      broker.close(why);
      host.stop(runId, why);
    });
    this.active.set(runId, { runId, extensionId: id, broker });
    // Changement de compte pendant l'exécution : arrêt immédiat (le courtier refuse aussi tout appel suivant).
    const watch = setInterval(() => {
      if (this.s.isClosed || this.s.actor.id !== actorId) {
        broker.close(this.s.isClosed ? 'espace fermé' : 'changement de compte');
        host.stop(runId, this.s.isClosed ? 'espace fermé' : 'changement de compte');
      }
    }, 200);
    let outcome: Awaited<ReturnType<typeof host.run>>;
    try {
      outcome = await host.run(
        { runId, token, extensionId: id, version: r.current_version, code, input: runInput, limits },
        (call, clock) => broker.handle(call, clock),
      );
    } catch (e) {
      outcome = { outcome: 'failed', message: `L’hôte isolé a échoué : ${message(e)}`, isolation: null };
    } finally {
      // Tentatives coupées par l'isolation : tracées au journal de l'exécution (X4-3).
      if (outcome! && (outcome.blockedRequests ?? 0) > 0) broker.traceIsolationBlocked(outcome.blockedRequests!);
      clearInterval(watch);
      broker.close('fin de l’exécution');
      this.active.delete(runId);
    }
    // Message de fin : caractères de contrôle et bidirectionnels du texte de l'extension remplacés (RX-6).
    outcome = { ...outcome, message: safeRunMessage(outcome.message) };
    const record = this.finishRun(runId, r, outcome, broker.counts());
    const draft = outcome.outcome === 'completed' ? broker.panelDraft() : null;
    if (panel) this.publishPanel(r, panel, runId, record, draft);
    if (outcome.outcome === 'isolation_unavailable') throw new PosError('UNSUPPORTED', record.message, { runId, isolation: outcome.isolation });
    return { run: record, result: outcome.outcome === 'completed' ? (outcome.result ?? null) : null, draft };
  }

  /* ------------------------------------------------------------ Panneaux (ui.panel, mission 3, ADR-N8) */

  /** Publication unique par exécution, à l'issue `completed` ; sinon rien publié et l'issue est gardée pour l'affichage. */
  private publishPanel(r: ExtensionRow, panel: { placement: ExtensionPanelPlacement; projectId: string | null; accountId: string }, runId: string, run: ExtensionRunRecord, draft: PanelDescription | null): void {
    if (this.s.isClosed) return;
    const key = this.panelKey(r.id, panel.placement, panel.projectId, panel.accountId);
    this.panelStore.delete(key);
    if (run.outcome !== 'completed' || !draft) {
      this.panelIssues.set(key, { outcome: run.outcome, message: run.outcome === 'completed' ? 'L’exécution n’a décrit aucun panneau.' : run.message });
      return;
    }
    this.panelIssues.delete(key);
    const text = JSON.stringify(draft);
    const entry: PanelEntry = { instanceId: newId(), extensionId: r.id, version: r.current_version, placement: panel.placement, projectId: panel.projectId, accountId: panel.accountId, runId, description: draft, publishedAt: this.s.now() };
    this.panelStore.set(key, entry);
    // Journal : taille, nombre d'éléments, empreinte ; jamais le contenu.
    this.s.tx(() =>
      this.s.record({
        projectId: panel.projectId,
        entityKind: EXTENSION_ENTITY,
        entityId: r.id,
        action: 'extensions.panel_published',
        data: {
          summary: `Panneau de l’extension « ${r.name} » publié (${panel.placement === 'project' ? 'écran du projet' : 'accueil de l’espace'}) : ${plural(panelElementCount(draft), 'élément', 'éléments')}, ${Buffer.byteLength(text, 'utf8')} octets`,
          runId,
          placement: panel.placement,
          elements: panelElementCount(draft),
          bytes: Buffer.byteLength(text, 'utf8'),
          sha256: sha256(Buffer.from(text, 'utf8')),
        },
      }),
    );
  }

  /** Portée de l'accord `ui.panel` couvrant l'emplacement (espace, ou ce projet), dans le plafond ; sinon `null`. */
  private panelGrantCovers(extensionId: string, placement: ExtensionPanelPlacement, projectId: string | null): boolean {
    const ceiling = this.policy().ceiling;
    return this.grantRows(extensionId).some((g) => {
      if (!this.grantHere(g) || g.permission !== 'ui.panel') return false;
      const scope = parseGrantScope(g.scope);
      if (!scope || !withinCeiling(this.s, ceiling, 'ui.panel', scope)) return false;
      return scope.kind === 'workspace' || (placement === 'project' && scope.kind === 'project' && scope.projectId === projectId);
    });
  }

  /** Le compte actif peut-il lire le projet du panneau ? (contrôle d'accès de K par le dispatcher ; ADRN8-2) */
  private async canReadProject(projectId: string | null): Promise<boolean> {
    if (projectId === null) return true;
    try {
      await this.app.call('projects.get', { id: projectId });
      return true;
    } catch (e) {
      if (PosError.is(e) && (e.code === 'FORBIDDEN' || e.code === 'NOT_FOUND')) return false;
      throw e;
    }
  }

  /**
   * La description est-elle toujours valable pour ce compte (version, liens couverts par les accords `data.read` et lus
   * par le compte) ?
   */
  private panelStillValid(r: ExtensionRow, e: PanelEntry): boolean {
    if (e.version !== r.current_version || e.accountId !== this.s.actor.id) return false;
    // Liens seulement si la version demande `data.read` (RX-3).
    const manifest = parseJson<ExtensionManifest | null>(this.versionRows(r.id).find((v) => v.version === r.current_version)?.manifest ?? 'null', null);
    if (panelLinkedItems(e.description).length > 0 && !manifest?.permissions.includes('data.read')) return false;
    const reads = this.grantRows(r.id).flatMap((g) => {
      if (!this.grantHere(g) || g.permission !== 'data.read') return [];
      const scope = parseGrantScope(g.scope);
      return scope && this.grantWithinCeiling(g, this.policy().ceiling) ? [scope] : [];
    });
    // Lecture du compte du panneau (chantier `sec-fuites-modules`, correctif B ; `e.accountId` est le compte actif,
    // vérifié ci-dessus) : décision à blanc, sans trace ; mode individuel : tout est lu.
    const account = readDecider(this.s, 'extension');
    for (const itemId of panelLinkedItems(e.description)) {
      const row = this.s.db.get<{ project_id: string; type_key: string; deleted_at: string | null }>('SELECT project_id, type_key, deleted_at FROM items WHERE id = ?', itemId);
      if (!row || row.deleted_at !== null) return false;
      if (e.placement === 'project' && row.project_id !== e.projectId) return false;
      if (!reads.some((x) => scopeCovers(x, { projectId: row.project_id, typeKey: row.type_key, objectId: itemId }))) return false;
      // Objet que le compte ne lit pas (droits retirés depuis la publication) : même issue qu'un objet supprimé.
      if (!account.item(itemId)) return false;
    }
    return panelDescriptionSchema.safeParse(e.description).success;
  }

  /** Panneaux d'un emplacement pour le compte actif, revérifiés à chaque lecture (ADRN8-1 d, ADRN8-2). */
  async panels(placement: ExtensionPanelPlacement, projectId: string | null): Promise<ExtensionPanelView[]> {
    if (placement === 'project' && !projectId) throw new PosError('VALIDATION', 'Panneau de projet : projet attendu.');
    if (placement === 'workspace') projectId = null;
    // Retrait au changement de compte : ce qui a été produit pour un autre compte est oublié.
    for (const [k, e] of [...this.panelStore]) if (e.accountId !== this.s.actor.id) this.panelStore.delete(k);
    if (!(await this.canReadProject(projectId))) return [];
    const out: ExtensionPanelView[] = [];
    for (const r of this.s.db.all<ExtensionRow>("SELECT * FROM extensions WHERE state = 'active' ORDER BY name COLLATE NOCASE, id")) {
      const view = this.panelView(r, placement, projectId);
      if (view) out.push(view);
    }
    return out;
  }

  private panelView(r: ExtensionRow, placement: ExtensionPanelPlacement, projectId: string | null): ExtensionPanelView | null {
    const manifest = parseJson<ExtensionManifest | null>(this.versionRows(r.id).find((v) => v.version === r.current_version)?.manifest ?? 'null', null);
    if (!manifest?.execution || !manifest.permissions.includes('ui.panel')) return null;
    if (this.policyViolation(r) || !this.panelGrantCovers(r.id, placement, projectId)) return null;
    const key = this.panelKey(r.id, placement, projectId, this.s.actor.id);
    let entry = this.panelStore.get(key) ?? null;
    if (entry && !this.panelStillValid(r, entry)) {
      // Description écartée à la lecture (M3-N-7) : l'écart est dit au panneau, rien n'est affiché.
      this.panelStore.delete(key);
      this.panelIssues.set(key, { outcome: 'completed', message: 'Le panneau affiché n’est plus valable (lien vers un objet supprimé ou hors des accords de lecture, version ou compte changé) : actualisez-le.' });
      entry = null;
    }
    const sig = storedSignature(this.versionRows(r.id).find((v) => v.version === r.current_version)?.signature ?? null);
    // REV-IA-5 (a) : le refus de la plateforme est dit d'emblée au panneau, sans attendre une exécution refusée.
    const platformRefusal = this.codePlatformRefusal();
    const platformIssue = platformRefusal ? { outcome: 'isolation_unavailable' as const, message: `Exécution impossible : ${platformRefusal}` } : null;
    const network = this.grantRows(r.id).filter((g) => this.grantHere(g) && g.permission === 'network.hosts').flatMap((g) => (parseGrantHosts(g.hosts) ?? []).map((h) => h.origin));
    return {
      extensionId: r.id,
      name: r.name,
      version: r.current_version,
      // SEC-N16, D-378 : « éditeur vérifié » seulement pour une clé approuvée, sous le nom approuvé (jamais le nom déclaré).
      verifiedPublisher: sig.status === 'valid' ? this.approvedName(sig.fingerprint) : null,
      placement,
      projectId,
      running: [...this.active.values()].some((x) => x.extensionId === r.id),
      instanceId: entry?.instanceId ?? null,
      description: entry?.description ?? null,
      publishedAt: entry?.publishedAt ?? null,
      lastIssue: entry ? null : (platformIssue ?? this.panelIssues.get(key) ?? null),
      networkOrigins: [...new Set(network)].sort(),
    };
  }

  /**
   * Action d'une personne sur un panneau (ADRN8-9) : « Afficher »/« Actualiser » (sans `action`), ou action déclarée par
   * la description EN VIGUEUR pour ce compte (instance affichée ; sinon « panneau périmé »). Entrée construite ici :
   * `{ panel: { placement, projectId }, action, values }` ; valeurs contrôlées (champs déclarés, bornes, choix).
   */
  async panelAction(p: { id: string; placement: ExtensionPanelPlacement; projectId?: string | null | undefined; instanceId?: string | null | undefined; action?: string | null | undefined; values?: Record<string, string> | undefined }): Promise<{ run: ExtensionRunRecord; panel: ExtensionPanelView | null }> {
    const projectId = p.placement === 'project' ? (p.projectId ?? null) : null;
    if (p.placement === 'project' && !projectId) throw new PosError('VALIDATION', 'Panneau de projet : projet attendu.');
    const r = this.requireRow(p.id);
    if (!(await this.canReadProject(projectId))) throw new PosError('FORBIDDEN', 'Ce projet n’est pas lisible par le compte actif : le panneau n’est pas disponible.');
    const view = r.state === 'active' ? this.panelView(r, p.placement, projectId) : null;
    if (!view) throw new PosError('VALIDATION', 'Aucun panneau accordé à cette extension à cet emplacement.');
    if (view.running) throw new PosError('CONFLICT', 'Une exécution de cette extension est en cours : attendez sa fin.');
    const key = this.panelKey(r.id, p.placement, projectId, this.s.actor.id);
    let action: string | null = null;
    let values: Record<string, string> = {};
    if (p.action) {
      const entry = this.panelStore.get(key);
      if (!entry || entry.instanceId !== p.instanceId) throw new PosError('CONFLICT', 'Panneau périmé : actualisez-le avant d’agir.');
      if (!(entry.description.actions ?? []).some((a) => a.id === p.action)) throw new PosError('VALIDATION', 'Action inconnue de ce panneau.');
      const problem = panelValuesProblem(entry.description, p.values ?? {});
      if (problem) throw new PosError('VALIDATION', `Valeurs refusées : ${problem}.`);
      action = p.action;
      values = { ...(p.values ?? {}) };
    } else if (p.values && Object.keys(p.values).length > 0) {
      throw new PosError('VALIDATION', 'Des valeurs ne s’envoient qu’avec une action du panneau.');
    }
    const input = { panel: { placement: p.placement, projectId }, action, values };
    let run: ExtensionRunRecord;
    try {
      run = (await this.runInternal(r.id, input, { placement: p.placement, projectId, accountId: this.s.actor.id })).run;
    } catch (e) {
      // Échec explicite tracé (isolation indisponible, politique) : l'issue reste affichée au panneau.
      if (PosError.is(e) && e.details && typeof (e.details as { runId?: unknown }).runId === 'string') {
        run = this.runRecord(this.s.db.get<RunRow>('SELECT * FROM extension_runs WHERE id = ?', (e.details as { runId: string }).runId)!);
        this.panelStore.delete(key);
        this.panelIssues.set(key, { outcome: run.outcome, message: run.message });
        return { run, panel: this.panelView(this.requireRow(r.id), p.placement, projectId) };
      }
      throw e;
    }
    const fresh = this.requireRow(r.id);
    return { run, panel: fresh.state === 'active' ? this.panelView(fresh, p.placement, projectId) : null };
  }

  private finishRun(
    runId: string,
    r: ExtensionRow,
    o: { outcome: Exclude<ExtensionRunOutcome, 'running'>; message: string; isolation: IsolationReport | null },
    counts: { calls: number; refused: number },
  ): ExtensionRunRecord {
    const labels: Record<Exclude<ExtensionRunOutcome, 'running'>, string> = {
      completed: 'terminée',
      failed: 'échouée',
      stopped: 'arrêtée',
      limit: 'arrêtée à une limite',
      isolation_unavailable: 'refusée faute d’environnement isolé vérifié',
    };
    if (this.s.isClosed) return this.runRecord({ id: runId, extension_id: r.id, version: r.current_version, started_at: '', started_by: '', ended_at: null, outcome: o.outcome, message: o.message, calls: counts.calls, refused: counts.refused, isolation: o.isolation ? JSON.stringify(o.isolation) : null, trigger: 'manual' });
    this.s.tx(() => {
      this.s.db.run(
        'UPDATE extension_runs SET ended_at = ?, outcome = ?, message = ?, calls = ?, refused = ?, isolation = ? WHERE id = ?',
        this.s.now(), o.outcome, o.message.slice(0, 2000), counts.calls, counts.refused, o.isolation ? JSON.stringify(o.isolation) : null, runId,
      );
      // Lancement lu dans la colonne de l'exécution (M3-N-6) : « manual », « schedule » ou « panel ».
      const column = this.s.db.get<{ trigger: string }>('SELECT trigger FROM extension_runs WHERE id = ?', runId)?.trigger;
      const trigger = column === 'schedule' || column === 'panel' ? column : 'manual';
      const scheduled = trigger === 'schedule';
      const applied = this.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM proposals WHERE decision_mode = 'policy' AND decision_operation = ? AND status = 'accepted'", runId)?.n ?? 0;
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: r.id,
        action: o.outcome === 'completed' ? 'extensions.run_completed' : 'extensions.run_failed',
        data: {
          summary: `Exécution ${scheduled ? 'planifiée ' : ''}de l’extension « ${r.name} » ${r.current_version} ${labels[o.outcome]} : ${plural(counts.calls, 'appel accepté', 'appels acceptés')}, ${plural(counts.refused, 'refusé', 'refusés')}${applied ? `, ${plural(applied, 'écriture appliquée', 'écritures appliquées')} sans confirmation` : ''}${o.outcome === 'completed' ? '' : ` — ${o.message}`}`,
          runId,
          outcome: o.outcome,
          trigger,
          appliedWrites: applied,
          calls: counts.calls,
          refused: counts.refused,
        },
      });
    });
    return this.runRecord(this.s.db.get<RunRow>('SELECT * FROM extension_runs WHERE id = ?', runId)!);
  }

  /**
   * Écritures appliquées par politique pendant l'exécution (R-36) : propositions acceptées en mode `policy` dans
   * l'opération de service de l'exécution (`decision_operation` = identifiant de l'exécution) ; origines réseau dont
   * l'accord était en vigueur pendant l'exécution — depuis SEC-G-1 (CH-86), seulement un accord donné (ou retiré) en
   * cours d'exécution : tant qu'il est en vigueur, rien ne peut être appliqué (courtier, motif fermé).
   */
  private appliedWrites(r: RunRow): ExtensionAppliedWrites | null {
    if (this.s.isClosed || !r.started_at) return null;
    const rows = this.s.db.all<{ result_item_id: string; project_id: string; kind: string }>(
      "SELECT result_item_id, project_id, kind FROM proposals WHERE decision_mode = 'policy' AND decision_operation = ? AND status = 'accepted' AND result_item_id IS NOT NULL ORDER BY decided_at, id",
      r.id,
    );
    if (rows.length === 0) return null;
    const end = r.ended_at ?? this.s.now();
    const origins = this.grantRows(r.extension_id)
      // Accords du poste de l'exécution (son nœud enregistré), pas du poste courant (MC10-N-2).
      .filter((g) => g.permission === 'network.hosts' && (g.node ?? null) === (r.node ?? null) && g.granted_at <= end && (g.revoked_at === null || g.revoked_at >= r.started_at))
      .flatMap((g) => (parseGrantHosts(g.hosts) ?? []).map((h) => h.origin));
    const items = new Map<string, ExtensionAppliedWrites['items'][number]>();
    for (const x of rows) {
      const kind = x.kind === 'update' || x.kind === 'transition' ? x.kind : 'create';
      const seen = items.get(x.result_item_id);
      // Genres réunis par objet (LN5-3) : « modifié, état changé ».
      if (seen) {
        if (!seen.kinds.includes(kind)) seen.kinds.push(kind);
      } else items.set(x.result_item_id, { itemId: x.result_item_id, projectId: x.project_id, kind, kinds: [kind] });
    }
    return { count: rows.length, items: [...items.values()], networkOrigins: [...new Set(origins)].sort() };
  }

  private runRecord(r: RunRow): ExtensionRunRecord {
    return {
      id: r.id,
      extensionId: r.extension_id,
      version: r.version,
      startedAt: r.started_at,
      startedBy: r.started_by,
      trigger: r.trigger === 'schedule' || r.trigger === 'panel' ? r.trigger : 'manual',
      endedAt: r.ended_at,
      outcome: r.outcome,
      message: r.message,
      calls: r.calls,
      refused: r.refused,
      isolation: r.isolation ? parseJson<IsolationReport | null>(r.isolation, null) : null,
      appliedWrites: this.appliedWrites(r),
    };
  }

  /**
   * Journal d'activité, vu par le compte de l'appel (décision SEC-2 du propriétaire, chantier `sec-fuites-modules`,
   * correctif A) : toutes les exécutions restent listées (dates, compte, statut, nombres) ; pour une exécution qui a
   * touché un objet ou un projet que ce compte ne lit pas, le message libre, les objets écrits et, pour chacun de ses
   * appels, la cible et le message sont remplacés par une mention neutre, ainsi que le nom d'une capacité inconnue du
   * courtier (texte choisi par l'extension). Lecteur de tout l'espace et mode individuel : journal inchangé. Aucun
   * raccourci « lit tout » : chaque cible est décidée (avec mémoire), même pour le propriétaire (la cible d'espace,
   * accordée par une copie partielle, ne prouve pas qu'un compte lit tout).
   *
   * Invité de réunion (tranche SEC-2e, même méthode que le Journal de l'espace, SEC-2c) : le journal d'activité est un
   * historique ; un objet que le compte ne tient que d'une invitation (réunion, objet produit, pièce jointe : port
   * `meetingGuests.guestsOf` du module des réunions, relu des modules installés) n'y vaut pas lecture — l'exécution qui
   * l'a touché est masquée comme pour un non-lecteur (`reads.ts`, option `invited`). Un invité qui a aussi un vrai droit
   * de lecture la voit comme avant. Les panneaux (`panels`) gardent la décision de `items.get`, invitation comprise.
   */
  activity(id: string, limit = 50): { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] } {
    this.requireRow(id);
    const runs = this.s.db.all<RunRow>('SELECT * FROM extension_runs WHERE extension_id = ? ORDER BY started_at DESC, id DESC LIMIT ?', id, limit);
    const calls = runs.length
      ? this.s.db.all<CallRow>(
          `SELECT * FROM extension_calls WHERE run_id IN (${runs.map(() => '?').join(', ')}) ORDER BY at DESC, seq DESC LIMIT 1000`,
          ...runs.map((x) => x.id),
        )
      : [];
    const guests = this.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    const accountId = this.s.actor.id;
    const reads = readDecider(this.s, 'extension', guests ? (objectId) => guests.guestsOf(this.s, objectId).includes(accountId) : undefined);
    const records = runs.map((x) => this.runRecord(x));
    const hidden = this.runsTouchingUnread(records, reads);
    return {
      runs: records.map((r) => (hidden.has(r.id) ? { ...r, message: NEUTRAL_RUN_MESSAGE, appliedWrites: r.appliedWrites && { ...r.appliedWrites, items: [] } } : r)),
      calls: calls.map((c) => {
        const r = { runId: c.run_id, seq: c.seq, at: c.at, capability: c.capability, target: c.target, allowed: c.allowed === 1, code: c.code, message: c.message };
        if (!hidden.has(c.run_id)) return r;
        const known = capabilityPermission(c.capability) !== null || c.capability === 'isolation';
        return { ...r, capability: known ? c.capability : NEUTRAL_CALL_CAPABILITY, target: NEUTRAL_CALL_TARGET, message: NEUTRAL_CALL_MESSAGE };
      }),
    };
  }

  /**
   * Exécutions qui ont désigné un projet ou un objet que le compte ne lit pas : TOUTES les cibles de leur journal (pas
   * seulement la page affichée), relues par `callDesignation`, et les objets écrits par politique. Cible inconnue :
   * décidée comme un objet introuvable (`UNKNOWN_TARGET_ID`).
   */
  private runsTouchingUnread(records: ExtensionRunRecord[], reads: ReadDecider): Set<string> {
    const readable = (d: CallDesignation): boolean => {
      switch (d.kind) {
        case 'none':
          return true;
        case 'project':
          return reads.project(d.projectId);
        case 'items':
          return d.typeKeys ? d.typeKeys.every((t) => reads.allOfType(d.projectId, t)) : reads.allItems(d.projectId);
        case 'item':
          return reads.item(d.itemId);
        case 'unknown':
          return reads.item(UNKNOWN_TARGET_ID);
      }
    };
    const hidden = new Set<string>();
    for (const r of records) if (r.appliedWrites?.items.some((x) => !reads.item(x.itemId))) hidden.add(r.id);
    const ids = records.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 400) {
      const batch = ids.slice(i, i + 400);
      const rows = this.s.db.all<{ run_id: string; target: string }>(
        `SELECT DISTINCT run_id, target FROM extension_calls WHERE run_id IN (${batch.map(() => '?').join(', ')})`,
        ...batch,
      );
      for (const row of rows) if (!hidden.has(row.run_id) && !readable(callDesignation(row.target))) hidden.add(row.run_id);
    }
    return hidden;
  }

  /* ------------------------------------------------------------ Création (partage) */

  async create(p: {
    targetPath: string;
    overwrite?: boolean | undefined;
    id: string;
    name: string;
    version: string;
    description?: string | undefined;
    publisher?: string | undefined;
    license?: string | undefined;
    methods: { key: string; version: string }[];
    templates: { templateId: string; anonymize: boolean }[];
  }): Promise<{ path: string; sha256: string; bytes: number; manifest: ExtensionManifest; removed: string[]; replaced: boolean }> {
    const problems = checkNewManifestFields(p);
    if (problems.length > 0) throw new PosError('VALIDATION', problems.join(' '), problems.map((m) => ({ message: m })));
    if (p.methods.length === 0 && p.templates.length === 0) throw new PosError('VALIDATION', 'Choisissez au moins une méthode publiée ou un modèle à partager.');
    // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans le dossier de l'espace (règle commune,
    // revue R3-K-2) ; un fichier existant n'est remplacé que si la personne l'a confirmé (`overwrite`), `CONFLICT` sinon.
    const target = prepareExportTarget(p.targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le fichier de l’extension',
      example: EXTENSION_PATH_EXAMPLE,
    });

    const tmp = mkdtempSync(join(tmpdir(), 'pos-extension-new-'));
    try {
      const contributions: ExtensionContributionDecl[] = [];
      const payload: { name: string; path: string }[] = [];
      const removed: string[] = [];
      const seen = new Set<string>();
      // 1. Contrôles, sans aucune écriture hors du dossier temporaire : modèles (exportés dans le dossier temporaire puis
      //    inspectés comme à l'installation), méthodes (existence, version publiée), manifeste (identifiants, champs).
      //    Une extension qui serait refusée à l'inspection n'est pas créée (NOUVEAU-R-8, NOUVEAU-R2-3).
      // Refus regroupés par identifiant de modèle (le nom sert à l'affichage) : un modèle compte une fois, quelles que
      // soient ses raisons, et deux modèles de même nom comptent deux fois (NOUVEAU-R3-2, NOUVEAU-R4-2).
      const refusals = new Map<string, { name: string; reasons: string[] }>();
      const refuse = (id: string, name: string, reason: string) => refusals.set(id, { name, reasons: [...(refusals.get(id)?.reasons ?? []), reason] });
      let stripped = 0;
      const planned: PlannedEntry[] = [];
      const usedFiles = new Set<string>();
      for (const [i, t] of p.templates.entries()) {
        if (seen.has(`t:${t.templateId}`)) continue;
        seen.add(`t:${t.templateId}`);
        const detail = await this.app.call('documents.getTemplate', { templateId: t.templateId });
        const chosen =
          detail.versions.find((v) => v.version === detail.publishedVersion) ?? [...detail.versions].sort((a, b) => b.version - a.version)[0];
        if (!chosen) throw new PosError('VALIDATION', `Le modèle « ${detail.name} » n’a aucune version à partager.`);
        // Nom de fichier sûr : règle unique du noyau (`slugify`, CH-12 ; revue du moment C, C-I-1).
        // Nom réservé par Windows évité (« Aux » → `aux_.docx`, revue NOUVEAU-C-2) : l'extension reste installable partout.
        const base = avoidReservedName(slugify(detail.name, 60));
        // Extension réelle du fichier de la version (L-1) : un modèle ODT, OTT ou DOTX garde son format.
        const suffix = (/\.[^./\\]+$/.exec(chosen.fileName)?.[0] ?? '').toLowerCase();
        if (!CONTRIBUTION_FILES.template.suffixes.includes(suffix)) {
          throw new PosError(
            'VALIDATION',
            `Le modèle « ${detail.name} » est au format « ${suffix || 'sans extension'} », non pris en charge dans une extension (formats acceptés : ${CONTRIBUTION_FILES.template.suffixes.join(', ')}).`,
          );
        }
        let file = `templates/${base}${suffix}`;
        for (let n = 2; usedFiles.has(file); n++) file = `templates/${base}-${n}${suffix}`;
        usedFiles.add(file);
        const path = join(tmp, `t${i}${suffix}`);
        const out = await this.app.call('documents.exportTemplateFile', { versionId: chosen.id, targetPath: path, anonymize: t.anonymize });
        const inspected = await this.app.call('documents.inspectFile', { sourcePath: path });
        if (inspected.activeContent.length > 0) refuse(detail.id, detail.name, `contenu actif : ${inspected.activeContent.join(' ; ')}`);
        if (inspected.problems.length > 0) refuse(detail.id, detail.name, `problèmes : ${inspected.problems.join(' ; ')}`);
        if (out.removed.length > 0) stripped++;
        planned.push({ label: `Le modèle « ${detail.name} »`, size: statSync(path).size });
        removed.push(...out.removed.map((r) => `${detail.name} : ${r}`));
        contributions.push({ id: `modele-${i + 1}`, kind: 'template', file, sha256: out.sha256, name: detail.name, description: detail.description });
        payload.push({ name: file, path });
      }
      if (refusals.size > 0) {
        throw new PosError(
          'VALIDATION',
          `Extension non créée : ${refusals.size > 1 ? `${refusals.size} modèles seraient refusés` : '1 modèle serait refusé'} à l’installation (contenu actif ou problèmes). ${refusals.size > 1 ? 'Retirez-les de la sélection ou corrigez-les' : 'Retirez-le de la sélection ou corrigez-le'}.`,
          [...refusals.values()].map(({ name, reasons }) => ({ message: `« ${name} » — ${reasons.join(' ; ')}` })),
        );
      }
      // `v2` (SM-13) : la méthode est au format 2 — l'extension déclare alors les formats 2 ; une extension de méthodes au format 1
      // déclare les formats 1 et reste installable par une installation plus ancienne.
      const methodRecords: { key: string; version: string; name: string; description: string; v2: boolean }[] = [];
      const packLimits: string[] = [];
      for (const m of p.methods) {
        const ref = `${m.key}@${m.version}`;
        if (seen.has(ref)) continue;
        seen.add(ref);
        const record = await this.app.call('methods.get', { key: m.key, version: m.version });
        if (record.status === 'draft') throw new PosError('VALIDATION', `« ${record.name} » ${record.version} est un brouillon : seules les versions publiées se partagent.`);
        methodRecords.push({ key: m.key, version: m.version, name: record.name, description: record.description, v2: record.definition.formatVersion === METHOD_FORMAT_VERSION_MAX });
        // Taille EXACTE du pack, par les fonctions pures du format (celles de `studio.exportPack`, auteur non indiqué) :
        // le pack n'est pas encore exporté (NOUVEAU-R4-1).
        const packBytes = Buffer.byteLength(
          serializePack(buildPack(record.definition, { author: '', exportedAt: this.s.now(), software: { name: this.app.info().name, version: this.s.appVersion } }, checksumOf)),
          'utf8',
        );
        if (packBytes > METHOD_PACK_MAX_BYTES) {
          packLimits.push(`La méthode « ${record.name} » ${record.version} dépasse la taille maximale d’un pack de méthode (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mo).`);
        }
        // Borne d'export de la définition (SM-04, ARB-I-19), contrôlée ici comme dans `studio.exportPack` : refus avant tout export,
        // rien d'inscrit (NOUVEAU-R4-1), au lieu d'un échec tracé en cours d'export.
        const definitionBytes = jsonByteLength(record.definition);
        if (definitionBytes !== null && definitionBytes > METHOD_WRITE_LIMITS.definitionBytes) {
          packLimits.push(
            `La méthode « ${record.name} » ${record.version} pèse ${(definitionBytes / 1024 / 1024).toFixed(2).replace('.', ',')} Mio : elle est trop volumineuse pour être exportée (1,75 Mio au plus).`,
          );
        }
        planned.push({ label: `La méthode « ${record.name} » ${record.version}`, size: packBytes });
      }
      // Identifiants dérivés, bornés et uniques, dans l'ordre des méthodes (NOUVEAU-R3-1, NOUVEAU-R4-4).
      const methodIds = uniqueContributionIds(methodRecords.map((m) => ({ base: `methode-${m.key}-${m.version}`, digest: sha256(`${m.key}@${m.version}`) })));
      const methodDecl = (m: (typeof methodRecords)[number], sha: string): ExtensionContributionDecl => ({
        id: methodIds[methodRecords.indexOf(m)]!,
        kind: 'method',
        file: `methods/${m.key}-${m.version}.json`,
        sha256: sha,
        name: m.name,
        description: m.description,
      });
      const buildManifest = (methodContributions: ExtensionContributionDecl[]): ExtensionManifest => ({
        format: EXTENSION_FORMAT,
        formatVersion: EXTENSION_FORMAT_VERSION,
        id: p.id,
        name: p.name.trim(),
        version: p.version,
        description: (p.description ?? '').trim(),
        publisher: p.publisher?.trim() || null,
        license: p.license?.trim() || null,
        compatibility: {
          minAppVersion: normalizeAppVersion(this.s.appVersion) ?? '0.0.0',
          formats: {
            ...(methodRecords.length === 0
              ? {}
              : methodRecords.some((m) => m.v2)
                ? { [METHOD_PACK_FORMAT]: METHOD_PACK_FORMAT_VERSION_MAX, [METHOD_FORMAT]: METHOD_FORMAT_VERSION_MAX }
                : { [METHOD_PACK_FORMAT]: METHOD_PACK_FORMAT_VERSION, [METHOD_FORMAT]: METHOD_FORMAT_VERSION }),
          },
        },
        permissions: [],
        contributions: [...methodContributions, ...contributions],
        createdAt: this.s.now(),
      });
      // Manifeste contrôlé AVANT tout export (empreintes des méthodes provisoires, de forme valide).
      const draftManifest = serializeManifest(buildManifest(methodRecords.map((m) => methodDecl(m, '0'.repeat(64)))));
      const precheck = parseManifest(draftManifest).findings.filter((f) => f.severity === 'blocking');
      if (precheck.length > 0) throw new PosError('VALIDATION', precheck.map((f) => f.message).join(' '), precheck.map((f) => ({ message: f.message })));
      // Limites de l'archive, les mêmes qu'à l'inspection, manifeste compté : une extension qui serait refusée n'est pas
      // créée (NOUVEAU-R3-3, NOUVEAU-R4-1).
      planned.push({ label: 'Le manifeste', size: Buffer.byteLength(draftManifest, 'utf8') });
      const limits = [...packLimits, ...checkPlannedEntries(planned)];
      if (limits.length > 0) throw new PosError('VALIDATION', `Extension non créée : ${limits.join(' ')}`, limits.map((message) => ({ message })));

      // 2. Exports et écriture : à partir du premier export, tout échec est tracé (`extensions.create_failed`), car
      //    l'historique des méthodes cite déjà l'archive visée (`forArchive`, NOUVEAU-R-10, NOUVEAU-R2-1).
      // L'archive est construite et contrôlée dans le dossier temporaire du logiciel ; elle n'atteint la destination que
      // complète et dans les limites, par l'écriture atomique commune (temporaire `<destination>.project-os-tmp`, CH-11 :
      // aucun fichier de l'utilisateur voisin de la destination n'est touché).
      const failure = `Extension non créée : le fichier n’a pas pu être écrit à l’emplacement choisi (${target.path}). Rien n’a été créé.`;
      let manifest: ExtensionManifest;
      let written: ExportWritten;
      try {
        const methodContributions: ExtensionContributionDecl[] = [];
        const methodPayload: { name: string; path: string }[] = [];
        for (const [n, m] of methodRecords.entries()) {
          const path = join(tmp, `${n}.json`);
          // Aucun nom de profil dans le fichier partagé : seul l'éditeur choisi par l'utilisateur y figure (C-I-7).
          await this.app.call('studio.exportPack', { key: m.key, version: m.version, path, anonymous: true, forArchive: target.path });
          methodContributions.push(methodDecl(m, sha256(readFileSync(path))));
          methodPayload.push({ name: `methods/${m.key}-${m.version}.json`, path });
        }
        payload.unshift(...methodPayload);
        manifest = buildManifest(methodContributions);
        const check = parseManifest(serializeManifest(manifest)).findings.filter((f) => f.severity === 'blocking');
        if (check.length > 0) throw new PosError('VALIDATION', check.map((f) => f.message).join(' '));
        const archivePath = join(tmp, 'archive.posext');
        const zip = new ZipWriter(archivePath);
        try {
          zip.add(EXTENSION_MANIFEST_FILE, Buffer.from(serializeManifest(manifest), 'utf8'));
          for (const f of payload) zip.add(f.name, readFileSync(f.path));
          zip.finish();
        } finally {
          zip.close();
        }
        // Taille compressée connue seulement maintenant : contrôlée avant que l'archive n'atteigne la destination.
        if (statSync(archivePath).size > EXTENSION_MAX_BYTES) {
          throw new PosError('VALIDATION', `Extension non créée : l’archive dépasse la taille maximale d’une extension (${EXTENSION_MAX_BYTES / 1024 / 1024} Mo une fois compressée). Rien n’a été créé.`);
        }
        // L'archive complète atteint la destination par l'aide commune des exports (R-41) : copie atomique en flux
        // vers un temporaire du même dossier puis publication ; sans remplacement confirmé, un fichier apparu depuis
        // le contrôle n'est jamais remplacé (`CONFLICT`).
        written = await copyExportFile(archivePath, target, failure);
      } catch (e) {
        const err = PosError.is(e) ? e : new PosError('INTERNAL', failure, { message: message(e) });
        this.traceInterruption(
          p.id,
          'extensions.create_failed',
          `Création de l’extension « ${p.name.trim()} » ${p.version} échouée : ${err.message} (aucune archive écrite à ${target.path})`,
          { path: target.path, methods: methodRecords.map((m) => `${m.key}@${m.version}`), detail: PosError.is(e) ? technicalDetail(e) : message(e) },
        );
        throw err;
      }
      contributions.unshift(...manifest.contributions.filter((c) => c.kind === 'method'));
      const checksum = written.sha256;
      this.s.tx(() =>
        this.s.record({
          projectId: null,
          entityKind: EXTENSION_ENTITY,
          entityId: p.id,
          action: 'extensions.created',
          data: {
            summary: `Extension « ${manifest.name} » ${manifest.version} créée pour partage (${plural(p.methods.length, 'méthode', 'méthodes')}, ${plural(p.templates.length, 'modèle', 'modèles')}${stripped ? `, métadonnées identifiantes retirées de ${plural(stripped, 'modèle', 'modèles')}` : ''})`,
            path: written.path,
            checksum,
            // Remplacement d'un fichier existant confirmé par la personne : tracé (R-41).
            ...(written.replaced ? { replaced: true } : {}),
            contributions: contributions.map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
          },
        }),
      );
      return { path: written.path, sha256: checksum, bytes: written.size, manifest, removed, replaced: written.replaced };
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}
