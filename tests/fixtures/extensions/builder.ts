/**
 * Fabrication d'extensions de test (UC-38) : archives « project-os/extension » v1 au contenu neutre (méthode
 * « Suivi léger » dérivée de la méthode simple fournie, modèle « Fiche de synthèse »). Aucun contenu d'organisation.
 */
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { simpleMethod_1_0_0 } from '../../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../../src/core/studio/pack';
import { checksumOf, sha256 } from '../../../src/backend/util/hash';
import { ZipWriter } from '../../../src/backend/util/zip';
import { writeDocx } from '../documents/docx-builder';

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
    permissions: [],
    contributions,
    createdAt: '2026-09-27T10:00:00.000Z',
  };
  spec.mutate?.(manifest);
  if (existsSync(path)) unlinkSync(path);
  const w = new ZipWriter(path);
  w.add('extension.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'));
  for (const f of files) w.add(f.name, spec.tamper?.name === f.name ? spec.tamper.data : f.data);
  for (const e of spec.extra ?? []) w.add(e.name, e.data);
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
