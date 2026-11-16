/**
 * MC17-L-2 (décision du propriétaire R-41, écart EC-51) : les exports du module Documents passent par l'aide commune
 * (`src/backend/util/export-target.ts`) — modèle (`exportTemplateFile`), vue (`exportView`), XML de projet
 * (`exportProjectXml`) ; le PDF est vérifié dans `formats-pdf.test.ts`. Un fichier existant n'est remplacé que si la
 * personne l'a confirmé (`overwrite`, venu de `shell.chooseSaveTarget`) ; jamais dans le dossier de l'espace, même
 * confirmé ; sans confirmation : `CONFLICT`, fichier intact.
 */
import { chmodSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: {} });
});
afterEach(() => env.cleanup());

type Exporter = (targetPath: string, overwrite?: boolean) => Promise<{ path: string; sha256: string; replaced: boolean }>;

const EXPORTS: [string, () => Promise<Exporter>][] = [
  [
    'modèle (exportTemplateFile)',
    async () => {
      const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.odt'), name: 'Note', metadata: 'keep' });
      return (targetPath, overwrite) => app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath, ...(overwrite === undefined ? {} : { overwrite }) });
    },
  ],
  ...(['csv', 'xlsx', 'ods'] as const).map(
    (format): [string, () => Promise<Exporter>] => [
      `vue en .${format} (exportView)`,
      async () => (targetPath, overwrite) => app.call('documents.exportView', { projectId, viewKey: 'actions', format, targetPath, ...(overwrite === undefined ? {} : { overwrite }) }),
    ],
  ),
  [
    'XML de projet (exportProjectXml)',
    async () => {
      const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', 'planning.mpx'), title: 'Planning' });
      return (targetPath, overwrite) => app.call('documents.exportProjectXml', { documentId: d.item.id, targetPath, ...(overwrite === undefined ? {} : { overwrite }) });
    },
  ],
];

describe('exports du module Documents : remplacement confirmé seulement (R-41, MC17-L-2)', () => {
  it.each(EXPORTS)('%s : sans confirmation refusé, fichier intact ; confirmé : remplacé (atomique) ; jamais dans l’espace, même confirmé', async (_k, make) => {
    const exportTo = await make();
    const target = join(env.root, 'existant.bin');
    writeFileSync(target, 'fichier de la personne');
    for (const overwrite of [undefined, false]) {
      await expect(exportTo(target, overwrite)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('rien n’a été remplacé') });
      expect(readFileSync(target, 'utf8')).toBe('fichier de la personne');
    }
    const r = await exportTo(target, true);
    expect(r).toMatchObject({ path: target, replaced: true, sha256: sha256(readFileSync(target)) });
    expect(readFileSync(target, 'utf8')).not.toBe('fichier de la personne');
    // Création : `replaced` faux.
    expect(await exportTo(join(env.root, 'neuf.bin'))).toMatchObject({ replaced: false });
    // Dossier de l'espace : refusé, même confirmé ; rien d'écrit.
    const before = readdirSync(wsDir).sort();
    await expect(exportTo(join(wsDir, 'dedans.bin'), true)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(wsDir).sort()).toEqual(before);
    // Aucun temporaire laissé à côté des cibles.
    expect(readdirSync(env.root).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });
});

describe('export de modèle : dossier temporaire privé toujours supprimé (MC18-L-4)', () => {
  it('après un succès comme après un refus survenu une fois le dossier créé (fichier protégé en écriture), aucun « project-os-modele-* » ne reste', async () => {
    // Dossier temporaire privé (TMPDIR, TEMP, TMP : toute plateforme, MC36-L-2) ; création observée (non-vacuité).
    // Import fait avant (D-232) : depuis D231-MODELES-SANS-LIEN, l'import lit sa source dans son propre dossier de travail
    // « project-os-modele-* » ; seuls les dossiers des exports sont comptés ici.
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.odt'), name: 'Note', metadata: 'keep' });
    const versionId = t.versions[0]!.id;
    const { tmp, created } = await withPrivateTmp(env.root, async (tmp) => {
      for (const anonymize of [false, true]) {
        await app.call('documents.exportTemplateFile', { versionId, targetPath: join(env.root, `modele-${anonymize}.odt`), anonymize });
        expect(readdirSync(tmp).filter((n) => n.startsWith('project-os-modele-'))).toEqual([]);
      }
      const locked = join(env.root, 'protege.odt');
      writeFileSync(locked, 'à garder');
      chmodSync(locked, 0o444);
      await expect(app.call('documents.exportTemplateFile', { versionId, targetPath: locked, overwrite: true })).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(readFileSync(locked, 'utf8')).toBe('à garder');
    });
    // Trois dossiers créés (deux exports, un refus après création), aucun laissé.
    expect(created.filter((n) => n.startsWith('project-os-modele-'))).toHaveLength(3);
    expect(readdirSync(tmp).filter((n) => n.startsWith('project-os-modele-'))).toEqual([]);
  });
});
