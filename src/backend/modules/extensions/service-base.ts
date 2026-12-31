/**
 * Extensions — socle du service : lignes, politique du poste, accords, manifestes, exécutions actives et panneaux publiés (US-053).
 */
import { parseGrantScope } from './grant-scope';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { ContributionOrigin, ExtensionContributionKind, ExtensionPanelPlacement, ExtensionManifest, ExtensionPolicy, ExtensionRunOutcome, ExtensionScope, ExtensionSignatureInfo, ExtensionState, ExtensionSummary, IsolationStatus } from '../../../core/contracts/api/extensions';
import { readsAndSends } from '../../../core/extensions/permissions';
import { PRODUCT_EXTENSION_PUBLISHERS } from '../../../core/extensions/signature';
import { PosError } from '../../../core/contracts/errors';
import type { MethodStatus } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';
import { scopeProject, scopeText } from '../../../core/extensions/scope';
import { itemLookup, scopeNames, withinCeiling } from './ceiling';
import type { BackendApp } from '../../app/backend-app';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { codeRuleFor } from './code-rule';
import { extensionHostFor } from './host-port';
import { stationOf } from './station';
import { scheduleBoundHere } from './schedule-places';
import { type ActiveRun, type ContributionRow, EXTENSION_ENTITY, type ExtensionRow, type GrantRow, type PanelEntry, type VersionRow, sameGrant, storedForm, storedSignature } from './service-support';

/** Socle commun des couches du service des extensions (voir `service.ts`). */
export abstract class ExtensionServiceBase {
  constructor(
    protected readonly app: BackendApp,
    protected readonly s: WorkspaceSession,
  ) {}

  protected row(id: string): ExtensionRow | undefined {
    return this.s.db.get<ExtensionRow>('SELECT * FROM extensions WHERE id = ?', id);
  }

  protected requireRow(id: string): ExtensionRow {
    const r = this.row(id);
    if (!r) throw new PosError('NOT_FOUND', `Extension introuvable dans cet Espace de travail : ${id}`);
    return r;
  }

  protected contributionRows(extensionId: string): ContributionRow[] {
    return this.s.db.all<ContributionRow>('SELECT * FROM extension_contributions WHERE extension_id = ? ORDER BY installed_at, version, contribution_id', extensionId);
  }

  /** Vrai si le modèle existe ; seule son absence réelle (ou celle du module Documents) rend `false`, un refus remonte. */
  protected async templateExists(id: string): Promise<boolean> {
    try {
      await this.app.call('documents.getTemplate', { templateId: id });
      return true;
    } catch (e) {
      if (PosError.is(e) && (e.code === 'NOT_FOUND' || e.code === 'UNSUPPORTED')) return false;
      throw e;
    }
  }

  policy(): ExtensionPolicy {
    const r = this.s.db.get<{ require_signature: number; approved_publishers: string; updated_at: string; updated_by: string; ceiling: string | null }>('SELECT * FROM extension_policy WHERE id = 1');
    // Plafond illisible : rien n'est permis (jamais la portée la plus large).
    const ceiling = !r || r.ceiling === null ? null : parseJson<ExtensionPolicy['ceiling']>(r.ceiling, []);
    return r
      ? {
          ceiling,
          ceilingTexts: (ceiling ?? []).map((c) => this.scopeText(c.scope)),
          requireSignature: r.require_signature === 1,
          approvedPublishers: parseJson(r.approved_publishers, []),
          updatedAt: r.updated_at,
          updatedBy: r.updated_by,
        }
      : // Aucune politique enregistrée : signature exigée par défaut (US-056, D-350). Seul un changement explicite et
        // tracé de la politique (setPolicy) autorise une extension non signée.
        { ceiling: null, ceilingTexts: [], requireSignature: true, approvedPublishers: [], updatedAt: null, updatedBy: null };
  }

