/**
 * Fabrication d'extensions de test (UC-38) : archives « project-os/extension » v1 au contenu neutre (méthode
 * « Suivi léger » dérivée de la méthode simple fournie, modèle « Fiche de synthèse »). Aucun contenu d'organisation.
 */
import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { simpleMethod_1_0_0 } from '../../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../../src/core/studio/pack';
import { checksumOf, sha256 } from '../../../src/backend/util/hash';
import { ZipWriter } from '../../../src/backend/util/zip';
import { signExtensionManifest } from '../../../src/backend/modules/extensions/signature';
import { writeDocx } from '../documents/docx-builder';

/** Date de toutes les entrées des paquets de test. */
export const PACKAGE_ENTRY_DATE = new Date('2026-09-27T10:00:00.000Z');

export const EXT_ID = 'exemple.suivi_leger';
export const EXT_METHOD_KEY = 'exemple.suivi_leger';

/** Méthode neutre publiable (copie de la méthode simple 1.0.0 sous une autre clé). */
export function neutralMethod(version = '1.0.0', key = EXT_METHOD_KEY, name = 'Suivi léger'): MethodDefinition {
  const def = structuredClone(simpleMethod_1_0_0);
  return { ...def, key, version, name, description: 'Méthode de démonstration apportée par une extension de test.' };
}

export interface ExtensionSpec {
  id?: string;
  name?: string;
  version?: string;
  minAppVersion?: string;
  methods?: MethodDefinition[];
  /** Modèles : nom et chemin d'un DOCX existant ; `file` : nom d'entrée imposé (par défaut `templates/modele-<n>.docx`). */
  templates?: { name: string; docx: string; file?: string }[];
  /** Modification libre du manifeste avant écriture (cas d'erreur). */
  mutate?: (manifest: Record<string, unknown>) => void;
  /** Entrées supplémentaires de l'archive (non déclarées, exécutables…). */
  extra?: { name: string; data: Buffer }[];
  /** Remplace le contenu d'un fichier APRÈS le calcul des empreintes (altération). */
  tamper?: { name: string; data: Buffer };
  /** Code de l'extension (lot X2) : texte du fichier `code/main.js`, déclaré par `execution`. */
  code?: string;
  /** Permissions demandées (par défaut : aucune). */
  permissions?: string[];
  /** Signature (`extension.sig`) par cette clé et ce nom d'éditeur ; `sigText` impose un contenu brut. */
  sign?: { key: KeyObject; publisher?: string };
  sigText?: string;
  /** Hôtes réseau déclarés (`network.hosts`, mission 2). */
  network?: { hosts: { url: string; local?: boolean }[] };
  /** Packs d'éléments (mission 4) : texte du fichier (`project-os/element-pack`), nom d'entrée `packs/<nom>.json`. */
  elementPacks?: { name: string; text: string }[];
  /** Remplace le manifeste APRÈS la signature (altération du manifeste signé). */
  tamperManifest?: (manifest: Record<string, unknown>) => void;
}

/** Paire de clés Ed25519 d'éditeur de test. */
export function publisherKey(): KeyObject {
  return generateKeyPairSync('ed25519').privateKey;
}

