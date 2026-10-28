/** Montage d'essai de la reprise (B3) : projet, deux modèles publiés (emplacements nommés différemment), documents. */
import { join } from 'node:path';
import type { BackendApp } from '../../../src/backend/app/backend-app';
import type { Binding } from '../../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY } from '../documents/method';
import { p, writeDocx } from '../documents/docx-builder';
import { repriseMethod } from './method';

/** Corps du second modèle : mêmes données, autres noms d'emplacements, aucune liste. */
export function secondBody(): string {
  return [p('Projet : {{proj2}}'), p('But : {{but2}}'), p('Chef : {{chef2}}'), p('Qui : {{qui2}}'), p('Rédigé par : {{plume2}}')].join('');
}

export const SECOND_BINDINGS = [
  { slot: 'proj2', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'but2', kind: 'scalar', source: 'project.fields.objectif', label: 'Projet — Objectif' },
  { slot: 'chef2', kind: 'scalar', source: 'project.fields.responsable', label: 'Projet — Responsable du projet' },
  { slot: 'qui2', kind: 'scalar', source: 'doc.fields.redacteur', label: 'Note — Rédacteur' },
  { slot: 'plume2', kind: 'scalar', source: 'doc.fields.auteur', label: 'Note — Auteur' },
] as const;

export interface Montage {
  projectId: string;
  /** Modèle principal (NOTE_BINDINGS). */
  templateId: string;
  /** Second modèle (SECOND_BINDINGS). */
  secondTemplateId: string;
}

export async function montage(app: BackendApp, root: string, opts: { projectFields?: Record<string, string> } = {}): Promise<Montage> {
  await app.call('methods.importDefinition', { definition: repriseMethod() });
  const project = await app.call('projects.create', {
    name: 'Refonte intranet',
    code: 'PRJ',
    methodKey: NOTE_METHOD_KEY,
    fields: opts.projectFields ?? { objectif: 'Moderniser l’intranet', responsable: 'Camille' },
  });
  const publish = async (file: string, name: string, bindings: readonly unknown[], body?: string, header?: string) => {
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(root, file), body, header), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: bindings as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    return t.id;
  };
  const templateId = await publish('Note.docx', 'Note', NOTE_BINDINGS);
  const secondTemplateId = await publish('Second.docx', 'Second modèle', SECOND_BINDINGS, secondBody(), 'Entête fixe');
  return { projectId: project.id, templateId, secondTemplateId };
}