  /**
   * Nom approuvé d'une empreinte de clé : clés de l'éditeur du produit d'abord, puis éditeurs approuvés de l'espace ;
   * `null` si la clé n'est approuvée nulle part (SEC-N16, D-378).
   */
  protected approvedName(fingerprint: string | null, policy: ExtensionPolicy = this.policy()): string | null {
    if (!fingerprint) return null;
    return (PRODUCT_EXTENSION_PUBLISHERS.find((p) => p.fingerprint === fingerprint) ?? policy.approvedPublishers.find((p) => p.fingerprint === fingerprint))?.name ?? null;
  }

  /** Signature telle qu'affichée : `approvedName` posé seulement pour une signature valide d'une clé approuvée. */
  protected withApproval(sig: ExtensionSignatureInfo, policy: ExtensionPolicy = this.policy()): ExtensionSignatureInfo {
    const rest = storedForm(sig);
    const name = sig.status === 'valid' ? this.approvedName(sig.fingerprint, policy) : null;
    return name ? { ...rest, approvedName: name } : rest;
  }

  /** La politique exige une clé approuvée : signature exigée, ou liste d'éditeurs approuvés non vide (SEC-N16). */
  protected approvalRequired(policy: ExtensionPolicy = this.policy()): boolean {
    return policy.requireSignature || policy.approvedPublishers.length > 0;
  }

  /**
   * Ce que la politique refuse au **code** pour sa signature : la même règle à l'installation et à chaque exécution. `null` : rien.
   * `key_unknown` se lève à l'installation, en approuvant la clé.
   */
  protected signatureRefusal(sig: ExtensionSignatureInfo, policy: ExtensionPolicy = this.policy()): 'signature_required' | 'signature_approved_only' | 'key_unknown' | null {
    if (sig.status !== 'valid') return policy.requireSignature ? 'signature_required' : this.approvalRequired(policy) ? 'signature_approved_only' : null;
    return this.approvalRequired(policy) && this.approvedName(sig.fingerprint, policy) === null ? 'key_unknown' : null;
  }

  protected async currentMethods(): Promise<Map<string, { status: MethodStatus; projectCount: number }>> {
    const list = await this.app.call('methods.list', { includeDrafts: true });
    return new Map(list.map((m) => [`${m.key}@${m.version}`, { status: m.status, projectCount: m.projectCount }]));
  }

  /**
   * Modèles de l'espace. Seule l'absence du module Documents (`UNSUPPORTED`) rend une liste vide ; un refus du contrôle
   * d'accès (`FORBIDDEN`) ou toute autre erreur remonte, au lieu d'être affiché comme « modèle absent » (contre-revue du
   * moment A du 2026-09-28).
   */
  protected async currentTemplates(): Promise<Map<string, { name: string; archived: boolean }>> {
    try {
      const list = await this.app.call('documents.listTemplates', { includeArchived: true });
      return new Map(list.map((t) => [t.id, { name: t.name, archived: t.archived }]));
    } catch (e) {
      if (PosError.is(e) && e.code === 'UNSUPPORTED') return new Map();
      throw e;
    }
  }

