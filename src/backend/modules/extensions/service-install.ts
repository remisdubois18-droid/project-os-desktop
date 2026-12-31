/**
 * Extensions — inspection, installation, désactivation, désinstallation, politique et accords (US-053).
 */
import { parseGrantScope } from './grant-scope';
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ExtensionContributionDecl, ExtensionDetail, ExtensionFinding, ExtensionInspection, ExtensionGrant, ExtensionGrantHost, ExtensionScope, ExtensionManifest, ExtensionPermissionRequest, ExtensionPolicy, ExtensionSignatureInfo, InstalledContribution } from '../../../core/contracts/api/extensions';
import type { PackPreview } from '../../../core/contracts/api/studio';
import type { PackFilePreview } from '../../../core/contracts/api/packs';
import { PosError } from '../../../core/contracts/errors';
import { compareSemver } from '../../../core/domain/semver';
import { newId } from '../../../core/domain/ids';
import { oneProjectScopes, scopeProject } from '../../../core/extensions/scope';
import { originOf } from '../../../core/providers/endpoint';
import { itemLookup, withinCeiling } from './ceiling';
import { avoidReservedName } from '../../../core/domain/archive-paths';
import { plural } from '../../../core/domain/text';
import { EXTENSION_FILE_SUFFIX, EXTENSION_MANIFEST_FILE, EXTENSION_MAX_BYTES, EXTENSION_MAX_ENTRIES, EXTENSION_MAX_ENTRY_BYTES, EXTENSION_MAX_TOTAL_BYTES, SCHEDULE_MAX_MINUTES, SCHEDULE_MIN_MINUTES, EXTENSION_SIGNATURE_FILE, EXTENSION_SIGNATURE_MAX_BYTES, formatFingerprint, grantHostsText, permissionDef, permissionName, isUnscopedPermission, buildInstallPlan, type PackFacts, deprecationReason, checkArchive, checkCompatibility, parseManifest, type ArchiveEntryFact, type MethodFacts, type TemplateFacts, ONE_PROJECT_READ_DESCRIPTION, ONE_PROJECT_RULE, readsAndSends } from '../../../core/extensions';
import { removeWorkDirectory, writeFileAtomic } from '../../util/files';
import { requireAbsolute } from '../../util/paths';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { ZipReader } from '../../util/zip';
import { workspacePaths } from '../../workspace/layout';
import { parseGrantHosts, serializeGrantHosts, widenedOrigins } from './grant-hosts';
import { verifyExtensionSignature } from './signature';
import { type Analysis, type CheckedGrant, type ContributionRow, EXTENSION_ENTITY, EXTENSION_PATH_EXAMPLE, type ExtensionRow, type GrantInput, type GrantRow, addMinutes, canonicalScope, message, sameGrant, storedForm, storedSignature } from './service-support';
import { ExtensionServiceBase } from './service-base';
import { placeOf } from './station';
import { forgetSchedulePlaces, recordSchedulePlace } from './schedule-places';
import { temporaryFolder } from '../../util/private-dir';

/** Motif tracé d'un accord de lecture retiré (FDP-12). */
const READ_REPLACED = 'une extension reliée au réseau ne lit qu’un seul projet à la fois';
/** Motif tracé d'un accord sans effet dont tient lieu celui que la personne vient de donner. */
const GRANT_REPLACED = 'remplacé par l’accord donné sur ce poste';

