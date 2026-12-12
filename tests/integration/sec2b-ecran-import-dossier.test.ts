/**
 * Tranche SEC-2b (chantier `sec-fuites-modules`, UC-06 ; REV-DO-3 c « un dossier = ligne Import ») — partie écran et examen
 * du dossier. L'enchaînement réel de l'écran (`src/renderer/features/imports/DocumentsImport.tsx` : `folderImportAllowed`,
 * `importFolder`) est exécuté contre une application backend réelle, à travers le vrai client de l'interface
 * (`src/renderer/api/client.ts`) branché sur un pont de test qui transmet chaque appel à `app.call` (comme le preload). Rien
 * n'est simulé côté noyau.
 *
 * Affirmé : en espace individuel, l'import de dossier est proposé et tracé par un lot. (Les essais des comptes, rôles et
 * droits ont été retirés avec le mode équipe, D-313.)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentScan, ImportBatchDetail } from '../../src/core/contracts/api/imports';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { testEnv } from '../helpers/backend';

/* Code de l'écran chargé à l'exécution (comme `sec2d-extensions-code-plateformes`) : la configuration `tsconfig.node.json`
 * n'a pas les types du DOM ; ces signatures recopient celles de `DocumentsImport.tsx`. */
const RUNTIME = { screen: '../../src/renderer/features/imports/DocumentsImport' };
interface FolderImportReport {
  refused: string | null;
  rows: { fileName: string; outcome: 'created' | 'skipped' | 'error'; itemId?: string; message?: string }[];
  created: { fileName: string; itemId: string; ref: string; title: string }[];
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  batchError: { code: string; message: string } | null;
}
let folderImportAllowed: (projectId: string) => Promise<boolean>;
let importFolder: (projectId: string, scan: DocumentScan, typeKey: string, selected: ReadonlySet<string>) => Promise<FolderImportReport>;

/** Pont de test : chaque appel du client de l'interface part vers l'application. */
let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown) => {
    try {
      return { ok: true, data: await current!.call(method as never, params as never) };
    } catch (e) {
      const err = e as { code?: string; message?: string; details?: unknown };
      return { ok: false, error: { code: err.code ?? 'INTERNAL', message: err.message ?? String(e), details: err.details } };
    }
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

describe('SEC-2b — écran d’import d’un dossier', () => {
  beforeAll(async () => {
    ({ folderImportAllowed, importFolder } = (await import(RUNTIME.screen)) as {
      folderImportAllowed: typeof folderImportAllowed;
      importFolder: typeof importFolder;
    });
  }, 120_000);

  it('mode individuel : import proposé et tracé, sans changement', async () => {
    const solo = testEnv();
    const soloApp = solo.makeApp();
    current = soloApp;
    try {
      await soloApp.call('workspace.create', { directory: join(solo.workspacesDir, 'solo'), name: 'Solo' });
      await soloApp.call('methods.importDefinition', { definition: documentsSimpleMethod() });
      const projectId = (await soloApp.call('projects.create', { name: 'Solo', methodKey: 'exemple.simple_documents' })).id;
      const dir = join(solo.root, 'docs');
      mkdirSync(dir);
      writeFileSync(join(dir, 'Seul.docx'), 'x');
      expect(await folderImportAllowed(projectId)).toBe(true);
      const scan = await soloApp.call('imports.scanDocuments', { projectId, directory: dir });
      expect(scan.files.map((f) => f.problem)).toEqual([null]);
      const report = await importFolder(projectId, scan, scan.typeKey!, new Set(['Seul.docx']));
      expect(report.batch?.counts).toEqual(expect.objectContaining({ created: 1 }));
    } finally {
      current = null;
      solo.cleanup();
    }
  }, 60_000);
});
