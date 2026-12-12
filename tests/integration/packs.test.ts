/**
 * Chantier G, mission 2 — packs d'éléments au niveau de l'API (backend réel, SQLite temporaire) : créer depuis une
 * méthode, exporter, importer par copie dans un autre espace, jamais de remplacement, nouvelle version à côté, pack
 * altéré refusé, références de modèles (correspondance par empreinte, aller-retour export → import), persistance.
 */
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { resolvePacksAccessTarget } from '../../src/backend/modules/packs/access';
import { packsModule } from '../../src/backend/modules/packs';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/projectfile/scopes';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin';
import { insertForm } from '../../src/core/packs';
import { IDENTIFYING_PROPS, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

function sourceMethod(): MethodDefinition {
  return {
    ...structuredClone(blankMethod),
    key: 'user.source',
    version: '1.0.0',
    name: 'Méthode source',
    views: [],
    phases: [],
    objectTypes: [
      {
        key: 'tache',
        label: 'Tâche',
        pluralLabel: 'Tâches',
        refPrefix: 'T',
        traits: ['action'],
        workflow: 'suivi',
        fields: [
          { key: 'responsable', label: 'Responsable', type: 'person' },
          { key: 'charge', label: 'Charge', type: 'number', min: 0 },
          { key: 'taux', label: 'Taux', type: 'number' },
          { key: 'cout', label: 'Coût', type: 'number', formula: { op: 'mul', args: [{ field: 'charge' }, { field: 'taux' }] } },
        ],
        form: { sections: [{ key: 'pilotage', label: 'Pilotage', fields: ['responsable'] }, { key: 'couts', label: 'Coûts', fields: ['cout'] }] },
      },
    ],
    workflows: [
      {
        key: 'suivi',
        label: 'Suivi',
        initial: 'a_faire',
        states: [
          { key: 'a_faire', label: 'À faire', category: 'todo' },
          { key: 'fait', label: 'Fait', category: 'done' },
        ],
        transitions: [{ from: ['a_faire'], to: 'fait', conditions: [{ op: 'filled', field: 'responsable' }] }],
      },
    ],
  };
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'A' });
  await app.call('methods.importDefinition', { definition: sourceMethod() });
});
afterEach(() => env.cleanup());

async function switchTo(name: string) {
  await app.call('workspace.close');
  await app.call('workspace.create', { directory: join(env.workspacesDir, name), name });
}

const baseCreate = { methodKey: 'user.source', methodVersion: '1.0.0', key: 'suivi_taches', version: '1.0.0', name: 'Suivi des tâches', workflows: ['suivi'], forms: ['tache'], templates: [] };

