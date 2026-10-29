/**
 * Montage d'essai de la reprise depuis un autre projet (B4) : une méthode à deux versions, un projet clôturé à la version
 * ancienne, un projet archivé, un projet actif (cible) à la version récente, un projet d'une autre méthode, un modèle publié.
 * Les fabricants viennent des fixtures de `documents` et de `reprise`, importées sans modification.
 */
import { join } from 'node:path';
import type { BackendApp } from '../../../src/backend/app/backend-app';
import type { Binding } from '../../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../documents/method';
import { writeDocx } from '../documents/docx-builder';
import { b4Method, NEW_VERSION, OLD_VERSION } from './method';

export const OTHER_METHOD_KEY = 'test.autremethode';

export interface B4Montage {
  /** Projet cible (actif, version récente) : celui où l'on génère. */
  targetId: string;
  templateId: string;
  /** Projet de l'an dernier (clôturé, version ancienne). */
  closedId: string;
  /** Projet archivé (version récente). */
  archivedId: string;
  /** Projet d'une autre méthode. */
  foreignId: string;
}

export const SENTINELS = {
  closedName: 'Plan 2025 SENTINELLE-PROJET',
  archivedName: 'Archive 2024 SENTINELLE-ARCHIVE',
  foreignName: 'Projet étranger SENTINELLE-ETRANGER',
  docTitle: 'Plan de projet SENTINELLE-TITRE',
  resume: 'Résumé SENTINELLE-VALEUR',
};

export async function closeProject(app: BackendApp, id: string): Promise<void> {
  const p = await app.call('projects.get', { id });
  await app.call('projects.close', { id, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
}

export async function b4Montage(app: BackendApp, root: string): Promise<B4Montage> {
  await app.call('methods.importDefinition', { definition: b4Method(OLD_VERSION) });
  const closed = await app.call('projects.create', { name: SENTINELS.closedName, code: 'OLD', methodKey: NOTE_METHOD_KEY, methodVersion: OLD_VERSION, fields: { objectif: 'Ancien', responsable: 'Camille' } });
  await app.call('methods.importDefinition', { definition: b4Method(NEW_VERSION) });
  const archived = await app.call('projects.create', { name: SENTINELS.archivedName, code: 'ARC', methodKey: NOTE_METHOD_KEY, methodVersion: NEW_VERSION, fields: { objectif: 'Archive', responsable: 'Camille' } });
  const target = await app.call('projects.create', { name: 'Plan 2026', code: 'NEW', methodKey: NOTE_METHOD_KEY, methodVersion: NEW_VERSION, fields: { objectif: 'Nouveau', responsable: 'Camille' } });
  await app.call('methods.importDefinition', { definition: { ...noteMethod(), key: OTHER_METHOD_KEY, name: 'Autre méthode' } });
  const foreign = await app.call('projects.create', { name: SENTINELS.foreignName, code: 'FOR', methodKey: OTHER_METHOD_KEY, fields: { objectif: 'Étranger', responsable: 'X' } });
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return { targetId: target.id, templateId: t.id, closedId: closed.id, archivedId: archived.id, foreignId: foreign.id };
}