export function buildExtension(path: string, spec: ExtensionSpec = {}): string {
  const files: { name: string; data: Buffer }[] = [];
  const contributions: Record<string, unknown>[] = [];
  for (const m of spec.methods ?? [neutralMethod()]) {
    const pack = buildPack(m, { author: 'Auteur de test', exportedAt: '2026-09-27T10:00:00.000Z', software: { name: 'Project OS', version: '0.3.0' } }, checksumOf);
    const data = Buffer.from(serializePack(pack), 'utf8');
    const name = `methods/${m.key}-${m.version}.json`;
    files.push({ name, data });
    contributions.push({ id: `methode-${m.key}-${m.version}`, kind: 'method', file: name, sha256: sha256(data), name: m.name, description: m.description });
  }
  (spec.templates ?? []).forEach((t, i) => {
    const data = readFileSync(t.docx);
    const name = t.file ?? `templates/modele-${i + 1}.docx`;
    files.push({ name, data });
    contributions.push({ id: `modele-${i + 1}`, kind: 'template', file: name, sha256: sha256(data), name: t.name, description: 'Modèle générique de test.' });
  });
  (spec.elementPacks ?? []).forEach((p, i) => {
    const data = Buffer.from(p.text, 'utf8');
    const name = `packs/pack-${i + 1}.json`;
    files.push({ name, data });
    contributions.push({ id: `pack-${i + 1}`, kind: 'pack', file: name, sha256: sha256(data), name: p.name, description: 'Ensemble d’éléments réutilisables de test.' });
  });
  if (spec.code !== undefined) {
    const data = Buffer.from(spec.code, 'utf8');
    files.push({ name: 'code/main.js', data });
  }
  const manifest: Record<string, unknown> = {
    format: 'project-os/extension',
    formatVersion: 1,
    id: spec.id ?? EXT_ID,
    name: spec.name ?? 'Suivi léger (exemple)',
    version: spec.version ?? '1.0.0',
    description: 'Extension de démonstration : une méthode et, le cas échéant, des modèles génériques.',
    publisher: 'Éditeur de test',
    license: 'CC-BY-4.0',
    compatibility: { minAppVersion: spec.minAppVersion ?? '0.0.0', formats: { 'project-os/method-pack': 1, 'project-os/method': 1 } },
    permissions: spec.permissions ?? [],
    contributions,
    createdAt: '2026-09-27T10:00:00.000Z',
    ...(spec.code !== undefined ? { execution: { entry: 'code/main.js', sha256: sha256(Buffer.from(spec.code, 'utf8')), api: 1 } } : {}),
    ...(spec.network ? { network: spec.network } : {}),
  };
  spec.mutate?.(manifest);
  if (existsSync(path)) unlinkSync(path);
  const w = new ZipWriter(path);
  let manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const sig = spec.sigText ?? (spec.sign ? signExtensionManifest(manifestBytes, spec.sign.key, spec.sign.publisher ?? 'Éditeur de test') : null);
  if (spec.tamperManifest) {
    spec.tamperManifest(manifest);
    manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }
  // Date fixe de toutes les entrées : deux paquets au même contenu ont la même empreinte, quelle que soit l'heure de
  // leur construction (test instable E6 : frontière de 2 s des dates ZIP).
  w.add('extension.json', manifestBytes, PACKAGE_ENTRY_DATE);
  if (sig !== null) w.add('extension.sig', Buffer.from(sig, 'utf8'), PACKAGE_ENTRY_DATE);
  for (const f of files) w.add(f.name, spec.tamper?.name === f.name ? spec.tamper.data : f.data, PACKAGE_ENTRY_DATE);
  for (const e of spec.extra ?? []) w.add(e.name, e.data, PACKAGE_ENTRY_DATE);
  w.finish();
  return path;
}

/** DOCX générique de test (un emplacement « titre »), éventuellement avec des métadonnées identifiantes. */
export function neutralDocx(dir: string, name = 'synthese.docx', identifying = false): string {
  const extra = identifying
    ? [
        { name: 'docProps/core.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Personne Exemple</dc:creator></cp:coreProperties>' },
      ]
    : [];
  return writeDocx(join(dir, name), undefined, 'Fiche de synthèse {{titre}}', extra);
}

/**
 * Extension à code neutre (aucune méthode ni modèle) : `code` est le corps d'une fonction asynchrone `(pos, input)`
 * exécutée dans l'environnement isolé ; `pos.call(capacité, paramètres)` est le seul canal.
 */
export function buildCodeExtension(path: string, code: string, spec: Omit<ExtensionSpec, 'code' | 'methods'> = {}): string {
  return buildExtension(path, {
    id: 'exemple.lecture',
    name: 'Lecture d’un projet (exemple)',
    permissions: ['data.read'],
    ...spec,
    methods: [],
    code,
  });
}