describe('packs d’éléments (UC-13, EC-39)', () => {
  it('créer, exporter, importer par copie dans un autre espace, sans remplacement, persistance', async () => {
    const created = await app.call('packs.create', { ...baseCreate, author: '' });
    expect(created).toMatchObject({ key: 'suivi_taches', version: '1.0.0', author: '', origin: 'created', counts: { workflows: 1, forms: 1, templates: 0 } });
    expect(created.content.forms[0]!.fields.map((f) => f.key)).toEqual(['responsable', 'charge', 'taux', 'cout']);
    const history = await app.call('history.list', { entityId: 'suivi_taches@1.0.0' });
    expect(history.map((e) => e.action)).toContain('created');
    // Jamais de remplacement, même à la création.
    await expect(app.call('packs.create', baseCreate)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('packs.create', { ...baseCreate, version: '1.0.1', workflows: [], forms: [] })).rejects.toMatchObject({ code: 'VALIDATION' });

    const file = join(env.root, 'pack.json');
    const exported = await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    expect(exported.checksum).toBe(created.checksum);
    // MC11-G-2 : nom du fichier seul dans l'historique, jamais son chemin local.
    const exportedEvent = (await app.call('history.list', { entityId: 'suivi_taches@1.0.0' })).find((e) => e.action === 'exported')!;
    expect(exportedEvent.data).toEqual({ file: 'pack.json', checksum: created.checksum, summary: 'Pack d’éléments « Suivi des tâches » v1.0.0 exporté (fichier « pack.json »)' });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ format: 'project-os/element-pack', formatVersion: 1, key: 'suivi_taches' });
    await expect(app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: join(env.workspacesDir, 'A', 'x.json') })).rejects.toThrow();

    await switchTo('B');
    const preview = await app.call('packs.read', { path: file });
    expect(preview).toMatchObject({ state: 'absent', installedVersions: [], suggestedKey: null });
    const imported = await app.call('packs.import', { path: file, checksum: preview.pack.checksum });
    expect(imported).toMatchObject({ created: true, detail: { origin: 'imported', checksum: created.checksum } });
    expect((await app.call('packs.read', { path: file })).state).toBe('identical');
    expect((await app.call('packs.import', { path: file, checksum: created.checksum })).created).toBe(false);
    // MC11-G-2 : l'historique garde le nom du fichier seul, jamais son chemin local.
    const importedEvent = (await app.call('history.list', { entityId: 'suivi_taches@1.0.0' })).find((e) => e.action === 'imported')!;
    expect(importedEvent.data).toEqual({ checksum: created.checksum, summary: 'Pack d’éléments « Suivi des tâches » v1.0.0 importé depuis le fichier « pack.json »' });

    // Même clé et version avec un autre contenu : refus ; copie sous une autre clé proposée ; rien n'est remplacé.
    await app.call('methods.importDefinition', { definition: sourceMethod() });
    const other = join(env.root, 'autre.json');
    await switchTo('C');
    await app.call('methods.importDefinition', { definition: sourceMethod() });
    await app.call('packs.create', { ...baseCreate, forms: [] });
    await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: other });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'B') });
    const conflict = await app.call('packs.read', { path: other });
    expect(conflict).toMatchObject({ state: 'conflict', suggestedKey: 'suivi_taches_copie' });
    await expect(app.call('packs.import', { path: other, checksum: conflict.pack.checksum })).rejects.toMatchObject({ code: 'CONFLICT' });
    const copy = await app.call('packs.import', { path: other, checksum: conflict.pack.checksum, targetKey: 'suivi_taches_copie' });
    expect(copy.detail.key).toBe('suivi_taches_copie');
    expect((await app.call('packs.get', { key: 'suivi_taches', version: '1.0.0' })).checksum).toBe(created.checksum);

    // Persistance après réouverture.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'B') });
    expect((await app.call('packs.list')).map((p) => `${p.key}@${p.version}`)).toEqual(['suivi_taches@1.0.0', 'suivi_taches_copie@1.0.0']);
  });

  it('nouvelle version installée à côté de l’ancienne ; rien retiré automatiquement', async () => {
    await app.call('packs.create', baseCreate);
    await app.call('packs.create', { ...baseCreate, version: '1.1.0', forms: [] });
    const list = await app.call('packs.list');
    expect(list.map((p) => p.version)).toEqual(['1.1.0', '1.0.0']);
  });

  it('pack altéré après export : lecture et import refusés', async () => {
    await app.call('packs.create', baseCreate);
    const file = join(env.root, 'pack.json');
    await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    const pack = JSON.parse(readFileSync(file, 'utf8'));
    pack.content.workflows[0].workflow.states[0].label = 'Modifié';
    writeFileSync(file, JSON.stringify(pack));
    await expect(app.call('packs.read', { path: file })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('code de contrôle invalide') });
    await expect(app.call('packs.import', { path: file, checksum: pack.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('insertion calculée depuis un pack importé : brouillon valide, enregistrable puis publiable', async () => {
    const created = await app.call('packs.create', baseCreate);
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, name: 'Cible' });
    const def = structuredClone(draft.definition);
    def.views = [];
    def.objectTypes = [{ key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: [], fields: [{ key: 'responsable', label: 'Responsable', type: 'person' }] }];
    const r = insertForm(def, created.content.forms[0]!, 'action');
    expect(r.issues).toEqual([]);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: r.definition! });
    const published = await app.call('methods.publish', { key: draft.key, version: draft.version });
    // « Pilotage » ne contiendrait que « Responsable », réutilisé et déjà placé : non créée (expliqué dans les notes).
    expect(r.notes).toContain('Section « Pilotage » non créée : tous ses champs sont déjà placés.');
    expect(published.definition.objectTypes[0]!.form!.sections.map((s) => s.label)).toEqual(['Informations générales', 'Coûts']);
  });

  it('références de modèles : empreinte de version, correspondance exacte, sinon modèles de même nom proposés', async () => {
    const docx = writeDocx(join(env.root, 'Compte rendu.docx'), undefined, undefined, IDENTIFYING_PROPS);
    const tpl = await app.call('documents.importTemplate', { sourcePath: docx, name: 'Compte rendu' });
    const v = tpl.versions[0]!;
    const created = await app.call('packs.create', { ...baseCreate, templates: [{ templateId: tpl.id }] });
    expect(created.content.templates).toEqual([{ sha256: v.sha256, name: 'Compte rendu', format: 'docx' }]);
    expect(await app.call('packs.resolveTemplates', { key: 'suivi_taches', version: '1.0.0' })).toEqual([
      { ref: created.content.templates[0], match: expect.objectContaining({ templateId: tpl.id, versionId: v.id }), sameName: [] },
    ]);
    // Aller-retour du modèle : export du fichier de la version, import dans un autre espace (chemin des extensions).
    const out = join(env.root, 'export-modele.docx');
    const exportedFile = await app.call('documents.exportTemplateFile', { versionId: v.id, targetPath: out });
    const packFile = join(env.root, 'pack.json');
    await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: packFile });
    await switchTo('B');
    const preview = await app.call('packs.read', { path: packFile });
    await app.call('packs.import', { path: packFile, checksum: preview.pack.checksum });
    // Modèle absent de l'espace : signalé, aucun modèle créé.
    const absent = await app.call('packs.resolveTemplates', { key: 'suivi_taches', version: '1.0.0' });
    expect(absent).toEqual([{ ref: created.content.templates[0], match: null, sameName: [] }]);
    expect(await app.call('documents.listTemplates', { includeArchived: true })).toEqual([]);
    const again = await app.call('documents.importTemplate', { sourcePath: out, name: 'Compte rendu' });
    const survived = again.versions[0]!.sha256 === v.sha256;
    // Constat établi par ce test (ADR G-2) : l'empreinte SURVIT à l'aller-retour export → import par défaut.
    expect({ exported: exportedFile.sha256 === v.sha256, survived }).toEqual({ exported: true, survived: true });
    const found = await app.call('packs.resolveTemplates', { key: 'suivi_taches', version: '1.0.0' });
    expect(found[0]!.match).toMatchObject({ templateId: again.id });
    // Un modèle de même nom mais d'un autre contenu n'est jamais associé : il est seulement proposé.
    await switchTo('C');
    await app.call('packs.import', { path: packFile, checksum: preview.pack.checksum });
    const different = writeDocx(join(env.root, 'autre.docx'), undefined, 'Autre en-tête {{reference}}');
    const homonym = await app.call('documents.importTemplate', { sourcePath: different, name: 'Compte rendu' });
    const proposed = await app.call('packs.resolveTemplates', { key: 'suivi_taches', version: '1.0.0' });
    expect(proposed[0]).toMatchObject({ match: null, sameName: [expect.objectContaining({ templateId: homonym.id })] });
  });

  it('mission 3 : import par une extension (contrat pour N) — provenance, identique, conflit refusé, sans copie', async () => {
    await app.call('packs.create', baseCreate);
    const file = join(env.root, 'pack.json');
    await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    const via = { extensionId: 'ext.suivi', extensionVersion: '2.1.0' };
    await switchTo('B');
    const preview = await app.call('packs.read', { path: file });
    expect(preview.state).toBe('absent');
    const r = await app.call('packs.import', { path: file, checksum: preview.pack.checksum, via });
    expect(r).toMatchObject({ created: true, detail: { origin: 'imported', source: { kind: 'extension', ...via } } });
    const events = await app.call('history.list', { entityId: 'suivi_taches@1.0.0' });
    const imported = events.find((e) => e.action === 'imported')!;
    expect(imported.data).toMatchObject({ source: { kind: 'extension', ...via }, summary: expect.stringContaining('par l’extension « ext.suivi » version 2.1.0') });
    // MC10-G-1 : l'extension et le pack sont cités, jamais le chemin temporaire d'extraction.
    expect((imported.data as { summary: string }).summary).toBe('Pack d’éléments « Suivi des tâches » v1.0.0 importé par l’extension « ext.suivi » version 2.1.0');
    // Réinstallation : identique, rien ne change ; provenance conservée après réouverture.
    expect((await app.call('packs.import', { path: file, checksum: preview.pack.checksum, via })).created).toBe(false);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'B') });
    expect((await app.call('packs.list'))[0]).toMatchObject({ key: 'suivi_taches', source: { kind: 'extension', ...via } });
    // Import sans extension : aucune provenance.
    await switchTo('C');
    expect((await app.call('packs.import', { path: file, checksum: preview.pack.checksum })).detail.source).toBeNull();
    // Conflit : une extension ne remplace ni ne copie jamais.
    await switchTo('D');
    await app.call('methods.importDefinition', { definition: sourceMethod() });
    await app.call('packs.create', { ...baseCreate, forms: [] });
    await expect(app.call('packs.import', { path: file, checksum: preview.pack.checksum, via })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringContaining('l’extension « ext.suivi » ne la remplace pas'),
    });
    await expect(app.call('packs.import', { path: file, checksum: preview.pack.checksum, via, targetKey: 'copie' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('packs.list')).map((p) => p.key)).toEqual(['suivi_taches']);
  });

  it('relance 2 (R1-G-5) : export d’une copie importée sous une autre clé, relu à l’identique', async () => {
    await app.call('packs.create', baseCreate);
    const file = join(env.root, 'pack.json');
    await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    const pack = JSON.parse(readFileSync(file, 'utf8'));
    await switchTo('B');
    await app.call('methods.importDefinition', { definition: sourceMethod() });
    await app.call('packs.create', { ...baseCreate, forms: [] });
    const conflict = await app.call('packs.read', { path: file });
    const copy = await app.call('packs.import', { path: file, checksum: pack.checksum, targetKey: 'suivi_copie' });
    expect(copy.detail.checksum).not.toBe(pack.checksum); // la clé fait partie de l'enveloppe : nouvelle empreinte
    const out = join(env.root, 'copie.json');
    await app.call('packs.export', { key: 'suivi_copie', version: '1.0.0', path: out });
    const reread = await app.call('packs.read', { path: out });
    expect(reread).toMatchObject({ state: 'identical', pack: { key: 'suivi_copie', checksum: copy.detail.checksum } });
    expect(conflict.state).toBe('conflict');
  });

  it('relance 2 (R1-G-5) : export avec remplacement sur un fichier protégé : CONFLICT, contenu intact, aucun temporaire', async () => {
    await app.call('packs.create', baseCreate);
    const file = join(env.root, 'protege.json');
    writeFileSync(file, 'contenu à garder');
    chmodSync(file, 0o444);
    await expect(app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file, overwrite: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(file, 'utf8')).toBe('contenu à garder');
    expect(readdirSync(env.root).filter((f) => f.endsWith('.project-os-tmp') || f.includes('.tmp'))).toEqual([]);
    // Sans remplacement demandé : CONFLICT aussi (fichier existant).
    chmodSync(file, 0o644);
    await expect(app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file })).rejects.toMatchObject({ code: 'CONFLICT' });
    const ok = await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file, overwrite: true });
    expect(ok).toMatchObject({ replaced: true });
    expect(JSON.parse(readFileSync(file, 'utf8')).checksum).toBe(ok.checksum);
    // Le remplacement confirmé est tracé dans l'historique du pack.
    const events = await app.call('history.list', { entityId: 'suivi_taches@1.0.0' });
    const lastExported = events.filter((e) => e.action === 'exported')[0]!;
    expect(lastExported.data).toMatchObject({ file: 'protege.json', replaced: true });
    expect((lastExported.data as { summary: string }).summary).toContain('fichier existant remplacé');
  });

  it('R-41 : destination hors espace seulement — `replaced` rendu, création tracée, espace refusé même confirmé', async () => {
    await app.call('packs.create', baseCreate);
    const file = join(env.root, 'pack.json');
    // Création : `replaced` faux, tracée sans mention de remplacement.
    const first = await app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: file });
    expect(first).toMatchObject({ path: file, replaced: false });
    const created = (await app.call('history.list', { entityId: 'suivi_taches@1.0.0' })).filter((e) => e.action === 'exported')[0]!;
    expect((created.data as { summary: string }).summary).not.toContain('remplacé');
    // Destination dans l'espace : refusée même avec confirmation ; dossier absent : refus lisible.
    await expect(app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: join(env.workspacesDir, 'A', 'pack.json'), overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.workspacesDir, 'A', 'pack.json'))).toBe(false);
    await expect(app.call('packs.export', { key: 'suivi_taches', version: '1.0.0', path: join(env.root, 'absent', 'pack.json') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('cible d’accès : la bibliothèque est un contenu de l’espace', () => {
    expect(resolvePacksAccessTarget({ method: 'packs.create', params: {} })).toEqual({ projectId: null });
    expect(resolvePacksAccessTarget({ method: 'documents.getTemplate', params: {} })).toBeUndefined();
  });
});

describe('portée de la table des packs (R-48, lot L0 de K)', () => {
  it('packs_versions : portée « workspace », seule table du module, sans problème sur le schéma réel ; aucune capture activée', () => {
    const db = app.requireSession().db;
    const columnsOf = (t: string) => {
      const rows = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t);
      return rows.length ? rows.map((r) => r.name) : null;
    };
    expect(packsModule.tableScopes).toEqual({ packs_versions: { kind: 'workspace' } });
    const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'packs\\_%' ESCAPE '\\'`).map((r) => r.name);
    expect(tables).toEqual(['packs_versions']);
    const report = checkTableScopes([packsModule], columnsOf);
    expect(report).toEqual({ problems: [], unscoped: [] });
    expect(checkTableScopes(BACKEND_MODULES, columnsOf).problems.filter((x) => x.module === 'packs')).toEqual([]);
    // DOC-3 : la capture est désormais déclarée (`packs.create` et `packs.import` journalisées sous `packs.record`).
    expect(packsModule.replication).toMatchObject({ replicatedTables: ['packs_versions'] });
  });
});
