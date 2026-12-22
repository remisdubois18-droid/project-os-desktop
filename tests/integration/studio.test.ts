/** Studio de méthodes : packs (UC-13) et parcours « méthode personnalisée » au niveau de l'API (UC-07/10/12). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { canonicalJson } from '../../src/core/domain/canonical';
import { simulateMethod } from '../../src/core/studio/simulation';
import { declareAllTransitions } from '../../src/core/studio/editing';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Source' });
});
afterEach(() => env.cleanup());

/** Copie « Méthode simple », ajoute un champ, puis publie : retourne la version publiée. */
async function publishCustom(name = 'Méthode maison') {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, name });
  const def = structuredClone(draft.definition);
  def.objectTypes[0]!.fields.push({ key: 'charge', label: 'Charge (j)', type: 'number', min: 0 });
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  return app.call('methods.publish', { key: draft.key, version: draft.version });
}

async function switchTo(name: string) {
  await app.call('workspace.close');
  await app.call('workspace.create', { directory: join(env.workspacesDir, name), name });
}

describe('packs de méthode (UC-13)', () => {
  it('export → import dans un autre espace : définition identique, puis persistance après réouverture', async () => {
    const published = await publishCustom();
    const file = join(env.root, 'methode.json');
    const exported = await app.call('studio.exportPack', { key: published.key, version: published.version, path: file });
    expect(exported.bytes).toBeGreaterThan(100);
    const onDisk = JSON.parse(readFileSync(file, 'utf8'));
    // STU-05 : une méthode faite dans le Studio est au format 2 ; l'empreinte de la version est `methodChecksum`, celle du fichier couvre tout.
    expect(onDisk).toMatchObject({ format: 'project-os/method-pack', formatVersion: 2, author: 'Testeur', dependencies: [], methodChecksum: published.checksum, checksum: exported.checksum });
    expect(onDisk.software).toEqual({ name: 'Project OS', version: '0.0.0-test' });
    const history = await app.call('history.list', { entityId: `${published.key}@${published.version}` });
    expect(history.map((e) => e.action)).toContain('exported');
    // Export anonyme (partage, revue C-I-7) : aucun nom de profil dans le pack ; même définition, même empreinte.
    const anonymousFile = join(env.root, 'methode-anonyme.json');
    const anonymous = await app.call('studio.exportPack', { key: published.key, version: published.version, path: anonymousFile, anonymous: true });
    expect(anonymous.checksum).toBe(JSON.parse(readFileSync(anonymousFile, 'utf8')).checksum);
    expect(JSON.parse(readFileSync(anonymousFile, 'utf8'))).toMatchObject({ author: '', methodChecksum: published.checksum });
    expect(readFileSync(anonymousFile, 'utf8')).not.toContain('Testeur');
    // Fichier intermédiaire destiné à une archive (création d'une extension, NOUVEAU-R-10) : l'historique dit « pour une archive »,
    // sans chemin ni nom de fichier (SM-04, ARB-R-18).
    const archive = join(env.root, 'partage.posext');
    await app.call('studio.exportPack', { key: published.key, version: published.version, path: join(env.root, 'intermediaire.json'), anonymous: true, forArchive: archive });
    const exports = (await app.call('history.list', { entityId: `${published.key}@${published.version}` })).filter((e) => e.action === 'exported');
    const last = exports.find((e) => (e.data as { forArchive?: boolean } | null)?.forArchive);
    expect(last?.data).toMatchObject({ forArchive: true, summary: 'Version 1.0.0 exportée pour une archive' });
    expect(JSON.stringify(exports)).not.toContain('partage.posext');
    expect(JSON.stringify(exports)).not.toContain(env.root);
    await expect(app.call('studio.exportPack', { key: published.key, version: published.version, path: join(env.root, 'x.json'), forArchive: 'relatif.posext' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Jamais dans l'espace, même avec remplacement demandé : la base n'est pas remplacée (R3-K-2).
    const base = join(env.workspacesDir, 'source', 'workspace.sqlite');
    const before = readFileSync(base).subarray(0, 15).toString('latin1');
    await expect(app.call('studio.exportPack', { key: published.key, version: published.version, path: base, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION', details: { path: base } });
    expect(readFileSync(base).subarray(0, 15).toString('latin1')).toBe(before);

    await switchTo('cible');
    const preview = await app.call('studio.readPack', { path: file });
    expect(preview).toMatchObject({ key: published.key, version: '1.0.0', install: 'absent', issues: [], suggestedKey: null, author: 'Testeur' });
    expect(preview.summary.objectTypes).toEqual(['Actions', 'Décisions', 'Réunions']);
    expect(preview.findings.filter((f) => f.severity === 'warning')).toEqual([]);
    // L'aperçu n'a rien modifié.
    expect((await app.call('methods.list', { includeDrafts: true })).some((m) => m.key === published.key)).toBe(false);

    const imported = await app.call('studio.importPack', { path: file, checksum: preview.checksum });
    expect(imported.created).toBe(true);
    expect(imported.record).toMatchObject({ key: published.key, version: '1.0.0', status: 'published', origin: 'imported', checksum: published.checksum });
    expect(canonicalJson(imported.record.definition)).toBe(canonicalJson(published.definition));

    // Réimport identique : aucun changement.
    expect((await app.call('studio.readPack', { path: file })).install).toBe('identical');
    expect((await app.call('studio.importPack', { path: file, checksum: preview.checksum })).created).toBe(false);

    // La méthode importée pilote un projet, et persiste après réouverture de l'espace.
    const p = await app.call('projects.create', { name: 'Projet importé', methodKey: published.key });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'A', fields: { charge: 3 } });
    const dir = (await app.call('workspace.current'))!.directory;
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    const again = await app.call('methods.get', { key: published.key, version: '1.0.0' });
    expect(again.origin).toBe('imported');
    expect(again.projectCount).toBe(1);
  });

  it('conflit : même clé et version avec un contenu différent → refus, puis import sous une autre clé', async () => {
    const published = await publishCustom();
    const file = join(env.root, 'a.json');
    await app.call('studio.exportPack', { key: published.key, version: published.version, path: file });

    // Autre espace : même clé user.methode_maison@1.0.0, mais contenu différent.
    await switchTo('cible');
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, name: 'Méthode maison' });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Version locale' } });
    const localPublished = await app.call('methods.publish', { key: draft.key, version: draft.version });
    expect(localPublished.key).toBe(published.key);

    const preview = await app.call('studio.readPack', { path: file });
    expect(preview.install).toBe('conflict');
    expect(preview.installMessage).toContain('ne sera jamais remplacée');
    expect(preview.installedVersions).toEqual([expect.objectContaining({ version: '1.0.0', origin: 'user', checksum: localPublished.checksum })]);
    expect(preview.suggestedKey).toBe(`${published.key}_importee`);

    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum })).rejects.toMatchObject({ code: 'CONFLICT' });
    // La version locale n'a pas été touchée.
    expect((await app.call('methods.get', { key: published.key, version: '1.0.0' })).checksum).toBe(localPublished.checksum);

    const renamed = await app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: preview.suggestedKey! });
    expect(renamed.created).toBe(true);
    expect(renamed.record.key).toBe(`${published.key}_importee`);
    expect(renamed.record.definition.description).toBe(published.definition.description);
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: 'builtin.x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: 'Clé invalide' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('un brouillon de même clé et version n’est jamais remplacé', async () => {
    const published = await publishCustom();
    const file = join(env.root, 'b.json');
    await app.call('studio.exportPack', { key: published.key, version: published.version, path: file });
    await switchTo('cible');
    await app.call('methods.createDraft', { key: published.key, version: '1.0.0', name: 'Brouillon local' });
    const preview = await app.call('studio.readPack', { path: file });
    expect(preview.install).toBe('conflict');
    expect(preview.installMessage).toContain('brouillon');
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('methods.get', { key: published.key, version: '1.0.0' })).status).toBe('draft');
  });

  it('pack altéré, fichier modifié après l’aperçu, fichier absent ou invalide : refus explicites', async () => {
    const published = await publishCustom();
    const file = join(env.root, 'c.json');
    await app.call('studio.exportPack', { key: published.key, version: published.version, path: file });
    await switchTo('cible');
    const preview = await app.call('studio.readPack', { path: file });

    const pack = JSON.parse(readFileSync(file, 'utf8'));
    pack.method.objectTypes[0].label = 'Action modifiée';
    writeFileSync(file, JSON.stringify(pack));
    await expect(app.call('studio.readPack', { path: file })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Le fichier est abîmé ou a été modifié') });
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });

    // Fichier remplacé par un autre pack valide entre l'aperçu et l'import.
    await app.call('studio.exportPack', { key: 'builtin.blank', version: '1.0.0', path: file, overwrite: true });
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('methods.list')).some((m) => m.key === published.key)).toBe(false);

    await expect(app.call('studio.readPack', { path: join(env.root, 'absent.json') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('studio.readPack', { path: 'relatif.json' })).rejects.toMatchObject({ code: 'VALIDATION' });
    writeFileSync(file, '{ pas du json');
    await expect(app.call('studio.readPack', { path: file })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Le fichier est abîmé ou a été modifié') });
  });

  it('export : version publiée uniquement, pas de remplacement de fichier sans confirmation', async () => {
    const draft = await app.call('methods.createDraft', { name: 'Brouillon' });
    const file = join(env.root, 'd.json');
    await expect(app.call('studio.exportPack', { key: draft.key, version: draft.version, path: file })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(file)).toBe(false);
    await app.call('studio.exportPack', { key: 'builtin.simple', version: '1.0.0', path: file });
    await expect(app.call('studio.exportPack', { key: 'builtin.simple', version: '1.0.0', path: file })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('studio.exportPack', { key: 'builtin.simple', version: '1.0.0', path: join(env.root, 'absent', 'x.json') })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(app.call('studio.exportPack', { key: 'builtin.simple', version: '1.0.0', path: env.root, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });

    // Pack d'une méthode fournie : identique si présente, sinon clé réservée.
    const preview = await app.call('studio.readPack', { path: file });
    expect(preview.install).toBe('identical');
    const pack = JSON.parse(readFileSync(file, 'utf8'));
    pack.method.version = '9.0.0';
    const { createHash } = await import('node:crypto');
    pack.checksum = createHash('sha256').update(canonicalJson(pack.method)).digest('hex');
    const altered = join(env.root, 'd-modifie.json');
    writeFileSync(altered, JSON.stringify(pack));
    const reserved = await app.call('studio.readPack', { path: altered });
    expect(reserved).toMatchObject({ install: 'reserved', suggestedKey: 'user.simple' });
    await expect(app.call('studio.importPack', { path: altered, checksum: reserved.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ok = await app.call('studio.importPack', { path: altered, checksum: reserved.checksum, targetKey: 'user.simple' });
    expect(ok.record).toMatchObject({ key: 'user.simple', version: '9.0.0', origin: 'imported' });
  });
});

describe('parcours « méthode personnalisée » au niveau de l’API (UC-07, UC-10, UC-12)', () => {
  it('champ ajouté, état et transition conditionnée, simulation, publication, projet, blocage, nouvelle version', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, name: 'Méthode simple (copie)' });
    const def = structuredClone(draft.definition);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields.push({ key: 'charge_j', label: 'Charge (j)', type: 'number', min: 0 });
    const wi = def.workflows.findIndex((w) => w.key === 'action');
    const wf = declareAllTransitions(def.workflows[wi]!);
    wf.states.push({ key: 'en_validation', label: 'En validation', category: 'active' });
    wf.transitions!.push({ from: ['en_cours'], to: 'en_validation', conditions: [{ op: 'filled', field: 'responsable' }] });
    def.workflows[wi] = wf;
    expect((await app.call('methods.validate', { definition: def })).issues).toEqual([]);
    expect(simulateMethod(def).warnings).toBe(0);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    const v1 = await app.call('methods.publish', { key: draft.key, version: draft.version });

    const project = await app.call('projects.create', { name: 'Projet maison', methodKey: v1.key });
    let a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Chiffrer', fields: { charge_j: 2.5 } });
    await expect(app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'X', fields: { charge_j: -1 } })).rejects.toMatchObject({ code: 'VALIDATION' });
    a = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' });
    await expect(app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_validation' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      details: { reasons: ['Le champ « Responsable » doit être renseigné.'] },
    });
    a = await app.call('items.update', { id: a.id, rev: a.rev, fields: { responsable: 'Alex' } });
    a = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_validation' });
    expect(a.state).toBe('en_validation');

    const v11 = await app.call('methods.createDraft', { from: { key: v1.key, version: '1.0.0' } });
    expect(v11.version).toBe('1.1.0');
    await app.call('methods.updateDraft', { key: v11.key, version: v11.version, definition: { ...v11.definition, description: 'Version 1.1' } });
    await app.call('methods.publish', { key: v11.key, version: v11.version });
    expect((await app.call('projects.get', { id: project.id })).project.methodVersion).toBe('1.0.0');
  });
});
