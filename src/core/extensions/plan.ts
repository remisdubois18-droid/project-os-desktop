/**
 * Plan d'installation d'une extension (UC-38) : pour chaque contribution, ce qui sera ajouté, ce qui existe déjà et
 * ce qui est refusé, et la situation de l'extension (nouvelle, mise à jour, réinstallation, version plus ancienne).
 * Logique pure : les faits de l'espace sont lus par le module (aperçu des packs par `studio.readPack`, inspection des
 * modèles par `documents.inspectFile`, contributions déjà installées) et passés ici.
 *
 * Règles : aucun remplacement silencieux (une version de méthode déjà présente avec un autre contenu est refusée,
 * jamais remplacée) ; une clé de méthode déjà utilisée dans l'espace hors de cette extension est signalée ; une
 * version plus ancienne que la version installée est refusée ; une contribution identique ne crée aucun doublon.
 */
import type {
  ExtensionFinding,
  ExtensionInstallMode,
  ExtensionManifest,
  ExtensionState,
  InspectedContribution,
} from '../contracts/api/extensions';
import { METHOD_DEPRECATION_REASON_MAX } from '../contracts/api/core';
import type { TemplateRemark } from '../contracts/api/documents';
import type { PackPreview } from '../contracts/api/studio';
import type { PackFilePreview } from '../contracts/api/packs';
import { SEMVER_PATTERN } from '../contracts/method';
import { compareSemver } from '../domain/semver';
import { plural } from '../domain/text';

export interface MethodFacts {
  contributionId: string;
  /** Aperçu du pack par `studio.readPack`, ou erreur de lecture (pack illisible, altéré…). */
  preview: PackPreview | null;
  readError: string | null;
  /** Versions de la même clé déjà présentes dans l'espace et apportées par CETTE extension. */
  ownVersions: string[];
}

export interface TemplateFacts {
  contributionId: string;
  inspection: {
    slots: number;
    problems: string[];
    remarks?: TemplateRemark[];
    identifying: string[];
    activeContent?: string[];
    /** Parties illisibles du paquet (`documents.inspectFile`, L-5), affichées ; la remarque `unreadable_part` est alors écartée. */
    unreadable?: { part: string; reason: string; metadata: boolean }[];
  } | null;
  readError: string | null;
  /** Modèle déjà installé par cette extension avec le même fichier (même empreinte), s'il existe encore. */
  existingTemplateId: string | null;
}

/** Pack d'éléments (mission 4) : aperçu par `packs.read` (fonction de G), ou erreur de lecture. */
export interface PackFacts {
  contributionId: string;
  preview: PackFilePreview | null;
  readError: string | null;
}

export interface InstallPlanInput {
  manifest: ExtensionManifest;
  /** Extension déjà connue de l'espace : version, état, contributions mises hors service par sa désactivation. */
  installed: { version: string; state: ExtensionState; disabledContributions: number } | null;
  methods: MethodFacts[];
  templates: TemplateFacts[];
  packs?: PackFacts[];
}

export interface InstallPlan {
  mode: ExtensionInstallMode | null;
  contributions: InspectedContribution[];
  findings: ExtensionFinding[];
}

/**
 * Situation de l'extension ; `null` si la version du manifeste est invalide (le constat « version » l'explique :
 * aucune comparaison n'est tentée, revue du moment C, C-I-3).
 */
export function installMode(manifestVersion: string, installed: { version: string } | null): ExtensionInstallMode | null {
  if (!installed) return 'new';
  if (!SEMVER_PATTERN.test(manifestVersion) || !SEMVER_PATTERN.test(installed.version)) return null;
  const c = compareSemver(manifestVersion, installed.version);
  return c > 0 ? 'upgrade' : c === 0 ? 'reinstall' : 'downgrade';
}

