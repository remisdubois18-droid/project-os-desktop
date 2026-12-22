/** Extensions déclaratives (UC-38) au niveau de l'API, sur un espace réel. */
import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { TEMP_SUFFIX } from '../../src/backend/util/files';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { checksumOf, sha256 } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { boundedContributionId } from '../../src/core/extensions';
import { EXT_ID, EXT_METHOD_KEY, buildExtension, neutralDocx, neutralMethod } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { dispatcherOf } from '../helpers/backend-internals';
import { EXTENSION_ILLISIBLE } from '../helpers/w4-6-textes';

let env: TestEnv;
let app: BackendApp;
let ws: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'espace');
  await app.call('workspace.create', { directory: ws, name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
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
    await expect(app.call('extensions.inspect', { path: file('pas-zip.posext') })).rejects.toThrow(EXTENSION_ILLISIBLE);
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
    expect(inspection.findings.find((f) => f.code === 'reinstall_uninstalled')!.message).toMatch(/et sa contribution mise hors service par sa désactivation sera remise en service/);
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
  it('nom de modèle réservé par Windows : fichier portable à la création, archive antérieure acceptée (NOUVEAU-C-1, C-2)', async () => {
    await app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
    const tpl = await app.call('documents.importTemplate', { sourcePath: neutralDocx(env.root, 'aux.docx'), name: 'Aux', metadata: 'keep' });
    const target = file('reserve.posext');
    await app.call('extensions.create', { targetPath: target, id: 'partage.reserve', name: 'Réservé', version: '1.0.0', methods: [], templates: [{ templateId: tpl.id, anonymize: false }] });
    const zip = ZipReader.open(target);
    expect(zip.entries.map((e) => e.name)).toEqual(['extension.json', 'templates/aux_.docx']);
    zip.close();
    // Archive d'une version antérieure nommant son fichier `aux.docx` : inspectée et installée, jamais refusée en bloc.
    const older = buildExtension(file('ancienne.posext'), { id: 'ancienne.reserve', templates: [{ name: 'Aux', docx: neutralDocx(env.root, 'b.docx'), file: 'templates/aux.docx' }] });
    const { inspection } = await install(older);
    expect(inspection.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  });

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
    expect(zip.entries.map((e) => e.name)).toEqual(['extension.json', 'methods/partage.suivi-2.0.0.json', 'templates/compte_rendu.docx']);
    const docx = zip.read(zip.find('templates/compte_rendu.docx')!);
    zip.close();
    expect(docx.toString('latin1')).not.toContain('Personne Exemple');
    expect((await app.call('history.list', { entityId: 'partage.suivi' })).map((e) => e.action)).toContain('extensions.created');
    await expect(app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'X', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('extensions.create', { targetPath: file('vide.posext'), id: 'partage.vide', name: 'X', version: '1.0.0', methods: [], templates: [] })).rejects.toMatchObject({ code: 'VALIDATION' });

    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    const { inspection } = await install(target);
    expect(inspection.contributions[1]!.template!.identifying).toEqual([]);
    const source = (await app.call('methods.list')).find((m) => m.key === 'partage.suivi')!;
    expect(source.version).toBe('2.0.0');
    expect((await app.call('documents.listTemplates'))[0]).toMatchObject({ name: 'Compte rendu', scope: 'library' });
  });

  it('destination : un fichier existant n’est remplacé que si la personne l’a confirmé (R-41, EC-51)', async () => {
    await app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
    const target = file('partage.posext');
    const params = { targetPath: target, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] };
    // Création : `replaced` faux.
    const first = await app.call('extensions.create', params);
    expect(first).toMatchObject({ path: target, replaced: false });
    const bytes = readFileSync(target);
    // Sans confirmation : CONFLICT, archive intacte, aucune trace d'échec (refus avant tout export).
    for (const overwrite of [undefined, false]) {
      await expect(app.call('extensions.create', { ...params, ...(overwrite === undefined ? {} : { overwrite }) })).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(readFileSync(target)).toEqual(bytes);
    }
    expect((await app.call('history.list', { entityId: 'partage.suivi' })).filter((e) => e.action === 'extensions.create_failed')).toEqual([]);
    // Confirmé : archive remplacée et valide, empreinte et `replaced` rendus, remplacement tracé.
    const second = await app.call('extensions.create', { ...params, overwrite: true });
    expect(second).toMatchObject({ path: target, replaced: true, sha256: sha256(readFileSync(target)) });
    const created = (await app.call('history.list', { entityId: 'partage.suivi' })).filter((e) => e.action === 'extensions.created')[0]!;
    expect(created.data).toMatchObject({ replaced: true });
    const zip = ZipReader.open(target);
    expect(zip.entries.map((e) => e.name)).toEqual(['extension.json', 'methods/partage.suivi-2.0.0.json']);
    zip.close();
    // Jamais dans l'espace, même confirmé ; dossier absent : refus lisible ; aucun temporaire laissé.
    await expect(app.call('extensions.create', { ...params, targetPath: join(ws, 'x.posext'), overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('extensions.create', { ...params, targetPath: join(env.root, 'absent', 'x.posext') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(readdirSync(env.root).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });
});

describe('absence d’extension', () => {
  it('un espace créé sans le module s’ouvre avec lui sans changement (aucune extension)', async () => {
    await app.call('workspace.close');
    const without = env.makeApp({ ...app.opts, modules: BACKEND_MODULES.filter((m) => m.id !== 'extensions') });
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

/** Remplace un gestionnaire d'API le temps d'un test (échec simulé) ; retourne la fonction de restauration. */
function failOnce(method: string, error = 'échec simulé') {
  const handlers = (dispatcherOf(app) as unknown as { handlers: Map<string, (p: never) => unknown> }).handlers;
  const original = handlers.get(method)!;
  app.registerHandlers({ [method]: () => { throw new PosError('INTERNAL', error); } }, { override: true });
  return () => app.registerHandlers({ [method]: original }, { override: true });
}

function writeZip(path: string, entries: { name: string; data: Buffer }[]): string {
  const w = new ZipWriter(path);
  for (const e of entries) w.add(e.name, e.data);
  w.finish();
  return path;
}

describe('relance du moment C', () => {
  it('C-I-4 : motif borné avec un nom et un motif longs ; désactivation interrompue tracée, extension restée active, reprise complète', async () => {
    const long = 'N'.repeat(200);
    await install(buildExtension(file('ext.posext'), { name: long, templates: [{ name: 'Fiche', docx: neutralDocx(env.root) }] }));
    // Échec simulé sur le modèle (traité après la méthode) : la méthode est déjà dépréciée.
    const restore = failOnce('documents.updateTemplate');
    await expect(app.call('extensions.disable', { id: EXT_ID, reason: 'm'.repeat(1000) })).rejects.toThrow(/échec simulé/);
    restore();
    const partial = await app.call('extensions.get', { id: EXT_ID });
    expect(partial.state).toBe('active');
    expect(partial.contributions.map((c) => [c.kind, c.disabledByExtension])).toEqual([['method', true], ['template', false]]);
    const events = await app.call('history.list', { entityId: EXT_ID });
    expect(events[0]!.action).toBe('extensions.disable_interrupted');
    expect((events[0]!.data as { summary: string }).summary).toMatch(/interrompue après 1 contribution.*reste active/);
    const reason = (await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.0.0' })).deprecation!.reason;
    expect(reason.length).toBeLessThanOrEqual(1000);
    // Reprise : la désactivation se complète ; la réactivation remet tout en service.
    const done = await app.call('extensions.disable', { id: EXT_ID, reason: 'Pause' });
    expect(done.contributions.every((c) => c.disabledByExtension)).toBe(true);
    await app.call('extensions.enable', { id: EXT_ID });
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.0.0' })).status).toBe('published');
    expect((await app.call('documents.listTemplates', { includeArchived: true }))[0]!.archived).toBe(false);
  });

  it('C-I-9 : installation interrompue (échec simulé) → tracée, incomplète, puis complétée sans doublon', async () => {
    const path = buildExtension(file('ext.posext'), { templates: [{ name: 'Fiche', docx: neutralDocx(env.root) }] });
    const inspection = await app.call('extensions.inspect', { path });
    const restore = failOnce('documents.importTemplate');
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum })).rejects.toThrow(/échec simulé/);
    restore();
    const partial = await app.call('extensions.get', { id: EXT_ID });
    expect(partial.incomplete).toBe(true);
    expect(partial.contributions.map((c) => c.kind)).toEqual(['method']);
    expect((await app.call('history.list', { entityId: EXT_ID }))[0]!.action).toBe('extensions.install_interrupted');
    const { result } = await install(path);
    expect(result).toMatchObject({ added: 1, unchanged: 1 });
    expect(result.extension.incomplete).toBe(false);
    expect(await app.call('documents.listTemplates', { includeArchived: true })).toHaveLength(1);
    expect((await app.call('methods.list')).filter((m) => m.key === EXT_METHOD_KEY)).toHaveLength(1);
  });

  it('C-I-9 : limites de taille et entrées en double', async () => {
    const manifestOnly = readFileSync(buildExtension(file('base.posext'), { methods: [] }));
    const zip = ZipReader.open(file('base.posext'));
    const manifestData = zip.read(zip.find('extension.json')!);
    zip.close();
    expect(manifestOnly.length).toBeGreaterThan(0);
    // Entrée trop volumineuse une fois décompressée (10 Mo au plus).
    const big = writeZip(file('grosse.posext'), [{ name: 'extension.json', data: manifestData }, { name: 'methods/a.json', data: Buffer.alloc(11 * 1024 * 1024) }]);
    await expect(app.call('extensions.inspect', { path: big })).rejects.toThrow(/trop volumineux/);
    // Total décompressé au-delà de 50 Mo.
    const many = writeZip(file('total.posext'), [
      { name: 'extension.json', data: manifestData },
      ...Array.from({ length: 6 }, (_, i) => ({ name: `methods/${i}.json`, data: Buffer.alloc(9 * 1024 * 1024) })),
    ]);
    await expect(app.call('extensions.inspect', { path: many })).rejects.toThrow(/taille maximale.*décompressé/);
    // Trop d'entrées.
    const crowd = writeZip(file('nombreuses.posext'), [
      { name: 'extension.json', data: manifestData },
      ...Array.from({ length: 200 }, (_, i) => ({ name: `methods/${i}.json`, data: Buffer.from('{}') })),
    ]);
    await expect(app.call('extensions.inspect', { path: crowd })).rejects.toThrow(/trop de fichiers/);
    // Fichier au-delà de 20 Mo.
    writeFileSync(file('enorme.posext'), Buffer.alloc(20 * 1024 * 1024 + 1));
    await expect(app.call('extensions.inspect', { path: file('enorme.posext') })).rejects.toThrow(/taille maximale d’une extension/);
    // Entrée en double.
    const dup = writeZip(file('double.posext'), [
      { name: 'extension.json', data: manifestData },
      { name: 'lisez-moi.txt', data: Buffer.from('a') },
      { name: 'lisez-moi.txt', data: Buffer.from('b') },
    ]);
    const inspection = await app.call('extensions.inspect', { path: dup });
    expect(inspection.findings.map((f) => f.code)).toEqual(expect.arrayContaining(['duplicate_entry']));
    expect(inspection.installable).toBe(false);
  });

  it('C-I-7 : l’extension créée ne contient pas le nom du profil', async () => {
    await app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
    const target = file('anonyme.posext');
    await app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] });
    const zip = ZipReader.open(target);
    const texts = zip.entries.map((e) => zip.read(e).toString('utf8'));
    zip.close();
    expect((await app.call('profile.get')).name).toBe('Testeur');
    for (const t of texts) expect(t).not.toContain('Testeur');
  });
});

describe('contenu actif des modèles (EC-31, LIV-20260927-0339-I-EC31)', () => {
  it('un modèle à macros est un constat bloquant dès l’inspection ; l’installation est refusée sans rien écrire', async () => {
    const docx = writeDocx(join(env.root, 'macros.docx'), undefined, 'Titre {{titre}}', [{ name: 'word/vbaProject.bin', text: 'code' }]);
    const path = buildExtension(file('macros.posext'), { templates: [{ name: 'Modèle à macros', docx }] });
    const before = await events();
    const inspection = await app.call('extensions.inspect', { path });
    expect(inspection.installable).toBe(false);
    const finding = inspection.findings.find((f) => f.code === 'template_active_content')!;
    expect(finding).toMatchObject({ severity: 'blocking', contributionId: 'modele-1' });
    expect(finding.message).toMatch(/contenu actif/);
    expect(inspection.contributions.find((c) => c.kind === 'template')!.action).toBe('refused');
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await events()).toBe(before);
    expect(await app.call('extensions.list')).toEqual([]);
    expect(await app.call('documents.listTemplates', { includeArchived: true })).toEqual([]);
  });
});

describe('relance 2 du moment C', () => {
  it('C-I-8 : remarques reprises sans doublon, constats non bloquants conservés dans l’événement d’installation', async () => {
    const docx = writeDocx(join(env.root, 'image.docx'), undefined, 'Titre {{titre}}', [
      { name: 'word/media/image1.png', text: 'png' },
      ...[{ name: 'docProps/core.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Personne Exemple</dc:creator></cp:coreProperties>' }],
    ]);
    const path = buildExtension(file('image.posext'), { templates: [{ name: 'Avec image', docx }] });
    const { inspection } = await install(path);
    const notices = inspection.findings.filter((f) => f.code === 'template_notice');
    expect(notices).toHaveLength(1);
    expect(notices[0]!.message).toMatch(/image/);
    expect(inspection.findings.some((f) => /Métadonnées identifiantes/.test(f.message))).toBe(false);
    const event = (await app.call('history.list', { entityId: EXT_ID })).find((e) => e.action === 'extensions.installed')!;
    const recorded = (event.data as { findings: { severity: string; code: string }[] }).findings;
    expect(recorded).toEqual(inspection.findings.filter((f) => f.severity !== 'blocking').map((f) => ({ severity: f.severity, code: f.code, message: f.message })));
    expect(recorded.map((f) => f.code)).toContain('template_notice');
  });

  it('NOUVEAU-R-10 : l’historique de la méthode dit « exportée pour une archive », sans chemin ni nom (SM-04, ARB-R-18) ; l’extension cite son archive', async () => {
    await app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
    const target = file('cite.posext');
    await app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] });
    const exported = (await app.call('history.list', { entityId: 'partage.suivi@2.0.0' })).find((e) => e.action === 'exported')!;
    expect(exported.data).toMatchObject({ forArchive: true, summary: 'Version 2.0.0 exportée pour une archive' });
    expect(JSON.stringify(exported)).not.toContain('cite.posext');
    const created = (await app.call('history.list', { entityId: 'partage.suivi' })).find((e) => e.action === 'extensions.created')!;
    expect((created.data as { path: string }).path).toBe(target);
  });

  it('NOUVEAU-R-8 : création refusée sans rien écrire si un modèle choisi porte du contenu actif', async () => {
    await app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
    const macros = writeDocx(join(env.root, 'macros.docx'), undefined, 'Titre {{titre}}', [{ name: 'word/vbaProject.bin', text: 'code' }]);
    const tpl = await app.call('documents.importTemplate', { sourcePath: macros, name: 'Modèle à macros', acceptActiveContent: true });
    const before = await events();
    const target = file('refus.posext');
    const err = await app
      .call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [{ templateId: tpl.id, anonymize: true }] })
      .catch((e: unknown) => e as PosError);
    expect(err).toMatchObject({ code: 'VALIDATION' });
    expect((err as PosError).message).toMatch(/contenu actif.*Retirez-le de la sélection/);
    expect(JSON.stringify((err as PosError).details)).toContain('Modèle à macros');
    expect(existsSync(target)).toBe(false);
    expect(existsSync(`${target}.part`)).toBe(false);
    expect(await events()).toBe(before);
  });

  it('NOUVEAU-R-4 : remise en service interrompue (réactivation et réinstallation) tracée, état conservé, reprise complète', async () => {
    const path = buildExtension(file('ext.posext'));
    await install(path);
    await app.call('extensions.disable', { id: EXT_ID, reason: 'Pause' });
    let restore = failOnce('methods.reinstate');
    await expect(app.call('extensions.enable', { id: EXT_ID })).rejects.toThrow(/échec simulé/);
    restore();
    expect((await app.call('extensions.get', { id: EXT_ID })).state).toBe('disabled');
    expect((await app.call('history.list', { entityId: EXT_ID }))[0]!.action).toBe('extensions.enable_interrupted');

    await app.call('extensions.uninstall', { id: EXT_ID });
    const inspection = await app.call('extensions.inspect', { path });
    restore = failOnce('methods.reinstate');
    await expect(app.call('extensions.install', { path, checksum: inspection.checksum })).rejects.toThrow(/échec simulé/);
    restore();
    expect((await app.call('extensions.get', { id: EXT_ID })).state).toBe('uninstalled');
    expect((await app.call('history.list', { entityId: EXT_ID }))[0]!.action).toBe('extensions.install_interrupted');
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.0.0' })).status).toBe('deprecated');

    const { result } = await install(path);
    expect(result.extension.state).toBe('active');
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version: '1.0.0' })).status).toBe('published');
    expect(result.extension.contributions.every((c) => !c.disabledByExtension)).toBe(true);
  });
});

