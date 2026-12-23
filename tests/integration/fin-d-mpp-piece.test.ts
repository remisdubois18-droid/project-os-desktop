/**
 * FIN-D (UC-06, UC-23) — un `.mpp` binaire importé comme pièce d'un projet : le fichier est conservé à l'identique, mais
 * l'aperçu est refusé avec une explication claire (non pris en charge, enregistrer en XML de projet ou en MPX) ; la
 * recherche ne trouve aucun texte inventé. Faux `.mpp` : en-tête OLE et octets quelconques (aucun fichier Microsoft réel).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => env.cleanup());

describe('.mpp binaire importé comme pièce', () => {
  it('fichier conservé à l’identique ; aperçu refusé en disant pourquoi et quoi faire ; aucun texte inventé', async () => {
    const bytes = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from('marqueur-MPP-binaire'.repeat(40))]);
    const source = join(env.root, 'planning.mpp');
    writeFileSync(source, bytes);
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Planning binaire' });
    expect(readFileSync(d.versions[0]!.absolutePath)).toEqual(bytes);
    const preview = await app.call('documents.previewFile', { documentId: d.item.id }).then(
      (r) => ({ ok: true as const, text: r.paragraphs.join('\n') }),
      (e: Error) => ({ ok: false as const, text: e.message }),
    );
    expect(preview.ok).toBe(false);
    expect(preview.text).toContain('.mpp');
    expect(preview.text).toContain('n’est pas pris en charge');
    expect(preview.text).toContain('XML de projet');
    expect(await app.call('documents.search', { projectId, query: 'marqueur-MPP-binaire' })).toEqual([]);
  });
});