export function buildInstallPlan(input: InstallPlanInput): InstallPlan {
  const { manifest } = input;
  const findings: ExtensionFinding[] = [];
  const mode = installMode(manifest.version, input.installed);
  if (mode === 'downgrade') {
    findings.push({
      severity: 'blocking',
      code: 'downgrade',
      message: `La version ${input.installed!.version} de cette extension est déjà installée ; la version ${manifest.version} est plus ancienne et n’est pas installée (rien n’est remplacé).`,
    });
  }
  if (mode === 'upgrade') {
    findings.push({
      severity: 'info',
      code: 'upgrade',
      message: `Mise à jour de la version ${input.installed!.version} vers ${manifest.version} : les nouvelles versions de méthodes s’ajoutent aux précédentes ; les projets existants restent sur leur version tant que vous ne la changez pas.`,
    });
  }
  if (input.installed?.state === 'uninstalled') {
    const n = input.installed.disabledContributions;
    findings.push({
      severity: 'info',
      code: 'reinstall_uninstalled',
      message: `Cette extension avait été désinstallée : elle sera de nouveau active${n > 0 ? ` et ${n > 1 ? `ses ${n} contributions mises` : 'sa contribution mise'} hors service par sa désactivation ${n > 1 ? 'seront remises' : 'sera remise'} en service` : ''}.`,
    });
  }
  if (input.installed?.state === 'disabled') {
    findings.push({
      severity: 'blocking',
      code: 'disabled',
      message: 'Cette extension est désactivée dans l’Espace de travail : réactivez-la avant d’en installer une autre version (rien n’est remis en service sans votre décision).',
    });
  }

  const methods = new Map(input.methods.map((m) => [m.contributionId, m]));
  const templates = new Map(input.templates.map((t) => [t.contributionId, t]));
  const packs = new Map((input.packs ?? []).map((p) => [p.contributionId, p]));
  const contributions: InspectedContribution[] = manifest.contributions.map((c) => {
    if (c.kind === 'pack') {
      // Pack d'éléments (mission 4) : lu par `packs.read` ; jamais remplacé ni copié sous une autre clé.
      const f = packs.get(c.id);
      const base = { ...c, method: null, template: null };
      if (!f || !f.preview) {
        const message = `Ensemble d’éléments réutilisables illisible : ${f?.readError ?? 'aucune information'}`;
        findings.push({ severity: 'blocking', code: 'element_pack', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
        return { ...base, pack: null, action: 'refused', message };
      }
      const p = f.preview;
      const pack = { key: p.pack.key, version: p.pack.version, name: p.pack.name, counts: p.pack.counts };
      if (p.state === 'conflict') {
        const message = `La version ${p.pack.version} de l’ensemble « ${p.pack.name} » existe déjà dans la bibliothèque des éléments réutilisables avec un autre contenu : une extension ne la remplace pas et ne l’importe pas sous une autre clé. L’extension doit être corrigée par son auteur (nouvelle version ou autre clé).`;
        findings.push({ severity: 'blocking', code: 'element_pack_conflict', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
        return { ...base, pack, action: 'refused', message };
      }
      if (p.pack.counts.templates > 0) {
        findings.push({
          severity: 'info',
          code: 'element_pack_templates',
          message: `Ensemble « ${p.pack.name} » : ${plural(p.pack.counts.templates, 'modèle référencé', 'modèles référencés')} par empreinte ; ${p.pack.counts.templates > 1 ? 'ils se rattachent' : 'il se rattache'} dans la bibliothèque des éléments réutilisables (les modèles eux-mêmes ne sont pas dans l’ensemble).`,
          contributionId: c.id,
        });
      }
      if (p.state === 'identical') return { ...base, pack, action: 'unchanged', message: p.stateMessage };
      return {
        ...base,
        pack,
        action: 'add',
        message: `Ensemble d’éléments réutilisables « ${p.pack.name} » ${p.pack.version} ajouté à la bibliothèque des éléments réutilisables (${plural(p.pack.counts.workflows, 'jeu de statuts', 'jeux de statuts')}, ${plural(p.pack.counts.forms, 'formulaire', 'formulaires')}) ; il reste dans la bibliothèque des éléments réutilisables si l’extension est désactivée ou désinstallée.`,
      };
    }
    if (c.kind === 'method') {
      const f = methods.get(c.id);
      const base = { ...c, template: null };
      if (!f || !f.preview) {
        const message = `Fichier de méthode illisible : ${f?.readError ?? 'aucune information'}`;
        findings.push({ severity: 'blocking', code: 'method_pack', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
        return { ...base, method: null, action: 'refused', message };
      }
      const p = f.preview;
      const method = { key: p.key, version: p.version, name: p.name, summary: p.summary };
      // Alertes de la simulation du pack (`studio.readPack`) : reprises telles quelles (revue du moment C, C-I-8).
      for (const sf of p.issues.length === 0 ? p.findings : []) {
        findings.push({ severity: sf.severity, code: 'method_simulation', message: `Méthode « ${p.name} » ${p.version} : ${sf.message}`, contributionId: c.id });
      }
      if (p.issues.length > 0) {
        const message = `La méthode « ${p.name} » contient ${plural(p.issues.length, 'erreur', 'erreurs')} de validation : elle ne peut pas être installée.`;
        findings.push({ severity: 'blocking', code: 'method_invalid', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
        return { ...base, method, action: 'refused', message };
      }
      if (p.install === 'conflict' || p.install === 'reserved') {
        const message = `${p.installMessage} L’extension doit être corrigée par son auteur (nouvelle version ou autre clé) : rien n’est remplacé.`;
        findings.push({ severity: 'blocking', code: 'method_conflict', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
        return { ...base, method, action: 'refused', message };
      }
      const others = p.installedVersions.filter((v) => v.version !== p.version && !f.ownVersions.includes(v.version));
      if (others.length > 0) {
        findings.push({
          severity: 'warning',
          code: 'method_key_used',
          message: `Contribution « ${c.id} » : la clé « ${p.key} » est déjà utilisée dans l’Espace de travail par une méthode qui n’est pas issue de cette extension (${others.length > 1 ? 'versions' : 'version'} ${others
            .map((v) => v.version)
            .join(', ')}) : la version ${p.version} s’ajoutera à cette méthode et pourra être proposée comme version pour ses projets.`,
          contributionId: c.id,
        });
      }
      if (p.install === 'identical') return { ...base, method, action: 'unchanged', message: p.installMessage };
      return { ...base, method, action: 'add', message: `Méthode « ${p.name} » ${p.version} ajoutée à l’Espace de travail, publiée et non modifiable.` };
    }
    const f = templates.get(c.id);
    const base = { ...c, method: null };
    if (!f || !f.inspection) {
      const message = `Modèle illisible : ${f?.readError ?? 'aucune information'}`;
      findings.push({ severity: 'blocking', code: 'template_file', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
      return { ...base, template: null, action: 'refused', message };
    }
    const template = { slots: f.inspection.slots, identifying: f.inspection.identifying };
    // Remarques de l'inspection du modèle (`documents.inspectFile`), reprises comme informations (C-I-8), sauf ce qui
    // est déjà couvert : le contenu actif est un constat bloquant ci-dessous, et les métadonnées identifiantes sont
    // retirées de la copie versée en bibliothèque (annoncé dans le message de la contribution).
    const unreadable = f.inspection.unreadable ?? [];
    for (const r of f.inspection.remarks ?? []) {
      if (r.code === 'active_content' || r.code === 'identifying_metadata') continue;
      // Parties illisibles : affichées ci-dessous par `unreadable`, la remarque qui les répète est écartée (L-5).
      if ((r.code as string) === 'unreadable_part' && unreadable.length > 0) continue;
      findings.push({ severity: 'info', code: 'template_notice', message: `Modèle « ${c.name} » : ${r.message}`, contributionId: c.id });
    }
    // Partie illisible qui peut porter des métadonnées (M2-N-3, P-9) : leur retrait, exigé pour verser le modèle en
    // bibliothèque, est impossible à garantir ; refus annoncé AVANT l'installation (message aligné sur celui de L,
    // `anonymizedCopy`). Une extension ne peut pas conserver ces métadonnées. Les autres parties illisibles : attention.
    const withMetadata = unreadable.filter((u) => u.metadata);
    const plain = unreadable.filter((u) => !u.metadata);
    if (plain.length > 0) {
      findings.push({
        severity: 'warning',
        code: 'template_unreadable',
        message: `Modèle « ${c.name} » : ${plain.length > 1 ? 'parties illisibles, non analysées' : 'partie illisible, non analysée'} — ${plain.map((u) => `${u.part} (${u.reason})`).join(' ; ')} ; ${plain.length > 1 ? 'elles ne portent' : 'elle ne porte'} pas de métadonnées identifiantes.`,
        contributionId: c.id,
      });
    }
    if (withMetadata.length > 0) {
      const message = `Retrait des métadonnées identifiantes impossible pour le modèle « ${c.name} » : ${withMetadata.map((u) => `la partie ${u.part} est illisible (${u.reason})`).join(' ; ')}. Une extension ne peut pas installer ce modèle : corrigez le fichier dans le paquet.`;
      findings.push({ severity: 'blocking', code: 'template_unreadable_metadata', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
      return { ...base, template, action: 'refused', message };
    }
    // Contenu actif (macros, objets incorporés, ActiveX, ressources externes ; EC-31) : toujours bloquant pour une
    // extension, confirmer l'installation ne vaut pas accepter ce contenu (décision d'ensemble : R-17). Quel que soit le
    // format (documents, classeurs, présentations : tout ce que signale `documents.inspectFile` de L), et même si le
    // contenu actif n'est signalé que par une remarque `active_content`.
    const remarked = (f.inspection.remarks ?? []).filter((r) => r.code === 'active_content').map((r) => r.message.replace(/^Contenu actif : /, ''));
    const active = [...new Set([...(f.inspection.activeContent ?? []), ...remarked])];
    if (active.length > 0) {
      const message = `Le modèle « ${c.name} » contient du contenu actif (${active.join(' ; ')}) : une extension ne peut pas l’installer.`;
      findings.push({ severity: 'blocking', code: 'template_active_content', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
      return { ...base, template, action: 'refused', message };
    }
    if (f.inspection.problems.length > 0) {
      const message = `Le modèle « ${c.name} » présente des problèmes : ${f.inspection.problems.join(' ; ')}`;
      findings.push({ severity: 'blocking', code: 'template_invalid', message: `Contribution « ${c.id} » : ${message}`, contributionId: c.id });
      return { ...base, template, action: 'refused', message };
    }
    if (f.existingTemplateId) {
      return { ...base, template, action: 'unchanged', message: `Le modèle « ${c.name} » est déjà dans la bibliothèque générique de l’Espace de travail à l’identique : aucun doublon.` };
    }
    const stripped = f.inspection.identifying.length > 0 ? ` ; métadonnées identifiantes retirées de la copie (${f.inspection.identifying.join(', ')})` : '';
    return {
      ...base,
      template,
      action: 'add',
      message: `Modèle « ${c.name} » ajouté à la bibliothèque générique de l’Espace de travail (sans association, ${plural(f.inspection.slots, 'emplacement', 'emplacements')})${stripped}. Relisez son contenu visible (texte, noms, logos, images) : il est copié tel quel.`,
    };
  });
  return { mode, contributions, findings };
}


/**
 * Motif de dépréciation posé par la désactivation d'une extension, borné à la limite du contrat du noyau (revue du
 * moment C, C-I-4) : le motif de l'utilisateur est abrégé si besoin, jamais le nom de l'extension au point de
 * disparaître.
 */
export function deprecationReason(extensionName: string, reason: string, max = METHOD_DEPRECATION_REASON_MAX): string {
  const name = extensionName.length > 200 ? `${extensionName.slice(0, 199)}…` : extensionName;
  const full = `Extension « ${name} » désactivée : ${reason.trim()}`;
  return full.length <= max ? full : `${full.slice(0, max - 1)}…`;
}
