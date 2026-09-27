/** Extensions déclaratives (UC-38) au niveau de l'API, sur un espace réel. */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ZipReader } from '../../src/backend/util/zip';
import { EXT_ID, EXT_METHOD_KEY, buildExtension, neutralDocx, neutralMethod } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let ws: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'espace');
  await app.call('workspace.create', { directory: ws, name: 'Espace' });
});
afterEach(() => env.cleanup());

const file = (name: string) => join(env.root, name);
const events = async () => (await app.call('history.list', { limit: 1000 })).length;

async function install(path: string) {
  const inspection = await app.call('extensions.inspect', { path });
  expect(inspection.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return { inspection, result: await app.call('extensions.install', { path, checksum: inspection.checksum }) };
}

describe('inspection', () => {
  it('lit l’extension sans rien écrire : manifeste, contributions, anonymisation annoncée', async () => {
    const path = buildExtension(file('ext.posext'), { templates: [{ name: 'Fiche de synthèse', docx: neutralDocx(env.root, 'a.docx', true) }] });
    const before = await events();
    const inspection = await app.call('extensions.inspect', { path });
    expect(inspection).toMatchObject({ installable: true, mode: 'new', installed: null });
    expect(inspection.manifest).toMatchObject({ id: EXT_ID, version: '1.0.0', publisher: 'Éditeur de test', license: 'CC-BY-4.0', permissions: [] });
    expect(inspection.contributions.map((c) => [c.kind, c.action])).toEqual([
      ['method', 'add'],
      ['template', 'add'],
    ]);
    expect(inspection.contributions[0]!.method).toMatchObject({ key: EXT_METHOD_KEY, version: '1.0.0', name: 'Suivi léger' });
    expect(inspection.contributions[1]!.template!.identifying.length).toBeGreaterThan(0);
    // Rien n'a été écrit : ni événement, ni méthode, ni modèle, ni extension, ni fichier.
    expect(await events()).toBe(before);
    expect((await app.call('methods.list', { includeDrafts: true })).some((m) => m.key === EXT_METHOD_KEY)).toBe(false);
    expect(await app.call('documents.listTemplates', { includeArchived: true })).toEqual([]);
    expect(await app.call('extensions.list')).toEqual([]);
    expect(existsSync(join(ws, 'files', 'extensions'))).toBe(false);
  });

  it('refuse avec explication : code exécutable, fichier altéré, fichier non déclaré, compatibilité', async () => {
    const exe = await app.call('extensions.inspect', {
      path: buildExtension(file('exe.posext'), { mutate: (m) => (m.contributions as unknown[]).push({ id: 'x', kind: 'script', file: 'scripts/a.js', sha256: 'a'.repeat(64) }) }),
    });
    expect(exe.installable).toBe(false);
    expect(exe.findings.find((f) => f.code === 'executable')!.message).toMatch(/ne peut apporter que du contenu/);
    await expect(app.call('extensions.install', { path: exe.path, checksum: exe.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });

    const tampered = await app.call('extensions.inspect', {
      path: buildExtension(file('alt.posext'), { tamper: { name: `methods/${EXT_METHOD_KEY}-1.0.0.json`, data: Buffer.from('{}') } }),
    });
    expect(tampered.findings.map((f) => f.code)).toContain('checksum');
    expect(tampered.installable).toBe(false);

    const extra = await app.call('extensions.inspect', { path: buildExtension(file('extra.posext'), { extra: [{ name: 'lisez-moi.txt', data: Buffer.from('x') }] }) });
    expect(extra.findings.map((f) => f.code)).toEqual(['undeclared']);

    const tooNew = await app.call('extensions.inspect', { path: buildExtension(file('new.posext'), { minAppVersion: '99.0.0' }) });
    expect(tooNew.findings.find((f) => f.code === 'compatibility')!.message).toMatch(/99\.0\.0 ou plus récent/);

    writeFileSync(file('pas-zip.posext'), 'bonjour');
    await expect(app.call('extensions.inspect', { path: file('pas-zip.posext') })).rejects.toThrow(/archive ZIP attendue/);
    expect(await app.call('extensions.list')).toEqual([]);
  });

  it('conflit : même clé et même version avec un autre contenu dans l’espace → refusé, jamais remplacé', async () => {
    const mine = neutralMethod('1.0.0');
    mine.description = 'Ma propre variante';
    await app.call('methods.importDefinition', { definition: mine });
    const inspection = await app.call('extensions.inspect', { path: buildExtension(file('ext.posext')) });
    expect(inspection.installable).toBe(false);
    expect(inspection.contributions[0]!.action).toBe('refused');
    expect(inspection.findings.map((f) => f.code)).toEqual(['method_conflict']);
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.0.0' })).description).toBe('Ma propre variante');
  });
});

describe('installation, gestion, désinstallation', () => {
  it('parcours complet : installation, réinstallation sans doublon, mise à jour, désactivation, réactivation, désinstallation, réouverture', async () => {
    const docx = neutralDocx(env.root, 'synthese.docx', true);
    const v1 = buildExtension(file('v1.posext'), { templates: [{ name: 'Fiche de synthèse', docx }] });
    const { result } = await install(v1);
    expect(result).toMatchObject({ added: 2, unchanged: 0 });
    expect(result.extension).toMatchObject({ id: EXT_ID, state: 'active', version: '1.0.0', capabilities: { method: 1, template: 1 }, incomplete: false });

    // Méthode disponible pour un nouveau projet ; modèle dans la bibliothèque de l'espace, anonymisé.
    const method = (await app.call('methods.list')).find((m) => m.key === EXT_METHOD_KEY)!;
    expect(method).toMatchObject({ version: '1.0.0', status: 'published', origin: 'imported' });
    const project = await app.call('projects.create', { name: 'Projet A', methodKey: EXT_METHOD_KEY });
    expect(project.methodVersion).toBe('1.0.0');
    const templates = await app.call('documents.listTemplates', { includeArchived: true });
    expect(templates).toHaveLength(1);
    expect(templates[0]).toMatchObject({ name: 'Fiche de synthèse', scope: 'library', methodKey: null, archived: false });
    const origins = await app.call('extensions.origins');
    expect(origins.methods[`${EXT_METHOD_KEY}@1.0.0`]).toMatchObject({ extensionId: EXT_ID, extensionName: 'Suivi léger (exemple)', extensionVersion: '1.0.0' });
    expect(origins.templates[templates[0]!.id]).toMatchObject({ extensionId: EXT_ID });
    const history = await app.call('history.list', { entityId: EXT_ID });
    expect(history.map((e) => e.action)).toEqual(['extensions.installed']);
    expect((history[0]!.data as { summary: string }).summary).toMatch(/installée.*2 contribution/);
    // Archive conservée dans l'espace pour référence.
    expect(readdirSync(join(ws, 'files', 'extensions', EXT_ID))).toHaveLength(1);

    // Réinstallation de la même version : aucun doublon.
    const again = await install(v1);
    expect(again.inspection.mode).toBe('reinstall');
    expect(again.inspection.contributions.map((c) => c.action)).toEqual(['unchanged', 'unchanged']);
    expect(again.result).toMatchObject({ added: 0, unchanged: 2 });
    expect(await app.call('documents.listTemplates', { includeArchived: true })).toHaveLength(1);
    expect((await app.call('methods.list')).filter((m) => m.key === EXT_METHOD_KEY)).toHaveLength(1);

    // Nouvelle version : nouvelle version de méthode, le projet existant reste sur la sienne.
    const v2 = buildExtension(file('v2.posext'), { version: '1.1.0', methods: [neutralMethod('1.1.0')], templates: [{ name: 'Fiche de synthèse', docx }] });
    const up = await install(v2);
    expect(up.inspection.mode).toBe('upgrade');
    expect(up.inspection.contributions.map((c) => c.action)).toEqual(['add', 'unchanged']);
    expect(up.result.extension.version).toBe('1.1.0');
    expect((await app.call('methods.list')).filter((m) => m.key === EXT_METHOD_KEY).map((m) => m.version).sort()).toEqual(['1.0.0', '1.1.0']);
    expect((await app.call('projects.get', { id: project.id })).project.methodVersion).toBe('1.0.0');
    // Version plus ancienne refusée.
    const down = await app.call('extensions.inspect', { path: v1 });
    expect(down.findings.map((f) => f.code)).toContain('downgrade');

    // Une version dépréciée par l'utilisateur n'est pas touchée par la réactivation.
    await app.call('methods.deprecate', { key: EXT_METHOD_KEY, version: '1.0.0', reason: 'Choix de l’utilisateur' });
    const disabled = await app.call('extensions.disable', { id: EXT_ID, reason: 'Essai terminé' });
    expect(disabled.state).toBe('disabled');
    const statuses = async () => Object.fromEntries((await app.call('methods.list')).filter((m) => m.key === EXT_METHOD_KEY).map((m) => [m.version, m.status]));
    expect(await statuses()).toEqual({ '1.0.0': 'deprecated', '1.1.0': 'deprecated' });
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.1.0' })).deprecation!.reason).toMatch(/Extension « Suivi léger \(exemple\) » désactivée : Essai terminé/);
    expect((await app.call('documents.listTemplates', { includeArchived: true }))[0]!.archived).toBe(true);
    // Une ligne par version installée : le modèle identique de la 1.1.0 est le même que celui de la 1.0.0.
    expect(disabled.contributions.map((c) => [c.version, c.kind, c.outcome, c.disabledByExtension])).toEqual([
      ['1.0.0', 'method', 'added', false],
      ['1.0.0', 'template', 'added', true],
      ['1.1.0', 'method', 'added', true],
      ['1.1.0', 'template', 'identical', true],
    ]);
    // Le projet existant reste ouvrable et utilisable.
    expect((await app.call('projects.get', { id: project.id })).project.name).toBe('Projet A');
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action après désactivation' });
    // Installer une autre version d'une extension désactivée : refusé (réactivation d'abord).
    expect((await app.call('extensions.inspect', { path: v2 })).findings.map((f) => f.code)).toContain('disabled');

    const enabled = await app.call('extensions.enable', { id: EXT_ID });
    expect(enabled.state).toBe('active');
    expect(await statuses()).toEqual({ '1.0.0': 'deprecated', '1.1.0': 'published' });
    expect((await app.call('documents.listTemplates', { includeArchived: true }))[0]!.archived).toBe(false);

    // Désinstallation : rien n'est retiré, l'origine reste connue.
    const gone = await app.call('extensions.uninstall', { id: EXT_ID, reason: 'Plus utilisée' });
    expect(gone.state).toBe('uninstalled');
    expect(await statuses()).toEqual({ '1.0.0': 'deprecated', '1.1.0': 'published' });
    expect(await app.call('documents.listTemplates', { includeArchived: true })).toHaveLength(1);
    expect((await app.call('extensions.origins')).methods[`${EXT_METHOD_KEY}@1.1.0`]).toMatchObject({ extensionId: EXT_ID, state: 'uninstalled' });
    expect((await app.call('projects.get', { id: project.id })).project.methodVersion).toBe('1.0.0');
    expect((await app.call('history.list', { entityId: EXT_ID })).map((e) => e.action)).toEqual([
      'extensions.uninstalled',
      'extensions.enabled',
      'extensions.disabled',
      'extensions.installed',
      'extensions.installed',
      'extensions.installed',
    ]);

    // Persistance après réouverture.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: ws });
    const after = await app.call('extensions.get', { id: EXT_ID });
    expect(after).toMatchObject({ state: 'uninstalled', version: '1.1.0', stateReason: 'Plus utilisée' });
    expect(after.versions.map((v) => v.version)).toEqual(['1.0.0', '1.1.0']);
    expect(after.contributions.find((c) => c.kind === 'method' && c.method!.version === '1.0.0')!.method!.projectCount).toBe(1);
    expect(await app.call('extensions.list', { includeUninstalled: false })).toEqual([]);
  });

  it('réinstallation d’une extension désinstallée alors désactivée : remise en service annoncée puis faite', async () => {
    const path = buildExtension(file('ext.posext'));
    await install(path);
    await app.call('extensions.disable', { id: EXT_ID, reason: 'Pause' });
    await app.call('extensions.uninstall', { id: EXT_ID });
    const { inspection, result } = await install(path);
    expect(inspection.findings.find((f) => f.code === 'reinstall_uninstalled')!.message).toMatch(/1 contribution\(s\)/);
    expect(result.extension.state).toBe('active');
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.0.0' })).status).toBe('published');
  });

  it('le fichier a changé entre l’inspection et l’installation : refus', async () => {
    const path = buildExtension(file('ext.posext'));
    const inspection = await app.call('extensions.inspect', { path });
    buildExtension(path, { version: '1.0.1' });
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('extensions.list')).toEqual([]);
  });
});

describe('création d’une extension depuis l’espace (partage)', () => {
  it('méthode publiée et modèle anonymisé → fichier inspecté et installé dans un autre espace', async () => {
    await app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
    const tpl = await app.call('documents.importTemplate', { sourcePath: neutralDocx(env.root, 'perso.docx', true), name: 'Compte rendu', metadata: 'keep' });
    const target = file('partage.posext');
    const created = await app.call('extensions.create', {
      targetPath: target,
      id: 'partage.suivi',
      name: 'Suivi partagé',
      version: '1.0.0',
      license: 'CC-BY-4.0',
      methods: [{ key: 'partage.suivi', version: '2.0.0' }],
      templates: [{ templateId: tpl.id, anonymize: true }],
    });
    expect(created.manifest.contributions.map((c) => c.kind)).toEqual(['method', 'template']);
    expect(created.manifest.publisher).toBeNull();
    expect(created.removed.length).toBeGreaterThan(0);
    const zip = ZipReader.open(target);
    expect(zip.entries.map((e) => e.name)).toEqual(['extension.json', 'methods/partage.suivi-2.0.0.json', 'templates/compte-rendu.docx']);
    const docx = zip.read(zip.find('templates/compte-rendu.docx')!);
    zip.close();
    expect(docx.toString('latin1')).not.toContain('Personne Exemple');
    expect((await app.call('history.list', { entityId: 'partage.suivi' })).map((e) => e.action)).toContain('extensions.created');
    await expect(app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'X', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('extensions.create', { targetPath: file('vide.posext'), id: 'partage.vide', name: 'X', version: '1.0.0', methods: [], templates: [] })).rejects.toMatchObject({ code: 'VALIDATION' });

    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    const { inspection } = await install(target);
    expect(inspection.contributions[1]!.template!.identifying).toEqual([]);
    const source = (await app.call('methods.list')).find((m) => m.key === 'partage.suivi')!;
    expect(source.version).toBe('2.0.0');
    expect((await app.call('documents.listTemplates'))[0]).toMatchObject({ name: 'Compte rendu', scope: 'library' });
  });
});

describe('absence d’extension', () => {
  it('un espace créé sans le module s’ouvre avec lui sans changement (aucune extension)', async () => {
    await app.call('workspace.close');
    const without = new BackendApp({ ...app.opts, modules: BACKEND_MODULES.filter((m) => m.id !== 'extensions') });
    const old = join(env.workspacesDir, 'ancien');
    await without.call('workspace.create', { directory: old, name: 'Ancien' });
    const p = await without.call('projects.create', { name: 'Projet sans extension', methodKey: 'builtin.simple' });
    const methodsBefore = await without.call('methods.list');
    await without.call('workspace.close');

    await app.call('workspace.open', { directory: old });
    expect(await app.call('extensions.list')).toEqual([]);
    expect(await app.call('methods.list')).toEqual(methodsBefore);
    expect((await app.call('projects.get', { id: p.id })).project.name).toBe('Projet sans extension');
    // Le module n'a rien ajouté ni modifié hors de ses propres tables : aucun événement d'extension.
    expect((await app.call('history.list', { limit: 1000 })).some((e) => e.entityKind === 'extension')).toBe(false);
    await app.call('workspace.close');
    without.dispose();
  });
});