  protected summary(r: ExtensionRow, versions: VersionRow[], contributions: ContributionRow[]): ExtensionSummary {
    const latest = versions.find((v) => v.version === r.current_version);
    const manifest = latest ? parseJson<ExtensionManifest | null>(latest.manifest, null) : null;
    const distinct = (kind: ExtensionContributionKind) =>
      new Set(contributions.filter((c) => c.kind === kind).map((c) => (kind === 'method' ? `${c.method_key}@${c.method_version}` : kind === 'pack' ? `${c.pack_key}@${c.pack_version}` : c.template_id))).size;
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      publisher: r.publisher,
      license: r.license,
      version: r.current_version,
      state: r.state,
      permissions: manifest?.permissions ?? [],
      compatibility: manifest?.compatibility ?? { minAppVersion: '0.0.0', formats: {} },
      capabilities: { method: distinct('method'), template: distinct('template'), pack: distinct('pack') },
      incomplete: versions.some((v) => v.complete === 0),
      installedAt: r.installed_at,
      installedBy: r.installed_by,
      updatedAt: r.updated_at,
      stateReason: r.state_reason,
      kind: manifest?.execution ? 'code' : 'content',
      signature: this.withApproval(storedSignature(latest?.signature ?? null)),
      grantsToRenew: r.state === 'uninstalled' ? 0 : this.grantsToRenew(r.id, manifest).size,
    };
  }

  list(includeUninstalled = true): ExtensionSummary[] {
    const rows = this.s.db.all<ExtensionRow>('SELECT * FROM extensions ORDER BY name COLLATE NOCASE, id');
    return rows
      .filter((r) => includeUninstalled || r.state !== 'uninstalled')
      .map((r) => this.summary(r, this.versionRows(r.id), this.contributionRows(r.id)));
  }

  protected versionRows(id: string): VersionRow[] {
    return this.s.db.all<VersionRow>('SELECT * FROM extension_versions WHERE extension_id = ?', id).sort((a, b) => compareSemver(a.version, b.version));
  }

  /** Packs d'éléments présents dans la bibliothèque (clé@version), lus par `packs.get` pour les packs apportés. */
  protected async currentPacks(rows: ContributionRow[]): Promise<Set<string>> {
    const out = new Set<string>();
    for (const c of rows) {
      if (c.kind !== 'pack' || !c.pack_key || !c.pack_version) continue;
      try {
        await this.app.call('packs.get', { key: c.pack_key, version: c.pack_version });
        out.add(`${c.pack_key}@${c.pack_version}`);
      } catch (e) {
        if (!(PosError.is(e) && e.code === 'NOT_FOUND')) throw e;
      }
    }
    return out;
  }

  /** Extensions en cours de désactivation : aucun lancement (RX-1). */
  protected readonly disabling = new Set<string>();

  /** Événement d'interruption : une opération faite contribution par contribution ne reste jamais partielle sans trace. */
  protected traceInterruption(id: string, action: string, summary: string, data: Record<string, unknown>): void {
    this.s.tx(() => this.s.record({ projectId: null, entityKind: EXTENSION_ENTITY, entityId: id, action, data: { summary, ...data } }));
  }

  origins(): { methods: Record<string, ContributionOrigin>; templates: Record<string, ContributionOrigin> } {
    const rows = this.s.db.all<ContributionRow & { ext_name: string; ext_state: ExtensionState }>(
      `SELECT c.*, e.name AS ext_name, e.state AS ext_state FROM extension_contributions c JOIN extensions e ON e.id = c.extension_id
       WHERE c.outcome = 'added' ORDER BY c.installed_at`,
    );
    const methods: Record<string, ContributionOrigin> = {};
    const templates: Record<string, ContributionOrigin> = {};
    for (const c of rows) {
      const origin = { extensionId: c.extension_id, extensionName: c.ext_name, extensionVersion: c.version, state: c.ext_state };
      if (c.kind === 'method') methods[`${c.method_key}@${c.method_version}`] ??= origin;
      else if (c.template_id) templates[c.template_id] ??= origin;
    }
    return { methods, templates };
  }

  /* ------------------------------------------------------------ Extensions à code : accords (R-29) */

  /** Ce poste, au sens des accords et des exécutions. */
  protected get station(): string {
    return stationOf(this.app);
  }

  /**
   * Accord en vigueur ici : non retiré et donné sur ce poste ; une planification ne vaut en plus que sous le profil qui l'a
   * accordée ET si elle est liée à ce poste hors base (D-1476), pour qu'un accord d'une base reçue ne s'exécute pas tout seul.
   */
  protected grantHere(g: GrantRow): boolean {
    return (
      g.revoked_at === null &&
      g.node === this.station &&
      (g.permission !== 'schedule' || (g.granted_by_id !== null && g.granted_by_id === this.s.actor.id && scheduleBoundHere(this.app.settings, this.s.info.id, g)))
    );
  }

  /**
   * Accords sans effet ici que la personne peut redonner tels quels : la version en service les demande toujours, ils se lisent, et
   * aucun accord en vigueur ici n'en tient lieu. Le même accord donné sur plusieurs postes n'est proposé qu'une fois, le plus récent.
   */
  protected grantsToRenew(extensionId: string, manifest: ExtensionManifest | null): Set<string> {
    if (!manifest?.execution) return new Set();
    const rows = this.grantRows(extensionId).filter((g) => g.revoked_at === null);
    const settled = rows.filter((g) => this.grantHere(g));
    const oneProject = readsAndSends(manifest.permissions);
    // Une seule planification, et un seul projet lu par une extension reliée au réseau : l'accord d'ici est le choix de la personne.
    const single = (permission: string) => permission === 'schedule' || (permission === 'data.read' && oneProject);
    const out = new Set<string>();
    for (const g of rows.reverse()) {
      const scope = parseGrantScope(g.scope);
      if (this.grantHere(g) || !manifest.permissions.includes(g.permission) || scope === null) continue;
      // Une lecture de plusieurs projets ne peut plus être accordée à une extension reliée au réseau (FDP-12) : elle ne se redonne pas telle quelle.
      if (g.permission === 'data.read' && oneProject && scopeProject(scope, itemLookup(this.s)) === null) continue;
      if (settled.some((x) => x.permission === g.permission && (single(g.permission) || sameGrant(x, g)))) continue;
      settled.push(g);
      out.add(g.id);
    }
    return out;
  }

  protected grantRows(extensionId: string): GrantRow[] {
    // Ordre stable (M2-N-2) : deux accords donnés dans la même milliseconde restent dans l'ordre des permissions.
    return this.s.db.all<GrantRow>('SELECT * FROM extension_grants WHERE extension_id = ? ORDER BY granted_at, permission, id', extensionId);
  }

  /** Texte lisible d'une portée, avec les noms de l'espace. */
  protected scopeText(scope: ExtensionScope): string {
    return scopeText(scope, scopeNames(this.s));
  }

  protected grantWithinCeiling(g: GrantRow, ceiling: ExtensionPolicy['ceiling']): boolean {
    const scope = parseGrantScope(g.scope);
    return scope !== null && withinCeiling(this.s, ceiling, g.permission, scope);
  }

  protected currentManifest(r: ExtensionRow): ExtensionManifest {
    const v = this.versionRows(r.id).find((x) => x.version === r.current_version);
    const m = v ? parseJson<ExtensionManifest | null>(v.manifest, null) : null;
    if (!m) throw new PosError('INTERNAL', 'Manifeste de la version installée illisible.');
    return m;
  }

  /* ------------------------------------------------------------ Extensions à code : exécution isolée (lot X2) */

  isolation(): IsolationStatus {
    return codeRuleFor(this.app).status;
  }

  /**
   * Refus de la règle de plateforme (REV-IA-5 a, `src/core/extensions/platform.ts`, `code-rule.ts`), lue depuis l'hôte
   * branché ; échec FERMÉ (sans hôte, statut illisible, plateforme inattendue : refus). `null` seulement là où le code
   * est admis. Distinct d'une isolation momentanément indisponible, qui ne bloque que l'exécution.
   */
  protected codePlatformRefusal(): string | null {
    return codeRuleFor(this.app).refusal;
  }

  /** Manifeste de la version en service, ou `null` s'il est illisible (ligne de version absente, contenu corrompu). */
  protected installedManifest(r: ExtensionRow): ExtensionManifest | null {
    return parseJson<ExtensionManifest | null>(this.versionRows(r.id).find((v) => v.version === r.current_version)?.manifest ?? 'null', null);
  }

  /** La version en service exécute du code ; manifeste illisible : réputé à code (la règle échoue fermée). */
  protected installedHasCode(r: ExtensionRow): boolean {
    const m = this.installedManifest(r);
    return m === null || m.execution !== undefined;
  }

  protected readonly active = new Map<string, ActiveRun>();
  /**
   * Lancement par la planification, porté par l'appel lui-même (M3-N-5) : `scheduleTick` appelle `extensions.run` dans ce
   * contexte asynchrone ; une exécution lancée à la main en même temps n'y est pas, et ne peut donc pas être prise pour
   * une exécution planifiée. `runId` est rempli quand l'exécution est créée (sinon, le report est tracé).
   */
  protected readonly scheduledCall = new AsyncLocalStorage<{ extensionId: string; runId: string | null }>();
  protected ticking = false;

  /** Arrête les exécutions en cours de l'extension (processus détruit, jetons invalidés) ; retourne leur nombre. */
  stopRuns(extensionId: string, reason: string): number {
    this.clearPanels(extensionId);
    let n = 0;
    for (const run of [...this.active.values()].filter((x) => x.extensionId === extensionId)) {
      run.broker.close(reason);
      extensionHostFor(this.app)?.stop(run.runId, reason);
      n++;
    }
    return n;
  }

  stop(id: string): { stopped: number } {
    this.requireRow(id);
    return { stopped: this.stopRuns(id, 'arrêt demandé') };
  }

  /** Descriptions publiées, EN MÉMOIRE de la session seulement (jamais en base) ; clé : extension, emplacement, projet. */
  protected readonly panelStore = new Map<string, PanelEntry>();
  /** Issue de la dernière exécution lancée depuis un panneau quand elle n'a rien publié (même clé). */
  protected readonly panelIssues = new Map<string, { outcome: ExtensionRunOutcome; message: string }>();

  protected panelKey(extensionId: string, placement: ExtensionPanelPlacement, projectId: string | null): string {
    return JSON.stringify([extensionId, placement, projectId]);
  }

  /** Retrait des panneaux (d'une extension, ou de toutes) : arrêt, accord, plafond, politique, mise à jour (ADRN8-1 e, ADRN8-3). */
  protected clearPanels(extensionId?: string): void {
    for (const [k, e] of [...this.panelStore]) if (!extensionId || e.extensionId === extensionId) this.panelStore.delete(k);
    for (const k of [...this.panelIssues.keys()]) if (!extensionId || (JSON.parse(k) as string[])[0] === extensionId) this.panelIssues.delete(k);
  }

  /** Motif de refus si la version courante n'est plus conforme à la politique de signature de l'espace. */
  protected policyViolation(r: ExtensionRow): string | null {
    const refusal = this.signatureRefusal(storedSignature(this.versionRows(r.id).find((v) => v.version === r.current_version)?.signature ?? null));
    if (refusal === 'signature_required') {
      return 'Exécution refusée : la politique de cet Espace de travail exige une extension signée, et cette version ne l’est pas (« non vérifiée »).';
    }
    if (refusal === 'signature_approved_only') {
      return 'Exécution refusée : cette extension n’est pas signée, et cet Espace de travail n’accepte que le code signé par un éditeur approuvé. Installez une version signée, ou retirez les éditeurs approuvés de la politique de signature.';
    }
    // Signature valide d'une clé jamais approuvée (SEC-N16, D-378) : la clé n'atteste aucun éditeur connu.
    if (refusal === 'key_unknown') {
      return 'Exécution refusée : la clé qui signe cette extension ne figure pas (ou plus) parmi les éditeurs approuvés de cet Espace de travail. Comparez son empreinte (détail de l’extension) à celle que l’éditeur vous a communiquée, puis ajoutez-la aux éditeurs approuvés de la politique de signature.';
    }
    return null;
  }
}
