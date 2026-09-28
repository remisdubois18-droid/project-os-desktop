/**
 * Modèles d'une extension dans tous les formats couverts (réponse L-1, relance 1 du chantier N) : un modèle ODT ou OTT
 * est partagé sous son extension réelle (`TemplateVersion.fileName`), l'extension créée s'inspecte et s'installe dans un
 * autre espace ; un format non pris en charge dans `templates/` est refusé avec un constat nommé.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader } from '../../src/backend/util/zip';
import { buildExtension, neutralDocx } from '../fixtures/extensions/builder';
import { writeOdt } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Source' });
});
afterEach(() => env.cleanup());

describe('modèles ODT, OTT et DOTX dans une extension (L-1)', () => {
  it('création sous l’extension réelle, puis inspection et installation dans un autre espace', async () => {
    const odt = await app.call('documents.importTemplate', { sourcePath: writeOdt(join(env.root, 'fiche.odt')), name: 'Fiche ODT' });
    const ott = await app.call('documents.importTemplate', { sourcePath: writeOdt(join(env.root, 'modele.ott'), { template: true }), name: 'Modèle OTT' });
    const target = join(env.root, 'partage.posext');
    const created = await app.call('extensions.create', {
      targetPath: target,
      id: 'partage.formats',
      name: 'Formats',
      version: '1.0.0',
      methods: [],
      templates: [
        { templateId: odt.id, anonymize: true },
        { templateId: ott.id, anonymize: true },
      ],
    });
    expect(created.manifest.contributions.map((c) => c.file)).toEqual(['templates/fiche_odt.odt', 'templates/modele_ott.ott']);
    const zip = ZipReader.open(target);
    try {
      expect(zip.entries.map((e) => e.name).sort()).toEqual(['extension.json', 'templates/fiche_odt.odt', 'templates/modele_ott.ott']);
    } finally {
      zip.close();
    }

    await app.call('workspace.create', { directory: join(env.workspacesDir, 'cible'), name: 'Cible' });
    const inspection = await app.call('extensions.inspect', { path: target });
    expect(inspection.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    expect(inspection.contributions.map((c) => c.action)).toEqual(['add', 'add']);
    const installed = await app.call('extensions.install', { path: target, checksum: inspection.checksum });
    expect(installed.added).toBe(2);
    const templates = await app.call('documents.listTemplates', { includeArchived: true });
    expect(templates.map((t) => t.name).sort()).toEqual(['Fiche ODT', 'Modèle OTT']);
  });

  it('format non pris en charge dans templates/ : refus nommé ; .dotx accepté par le manifeste', async () => {
    const docx = neutralDocx(env.root);
    const bad = await app.call('extensions.inspect', {
      path: buildExtension(join(env.root, 'pdf.posext'), { methods: [], templates: [{ name: 'Document PDF', docx, file: 'templates/document.pdf' }] }),
    });
    const f = bad.findings.find((x) => x.code === 'template_format')!;
    expect(f.severity).toBe('blocking');
    expect(f.message).toContain('« .pdf »');
    expect(f.message).toContain('.docx, .dotx, .odt, .ott');
    const dotx = await app.call('extensions.inspect', {
      path: buildExtension(join(env.root, 'dotx.posext'), { methods: [], templates: [{ name: 'Modèle DOTX', docx, file: 'templates/modele.dotx' }] }),
    });
    expect(dotx.findings.map((x) => x.code)).not.toContain('template_format');
  });
});
