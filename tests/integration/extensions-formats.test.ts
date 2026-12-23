/**
 * Modèles d'une extension dans tous les formats couverts (réponse L-1, relance 1 du chantier N) : un modèle ODT ou OTT
 * est partagé sous son extension réelle (`TemplateVersion.fileName`), l'extension créée s'inspecte et s'installe dans un
 * autre espace ; un format non pris en charge dans `templates/` est refusé avec un constat nommé.
 */
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader } from '../../src/backend/util/zip';
import { templateExtensions } from '../../src/core/formats/matrix';
import { editDocx } from '../fixtures/documents/docx-builder';
import { buildExtension, neutralDocx } from '../fixtures/extensions/builder';
import { writeOdt } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Source' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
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
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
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
    // Liste lue dans `templateExtensions()` de L (seule source) : le test ne suppose aucun format précis (M2-L-7).
    expect(f.message).toContain(`(formats acceptés : ${templateExtensions().join(', ')})`);
    const dotx = await app.call('extensions.inspect', {
      path: buildExtension(join(env.root, 'dotx.posext'), { methods: [], templates: [{ name: 'Modèle DOTX', docx, file: 'templates/modele.dotx' }] }),
    });
    expect(dotx.findings.map((x) => x.code)).not.toContain('template_format');
  });

  it('vrai modèle .dotx partagé par extensions.create sous son extension, puis installé (essai E5)', async () => {
    const dotx = join(env.root, 'vrai.dotx');
    copyFileSync(neutralDocx(env.root), dotx);
    editDocx(dotx, (xml, name) => (name === '[Content_Types].xml' ? xml.replace('wordprocessingml.document.main+xml', 'wordprocessingml.template.main+xml') : xml));
    const t = await app.call('documents.importTemplate', { sourcePath: dotx, name: 'Gabarit DOTX' });
    const target = join(env.root, 'dotx.posext');
    const created = await app.call('extensions.create', { targetPath: target, id: 'partage.dotx', name: 'DOTX', version: '1.0.0', methods: [], templates: [{ templateId: t.id, anonymize: true }] });
    expect(created.manifest.contributions.map((c) => c.file)).toEqual(['templates/gabarit_dotx.dotx']);
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'cible'), name: 'Cible' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    const inspection = await app.call('extensions.inspect', { path: target });
    expect(inspection.installable).toBe(true);
    expect((await app.call('extensions.install', { path: target, checksum: inspection.checksum })).added).toBe(1);
  });

  it('création : format de modèle non pris en charge refusé avec un message nommé, rien n’est écrit', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: neutralDocx(env.root), name: 'Modèle' });
    // Version d'un format que les extensions ne transportent pas (simulé en base : aucun import ne le produit aujourd'hui).
    app.currentSession!.db.run('UPDATE document_template_versions SET file_name = ? WHERE template_id = ?', 'modele.pdf', t.id);
    const target = join(env.root, 'refus.posext');
    await expect(
      app.call('extensions.create', { targetPath: target, id: 'partage.pdf', name: 'PDF', version: '1.0.0', methods: [], templates: [{ templateId: t.id, anonymize: false }] }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining(`« .pdf », non pris en charge dans une extension (formats acceptés : ${templateExtensions().join(', ')})`),
    });
    const { existsSync } = await import('node:fs');
    expect(existsSync(target)).toBe(false);
  });

  it('création : destination dans le dossier de l’espace refusée (règle commune des exports, R3-K-2)', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: neutralDocx(env.root), name: 'Modèle' });
    const inside = join(env.workspacesDir, 'source', 'partage.posext');
    await expect(
      app.call('extensions.create', { targetPath: inside, id: 'partage.dedans', name: 'Dedans', version: '1.0.0', methods: [], templates: [{ templateId: t.id, anonymize: true }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('en dehors du dossier de l’Espace de travail') });
    const { existsSync } = await import('node:fs');
    expect(existsSync(inside)).toBe(false);
  });
});

describe('modèle à partie illisible porteuse de métadonnées (M2-N-3, P-9, essai L5)', () => {
  it('annoncé NON installable (constat bloquant aligné sur L) ; installation refusée avant toute écriture', async () => {
    const { writeDocx } = await import('../fixtures/documents/docx-builder');
    const docx = writeDocx(join(env.root, 'illisible.docx'), undefined, undefined, [{ name: 'customXml/item1.xml', text: '<?xml version="1.0" encoding="UTF-7"?><x/>' }]);
    // Inspection réelle de L (assemblage) : la partie illisible peut porter des métadonnées.
    const direct = await app.call('documents.inspectFile', { sourcePath: docx });
    expect(direct.unreadable).toEqual([{ part: 'customXml/item1.xml', reason: expect.any(String), metadata: true }]);
    const path = buildExtension(join(env.root, 'm.posext'), { templates: [{ name: 'Fiche', docx }] });
    const i = await app.call('extensions.inspect', { path });
    expect(i.installable).toBe(false);
    const f = i.findings.find((x) => x.code === 'template_unreadable_metadata')!;
    expect(f.severity).toBe('blocking');
    expect(f.message).toMatch(/Retrait des métadonnées identifiantes impossible .* la partie customXml\/item1\.xml est illisible/);
    expect(i.contributions.find((c) => c.kind === 'template')!.action).toBe('refused');
    await expect(app.call('extensions.install', { path, checksum: i.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Rien n'est installé ni versé en bibliothèque.
    expect(await app.call('extensions.list', { includeUninstalled: true })).toEqual([]);
    expect(await app.call('documents.listTemplates')).toEqual([]);
  });
});
