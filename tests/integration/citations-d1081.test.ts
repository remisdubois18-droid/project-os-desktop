/** D-1080, D-1081 — une fiche citée dans une page se retrouve depuis la fiche : dernière version seule, projet seul, archive écartée. */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativeEditBlock } from '../../src/core/contracts/api/documents';
import { citeAddress, citeText } from '../../src/core/documents/citations';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let docType: string;
let task: { id: string; ref: string; title: string };
let other: typeof task;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({});
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const m = (await app.call('methods.list', {})).find((x) => x.status === 'published')!;
  const { definition } = await app.call('methods.get', { key: m.key, version: m.version });
  docType = typesWithTrait(definition, 'document')[0]!.key;
  const taskType = typesWithTrait(definition, 'action')[0]?.key ?? definition.objectTypes.find((t) => t.key !== docType && t.traits.length === 0)?.key ?? 'tache';
  projectId = (await app.call('projects.create', { name: 'Accueil', code: 'ACC', methodKey: m.key })).id;
  task = await app.call('items.create', { projectId, typeKey: taskType, title: 'Commander les badges' });
  other = await app.call('items.create', { projectId, typeKey: taskType, title: 'Préparer la salle' });
});
afterEach(() => env.cleanup());

const cite = (t: typeof task): NativeEditBlock => ({ kind: 'text', text: '', spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'link', text: citeText(t), href: citeAddress(t.id) }] });
const page = async (title: string, blocks: NativeEditBlock[]) => (await app.call('documents.createPage', { projectId, typeKey: docType, title, blocks } as never)) as { item: { id: string } };
const citing = (itemId: string) => app.call('documents.citing', { projectId, itemId });

it('la fiche nomme les pages qui la citent, dans leur dernière version', async () => {
  const a = await page('Compte rendu', [cite(task)]);
  // La référence écrite à la main n'est pas une citation.
  await page('Autre page', [{ kind: 'text', text: `Parler de ${task.ref}` }]);
  expect(await citing(task.id)).toEqual({ documents: [{ id: a.item.id, ref: expect.any(String), title: 'Compte rendu', version: 1 }], unread: 0 });
  expect(await citing(other.id)).toEqual({ documents: [], unread: 0 });
  // Numéro changé depuis par l'échange de l'équipe : la citation tient à la fiche, pas à son numéro.
  app.requireSession().db.run("UPDATE items SET ref = replace(ref, '1', '9') WHERE id = ?", task.id);
  expect((await app.call('items.get', { id: task.id })).ref).not.toBe(task.ref);
  expect((await citing(task.id)).documents).toHaveLength(1);

  const read = await app.call('documents.readNative', { documentId: a.item.id });
  await app.call('documents.saveNativeVersion', { documentId: a.item.id, baseVersion: 1, baseVersionId: read.versionId, blocks: read.blocks.map((b, from) => (b.kind === 'text' && b.spans.some((s) => s.href) ? cite(other) : { kind: 'keep', from })) } as never);
  expect((await citing(task.id)).documents).toEqual([]);
  expect((await citing(other.id)).documents).toMatchObject([{ id: a.item.id, version: 2 }]);
  await app.call('documents.setArchived', { documentId: a.item.id, archived: true });
  expect((await citing(other.id)).documents).toEqual([]);
});

it('un fichier illisible se compte, et une fiche d’un autre projet est refusée', async () => {
  await page('Compte rendu', [cite(task)]);
  // L'espace rouvert ne tient plus rien en mémoire ; le contenu gardé de la version a disparu.
  const directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.close', {});
  rmSync(join(directory, 'files', '.contents'), { recursive: true });
  await app.call('workspace.open', { directory });
  expect(await citing(task.id)).toEqual({ documents: [], unread: 1 });
  const second = await app.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: (await app.call('methods.list', {})).find((x) => x.status === 'published')!.key });
  await expect(app.call('documents.citing', { projectId: second.id, itemId: task.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