describe('relance 3 du moment C', () => {
  const share = async () => app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
  const exportedEvents = async (ref: string) => (await app.call('history.list', { entityId: ref })).filter((e) => e.action === 'exported');

  it('NOUVEAU-R2-1 : méthode introuvable, ou brouillon après une méthode publiée → refus avant tout export, aucun événement', async () => {
    await share();
    const before = await events();
    const target = file('introuvable.posext');
    await expect(
      app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'X', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }, { key: 'partage.absente', version: '1.0.0' }], templates: [] }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await events()).toBe(before);
    const draft = await app.call('methods.createDraft', { from: { key: 'partage.suivi', version: '2.0.0' }, name: 'Brouillon' });
    const afterDraft = await events();
    await expect(
      app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'X', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }, { key: draft.key, version: draft.version }], templates: [] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await events()).toBe(afterDraft);
    expect(await exportedEvents('partage.suivi@2.0.0')).toEqual([]);
    expect(existsSync(target)).toBe(false);
  });

  it('NOUVEAU-R2-1 : écriture impossible à la destination après l’export → `extensions.create_failed` inscrit, rien de partiel', async () => {
    await share();
    const target = file('bloquee.posext');
    // Fichier existant protégé en écriture : le remplacement confirmé échoue au moment de la publication, après que
    // l'archive a été construite — échec tracé, fichier de la personne intact, rien de partiel (R-41).
    writeFileSync(target, 'archive à garder');
    chmodSync(target, 0o444);
    await expect(
      app.call('extensions.create', { targetPath: target, overwrite: true, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('protégé en écriture') });
    chmodSync(target, 0o644);
    expect(readFileSync(target, 'utf8')).toBe('archive à garder');
    const exported = await exportedEvents('partage.suivi@2.0.0');
    expect(exported).toHaveLength(1);
    const failed = (await app.call('history.list', { entityId: 'partage.suivi' })).find((e) => e.action === 'extensions.create_failed')!;
    expect(failed).toBeDefined();
    expect((failed.data as { path: string; summary: string }).path).toBe(target);
    expect((failed.data as { summary: string }).summary).toMatch(/échouée.*protégé en écriture.*aucune archive écrite/);
    // Aucun temporaire de copie laissé (`<cible>.<aléa>.project-os-tmp`, propre à l'appel).
    expect(readdirSync(env.root).filter((n) => n.startsWith('bloquee.posext.') && n.endsWith(TEMP_SUFFIX))).toEqual([]);
  });

  it('NOUVEAU-R2-3 : modèle présentant des problèmes (emplacement dans un lien) → création refusée sans rien écrire', async () => {
    const src = writeDocx(join(env.root, 'lien.docx'), `<w:p><w:r><w:t>{{projet}} </w:t></w:r><w:hyperlink r:id="rId9"><w:r><w:t>{{site}}</w:t></w:r></w:hyperlink></w:p>`, 'x');
    const tpl = await app.call('documents.importTemplate', { sourcePath: src, name: 'Avec lien' });
    const before = await events();
    const target = file('probleme.posext');
    const err = (await app
      .call('extensions.create', { targetPath: target, id: 'partage.modeles', name: 'Modèles', version: '1.0.0', methods: [], templates: [{ templateId: tpl.id, anonymize: true }] })
      .catch((e: unknown) => e)) as PosError;
    expect(err).toMatchObject({ code: 'VALIDATION' });
    expect(err.message).toMatch(/refusé à l’installation/);
    expect(JSON.stringify(err.details)).toMatch(/Avec lien.*lien hypertexte/);
    expect(existsSync(target)).toBe(false);
    expect(await events()).toBe(before);
  });
});

