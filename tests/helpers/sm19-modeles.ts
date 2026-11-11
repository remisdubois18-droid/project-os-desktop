/** Aides des essais SM-19 : méthode de test au format 2, modèle publié, copie de méthode, projet passé à la copie, comptes. */
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';

export { NOTE_METHOD_KEY };

/** Appel d'une méthode d'API par son nom : permet d'écrire un essai avant que le contrat existe (essai rouge). */
export const appel = (app: BackendApp, method: string, params: unknown): Promise<any> => (app as unknown as { call: (m: string, p: unknown) => Promise<unknown> }).call(method, params);

/** La méthode de test documentaire au format 2, avec un document attendu « Note de lancement » (sorte « note », fin du projet). */
export function methodeV2(key = NOTE_METHOD_KEY, version = '1.0.0'): MethodDefinition {
  const def = noteMethod(version) as MethodDefinition & Record<string, unknown>;
  def.key = key;
  def.formatVersion = 2;
  def.deliverables = [
    { id: 'doc_note', label: 'Note de lancement', phase: null, typeKey: 'note', obligation: 'optional' },
    { id: 'doc_action', label: 'Fiche d’action', phase: null, typeKey: 'action', obligation: 'optional' },
  ];
  return def;
}

/** Modèle associé à (méthode, sorte), correspondances posées, version 1 publiée. */
export async function modelePublie(app: BackendApp, root: string, o: { name?: string; methodKey?: string; typeKey?: string; file?: string } = {}) {
  const path = writeDocx(join(root, o.file ?? 'modele.docx'));
  const t = await app.call('documents.importTemplate', { sourcePath: path, name: o.name ?? 'Note de lancement', methodKey: o.methodKey ?? NOTE_METHOD_KEY, typeKey: o.typeKey ?? 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}

/** Copie publiée à l'identique de `from` sous `key` (filiation par `derived_from_key`). */
export async function copiePubliee(app: BackendApp, from: { key: string; version: string }, key: string, name: string) {
  const draft = await app.call('methods.createDraft', { from, key, name });
  return app.call('methods.publish', { key, version: draft.version });
}

/** Passe le projet à la méthode `toKey` (copie). */
export async function passerALaCopie(app: BackendApp, projectId: string, toKey: string, toVersion = '1.0.0') {
  const current = (await app.call('projects.get', { id: projectId })).project;
  return app.call('projects.migrate', { id: projectId, rev: current.rev, toVersion, toKey });
}

/** Comptes qui ne doivent jamais bouger quand un modèle n'est ni copié ni effacé. */
export function comptes(app: BackendApp) {
  const db = app.requireSession().db;
  const n = (sql: string) => db.all<{ n: number }>(sql)[0]!.n;
  return {
    modeles: n('SELECT count(*) n FROM document_templates'),
    versions: n('SELECT count(*) n FROM document_template_versions'),
    empreintes: db.all<{ sha256: string }>('SELECT sha256 FROM document_template_versions ORDER BY sha256').map((r) => r.sha256).join(','),
    chemins: db.all<{ relative_path: string }>('SELECT relative_path FROM document_template_versions ORDER BY relative_path').map((r) => r.relative_path).join(','),
  };
}
