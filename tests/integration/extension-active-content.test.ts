/**
 * Écart EC-31 : une extension qui apporte un modèle DOCX à contenu actif n'installe jamais ce modèle : soit l'inspection
 * le signale comme bloquant (relance du chantier I), soit l'import de la contribution est refusé et l'interruption est
 * tracée. Dans les deux cas l'installation est refusée et aucun modèle n'est ajouté.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { EXT_ID, buildExtension } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
});
afterEach(() => env.cleanup());

describe('extension et contenu actif (EC-31)', () => {
  it('modèle à macros apporté par une extension : import refusé, interruption tracée, aucun modèle ajouté', async () => {
    const docx = writeDocx(join(env.root, 'macros.docx'), undefined, 'Titre {{titre}}', [{ name: 'word/vbaProject.bin', text: 'code' }]);
    const file = buildExtension(join(env.root, 'avec-macros.posext'), { templates: [{ name: 'Modèle à macros', docx }] });
    const inspection = await app.call('extensions.inspect', { path: file });
    await expect(app.call('extensions.install', { path: file, checksum: inspection.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.listTemplates', { includeArchived: true })).map((t) => t.name)).not.toContain('Modèle à macros');
    const blockedAtInspection = !inspection.installable && JSON.stringify(inspection.findings).includes('ontenu actif');
    const interrupted = (await app.call('history.list', { entityId: EXT_ID })).some((e) => e.action === 'extensions.install_interrupted');
    expect(blockedAtInspection || interrupted).toBe(true);
  });
});