describe('relance 4 du moment C', () => {
  it('NOUVEAU-R3-1 : clé de méthode de 120 caractères → identifiant de contribution borné et stable, création et inspection sans constat bloquant', async () => {
    const key = `partage.${'k'.repeat(112)}`;
    expect(key).toHaveLength(120);
    await app.call('methods.importDefinition', { definition: neutralMethod('1.0.0', key, 'Clé longue') });
    const created = await app.call('extensions.create', { targetPath: file('longue.posext'), id: 'partage.longue', name: 'Longue', version: '1.0.0', methods: [{ key, version: '1.0.0' }], templates: [] });
    const id = created.manifest.contributions[0]!.id;
    expect(id.length).toBeLessThanOrEqual(80);
    const again = await app.call('extensions.create', { targetPath: file('longue-2.posext'), id: 'partage.longue', name: 'Longue', version: '1.0.1', methods: [{ key, version: '1.0.0' }], templates: [] });
    expect(again.manifest.contributions[0]!.id).toBe(id);
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    const inspection = await app.call('extensions.inspect', { path: created.path });
    expect(inspection.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    expect(inspection.installable).toBe(true);
  });

  it('NOUVEAU-R3-3 : modèle de plus de 10 Mo → création refusée sans rien écrire, avec le modèle et la limite', async () => {
    const big = writeDocx(join(env.root, 'gros.docx'), undefined, 'Titre {{titre}}', [{ name: 'word/media/image1.bin', text: randomBytes(11 * 1024 * 1024).toString('latin1') }]);
    const tpl = await app.call('documents.importTemplate', { sourcePath: big, name: 'Gros modèle' });
    const before = await events();
    const target = file('gros.posext');
    const err = (await app
      .call('extensions.create', { targetPath: target, id: 'partage.gros', name: 'Gros', version: '1.0.0', methods: [], templates: [{ templateId: tpl.id, anonymize: false }] })
      .catch((e: unknown) => e)) as PosError;
    expect(err).toMatchObject({ code: 'VALIDATION' });
    expect(err.message).toMatch(/« Gros modèle » dépasse la taille maximale d’un fichier d’extension \(10 Mo\)/);
    expect(existsSync(target)).toBe(false);
    expect(await events()).toBe(before);
  });

  it('NOUVEAU-R3-2 : un modèle à la fois actif et à problème compte une fois', async () => {
    const both = writeDocx(
      join(env.root, 'deux.docx'),
      `<w:p><w:r><w:t>{{projet}} </w:t></w:r><w:hyperlink r:id="rId9"><w:r><w:t>{{site}}</w:t></w:r></w:hyperlink></w:p>`,
      'x',
      [{ name: 'word/vbaProject.bin', text: 'code' }],
    );
    const tpl = await app.call('documents.importTemplate', { sourcePath: both, name: 'Double défaut', acceptActiveContent: true });
    const err = (await app
      .call('extensions.create', { targetPath: file('deux.posext'), id: 'partage.deux', name: 'Deux', version: '1.0.0', methods: [], templates: [{ templateId: tpl.id, anonymize: true }] })
      .catch((e: unknown) => e)) as PosError;
    expect(err.message).toMatch(/Extension non créée : 1 modèle serait refusé/);
    const details = err.details as { message: string }[];
    expect(details).toHaveLength(1);
    expect(details[0]!.message).toMatch(/Double défaut.*contenu actif.*problèmes/);
  });
});

describe('relance 5 du moment C', () => {
  const share = async () => app.call('methods.importDefinition', { definition: neutralMethod('2.0.0', 'partage.suivi', 'Suivi partagé') });
  /**
   * Version publiée inscrite directement en base, comme une version d'avant SM-04 : au-delà de 1,75 Mio de définition, l'import
   * est refusé (ARB-I-19) mais une version déjà enregistrée reste lisible ; c'est ce qu'éprouvent les limites d'une extension.
   */
  const insertPublished = (def: MethodDefinition) => {
    app.requireSession().db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-11-01T00:00:00.000Z', 'test', '2026-11-01T00:00:00.000Z', 'test')`,
      def.key, def.version, def.name, def.description ?? '', JSON.stringify(def), checksumOf(def),
    );
  };
  /** Méthode dont le pack dépasse `sizeMb` Mo (champs décrits). */
  const bigMethod = async (key: string, fields: number) => {
    const def = neutralMethod('1.0.0', key, 'Grosse méthode');
    for (let i = 0; i < fields; i++) def.objectTypes[0]!.fields.push({ key: `champ_${i}`, label: `Champ ${i}`, type: 'text', description: 'd'.repeat(1990) } as never);
    insertPublished(def as MethodDefinition);
  };
  /** Modèle contenant `mb` Mo d'octets ASCII aléatoires (peu compressibles : fichier DOCX d'environ 0,88 × `mb` Mo). */
  const bigTemplate = async (name: string, mb: number) => {
    const bytes = randomBytes(Math.floor(mb * 1024 * 1024)).map((b) => b & 0x7f);
    const docx = writeDocx(join(env.root, `${name}.docx`), undefined, 'Titre {{titre}}', [{ name: 'word/media/image1.bin', text: Buffer.from(bytes).toString('latin1') }]);
    return (await app.call('documents.importTemplate', { sourcePath: docx, name })).id;
  };

  it('NOUVEAU-R4-3 : un fichier `.part` de l’utilisateur voisin de la destination est conservé après une création réussie', async () => {
    await share();
    const target = file('partage.posext');
    writeFileSync(`${target}.part`, 'fichier de l’utilisateur');
    await app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] });
    expect(readFileSync(`${target}.part`, 'utf8')).toBe('fichier de l’utilisateur');
    expect(existsSync(target)).toBe(true);
    expect(readdirSync(join(target, '..')).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
  });

  it('NOUVEAU-R4-1 : pack de plus de 5 Mo refusé avant tout export, rien d’inscrit', async () => {
    await bigMethod('partage.grosse', 3000);
    const before = await events();
    const target = file('grosse.posext');
    await expect(
      app.call('extensions.create', { targetPath: target, id: 'partage.grosse', name: 'Grosse', version: '1.0.0', methods: [{ key: 'partage.grosse', version: '1.0.0' }], templates: [] }),
    ).rejects.toThrow(/« Grosse méthode » 1\.0\.0 dépasse la taille maximale d’un fichier de méthode \(5 Mo\)/);
    expect(await events()).toBe(before);
    expect(existsSync(target)).toBe(false);
  });

  it('NOUVEAU-R4-5 (M6, M11) : méthodes comptées dans les limites ; archive de plus de 20 Mo : échec tracé, rien à la destination', async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(await bigTemplate(`Image ${i}`, 11.1));
    await bigMethod('partage.moyenne', 1400); // pack d'environ 2,8 Mo : 5 modèles d'environ 9,7 Mo + 2,8 > 50 Mo seulement si la méthode est comptée
    const before = await events();
    await expect(
      app.call('extensions.create', { targetPath: file('total.posext'), id: 'partage.total', name: 'Total', version: '1.0.0', methods: [{ key: 'partage.moyenne', version: '1.0.0' }], templates: ids.map((templateId) => ({ templateId, anonymize: false })) }),
    ).rejects.toThrow(/taille totale maximale/);
    expect(await events()).toBe(before);
    // Témoin : sans la méthode, les mêmes modèles restent sous 50 Mo (refus seulement par la taille compressée).
    await expect(
      app.call('extensions.create', { targetPath: file('temoin.posext'), id: 'partage.temoin', name: 'Témoin', version: '1.0.0', methods: [], templates: ids.map((templateId) => ({ templateId, anonymize: false })) }),
    ).rejects.toThrow(/20 Mo une fois compressée/);
    // Trois modèles (environ 29 Mo, peu compressibles) : limites respectées avant l'export, archive trop grosse après compression.
    const target = file('lourde.posext');
    await expect(
      app.call('extensions.create', { targetPath: target, id: 'partage.lourde', name: 'Lourde', version: '1.0.0', methods: [], templates: ids.slice(0, 3).map((templateId) => ({ templateId, anonymize: false })) }),
    ).rejects.toThrow(/l’archive dépasse la taille maximale d’une extension \(20 Mo une fois compressée\)\. Rien n’a été créé\./);
    expect(existsSync(target)).toBe(false);
    expect(readdirSync(join(target, '..')).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
    const failed = (await app.call('history.list', { entityId: 'partage.lourde' })).map((e) => e.action);
    expect(failed).toEqual(['extensions.create_failed']);
  }, 60000);

  it('NOUVEAU-R4-5 (M2) : identifiant dérivé de la clé ET de la version', async () => {
    const key = `partage.${'k'.repeat(112)}`;
    await app.call('methods.importDefinition', { definition: neutralMethod('1.0.0', key, 'Clé longue') });
    await app.call('methods.importDefinition', { definition: neutralMethod('1.1.0', key, 'Clé longue') });
    const created = await app.call('extensions.create', { targetPath: file('deux-versions.posext'), id: 'partage.longue', name: 'Longue', version: '1.0.0', methods: [{ key, version: '1.0.0' }, { key, version: '1.1.0' }], templates: [] });
    expect(created.manifest.contributions.map((c) => c.id)).toEqual([
      boundedContributionId(`methode-${key}-1.0.0`, sha256(`${key}@1.0.0`)),
      boundedContributionId(`methode-${key}-1.1.0`, sha256(`${key}@1.1.0`)),
    ]);
  });

  it('NOUVEAU-R4-2 : deux modèles distincts de même nom, refusés, comptent deux fois', async () => {
    const macros = (n: string) => writeDocx(join(env.root, `${n}.docx`), undefined, 'Titre {{titre}}', [{ name: 'word/vbaProject.bin', text: 'code' }]);
    const a = await app.call('documents.importTemplate', { sourcePath: macros('a'), name: 'Même nom', acceptActiveContent: true });
    const b = await app.call('documents.importTemplate', { sourcePath: macros('b'), name: 'Même nom', acceptActiveContent: true });
    const err = (await app
      .call('extensions.create', { targetPath: file('homonymes.posext'), id: 'partage.homonymes', name: 'H', version: '1.0.0', methods: [], templates: [{ templateId: a.id, anonymize: true }, { templateId: b.id, anonymize: true }] })
      .catch((e: unknown) => e)) as PosError;
    expect(err.message).toMatch(/2 modèles seraient refusés/);
    expect(err.details as unknown[]).toHaveLength(2);
  });

  it('NOUVEAU-R5-2 : pack de 5 Mo pile non refusé par la limite du pack, un octet de plus refusé avant tout export (taille exacte, pas une estimation)', async () => {
    const LIMIT = 5 * 1024 * 1024;
    const FIELDS = 2500;
    // Même structure pour chaque méthode (clés de même longueur) : la taille du pack ne dépend que du nombre total de
    // caractères des descriptions, réparti sur les champs (2 000 au plus chacun).
    const shaped = (key: string, total: number) => {
      const def = neutralMethod('1.0.0', key, 'Méthode au bord');
      for (let i = 0; i < FIELDS; i++) {
        const length = Math.floor(total / FIELDS) + (i < total % FIELDS ? 1 : 0);
        def.objectTypes[0]!.fields.push({ key: `champ_${i}`, label: `Champ ${i}`, type: 'text', description: 'd'.repeat(length) } as never);
      }
      return def as MethodDefinition;
    };
    // Taille du pack par les fonctions pures du format, avec les métadonnées de `extensions.create` (auteur non indiqué).
    const session = app.requireSession();
    const packBytes = (def: MethodDefinition) =>
      Buffer.byteLength(serializePack(buildPack(def, { author: '', exportedAt: session.now(), software: { name: app.info().name, version: session.appVersion } }, checksumOf)), 'utf8');
    // Témoin : ce calcul donne exactement la taille d'un export réel (méthode sous la borne d'export de 1,75 Mio, SM-04).
    const probeTotal = FIELDS * 400;
    const probe = shaped('partage.bord_a', probeTotal);
    await app.call('methods.importDefinition', { definition: probe });
    const exportedBytes = (await app.call('studio.exportPack', { key: 'partage.bord_a', version: '1.0.0', path: file('partage.bord_a.json'), anonymous: true })).bytes;
    expect(packBytes(probe)).toBe(exportedBytes);
    // Au-delà de 1,75 Mio de définition, ni import ni export (ARB-I-19) : versions d'avant SM-04 inscrites en base.
    const atLimit = shaped('partage.bord_b', probeTotal + LIMIT - exportedBytes);
    const over = shaped('partage.bord_c', probeTotal + LIMIT - exportedBytes + 1);
    expect(packBytes(atLimit)).toBe(LIMIT);
    expect(packBytes(over)).toBe(LIMIT + 1);
    insertPublished(atLimit);
    insertPublished(over);
    // Un octet de trop : refusé par la limite du pack, avant tout export, rien d'inscrit.
    const before = await events();
    await expect(
      app.call('extensions.create', { targetPath: file('hors.posext'), id: 'partage.hors', name: 'Hors', version: '1.0.0', methods: [{ key: 'partage.bord_c', version: '1.0.0' }], templates: [] }),
    ).rejects.toThrow(/« Méthode au bord » 1\.0\.0 dépasse la taille maximale d’un fichier de méthode \(5 Mo\)/);
    expect(await events()).toBe(before);
    expect(existsSync(file('hors.posext'))).toBe(false);
    // 5 Mo pile : la limite du pack ne la refuse pas ; c'est la borne d'export de la définition (1,75 Mio, SM-04) qui l'arrête,
    // elle aussi avant tout export : rien d'inscrit, rien à la destination.
    const err = (await app
      .call('extensions.create', { targetPath: file('bord.posext'), id: 'partage.bord', name: 'Bord', version: '1.0.0', methods: [{ key: 'partage.bord_b', version: '1.0.0' }], templates: [] })
      .catch((e: unknown) => e)) as PosError;
    expect(err.code).toBe('VALIDATION');
    expect(err.message).toMatch(/« Méthode au bord » 1\.0\.0 pèse [\d,]+ Mio : elle est trop volumineuse pour être exportée \(1,75 Mio au plus\)/);
    expect(err.message).not.toMatch(/taille maximale d’un fichier de méthode/);
    expect(await events()).toBe(before);
    expect(existsSync(file('bord.posext'))).toBe(false);
  }, 120000);

  it('NOUVEAU-R5-2 : collision réelle de l’empreinte courte entre deux clés → identifiants distincts, extension installable', async () => {
    // Deux clés de méthode dont l'identifiant borné coïncide (même début, empreinte courte « cc228d7f » identique) :
    // collision trouvée par recherche exhaustive, reproduite ici telle quelle.
    const [a, b] = [57861, 77185].map((n) => `partage.${'c'.repeat(60)}${n}`) as [string, string];
    const bounded = (key: string) => boundedContributionId(`methode-${key}-1.0.0`, sha256(`${key}@1.0.0`));
    expect(bounded(a)).toBe(bounded(b));
    await app.call('methods.importDefinition', { definition: neutralMethod('1.0.0', a, 'Collision A') });
    await app.call('methods.importDefinition', { definition: neutralMethod('1.0.0', b, 'Collision B') });
    const created = await app.call('extensions.create', { targetPath: file('collision.posext'), id: 'partage.collision', name: 'Collision', version: '1.0.0', methods: [{ key: a, version: '1.0.0' }, { key: b, version: '1.0.0' }], templates: [] });
    const ids = created.manifest.contributions.map((c) => c.id);
    expect(ids).toEqual([bounded(a), `${bounded(a).slice(0, 78)}-2`]);
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'collision'), name: 'Collision' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    const inspection = await app.call('extensions.inspect', { path: created.path });
    expect(inspection.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    expect(inspection.installable).toBe(true);
  });

  it('NOUVEAU-R5-2 : fichier apparu à la destination pendant l’export → rien de remplacé, échec tracé', async () => {
    await share();
    const target = file('apparue.posext');
    // Le fichier apparaît après le premier contrôle, pendant l'export des packs (événement « exported »).
    const off = app.onChange(() => {
      if (!existsSync(target)) writeFileSync(target, 'fichier apparu entre-temps');
    });
    await expect(
      app.call('extensions.create', { targetPath: target, id: 'partage.suivi', name: 'Suivi partagé', version: '1.0.0', methods: [{ key: 'partage.suivi', version: '2.0.0' }], templates: [] }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('rien n’a été remplacé') });
    off();
    expect(readFileSync(target, 'utf8')).toBe('fichier apparu entre-temps');
    // Temporaire de copie propre à l'appel (`<cible>.<aléa>.project-os-tmp`) : retiré, aucun reste.
    expect(readdirSync(env.root).filter((n) => n.startsWith('apparue.posext.') && n.endsWith(TEMP_SUFFIX))).toEqual([]);
    const actions = (await app.call('history.list', { entityId: 'partage.suivi' })).map((e) => e.action);
    expect(actions).toContain('extensions.create_failed');
  });

  it('EC-33 : résumé d’historique « métadonnées identifiantes retirées de N modèles », jamais « anonymisé »', async () => {
    const tpl = await app.call('documents.importTemplate', { sourcePath: neutralDocx(env.root, 'meta.docx', true), name: 'Avec métadonnées', metadata: 'keep' });
    await app.call('extensions.create', { targetPath: file('meta.posext'), id: 'partage.meta', name: 'Méta', version: '1.0.0', methods: [], templates: [{ templateId: tpl.id, anonymize: true }] });
    const summary = ((await app.call('history.list', { entityId: 'partage.meta' }))[0]!.data as { summary: string }).summary;
    expect(summary).toContain('métadonnées identifiantes retirées de 1 modèle');
    expect(summary).not.toMatch(/anonymis/);
    // À l'installation, le plan invite à relire le contenu visible du modèle ajouté.
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    const inspection = await app.call('extensions.inspect', { path: file('meta.posext') });
    const tplLine = inspection.contributions.find((c) => c.kind === 'template')!;
    expect(tplLine.message).toMatch(/Relisez son contenu visible \(texte, noms, logos, images\) : il est copié tel quel/);
    expect(tplLine.message).not.toMatch(/anonymis/);
  });
});