/** Couche de l'installation et des accords du service des extensions (voir `service.ts`). */
export abstract class ExtensionInstall extends ExtensionServiceBase {
  protected readArchive(path: string, tmp: string): { bytes: Buffer; checksum: string; entries: (ArchiveEntryFact & { data: Buffer | null })[]; manifestText: string } {
    const abs = requireAbsolute(path, EXTENSION_PATH_EXAMPLE);
    const missing = () => new PosError('NOT_FOUND', `Fichier introuvable : ${abs}`);
    // Ouvert une seule fois : le fichier contrôlé est celui qui est lu.
    let fd: number;
    try {
      fd = openSync(abs, 'r');
    } catch (e) {
      if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) throw missing();
      throw new PosError('INTERNAL', `Impossible de lire le fichier : ${message(e)}`);
    }
    let bytes: Buffer;
    try {
      const facts = fstatSync(fd);
      if (!facts.isFile()) throw missing();
      if (facts.size > EXTENSION_MAX_BYTES) {
        throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’une extension (${EXTENSION_MAX_BYTES / 1024 / 1024} Mo).`);
      }
      bytes = readFileSync(fd);
    } catch (e) {
      if (e instanceof PosError) throw e;
      throw new PosError('INTERNAL', `Impossible de lire le fichier : ${message(e)}`);
    } finally {
      closeSync(fd);
    }
    // Taille recontrôlée sur les octets lus : le fichier a pu grandir depuis l'ouverture (C-I-10).
    if (bytes.length > EXTENSION_MAX_BYTES) {
      throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’une extension (${EXTENSION_MAX_BYTES / 1024 / 1024} Mo).`);
    }
    // L'archive est lue depuis une copie : le fichier choisi peut changer pendant l'analyse sans effet.
    const copy = join(tmp, 'archive.zip');
    writeFileSync(copy, bytes);
    let zip: ZipReader;
    try {
      zip = ZipReader.open(copy);
    } catch {
      throw new PosError('VALIDATION', 'Ce fichier n’est pas une extension Project OS que l’on peut lire : il est abîmé, incomplet ou d’un autre format. Demandez-en une nouvelle copie à la personne qui vous l’a remise.', {
        technique: 'Archive ZIP attendue, endommagée ou tronquée.',
      });
    }
    try {
      if (zip.entries.length > EXTENSION_MAX_ENTRIES) {
        throw new PosError('VALIDATION', `L’extension contient trop de fichiers (${zip.entries.length} ; ${EXTENSION_MAX_ENTRIES} au plus).`);
      }
      const total = zip.entries.reduce((n, e) => n + e.size, 0);
      if (total > EXTENSION_MAX_TOTAL_BYTES) {
        throw new PosError('VALIDATION', `Le contenu de l’extension dépasse la taille maximale (${EXTENSION_MAX_TOTAL_BYTES / 1024 / 1024} Mo une fois décompressé).`);
      }
      const manifestEntry = zip.find(EXTENSION_MANIFEST_FILE);
      if (!manifestEntry) throw new PosError('VALIDATION', 'Ce fichier n’est pas une extension Project OS : le manifeste « extension.json » est absent.');
      const entries = zip.entries.map((e) => {
        if (e.size > EXTENSION_MAX_ENTRY_BYTES) {
          throw new PosError('VALIDATION', `Le fichier « ${e.name} » de l’extension est trop volumineux (${EXTENSION_MAX_ENTRY_BYTES / 1024 / 1024} Mo au plus).`);
        }
        let data: Buffer;
        try {
          data = zip.read(e);
        } catch {
          throw new PosError('VALIDATION', `L’archive de l’extension est endommagée (fichier « ${e.name} » illisible).`);
        }
        return { name: e.name, size: e.size, sha256: sha256(data), data };
      });
      const manifestText = entries.find((e) => e.name === EXTENSION_MANIFEST_FILE)!.data!.toString('utf8');
      return { bytes, checksum: sha256(bytes), entries, manifestText };
    } finally {
      zip.close();
    }
  }

  /** Inspection complète ; l'appelant supprime `tmp`. */
  protected async analyze(path: string): Promise<Analysis> {
    const tmp = temporaryFolder('pos-extension-');
    try {
      const archive = this.readArchive(path, tmp);
      const { manifest, findings: manifestFindings } = parseManifest(archive.manifestText);
      const findings: ExtensionFinding[] = [
        ...manifestFindings,
        ...checkCompatibility(manifest, this.s.appVersion),
        ...checkArchive(manifest, archive.entries),
      ];
      const row = this.row(manifest.id);
      const own = row ? this.contributionRows(row.id) : [];
      const disabledCount = own.filter((c) => c.disabled_by_extension === 1).length;
      const installed = row ? { version: row.current_version, state: row.state } : null;

      // Seules les contributions dont le fichier est présent et conforme à son empreinte sont inspectées.
      const files = new Map<string, string>();
      const byName = new Map(archive.entries.map((e) => [e.name, e]));
      manifest.contributions.forEach((c, i) => {
        const e = byName.get(c.file);
        if (!e || e.sha256 !== c.sha256 || !e.data) return;
        const dir = join(tmp, String(i));
        mkdirSync(dir);
        // Nom portable (NOUVEAU-C-1) : une archive d'une version antérieure peut nommer un fichier `aux.docx`.
        const file = join(dir, avoidReservedName(basename(c.file)));
        writeFileSync(file, e.data);
        files.set(c.id, file);
      });

      const previews = new Map<string, PackPreview>();
      const methods: MethodFacts[] = [];
      const templates: TemplateFacts[] = [];
      const existingTemplates = new Map<string, string>();
      const packs: PackFacts[] = [];
      const elementPacks = new Map<string, PackFilePreview>();
      for (const c of manifest.contributions) {
        const file = files.get(c.id);
        if (c.kind === 'pack') {
          // Pack d'éléments (mission 4) : lu par la fonction de G (`packs.read`), sans rien modifier.
          const facts: PackFacts = { contributionId: c.id, preview: null, readError: file ? null : 'fichier absent ou altéré' };
          if (file) {
            try {
              facts.preview = await this.app.call('packs.read', { path: file });
              elementPacks.set(c.id, facts.preview);
            } catch (e) {
              facts.readError = message(e);
            }
          }
          packs.push(facts);
          continue;
        }
        if (c.kind === 'method') {
          const facts: MethodFacts = { contributionId: c.id, preview: null, readError: file ? null : 'fichier absent ou altéré', ownVersions: [] };
          if (file) {
            try {
              facts.preview = await this.app.call('studio.readPack', { path: file });
              previews.set(c.id, facts.preview);
              facts.ownVersions = own.filter((o) => o.outcome === 'added' && o.method_key === facts.preview!.key).map((o) => o.method_version!);
            } catch (e) {
              facts.readError = message(e);
            }
          }
          methods.push(facts);
        } else {
          const facts: TemplateFacts = { contributionId: c.id, inspection: null, readError: file ? null : 'fichier absent ou altéré', existingTemplateId: null };
          if (file) {
            try {
              const i = await this.app.call('documents.inspectFile', { sourcePath: file });
              // `unreadable` : champ de L-5 (lu s'il est présent, sans dépendre de sa forme exacte avant son intégration).
              const unreadable = (i as unknown as { unreadable?: { part: string; reason: string; metadata: boolean }[] }).unreadable ?? [];
              facts.inspection = { slots: i.slots.length, problems: i.problems, remarks: i.remarks, identifying: i.identifying, activeContent: i.activeContent, unreadable };
            } catch (e) {
              facts.readError = message(e);
            }
            for (const o of own) {
              if (o.kind === 'template' && o.sha256 === c.sha256 && o.template_id && (await this.templateExists(o.template_id))) {
                facts.existingTemplateId = o.template_id;
                existingTemplates.set(c.id, o.template_id);
                break;
              }
            }
          }
          templates.push(facts);
        }
      }
      const plan = buildInstallPlan({ manifest, installed: installed ? { ...installed, disabledContributions: disabledCount } : null, methods, templates, packs });
      const signature = this.checkSignature(archive.entries, row ?? null, manifest.execution !== undefined);
      // Même version, contenu différent (R1-N-3) : pour une extension à code, refus nommé ; l'ancienne version reste en
      // service et rien n'est annoncé qui n'ait eu lieu.
      const sameVersion = row ? this.versionRows(row.id).find((v) => v.version === manifest.version) : undefined;
      if (sameVersion && sameVersion.sha256 !== archive.checksum) {
        const storedHasCode = parseJson<ExtensionManifest | null>(sameVersion.manifest, null)?.execution !== undefined;
        if (manifest.execution !== undefined || storedHasCode) {
          findings.push({
            severity: 'blocking',
            code: 'version_content_changed',
            message: `La version ${manifest.version} ${row!.state === 'uninstalled' ? 'a déjà été installée dans cet Espace de travail (extension désinstallée depuis)' : 'est déjà installée'} avec un contenu différent : même version, contenu différent — changez le numéro de version pour installer ce paquet.`,
          });
        }
      }
      // Accords non retirés, que le paquet ait du code ou non (R3-N-1) : un paquet sans code les retire, quel que soit leur poste. Seuls
      // ceux de ce poste se reconduisent ici.
      const unrevoked = row && row.state !== 'uninstalled' ? this.grants(row.id).filter((g) => g.revokedAt === null) : [];
      const here = new Set(row ? this.grantRows(row.id).filter((g) => this.grantHere(g)).map((g) => g.id) : []);
      const existingGrants = unrevoked.filter((g) => here.has(g.id));
      if (!manifest.execution && unrevoked.length > 0) {
        findings.push({
          severity: 'warning',
          code: 'grants_dropped',
          message: `Cette version n’exécute pas de code : ${unrevoked.length > 1 ? `les ${unrevoked.length} accords de permission en vigueur seront retirés` : 'l’accord de permission en vigueur sera retiré'}. Une version ultérieure avec du code devra les obtenir de nouveau.`,
        });
      }
      // Reprise des accords sans reconfirmation (R-29, R2-N-1, R2-N-3) : seulement si le paquet est IDENTIQUE à la version
      // en service (aucun code nouveau), ou si la version en service est signée valide ET que le paquet l'est par la même
      // clé. Sinon (non signé, première signature, autre clé) : aucune identité commune, reconfirmation explicite.
      const inService = row && row.state !== 'uninstalled' ? this.versionRows(row.id).find((v) => v.version === row.current_version) : undefined;
      const inServiceSig = inService ? storedSignature(inService.signature) : null;
      const identicalPackage = inService?.sha256 === archive.checksum;
      const sameKey = signature.info.status === 'valid' && inServiceSig?.status === 'valid' && inServiceSig.fingerprint === signature.info.fingerprint;
      const noIdentity = manifest.execution !== undefined && !identicalPackage && !sameKey;
      const grantsNeedReconfirmation = noIdentity && existingGrants.length > 0;
      // Accords donnés ailleurs : ils ne se reconduisent pas ici, leur retrait est annoncé.
      const elsewhere = unrevoked.length - existingGrants.length;
      if (noIdentity && elsewhere > 0) {
        findings.push({
          severity: 'warning',
          code: 'grants_elsewhere_dropped',
          message: `Ce paquet n’a aucune identité commune avec la version installée : ${elsewhere > 1 ? `les ${elsewhere} accords qui ne valent pas ici seront retirés` : 'l’accord qui ne vaut pas ici sera retiré'}. Redonnez ${elsewhere > 1 ? 'ces accords' : 'cet accord'} là où l’extension doit fonctionner.`,
        });
      }
      const permissionRequests = this.permissionRequests(manifest, row ?? null);
      if (grantsNeedReconfirmation) {
        // Les accords existants ne sont pas « déjà accordés » pour ce paquet : ils sont à reconduire explicitement.
        for (const r of permissionRequests.requests) r.granted = false;
      }
      // Origine accordée que ce paquet déclare « hôte local » alors que la version en service ne la déclare pas
      // « local » (M2-N-1, M2R1-N-1) : l'accord réseau n'est pas reconduit, même signé par la même clé et même si un
      // accord « local » ancien existe ; un nouvel accord explicite de `network.hosts` est exigé.
      const inServiceManifest = inService ? parseJson<ExtensionManifest | null>(inService.manifest, null) : null;
      const widened = manifest.execution ? unrevoked.flatMap((g) => widenedOrigins(inServiceManifest, manifest, g.hosts)) : [];
      if (widened.length > 0) {
        findings.push({
          severity: 'warning',
          code: 'network_local_widened',
          message: `Cette version déclare « hôte local » (accès au réseau local) une origine accordée que la version en service ne déclare pas ainsi : ${[...new Set(widened)].join(', ')}. L’accord réseau en vigueur ne sera pas reconduit : l’accès à ces hôtes exige un nouvel accord explicite de « ${permissionName('network.hosts')} ».`,
        });
        for (const r of permissionRequests.requests) if (r.permission === 'network.hosts') r.granted = false;
      }
      // EC-53, LN3-2 : accords « Appliquer sans confirmation » en vigueur retirés si cette version déclare relayer une IA.
      if (manifest.relaysAiOutput === true && unrevoked.some((g) => g.permission === 'data.apply')) {
        findings.push({
          severity: 'warning',
          code: 'ai_output_apply_revoked',
          message: 'Cette version déclare relayer la sortie d’un assistant (IA) : l’accord « Appliquer sans confirmation » en vigueur sera retiré à son installation ; ses propositions attendront la validation d’une personne.',
        });
        for (const r of permissionRequests.requests) if (r.permission === 'data.apply') r.granted = false;
      }
      // FDP-12 : cette version lit les données et joint le réseau → les accords de lecture qui dépassent un seul projet seront retirés.
      if (manifest.execution && readsAndSends(manifest.permissions)) {
        const reads = existingGrants.filter((g) => g.permission === 'data.read');
        const usable = this.oneProjectGrants(reads);
        const wide = reads.filter((g) => !usable.has(g.id));
        if (wide.length > 0) {
          findings.push({
            severity: 'warning',
            code: 'read_network_scope',
            message: `${ONE_PROJECT_RULE} ${wide.length > 1 ? 'Les accords de lecture en vigueur seront retirés' : 'L’accord de lecture en vigueur sera retiré'} à son installation (${wide.map((g) => (g.scope ? this.scopeText(g.scope) : g.scopeText)).join(' ; ')}) : ${grantsNeedReconfirmation && wide.some((g) => g.scope && scopeProject(g.scope, itemLookup(this.s)) !== null) ? 'ne reconduisez que l’accord du projet voulu, ou accordez de nouveau « Lire des données ».' : 'accordez de nouveau « Lire des données » pour le projet voulu.'}`,
          });
          if (usable.size === 0) for (const r of permissionRequests.requests) if (r.permission === 'data.read') r.granted = false;
        }
      }
      // REV-IA-5 (a), SEC-6 : sur une plateforme où le code est désactivé, tout paquet qui contient du code est refusé
      // en entier (contenu compris : rien n'est installé à moitié) ; un paquet de contenu seul reste installable.
      const codeRefusal = manifest.execution ? this.codePlatformRefusal() : null;
      if (codeRefusal) {
        findings.push({
          severity: 'blocking',
          code: 'code_platform_disabled',
          message:
            manifest.contributions.length > 0
              ? `Installation refusée : ce paquet contient du code en plus de son contenu ; il est refusé en entier, rien n’est installé. ${codeRefusal}`
              : `Installation refusée : cette extension exécute du code. ${codeRefusal}`,
        });
      }
      // Reprise SEC-2d (m-2) : extension à code désactivée sur un poste où la règle refuse le code — la réactivation y est
      // refusée ; le constat ne renvoie donc pas vers elle, il donne le chemin possible (désinstaller, puis installer).
      const ruleRefusal = row?.state === 'disabled' && this.installedHasCode(row) ? this.codePlatformRefusal() : null;
      const planFindings = ruleRefusal
        ? plan.findings.map((f) =>
            f.code === 'disabled'
              ? { ...f, message: `Cette extension est désactivée dans l’Espace de travail et ne peut pas être réactivée sur ce poste : pour en installer une autre version, désinstallez-la d’abord, puis installez ce fichier. ${ruleRefusal}` }
              : f,
          )
        : plan.findings;
      const all = [...findings, ...planFindings, ...signature.findings, ...permissionRequests.findings];
      const inspection: ExtensionInspection = {
        path: requireAbsolute(path, EXTENSION_PATH_EXAMPLE),
        checksum: archive.checksum,
        bytes: archive.bytes.length,
        manifest,
        mode: plan.mode,
        installed,
        contributions: plan.contributions,
        findings: all,
        installable: !all.some((f) => f.severity === 'blocking'),
        signature: this.withApproval(signature.info),
        execution: manifest.execution ?? null,
        permissionRequests: permissionRequests.requests,
        // Consentement explicite exigé pour exécuter du code non signé (R-29) ; une extension déclarative reste inchangée.
        requiresUnsignedConsent: signature.info.status === 'unsigned' && manifest.execution !== undefined,
        requiresKeyApproval: this.signatureRefusal(signature.info) === 'key_unknown',
        existingGrants,
        grantsNeedReconfirmation,
      };
      return { inspection, identityShared: identicalPackage || sameKey, bytes: archive.bytes, tmp, files, previews, existingTemplates, elementPacks };
    } catch (e) {
      await removeWorkDirectory(tmp);
      throw e;
    }
  }

  /* ------------------------------------------------------------ Signature, politique, permissions demandées */

  /** Signature du paquet et constats selon la politique de l'espace et la version installée (ADR-N4). */
  protected checkSignature(entries: { name: string; data: Buffer | null }[], installed: ExtensionRow | null, hasCode: boolean): { info: ExtensionSignatureInfo; findings: ExtensionFinding[] } {
    const manifestBytes = entries.find((e) => e.name === EXTENSION_MANIFEST_FILE)!.data!;
    const sigEntries = entries.filter((e) => e.name === EXTENSION_SIGNATURE_FILE);
    const findings: ExtensionFinding[] = [];
    let info: ExtensionSignatureInfo;
    if (sigEntries.length > 1 || (sigEntries[0] && (sigEntries[0].data?.length ?? 0) > EXTENSION_SIGNATURE_MAX_BYTES)) {
      info = { status: 'invalid', publisher: null, fingerprint: null, message: 'Signature invalide : fichier de signature en double ou trop volumineux.' };
    } else {
      info = verifyExtensionSignature(manifestBytes, sigEntries[0]?.data ? sigEntries[0].data.toString('utf8') : null);
    }
    const policy = this.policy();
    if (info.status === 'invalid') findings.push({ severity: 'blocking', code: 'signature_invalid', message: `${info.message} L’extension est refusée.` });
    else if (info.status === 'unsigned') {
      const refusal = hasCode ? this.signatureRefusal(info, policy) : policy.requireSignature ? 'signature_required' : null;
      if (refusal === 'signature_required') {
        const also = hasCode && policy.approvedPublishers.length > 0 ? ' et retirez les éditeurs approuvés' : '';
        findings.push({ severity: 'blocking', code: refusal, message: `La politique de cet Espace de travail exige une extension signée : cette extension non signée est refusée. Pour l’accepter, décochez « Exiger une signature valide »${also} dans la politique de signature de l’Espace de travail.` });
      } else if (refusal !== null) {
        findings.push({ severity: 'blocking', code: refusal, message: 'Cette extension exécute du code et n’est pas signée. Cet Espace de travail n’accepte que le code signé par un éditeur approuvé : elle est refusée. Demandez une version signée à son auteur, ou retirez les éditeurs approuvés de la politique de signature de l’Espace de travail.' });
      }
      // Extension déclarative non signée : inchangée (aucun constat nouveau) ; son statut « non signée » est affiché.
      else if (hasCode) findings.push({ severity: 'warning', code: 'unsigned', message: `${info.message} Son installation exige votre consentement explicite ; elle reste isolée et n’obtient que les permissions accordées.` });
    } else {
      findings.push({ severity: 'info', code: 'signature', message: info.message });
      // SEC-N16, D-378 : la clé voyage avec le paquet, le nom est celui qu'il déclare. Une clé jamais approuvée n'atteste
      // aucun éditeur connu : « éditeur non reconnu », et approbation explicite de son empreinte quand la politique l'exige.
      if (this.approvedName(info.fingerprint, policy) === null) {
        findings.push({
          severity: 'warning',
          code: 'publisher_unknown',
          message: this.approvalRequired(policy)
            ? `Éditeur non reconnu : cette clé (${formatFingerprint(info.fingerprint!)}) n’a jamais été approuvée dans cet Espace de travail. Le nom « ${info.publisher} » est celui que le paquet déclare, rien ne le prouve. Comparez cette empreinte à celle que l’éditeur vous a communiquée par un autre moyen (courrier, site officiel, téléphone). L’installer approuvera cette clé pour cet Espace de travail.`
            : `Éditeur non reconnu : cette clé (${formatFingerprint(info.fingerprint!)}) n’a jamais été approuvée dans cet Espace de travail. Le nom « ${info.publisher} » est celui que le paquet déclare, rien ne le prouve.`,
        });
      }
    }
    // Changement d'éditeur jamais silencieux : une mise à jour doit être signée par la même clé que la version installée.
    const before = installed ? storedSignature(this.versionRows(installed.id).find((v) => v.version === installed.current_version)?.signature ?? null) : null;
    if (before?.status === 'valid' && info.status !== 'invalid' && info.fingerprint !== before.fingerprint) {
      findings.push({
        severity: 'blocking',
        code: 'publisher_changed',
        message: `La version installée est signée par la clé ${formatFingerprint(before.fingerprint!)} ; ${info.status === 'valid' ? `celle-ci par une autre clé (${formatFingerprint(info.fingerprint!)})` : 'celle-ci n’est pas signée'} : changement d’éditeur refusé.`,
      });
    }
    return { info, findings };
  }

  /** Permissions demandées par une extension à code, pour l'accord (aucune élévation silencieuse, R-29). */
  protected permissionRequests(manifest: ExtensionManifest, installed: ExtensionRow | null): { requests: ExtensionPermissionRequest[]; findings: ExtensionFinding[] } {
    if (!manifest.execution) return { requests: [], findings: [] };
    const granted = new Set(installed && installed.state !== 'uninstalled' ? this.grantRows(installed.id).filter((g) => this.grantHere(g)).map((g) => g.permission) : []);
    const requests = manifest.permissions.flatMap((p) => {
      const def = permissionDef(p);
      const description = p === 'data.read' && readsAndSends(manifest.permissions) ? ONE_PROJECT_READ_DESCRIPTION : def?.description;
      return def ? [{ permission: p, label: def.label, description: description ?? def.description, available: def.available, granted: granted.has(p) }] : [];
    });
    const findings: ExtensionFinding[] = [
      {
        severity: 'info',
        code: 'code',
        message: `Cette extension exécute du code (${manifest.execution.entry}). Il ne s’exécute que dans un environnement isolé par le système et vérifié ; sans lui, l’exécution échoue, sans repli. Il n’obtient que les permissions accordées explicitement.`,
      },
    ];
    // Mise à jour d'une extension en service : permission demandée sans accord en vigueur (après une désinstallation,
    // aucun accord n'existe plus : c'est une nouvelle installation, sans ce constat).
    const fresh = installed && installed.state !== 'uninstalled' ? requests.filter((r) => r.available && !r.granted) : [];
    if (fresh.length > 0) {
      findings.push({
        severity: 'warning',
        code: 'permission_new',
        message: `Cette version demande une permission sans accord en vigueur (${fresh.map((r) => r.label).join(', ')}) : rien n’est accordé sans votre accord ; sans lui, les appels qui en dépendent sont refusés.`,
      });
    }
    return { requests, findings };
  }

  /**
   * Ajoute une clé aux éditeurs approuvés de l'espace, dans la transaction de l'installation qui l'a approuvée
   * (SEC-N16, D-378) : le reste de la politique est gardé ; l'approbation est tracée au journal avec son empreinte.
   */
  protected approveKeyInTx(fingerprint: string, declaredName: string, extensionName: string): void {
    const policy = this.policy();
    if (policy.approvedPublishers.some((a) => a.fingerprint === fingerprint)) return;
    const name = declaredName.trim().slice(0, 200) || formatFingerprint(fingerprint).slice(0, 19);
    const approved = [...policy.approvedPublishers, { fingerprint, name }];
    this.s.db.run(
      `INSERT INTO extension_policy (id, require_signature, approved_publishers, updated_at, updated_by, ceiling) VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET approved_publishers = excluded.approved_publishers, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      policy.requireSignature ? 1 : 0, JSON.stringify(approved), this.s.now(), this.s.actor.name, policy.ceiling === null ? null : JSON.stringify(policy.ceiling),
    );
    this.s.record({
      projectId: null,
      entityKind: EXTENSION_ENTITY,
      entityId: 'policy',
      action: 'extensions.publisher_approved',
      data: {
        summary: `Clé d’éditeur approuvée à l’installation de « ${extensionName} » : « ${name} » (clé ${formatFingerprint(fingerprint)})`,
        fingerprint,
        name,
      },
    });
  }

  setPolicy(p: { requireSignature: boolean; approvedPublishers: { fingerprint: string; name: string }[]; ceiling?: { permission: string; scope: ExtensionScope }[] | null | undefined }): ExtensionPolicy {
    const approved = [...new Map(p.approvedPublishers.map((a) => [a.fingerprint, { fingerprint: a.fingerprint, name: a.name.trim() }])).values()];
    const ceiling = p.ceiling === undefined ? this.policy().ceiling : p.ceiling === null ? null : p.ceiling.map((c) => ({ permission: c.permission, scope: canonicalScope(c.scope) }));
    for (const c of ceiling ?? []) {
      if (!permissionDef(c.permission)?.available) throw new PosError('VALIDATION', `Plafond : permission inconnue ou indisponible (« ${permissionName(c.permission)} »).`);
      if (isUnscopedPermission(c.permission) && c.scope.kind !== 'workspace') throw new PosError('VALIDATION', `Plafond : la permission « ${permissionName(c.permission)} » n’a pas de portée de données (tout l’Espace de travail).`);
    }
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO extension_policy (id, require_signature, approved_publishers, updated_at, updated_by, ceiling) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET require_signature = excluded.require_signature, approved_publishers = excluded.approved_publishers, updated_at = excluded.updated_at, updated_by = excluded.updated_by, ceiling = excluded.ceiling`,
        p.requireSignature ? 1 : 0, JSON.stringify(approved), this.s.now(), this.s.actor.name, ceiling === null ? null : JSON.stringify(ceiling),
      );
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: 'policy',
        action: 'extensions.policy_changed',
        data: {
          summary: `Politique des extensions : signature ${p.requireSignature ? 'exigée' : 'non exigée'}, ${approved.length ? `${plural(approved.length, 'éditeur approuvé', 'éditeurs approuvés')}` : 'tout éditeur à la signature valide'}`,
          requireSignature: p.requireSignature,
          approvedPublishers: approved,
          ceiling: ceiling === null ? null : ceiling.map((c) => ({ permission: c.permission, scope: this.scopeText(c.scope) })),
        },
      });
    });
    // Tout changement de politique ou de plafond retire les panneaux publiés (ADRN8-1 e).
    this.clearPanels();
    // Durcissement de la politique : les exécutions devenues non conformes sont arrêtées (R1-N-8), comme celles dont un
    // accord sort du nouveau plafond.
    for (const run of [...this.active.values()]) {
      const r = this.row(run.extensionId);
      if (r && this.policyViolation(r)) this.stopRuns(run.extensionId, 'politique de signature modifiée');
      else if (this.grantRows(run.extensionId).some((g) => this.grantHere(g) && !this.grantWithinCeiling(g, ceiling))) this.stopRuns(run.extensionId, 'plafond des accords modifié');
    }
    return this.policy();
  }

  /* ------------------------------------------------------------ Inspection et installation */

  async inspect(path: string): Promise<ExtensionInspection> {
    const a = await this.analyze(path);
    await removeWorkDirectory(a.tmp);
    return a.inspection;
  }

  async install(p: {
    path: string;
    checksum: string;
    acceptUnsigned?: boolean | undefined;
    approveKey?: string | undefined;
    approveName?: string | undefined;
    grants?: GrantInput[] | undefined;
    keepGrants?: string[] | undefined;
  }): Promise<{ extension: ExtensionDetail; added: number; unchanged: number }> {
    const a = await this.analyze(p.path);
    try {
      const { inspection } = a;
      if (inspection.checksum !== p.checksum) {
        throw new PosError('CONFLICT', 'Le fichier de l’extension a changé depuis son inspection : inspectez-le de nouveau avant de l’installer.');
      }
      const manifest = inspection.manifest!;
      const platformFinding = inspection.findings.find((f) => f.code === 'code_platform_disabled');
      if (platformFinding) throw new PosError('UNSUPPORTED', platformFinding.message);
      if (!inspection.installable) {
        throw new PosError(
          'VALIDATION',
          'L’extension ne peut pas être installée : voir les constats bloquants de l’inspection.',
          inspection.findings.filter((f) => f.severity === 'blocking').map((f) => ({ path: f.contributionId ?? f.code, message: f.message })),
        );
      }
      // Consentement et accords contrôlés AVANT toute écriture (R-29) : rien n'est installé sans eux.
      if (inspection.requiresUnsignedConsent && p.acceptUnsigned !== true) {
        throw new PosError('VALIDATION', 'Extension non signée : son installation exige votre consentement explicite (elle sera marquée « non vérifiée »).');
      }
      // SEC-N16, D-378 : clé jamais approuvée — son empreinte exacte doit être approuvée par la personne, avant toute écriture.
      const approvedKey = inspection.requiresKeyApproval ? inspection.signature.fingerprint! : null;
      if (approvedKey !== null && p.approveKey !== approvedKey) {
        throw new PosError(
          'VALIDATION',
          `Éditeur non reconnu : l’installation exige d’approuver la clé ${formatFingerprint(approvedKey)}, après l’avoir comparée à l’empreinte que l’éditeur vous a communiquée.`,
        );
      }
      const grants: CheckedGrant[] = [];
      for (const g of p.grants ?? []) grants.push(await this.checkGrant(manifest, g));
      const newReads = readsAndSends(manifest.permissions) ? grants.filter((g) => g.permission === 'data.read').map((g) => canonicalScope(g.scope)) : [];
      if (newReads.length > 0 && oneProjectScopes(newReads, itemLookup(this.s)).length === 0) {
        throw new PosError('VALIDATION', `${ONE_PROJECT_RULE} Les accords demandés en couvrent plusieurs : rien n’est accordé.`);
      }
      const keep = new Set(p.keepGrants ?? []);
      // Paquet sans code : aucun accord ne peut être reconduit (R4-N-2), ils sont tous retirés.
      if (!manifest.execution && keep.size > 0) {
        throw new PosError('VALIDATION', 'Cette version n’exécute pas de code : aucun accord ne peut être reconduit, ils sont tous retirés à son installation.');
      }
      if ([...keep].some((id) => !inspection.existingGrants.some((g) => g.id === id))) {
        throw new PosError('VALIDATION', 'Un accord à reconduire n’existe pas (ou plus) pour cette extension : inspectez-la de nouveau.');
      }
      // Retrait décidé par la règle d'identité, appliqué aux accords en vigueur AU MOMENT de la transaction finale : un
      // accord donné pendant l'installation n'y échappe pas (R4-N-1). Sans code : tous ; sans identité commune : ceux
      // qui ne sont pas reconduits explicitement.
      const mustDrop = !manifest.execution || (inspection.execution !== null && !a.identityShared);
      let dropped: ExtensionGrant[] = [];
      let widenedDropped: string[] = [];
      let aiDropped: string[] = [];
      let readDropped: string[] = [];
      const storedPath = this.storeArchive(manifest, a.bytes, inspection.checksum);
      const inService = this.row(manifest.id) ? this.versionRows(manifest.id).find((v) => v.version === manifest.version) : undefined;
      const now = this.s.now();
      const who = this.s.actor.name;
      const before = this.row(manifest.id);
      this.s.tx(() => {
        if (!before) {
          this.s.db.run(
            `INSERT INTO extensions (id, name, description, publisher, license, current_version, state, state_reason, installed_at, installed_by, updated_at, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?, ?)`,
            manifest.id, manifest.name, manifest.description, manifest.publisher, manifest.license, manifest.version, now, who, now, who,
          );
        }
        this.s.db.run(
          `INSERT OR IGNORE INTO extension_versions (extension_id, version, manifest, sha256, stored_path, complete, installed_at, installed_by, signature)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          manifest.id, manifest.version, JSON.stringify(manifest), inspection.checksum, storedPath, now, who, JSON.stringify(storedForm(inspection.signature)),
        );
      });

      let added = 0;
      let unchanged = 0;
      try {
        for (const c of inspection.contributions) {
          if (c.action === 'refused') continue; // impossible ici : un refus est bloquant
          const done = this.s.db.get<ContributionRow>(
            'SELECT * FROM extension_contributions WHERE extension_id = ? AND version = ? AND contribution_id = ?',
            manifest.id, manifest.version, c.id,
          );
          if (c.kind === 'pack') {
            // Import par la fonction de G (dispatcher), jamais sous une autre clé (aucun `targetKey`) ; conflit : refus du
            // module. Provenance `via` (contrat de G, intégré ; MC10-N-1).
            const preview = a.elementPacks.get(c.id)!;
            const r = await this.app.call('packs.import', {
              path: a.files.get(c.id)!,
              checksum: preview.pack.checksum,
              via: { extensionId: manifest.id, extensionVersion: manifest.version },
            });
            if (r.created) added++;
            else unchanged++;
            if (!done) this.insertContribution(manifest, c, r.created ? 'added' : 'identical', null, null, { key: r.detail.key, version: r.detail.version });
            continue;
          }
          if (c.kind === 'method') {
            const preview = a.previews.get(c.id)!;
            const r = await this.app.call('studio.importPack', { path: a.files.get(c.id)!, checksum: preview.checksum });
            if (r.created) added++;
            else unchanged++;
            if (!done) this.insertContribution(manifest, c, r.created ? 'added' : 'identical', { key: r.record.key, version: r.record.version }, null);
          } else {
            let templateId = a.existingTemplates.get(c.id) ?? (done?.template_id && (await this.templateExists(done.template_id)) ? done.template_id : null);
            let outcome: 'added' | 'identical' = 'identical';
            if (!templateId) {
              const t = await this.app.call('documents.importTemplate', {
                sourcePath: a.files.get(c.id)!,
                name: c.name,
                ...(c.description ? { description: c.description } : {}),
                library: true,
              });
              templateId = t.id;
              outcome = 'added';
              added++;
            } else {
              unchanged++;
            }
            if (!done) this.insertContribution(manifest, c, outcome, null, templateId);
          }
        }
      } catch (e) {
        this.s.tx(() =>
          this.s.record({
            projectId: null,
            entityKind: EXTENSION_ENTITY,
            entityId: manifest.id,
            action: 'extensions.install_interrupted',
            data: {
              summary: `Installation de l’extension « ${manifest.name} » ${manifest.version} interrompue : ${message(e)} (les contributions déjà installées sont conservées ; réinstallez pour compléter)`,
              version: manifest.version,
              added,
            },
          }),
        );
        throw e;
      }

      let reactivated = 0;
      if (before?.state === 'uninstalled') {
        try {
          reactivated = await this.reinstateDisabled(manifest.id);
        } catch (e) {
          this.traceInterruption(manifest.id, 'extensions.install_interrupted', `Installation de l’extension « ${manifest.name} » ${manifest.version} interrompue pendant la remise en service des contributions : ${message(e)} (réinstallez pour compléter)`, { version: manifest.version, added });
          throw e;
        }
      }
      this.s.tx(() => {
        if (mustDrop) {
          const active = new Set(this.grantRows(manifest.id).filter((g) => g.revoked_at === null).map((g) => g.id));
          dropped = [...active]
            .filter((id) => !manifest.execution || !keep.has(id))
            .map((id) => ({ id }) as ExtensionGrant);
        }
        // Élargissement au réseau local d'une origine accordée (M2-N-1) : l'accord n'est jamais reconduit, même reconduit
        // explicitement ou signé par la même clé ; évalué sur les accords en vigueur au moment de la transaction.
        if (manifest.execution) {
          // Version en service AU MOMENT de la transaction (avant sa mise à jour ci-dessous).
          const serving = this.row(manifest.id)!;
          const servingRow = this.versionRows(manifest.id).find((v) => v.version === serving.current_version);
          const servingManifest = servingRow ? parseJson<ExtensionManifest | null>(servingRow.manifest, null) : null;
          widenedDropped = this.grantRows(manifest.id)
            .filter((g) => g.revoked_at === null && !dropped.some((d) => d.id === g.id) && widenedOrigins(servingManifest, manifest, parseGrantHosts(g.hosts)).length > 0)
            .map((g) => g.id);
          // EC-53, LN3-2 : version mise en service qui déclare relayer la sortie d'une IA → accords « Appliquer sans
          // confirmation » en vigueur retirés, motif tracé (jamais reconduits, même signés par la même clé).
          if (manifest.relaysAiOutput === true && compareSemver(manifest.version, serving.current_version) >= 0) {
            aiDropped = this.grantRows(manifest.id)
              .filter((g) => g.revoked_at === null && g.permission === 'data.apply' && !dropped.some((d) => d.id === g.id))
              .map((g) => g.id);
          }
        }
        // FDP-12 : lecture et réseau ensemble → seul reste l'accord de lecture d'un seul projet (le nouveau, s'il y en a un).
        if (manifest.execution && readsAndSends(manifest.permissions)) {
          readDropped = this.readsToDrop(manifest.id, newReads[0] ?? null, new Set(dropped.map((d) => d.id)));
        }
        const current = this.row(manifest.id)!;
        const newest = compareSemver(manifest.version, current.current_version) >= 0;
        this.s.db.run(
          `UPDATE extensions SET name = ?, description = ?, publisher = ?, license = ?, current_version = ?, state = 'active', state_reason = NULL, updated_at = ?, updated_by = ? WHERE id = ?`,
          newest ? manifest.name : current.name,
          newest ? manifest.description : current.description,
          newest ? manifest.publisher : current.publisher,
          newest ? manifest.license : current.license,
          newest ? manifest.version : current.current_version,
          now, who, manifest.id,
        );
        this.s.db.run('UPDATE extension_versions SET complete = 1 WHERE extension_id = ? AND version = ?', manifest.id, manifest.version);
        if (approvedKey !== null) this.approveKeyInTx(approvedKey, p.approveName ?? inspection.signature.publisher ?? manifest.publisher ?? '', manifest.name);
        // Constats non bloquants montrés à la confirmation (attention et information), conservés tels quels (C-I-8).
        const shown = inspection.findings.filter((f) => f.severity !== 'blocking').map((f) => ({ severity: f.severity, code: f.code, message: f.message }));
        this.s.record({
          projectId: null,
          entityKind: EXTENSION_ENTITY,
          entityId: manifest.id,
          action: 'extensions.installed',
          data: {
            summary: `Extension « ${manifest.name} » ${manifest.version} installée (${inspection.mode === 'upgrade' ? `mise à jour depuis ${before?.current_version}` : inspection.mode === 'reinstall' ? 'réinstallation' : 'nouvelle'}) : ${plural(added, 'contribution ajoutée', 'contributions ajoutées')}, ${plural(unchanged, 'déjà présente', 'déjà présentes')}${reactivated ? `, ${plural(reactivated, 'remise', 'remises')} en service` : ''}`,
            version: manifest.version,
            checksum: inspection.checksum,
            mode: inspection.mode,
            added,
            unchanged,
            findings: shown,
            contributions: inspection.contributions.map((c) => ({ id: c.id, kind: c.kind, action: c.action })),
            signature: inspection.signature,
            // Empreinte de ce qui est en service (une version déjà installée n'est jamais remplacée).
            ...(inService && inService.sha256 !== inspection.checksum ? { checksum: inService.sha256, packageChecksum: inspection.checksum } : {}),
            ...(manifest.execution
              ? {
                  code: manifest.execution.entry,
                  acceptUnsigned: inspection.requiresUnsignedConsent,
                  grantsKept: inspection.existingGrants.filter((g) => !dropped.some((d) => d.id === g.id) && !widenedDropped.includes(g.id) && !aiDropped.includes(g.id) && !readDropped.includes(g.id)).map((g) => ({ id: g.id, permission: g.permission, scope: g.scopeText })),
                }
              : {}),
          },
        });
        this.revokeGrantRows(
          manifest.id,
          dropped.map((g) => g.id),
          !manifest.execution
            ? 'version sans code : accords retirés'
            : inspection.signature.status === 'valid'
              ? 'mise à jour signée sans identité commune avec la version installée : accord non reconfirmé'
              : 'mise à jour non signée : accord non reconfirmé',
        );
        this.revokeGrantRows(manifest.id, widenedDropped, 'origine désormais déclarée « hôte local » : nouvel accord explicite requis');
        this.revokeGrantRows(manifest.id, aiDropped, 'version qui déclare relayer la sortie d’un assistant (IA) : « Appliquer sans confirmation » retiré (D-08, EC-53)');
        this.revokeGrantRows(manifest.id, readDropped, READ_REPLACED);
        for (const g of grants) this.insertGrant(manifest.id, manifest.version, g);
      });
      // Accords retirés : les exécutions en cours sont arrêtées, comme pour tout retrait (R2-N-2).
      if (aiDropped.length > 0 && dropped.length === 0) this.stopRuns(manifest.id, 'accord « Appliquer sans confirmation » retiré (sortie d’IA relayée)');
      if (widenedDropped.length > 0 && dropped.length === 0 && aiDropped.length === 0) this.stopRuns(manifest.id, 'accord réseau non reconduit (hôte local)');
      if (readDropped.length > 0) this.stopRuns(manifest.id, 'accord de lecture retiré (un seul projet à la fois)');
      if (dropped.length > 0) this.stopRuns(manifest.id, manifest.execution ? 'accords non reconduits à la mise à jour' : 'version sans code : accords retirés');
      // Mise à jour ou réinstallation : panneaux publiés retirés (ADRN8-3).
      this.clearPanels(manifest.id);
      return { extension: await this.get(manifest.id), added, unchanged };
    } finally {
      // L'antivirus peut encore lire un fichier : un dossier qui résiste ne change pas la réponse, le lancement suivant le retire.
      await removeWorkDirectory(a.tmp);
    }
  }

  protected insertContribution(
    manifest: ExtensionManifest,
    c: ExtensionContributionDecl,
    outcome: 'added' | 'identical',
    method: { key: string; version: string } | null,
    templateId: string | null,
    pack: { key: string; version: string } | null = null,
  ): void {
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO extension_contributions (extension_id, version, contribution_id, kind, name, sha256, outcome, method_key, method_version, template_id, disabled_by_extension, installed_at, pack_key, pack_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        manifest.id, manifest.version, c.id, c.kind, c.name || (method ? `${method.key} ${method.version}` : pack ? `${pack.key} ${pack.version}` : c.id), c.sha256, outcome,
        method?.key ?? null, method?.version ?? null, templateId, this.s.now(), pack?.key ?? null, pack?.version ?? null,
      ),
    );
  }

  /** Copie de l'archive installée, conservée dans l'espace pour référence (jamais relue pour installer). */
  protected storeArchive(manifest: ExtensionManifest, bytes: Buffer, checksum: string): string {
    const rel = join('extensions', manifest.id, `${manifest.version}-${checksum.slice(0, 12)}.${EXTENSION_FILE_SUFFIX}`);
    const abs = join(workspacePaths(this.s.info.directory).files, rel);
    // Écriture atomique commune (temporaire `.project-os-tmp`, CH-11) : aucun fichier voisin n'est touché.
    if (!existsSync(abs)) writeFileAtomic(abs, bytes, { failure: 'La copie de l’extension n’a pas pu être conservée dans l’Espace de travail.' });
    return rel.split('\\').join('/');
  }

  /* ------------------------------------------------------------ Gestion */

  async get(id: string): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    const versions = this.versionRows(id);
    const rows = this.contributionRows(id);
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    const packs = await this.currentPacks(rows);
    const contributions: InstalledContribution[] = rows.map((c) => {
      const m = c.kind === 'method' ? methods.get(`${c.method_key}@${c.method_version}`) : undefined;
      const t = c.template_id ? templates.get(c.template_id) : undefined;
      return {
        version: c.version,
        contributionId: c.contribution_id,
        kind: c.kind,
        name: c.name,
        sha256: c.sha256,
        outcome: c.outcome,
        method: c.kind === 'method' ? { key: c.method_key!, version: c.method_version!, status: m?.status ?? 'missing', projectCount: m?.projectCount ?? 0 } : null,
        template: c.kind === 'template' ? { templateId: c.template_id!, name: t?.name ?? c.name, archived: t?.archived ?? false, exists: !!t } : null,
        pack: c.kind === 'pack' ? { key: c.pack_key!, version: c.pack_version!, exists: packs.has(`${c.pack_key}@${c.pack_version}`) } : null,
        disabledByExtension: c.disabled_by_extension === 1,
      };
    });
    return {
      ...this.summary(r, versions, rows),
      versions: versions.map((v) => ({
        version: v.version,
        sha256: v.sha256,
        installedAt: v.installed_at,
        installedBy: v.installed_by,
        complete: v.complete === 1,
        manifest: parseJson<ExtensionManifest>(v.manifest, null as unknown as ExtensionManifest),
        signature: this.withApproval(storedSignature(v.signature)),
      })),
      contributions,
      grants: this.grants(id),
    };
  }

  /** Contributions apportées par l'extension (une seule ligne par méthode ou modèle, toutes versions confondues). */
  protected addedContributions(id: string): ContributionRow[] {
    const seen = new Set<string>();
    return this.contributionRows(id).filter((c) => {
      if (c.outcome !== 'added') return false;
      const k = c.kind === 'method' ? `m:${c.method_key}@${c.method_version}` : c.kind === 'pack' ? `p:${c.pack_key}@${c.pack_version}` : `t:${c.template_id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  protected setDisabledFlag(c: ContributionRow, flag: 0 | 1): void {
    this.s.tx(() => {
      if (c.kind === 'method') {
        this.s.db.run(
          'UPDATE extension_contributions SET disabled_by_extension = ? WHERE extension_id = ? AND kind = ? AND method_key = ? AND method_version = ?',
          flag, c.extension_id, 'method', c.method_key, c.method_version,
        );
      } else {
        this.s.db.run('UPDATE extension_contributions SET disabled_by_extension = ? WHERE extension_id = ? AND kind = ? AND template_id = ?', flag, c.extension_id, 'template', c.template_id);
      }
    });
  }

  async disable(id: string, reason: string): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state !== 'active') throw new PosError('VALIDATION', r.state === 'disabled' ? 'Cette extension est déjà désactivée.' : 'Cette extension est désinstallée.');
    // Désactivation immédiate : aucun nouveau lancement dès maintenant (RX-1 : la fenêtre des `await` ci-dessous ne
    // laisse passer aucune exécution), puis arrêt des exécutions en cours (ADR-N2).
    this.disabling.add(id);
    try {
      return await this.disableInner(r, id, reason);
    } finally {
      this.disabling.delete(id);
      // Filet : une exécution lancée malgré tout pendant la désactivation est arrêtée.
      if (this.row(id)?.state === 'disabled') this.stopRuns(id, 'extension désactivée');
    }
  }

  protected async disableInner(r: ExtensionRow, id: string, reason: string): Promise<ExtensionDetail> {
    this.stopRuns(id, 'extension désactivée');
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    let count = 0;
    try {
      for (const c of this.addedContributions(id)) {
        // Pack d'éléments : la bibliothèque des packs n'a ni mise hors service ni retrait ; il reste (annoncé à
        // l'installation et dans la fiche de l'extension).
        if (c.kind === 'pack') continue;
        if (c.kind === 'method') {
          // Seules les versions en service sont dépréciées ; une version déjà dépréciée par l'utilisateur reste telle quelle.
          if (methods.get(`${c.method_key}@${c.method_version}`)?.status !== 'published') continue;
          await this.app.call('methods.deprecate', { key: c.method_key!, version: c.method_version!, reason: deprecationReason(r.name, reason) });
        } else {
          const t = templates.get(c.template_id!);
          if (!t || t.archived) continue;
          await this.app.call('documents.updateTemplate', { templateId: c.template_id!, archived: true });
        }
        this.setDisabledFlag(c, 1);
        count++;
      }
    } catch (e) {
      // L'extension reste active ; ce qui a déjà été mis hors service est connu (réactivation) ; relancer complète.
      this.traceInterruption(id, 'extensions.disable_interrupted', `Désactivation de l’extension « ${r.name} » interrompue après ${plural(count, 'contribution mise', 'contributions mises')} hors service : ${message(e)} (l’extension reste active ; relancez la désactivation pour la compléter)`, { count });
      throw e;
    }
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'disabled', state_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?", reason, this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.disabled',
        data: { summary: `Extension « ${r.name} » désactivée (${reason}) : ${plural(count, 'contribution mise', 'contributions mises')} hors service, rien n’est retiré des projets`, reason, count },
      });
    });
    return this.get(id);
  }

  /** Remet en service ce que la désactivation avait mis hors service ; retourne le nombre de contributions. */
  protected async reinstateDisabled(id: string): Promise<number> {
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    let count = 0;
    for (const c of this.contributionRows(id).filter((x) => x.disabled_by_extension === 1)) {
      if (c.kind === 'pack') continue;
      if (c.kind === 'method') {
        const key = `${c.method_key}@${c.method_version}`;
        if (methods.get(key)?.status === 'deprecated') {
          await this.app.call('methods.reinstate', { key: c.method_key!, version: c.method_version! });
          methods.set(key, { ...methods.get(key)!, status: 'published' });
          count++;
        }
      } else {
        const t = templates.get(c.template_id!);
        if (t?.archived) {
          await this.app.call('documents.updateTemplate', { templateId: c.template_id!, archived: false });
          templates.set(c.template_id!, { ...t, archived: false });
          count++;
        }
      }
      this.setDisabledFlag(c, 0);
    }
    return count;
  }

  async enable(id: string): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state !== 'disabled') throw new PosError('VALIDATION', r.state === 'active' ? 'Cette extension est déjà active.' : 'Cette extension est désinstallée : réinstallez-la depuis son fichier.');
    // REV-IA-5 (a) : une version à code (contenu compris, SEC-6) n'est pas remise en service sur ce poste. La règle ne
    // vise que le code (seconde relecture SEC-2d, R-1) : manifeste illisible (état dégradé), réactivation comme avant la
    // règle, sur toute plateforme ; le code reste refusé plus loin (exécution : `installedHasCode` réputé à code ; accord).
    const codeRefusal = this.codePlatformRefusal();
    if (codeRefusal && this.installedManifest(r)?.execution) throw new PosError('UNSUPPORTED', `Réactivation refusée : ${codeRefusal}`);
    let count: number;
    try {
      count = await this.reinstateDisabled(id);
    } catch (e) {
      this.traceInterruption(id, 'extensions.enable_interrupted', `Réactivation de l’extension « ${r.name} » interrompue : ${message(e)} (l’extension reste désactivée ; relancez la réactivation pour la compléter)`, {});
      throw e;
    }
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'active', state_reason = NULL, updated_at = ?, updated_by = ? WHERE id = ?", this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.enabled',
        data: { summary: `Extension « ${r.name} » réactivée : ${plural(count, 'contribution remise', 'contributions remises')} en service`, count },
      });
    });
    return this.get(id);
  }

  async uninstall(id: string, reason: string | undefined): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state === 'uninstalled') throw new PosError('VALIDATION', 'Cette extension est déjà désinstallée.');
    this.stopRuns(id, 'extension désinstallée');
    const kept = this.addedContributions(id).length;
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'uninstalled', state_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?", reason || null, this.s.now(), this.s.actor.name, id);
      // Désinstaller retire tous les accords (R-29, R1-N-2) : une réinstallation n'en retrouve aucun.
      this.revokeGrantRows(id, this.grantRows(id).filter((g) => g.revoked_at === null).map((g) => g.id), 'extension désinstallée');
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.uninstalled',
        data: {
          summary: `Extension « ${r.name} » désinstallée${reason ? ` (${reason})` : ''} : ${plural(kept, 'contribution conservée', 'contributions conservées')} avec leur origine, aucune méthode, version, modèle ni donnée retiré`,
          reason: reason || null,
          kept,
        },
      });
    });
    return this.get(id);
  }

  /** Retire des accords (dans une transaction ouverte), un événement par accord. */
  protected revokeGrantRows(extensionId: string, ids: string[], reason: string): void {
    if (ids.length > 0) this.clearPanels(extensionId);
    // Un accord retiré ne garde aucun lien de planification sur ce poste (D-1476).
    forgetSchedulePlaces(this.app.settings, this.s.info.id, ids);
    for (const id of ids) {
      const g = this.grantRows(extensionId).find((x) => x.id === id && x.revoked_at === null);
      if (!g) continue;
      this.s.db.run('UPDATE extension_grants SET revoked_at = ?, revoked_by = ?, revoke_reason = ? WHERE id = ?', this.s.now(), this.s.actor.name, reason, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: extensionId,
        action: 'extensions.permission_revoked',
        data: { summary: `Permission « ${permissionName(g.permission)} » retirée à l’extension ${extensionId} (${reason})`, grantId: id, permission: g.permission, reason },
      });
    }
  }

  protected grants(extensionId: string): ExtensionGrant[] {
    const row = this.row(extensionId);
    const manifest = row ? this.installedManifest(row) : null;
    const toRenew = this.grantsToRenew(extensionId, manifest);
    const usable = readsAndSends(manifest?.permissions ?? [])
      ? this.oneProjectGrants(this.grantRows(extensionId).filter((g) => this.grantHere(g) && g.permission === 'data.read').map((g) => ({ id: g.id, scope: parseGrantScope(g.scope) })))
      : null;
    return this.grantRows(extensionId).map((g) => {
      // Accord illisible : affiché comme tel (il n'ouvre rien au courtier), jamais comme la portée la plus large.
      const scope = parseGrantScope(g.scope);
      return {
        id: g.id,
        permission: g.permission,
        scope,
        // Accord de lecture trop large pour une extension reliée au réseau (donné avant FDP-12) : montré comme sans effet.
        scopeText: scope
          ? `${this.scopeText(scope)}${usable && g.permission === 'data.read' && this.grantHere(g) && !usable.has(g.id) ? ' (n’ouvre aucun accès : cette extension ne lit qu’un seul projet à la fois)' : ''}`
          : 'portée illisible (n’ouvre aucun accès)',
        hosts: parseGrantHosts(g.hosts),
        schedule: this.grantSchedule(g),
        version: g.version,
        grantedAt: g.granted_at,
        grantedBy: g.granted_by,
        revokedAt: g.revoked_at,
        revokedBy: g.revoked_by,
        revokeReason: g.revoke_reason,
        station: placeOf(g.node, this.station),
        activeHere: this.grantHere(g),
        toRenew: toRenew.has(g.id),
      };
    });
  }

  /** Accords de lecture qui ouvrent quelque chose à une extension reliée au réseau (FDP-12) : ceux d'un seul et même projet, dans le plafond, comme au courtier. */
  protected oneProjectGrants(reads: readonly { id: string; scope: ExtensionScope | null }[]): Set<string> {
    const ceiling = this.policy().ceiling;
    const known = reads.flatMap((g) => (g.scope && withinCeiling(this.s, ceiling, 'data.read', g.scope) ? [{ id: g.id, scope: g.scope }] : []));
    const usable = new Set(oneProjectScopes(known.map((g) => g.scope), itemLookup(this.s)));
    return new Set(known.filter((g) => usable.has(g.scope)).map((g) => g.id));
  }

  /**
   * Accords de lecture à retirer pour qu'une extension reliée au réseau ne lise qu'un projet (FDP-12) : tous ceux d'un autre
   * projet que `wanted` (nouvel accord), ou, sans nouvel accord, ceux qui n'ouvrent rien. `ignored` : déjà retirés.
   */
  protected readsToDrop(extensionId: string, wanted: ExtensionScope | null, ignored: ReadonlySet<string> = new Set()): string[] {
    const reads = this.grantRows(extensionId)
      .filter((g) => this.grantHere(g) && g.permission === 'data.read' && !ignored.has(g.id))
      .map((g) => ({ id: g.id, scope: parseGrantScope(g.scope) }));
    const lookup = itemLookup(this.s);
    const project = wanted ? scopeProject(wanted, lookup) : null;
    const kept = wanted ? new Set(reads.filter((g) => project !== null && g.scope && scopeProject(g.scope, lookup) === project).map((g) => g.id)) : this.oneProjectGrants(reads);
    return reads.filter((g) => !kept.has(g.id)).map((g) => g.id);
  }

  /** Contrôle d'un accord demandé ; aucune écriture. */
  protected async checkGrant(manifest: ExtensionManifest, g: GrantInput): Promise<CheckedGrant> {
    // REV-IA-5 (a) : premier contrôle (accord, installation avec accords, poste qui a reçu l'extension).
    const codeRefusal = manifest.execution ? this.codePlatformRefusal() : null;
    if (codeRefusal) throw new PosError('UNSUPPORTED', `Permission refusée : ${codeRefusal}`);
    if (!manifest.execution) throw new PosError('VALIDATION', 'Cette extension n’exécute pas de code : aucune permission ne peut lui être accordée.');
    const def = permissionDef(g.permission);
    if (!manifest.permissions.includes(g.permission)) {
      throw new PosError('VALIDATION', `La version ${manifest.version} de l’extension ne demande pas la permission « ${permissionName(g.permission)} » : rien n’est accordé au-delà de sa demande.`);
    }
    if (!def?.available) throw new PosError('VALIDATION', `La permission « ${permissionName(g.permission)} » n’est pas disponible dans cette version du logiciel.`);
    // Portée choisie explicitement (aucune portée « tout » par défaut) ; ses références doivent exister.
    const scope = g.scope;
    if (isUnscopedPermission(g.permission) && scope.kind !== 'workspace') {
      throw new PosError('VALIDATION', `La permission « ${def.label} » n’a pas de portée de données : son accord vaut pour tout l’Espace de travail.`);
    }
    // Panneaux (ADR-N8, ADRN8-11) : portée « tout l'espace » ou « un projet » seulement (emplacements P3-7).
    if (g.permission === 'ui.panel' && scope.kind !== 'workspace' && !(scope.kind === 'project' && scope.projectId)) {
      throw new PosError('VALIDATION', 'Un panneau s’accorde pour tout l’Espace de travail (accueil et écrans des projets) ou pour un projet (son écran).');
    }
    // EC-53 (D-08) : une extension qui déclare relayer la sortie d'une IA n'obtient jamais l'application sans confirmation.
    if (g.permission === 'data.apply' && manifest.relaysAiOutput === true) {
      throw new PosError('VALIDATION', 'Cette extension déclare relayer la sortie d’un assistant (IA) : « Appliquer sans confirmation » ne lui est pas accordé ; ses propositions attendent la validation d’une personne.');
    }
    // SEC-G-1 (CH-86, décision du propriétaire) : idem pour une version qui déclare l'accès au réseau — tout contenu
    // qui en vient exige une acceptation humaine consignée. Les versions déclarant les deux permissions sont refusées
    // à l'inspection (constat bloquant `apply_network`) ; cette règle vaut les versions déjà installées qui les
    // déclarent encore. Un accord réseau en vigueur rend ailleurs l'accord inerte (courtier, motif fermé), sans le
    // retirer : il est conservé comme politique et redevient effectif au retrait de l'accord réseau.
    if (g.permission === 'data.apply' && manifest.permissions.includes('network.hosts')) {
      throw new PosError('VALIDATION', 'Cette version déclare l’accès au réseau : une extension reliée au réseau ne peut pas appliquer elle-même ses résultats — « Appliquer sans confirmation » ne lui est pas accordé ; ses propositions exigent une acceptation humaine consignée.');
    }
    // `data.write` (P3-6) : une portée « objet » ne couvre que la modification ou le changement d'état de cet objet
    // (jamais une création) ; elle est donc permise.
    let hosts: ExtensionGrantHost[] | undefined;
    if (g.permission === 'network.hosts') {
      const declared = new Map((manifest.network?.hosts ?? []).map((h) => [h.origin, h.local]));
      const asked = new Map<string, boolean>();
      for (const h of g.hosts ?? []) {
        const raw = typeof h === 'string' ? h : h.origin;
        const origin = originOf(raw) ?? raw;
        asked.set(origin, (asked.get(origin) ?? false) || (typeof h !== 'string' && h.local === true));
      }
      if (asked.size === 0) throw new PosError('VALIDATION', 'Choisissez au moins un hôte déclaré par l’extension.');
      const outside = [...asked.keys()].filter((h) => !declared.has(h));
      if (outside.length > 0) throw new PosError('VALIDATION', `${outside.length > 1 ? 'Hôtes non déclarés' : 'Hôte non déclaré'} par l’extension : ${outside.join(', ')} — rien n’est accordé au-delà de sa déclaration.`);
      // Accès au réseau local : seulement pour une origine déclarée « hôte local », et accordé explicitement (M2-N-1).
      const notLocal = [...asked].filter(([o, local]) => local && declared.get(o) !== true).map(([o]) => o);
      if (notLocal.length > 0) throw new PosError('VALIDATION', `Accès au réseau local demandé pour une origine que l’extension ne déclare pas « hôte local » : ${notLocal.join(', ')} — rien n’est accordé.`);
      hosts = [...asked].map(([origin, local]) => ({ origin, local })).sort((a, b) => a.origin.localeCompare(b.origin));
    } else if (g.hosts !== undefined) {
      throw new PosError('VALIDATION', `Des hôtes ne s’accordent qu’avec la permission « ${permissionName('network.hosts')} ».`);
    }
    // Planification (mission 3) : intervalle choisi explicitement, borné ; aucun intervalle par défaut.
    let schedule: { everyMinutes: number } | undefined;
    if (g.permission === 'schedule') {
      const every = g.schedule?.everyMinutes;
      if (every === undefined) throw new PosError('VALIDATION', 'Choisissez l’intervalle des exécutions planifiées.');
      if (!Number.isInteger(every) || every < SCHEDULE_MIN_MINUTES || every > SCHEDULE_MAX_MINUTES) {
        throw new PosError('VALIDATION', `Intervalle des exécutions planifiées : de ${SCHEDULE_MIN_MINUTES} minutes à ${SCHEDULE_MAX_MINUTES / 1440} jours.`);
      }
      schedule = { everyMinutes: every };
    } else if (g.schedule !== undefined) {
      throw new PosError('VALIDATION', 'Un intervalle ne s’accorde qu’avec la permission « Planification ».');
    }
    if ((scope.kind === 'project' || scope.kind === 'type') && scope.projectId) await this.app.call('projects.get', { id: scope.projectId });
    if (scope.kind === 'object') await this.app.call('items.get', { id: scope.objectId });
    // FDP-12 : une extension reliée au réseau ne lit qu'un seul projet à la fois.
    if (g.permission === 'data.read' && readsAndSends(manifest.permissions) && scopeProject(canonicalScope(scope), itemLookup(this.s)) === null) {
      throw new PosError('VALIDATION', `${ONE_PROJECT_RULE} Choisissez un projet, un type d’élément d’un projet ou un élément : rien n’est accordé.`);
    }
    // Plafond (R-29) : l'accord reste contenu dans le plafond de l'espace, décidé par `scopeContains` de K.
    if (!withinCeiling(this.s, this.policy().ceiling, g.permission, scope)) {
      throw new PosError('VALIDATION', `Accord hors du plafond fixé pour cet Espace de travail (« ${def.label} », ${this.scopeText(scope)}) : rien n’est accordé.`);
    }
    return { permission: g.permission, scope, ...(hosts ? { hosts } : {}), ...(schedule ? { schedule } : {}) };
  }

  /**
   * Enregistre un accord donné sur ce poste (dans une transaction) ; un accord identique en vigueur n'est pas dupliqué. L'accord sans
   * effet dont il tient lieu, quel que soit le poste (donné avant que le poste ne soit noté, ou sous un autre profil d'ici), est retiré ;
   * celui d'un autre poste connu y reste.
   */
  protected insertGrant(extensionId: string, version: string, g: CheckedGrant): void {
    this.clearPanels(extensionId);
    const scope = JSON.stringify(canonicalScope(g.scope));
    const hosts = g.hosts ? serializeGrantHosts(g.hosts) : null;
    const schedule = g.schedule ? JSON.stringify({ everyMinutes: g.schedule.everyMinutes }) : null;
    const wanted = { permission: g.permission, scope, hosts, schedule };
    const replaced = this.grantRows(extensionId).filter((x) => x.revoked_at === null && !this.grantHere(x) && placeOf(x.node, this.station) !== 'other' && (sameGrant(x, wanted) || (g.permission === 'schedule' && x.permission === 'schedule')));
    this.revokeGrantRows(extensionId, replaced.map((x) => x.id), GRANT_REPLACED);
    if (this.grantRows(extensionId).some((x) => this.grantHere(x) && sameGrant(x, wanted))) return;
    const id = newId();
    const now = this.s.now();
    this.s.db.run(
      'INSERT INTO extension_grants (id, extension_id, permission, scope, version, granted_at, granted_by, hosts, schedule, granted_by_id, node) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, extensionId, g.permission, scope, version, now, this.s.actor.name, hosts, schedule, this.s.actor.id, this.station,
    );
    // Première échéance : un intervalle après l'accord (jamais d'exécution immédiate à l'accord).
    if (g.schedule) {
      this.s.db.run('INSERT INTO extension_schedule_state (grant_id, next_due_at) VALUES (?, ?)', id, addMinutes(now, g.schedule.everyMinutes));
      // Lien de ce poste, hors base (D-1476) : une planification ne s'exécute que si elle figure aussi ici.
      recordSchedulePlace(this.app.settings, this.s.info.id, id, now);
    }
    this.s.record({
      projectId: null,
      entityKind: EXTENSION_ENTITY,
      entityId: extensionId,
      action: 'extensions.permission_granted',
      data: {
        summary: `Permission « ${permissionName(g.permission)} » accordée à l’extension ${extensionId} (${this.scopeText(g.scope)}${g.hosts ? ` ; hôtes : ${grantHostsText(g.hosts)}` : ''}${g.schedule ? ` ; toutes les ${g.schedule.everyMinutes} min, au nom de ${this.s.actor.name}` : ''})`,
        grantId: id,
        permission: g.permission,
        scope: g.scope,
        ...(g.hosts ? { hosts: g.hosts } : {}),
        ...(g.schedule ? { schedule: g.schedule, account: { id: this.s.actor.id, name: this.s.actor.name } } : {}),
        version,
      },
    });
  }

  async grant(id: string, g: GrantInput): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state === 'uninstalled') throw new PosError('VALIDATION', 'Cette extension est désinstallée.');
    const manifest = this.currentManifest(r);
    const checked = await this.checkGrant(manifest, g);
    let replaced: string[] = [];
    this.s.tx(() => {
      // FDP-12 : lecture et réseau ensemble → l'accord sur un autre projet remplace le précédent, dans la même transaction.
      if (checked.permission === 'data.read' && readsAndSends(manifest.permissions)) {
        replaced = this.readsToDrop(id, canonicalScope(checked.scope));
        this.revokeGrantRows(id, replaced, READ_REPLACED);
      }
      this.insertGrant(id, r.current_version, checked);
    });
    // Une exécution en cours a pu lire le projet précédent : elle ne passe pas au suivant.
    if (replaced.length > 0) this.stopRuns(id, 'lecture accordée pour un autre projet');
    return this.get(id);
  }

  async revoke(id: string, grantId: string, reason: string | undefined): Promise<ExtensionDetail> {
    this.requireRow(id);
    const g = this.grantRows(id).find((x) => x.id === grantId);
    if (!g) throw new PosError('NOT_FOUND', 'Accord introuvable pour cette extension.');
    if (g.revoked_at !== null) throw new PosError('VALIDATION', 'Cet accord est déjà retiré.');
    // Retrait immédiat : l'accord est retiré en base (relu à chaque appel) PUIS les exécutions en cours sont arrêtées.
    this.s.tx(() => {
      this.s.db.run('UPDATE extension_grants SET revoked_at = ?, revoked_by = ?, revoke_reason = ? WHERE id = ?', this.s.now(), this.s.actor.name, reason || null, grantId);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.permission_revoked',
        data: { summary: `Permission « ${permissionName(g.permission)} » retirée à l’extension ${id}${reason ? ` (${reason})` : ''} ; exécutions en cours arrêtées`, grantId, permission: g.permission, reason: reason || null },
      });
    });
    this.stopRuns(id, 'permission retirée');
    return this.get(id);
  }

  /** Intervalle et prochaine échéance d'un accord `schedule` ; `null` pour les autres permissions. */
  protected grantSchedule(g: GrantRow): ExtensionGrant['schedule'] {
    if (g.permission !== 'schedule' || g.schedule === null) return null;
    const every = parseJson<{ everyMinutes?: unknown } | null>(g.schedule, null)?.everyMinutes;
    if (typeof every !== 'number') return null;
    const state = this.s.db.get<{ next_due_at: string }>('SELECT next_due_at FROM extension_schedule_state WHERE grant_id = ?', g.id);
    return { everyMinutes: every, nextDueAt: g.revoked_at === null ? (state?.next_due_at ?? null) : null };
  }
}
