/**
 * Chantier D — module Documents via l'API réelle (SQLite temporaire) : modèle → correspondances → génération
 * (valeur absente signalée) → modification externe simulée → nouvelle version détectée → divergence détectée →
 * versions précédentes intactes → persistance après réouverture. UC-23 à UC-28.
 */
import { readFileSync as nodeRead, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { editDocx, IDENTIFYING_PROPS, readPart, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod, noteMethodRenamed } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { copyFileSync, existsSync, readFileSync, statSync } from '../../src/backend/util/fs';
import { surDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let templatePath: string;

const bindings = NOTE_BINDINGS as unknown as Binding[];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  templatePath = writeDocx(join(env.root, 'Note de lancement.docx'));
});
afterEach(() => env.cleanup());

async function publishedTemplate() {
  const t = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const v = t.versions[0]!;
  await app.call('documents.setBindings', { versionId: v.id, bindings });
  return app.call('documents.publishTemplateVersion', { versionId: v.id });
}

async function actions() {
  const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });
  const a2 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier des charges' });
  const a3 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action close' });
  await app.call('items.transition', { id: a3.id, rev: a3.rev, to: 'terminee' });
  return { a1, a2, a3 };
}

describe('modèles (UC-23, UC-24)', () => {
  it('importe un modèle : emplacements détectés, fichier copié dans l’espace, brouillon v1 (formats:docx:import)', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t).toMatchObject({ name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, methodName: 'Méthode de test documentaire', typeKey: 'note', typeLabel: 'Note', format: 'docx', publishedVersion: null, draftVersion: 1 });
    const v = t.versions[0]!;
    expect(v.status).toBe('draft');
    expect(v.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
    expect(v.relativePath).toMatch(/^files\/documents\/modeles\/.+\/v1-Note de lancement\.docx$/);
    expect(sha256(readFileSync(v.absolutePath))).toBe(sha256(readFileSync(templatePath)));
    // Le fichier source peut disparaître : le modèle appartient à l'espace.
    writeFileSync(templatePath, 'modifié');
    expect(sha256(readFileSync(v.absolutePath))).toBe(v.sha256);
    const hist = await app.call('history.list', { entityId: t.id });
    expect(hist[0]).toMatchObject({ action: 'documents.template_imported', data: expect.objectContaining({ summary: expect.stringContaining('8 emplacements') }) });
  });

  it('aucune métadonnée à retirer : la copie conservée est identique au fichier choisi, octet pour octet (dates des parties comprises)', async () => {
    // Fichier dont les parties portent une date ancienne : une archive réécrite aurait l'heure courante.
    const aged = join(env.root, 'ancien.docx');
    const z = ZipReader.open(templatePath);
    const entries = z.entries.map((e) => ({ name: e.name, data: z.read(e) }));
    z.close();
    const w = new ZipWriter(aged);
    for (const e of entries) w.add(e.name, e.data, new Date('2020-01-01T00:00:00Z'));
    w.finish();
    const t = await app.call('documents.importTemplate', { sourcePath: aged, name: 'Ancien' });
    expect(t.versions[0]!.notices.join(' ')).not.toContain('Métadonnées identifiantes retirées');
    expect(sha256(readFileSync(t.versions[0]!.absolutePath))).toBe(sha256(readFileSync(aged)));
  });

  it('refuse un fichier qui n’est pas un DOCX, un type non documentaire, une méthode sans version publiée — sans rien écrire', async () => {
    const txt = join(env.root, 'faux.docx');
    writeFileSync(txt, 'pas un zip');
    await expect(app.call('documents.importTemplate', { sourcePath: txt, name: 'X', methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('n’est pas un document Word (.docx) exploitable'),
    });
    // Format encore « à faire » (FMT-6 ; le .rtf est pris en charge depuis la mission 4) : refus explicite qui renvoie à l'écran des formats.
    await expect(app.call('documents.importTemplate', { sourcePath: join(env.root, 'x.one'), name: 'X', methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('Types de fichiers lus'),
    });
    await expect(app.call('documents.importTemplate', { sourcePath: templatePath, name: 'X', methodKey: NOTE_METHOD_KEY, typeKey: 'action' })).rejects.toMatchObject({
      message: expect.stringContaining('n’est pas un type de document'),
    });
    await expect(app.call('documents.importTemplate', { sourcePath: templatePath, name: 'X', methodKey: 'inconnue', typeKey: 'note' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.importTemplate', { sourcePath: join(env.root, 'absent.docx'), name: 'X', methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents', 'modeles'))).toBe(false);
  });

  it('correspondances explicites : publication refusée tant qu’un emplacement n’est pas relié ; version publiée figée', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const v = t.versions[0]!;
    const partial = bindings.filter((b) => b.slot !== 'statut');
    await app.call('documents.setBindings', { versionId: v.id, bindings: partial });
    const val = await app.call('documents.validateBindings', { versionId: v.id });
    expect(val).toMatchObject({ methodVersion: '1.0.0', valid: false });
    expect(val.issues.map((i) => i.message)).toEqual(['L’emplacement « statut » n’a pas de correspondance : reliez-le explicitement à une donnée.']);
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION', details: [{ path: 'statut', message: expect.any(String) }] });

    await app.call('documents.setBindings', { versionId: v.id, bindings });
    const published = await app.call('documents.publishTemplateVersion', { versionId: v.id });
    expect(published).toMatchObject({ publishedVersion: 1, draftVersion: null });
    expect(published.versions[0]).toMatchObject({ status: 'published', validatedMethodVersion: '1.0.0', publishedBy: 'Testeur' });
    await expect(app.call('documents.setBindings', { versionId: v.id, bindings: [] })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(app.call('documents.discardTemplateDraft', { versionId: v.id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    // Même un accès direct à la base ne peut altérer une version publiée.
    const db = (app as unknown as { session: { db: { run: (s: string, ...a: unknown[]) => void } } }).session;
    expect(() => db.db.run(`UPDATE document_template_versions SET bindings = '[]' WHERE id = ?`, v.id)).toThrow(/IMMUTABLE/);
  });

  it('emplacement dans un lien hypertexte : signalé à l’import, publication refusée, rien d’ignoré en silence', async () => {
    const src = writeDocx(join(env.root, 'lien.docx'), `<w:p><w:r><w:t>{{projet}} </w:t></w:r><w:hyperlink r:id="rId9"><w:r><w:t>{{site}}</w:t></w:r></w:hyperlink></w:p>`, 'x');
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'Avec lien', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const v = t.versions[0]!;
    expect(v.slots.map((s) => s.slot)).toEqual(['projet']);
    expect(v.problems).toEqual([expect.stringContaining('Emplacement non remplaçable : {{site}} (lien hypertexte)')]);
    await app.call('documents.setBindings', { versionId: v.id, bindings: [bindings[0]!] });
    const val = await app.call('documents.validateBindings', { versionId: v.id });
    expect(val.valid).toBe(false);
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('nouvelle version : correspondances reprises pour les emplacements conservés ; un seul brouillon ; abandon', async () => {
    const t = await publishedTemplate();
    const v2src = writeDocx(join(env.root, 'v2.docx'), `<w:p><w:r><w:t>{{projet}} — {{sponsor}}</w:t></w:r></w:p>`, 'x');
    const t2 = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: v2src, note: 'Ajout du sponsor' });
    const draft = t2.versions[1]!;
    expect(draft).toMatchObject({ version: 2, status: 'draft', note: 'Ajout du sponsor' });
    expect(draft.bindings).toEqual([bindings[0]]);
    expect((await app.call('documents.validateBindings', { versionId: draft.id })).issues.map((i) => i.slot)).toEqual(['sponsor']);
    await expect(app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: v2src })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('documents.discardTemplateDraft', { versionId: draft.id });
    expect(existsSync(draft.absolutePath)).toBe(false);
    const after = await app.call('documents.getTemplate', { templateId: t.id });
    expect(after.versions.map((v) => v.version)).toEqual([1]);
  });

  it('aperçu : données d’exemple, puis données réelles d’un projet (valeurs absentes signalées) (formats:docx:preview)', async () => {
    const t = await publishedTemplate();
    await actions();
    const sample = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id });
    expect(sample.mode).toBe('sample');
    expect(sample.paragraphs).toContain('Objectif : ‹Projet — Objectif›');
    expect(sample.paragraphs).toContain('‹Titre 2›');
    const real = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(real.paragraphs).toContain('Objectif : Moderniser l’intranet');
    expect(real.paragraphs).toContain('Rédiger le cahier des charges');
    expect(real.paragraphs).not.toContain('Action close');
    // Sans document créé, ses propres données (rédacteur, statut, référence) sont absentes : signalées, pas inventées.
    expect(real.report.missing.map((m) => [m.label, m.reason])).toEqual([
      ['Projet — Responsable du projet', 'Donnée non renseignée'],
      ['Note — Rédacteur', 'Donnée non renseignée'],
      ['Note — Statut', 'Document non encore créé'],
      ['A-2 — Échéance', 'Donnée non renseignée'],
      ['Note — Référence', 'Document non encore créé'],
    ]);
    // L'aperçu n'écrit rien.
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });

  it('impact documentaire d’un brouillon de méthode (Studio, avant publication) : détecté sans rien publier', async () => {
    await publishedTemplate();
    const draft = await app.call('methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' } });
    const def = structuredClone(draft.definition);
    def.projectFields = def.projectFields.filter((f) => f.key !== 'responsable');
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    const impact = await app.call('documents.checkMethodVersion', { methodKey: NOTE_METHOD_KEY, version: draft.version });
    expect(impact[0]!.issues.map((i) => i.slot)).toEqual(['responsable']);
    expect((await app.call('methods.get', { key: NOTE_METHOD_KEY, version: draft.version })).status).toBe('draft');
  });

  it('champ supprimé ou renommé dans une nouvelle version de méthode : détecté avant publication, signalé pour la migration', async () => {
    const t = await publishedTemplate();
    await app.call('methods.importDefinition', { definition: noteMethodRenamed() });
    const impact = await app.call('documents.checkMethodVersion', { methodKey: NOTE_METHOD_KEY, version: '1.1.0' });
    expect(impact).toHaveLength(1);
    expect(impact[0]!.issues.map((i) => [i.slot, i.suggestion?.source ?? null])).toEqual([
      ['objectif', 'project.fields.objectif_projet'],
      ['responsable', null],
      ['actions', 'fields.date_limite'],
    ]);
    // Toujours valide contre la version de méthode de référence 1.0.0.
    expect((await app.call('documents.validateBindings', { versionId: t.versions[0]!.id, methodVersion: '1.0.0' })).valid).toBe(true);
    // Une nouvelle version du modèle se valide contre la dernière version publiée (1.1.0) : publication bloquée.
    const t2 = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: writeDocx(join(env.root, 'v2.docx')) });
    const draft = t2.versions[1]!;
    await expect(app.call('documents.publishTemplateVersion', { versionId: draft.id })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('3 problèmes de correspondance avec la méthode « Méthode de test documentaire » (version 1.1.0)'),
    });
    // Correction humaine en appliquant les suggestions, puis retrait du champ supprimé du modèle… ici : relié au nom du projet.
    const fixed = draft.bindings.map((b) =>
      b.slot === 'objectif' ? { ...b, source: 'project.fields.objectif_projet', label: 'Projet — Objectif' }
      : b.slot === 'responsable' ? { ...b, source: 'project.fields.date_fin', label: 'Projet — Date de fin prévue' }
      : b.kind === 'list' ? { ...b, columns: b.columns.map((c) => (c.column === 'echeance' ? { ...c, source: 'fields.date_limite' } : c)) }
      : b,
    );
    await app.call('documents.setBindings', { versionId: draft.id, bindings: fixed });
    const pub = await app.call('documents.publishTemplateVersion', { versionId: draft.id });
    expect(pub.versions[1]).toMatchObject({ status: 'published', validatedMethodVersion: '1.1.0' });
  });
});

describe('génération, modification externe, divergences, statut (UC-25 à UC-28)', () => {
  it('parcours complet avec persistance après réouverture (formats:docx:generate)', async () => {
    const t = await publishedTemplate();
    const { a1, a2 } = await actions();

    // UC-25 : génération ; valeurs absentes signalées dans le document et le compte rendu.
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note de lancement', fields: { redacteur: 'Camille' } });
    const doc = g.document;
    expect(doc.item).toMatchObject({ ref: 'N-1', typeKey: 'note', state: 'brouillon', title: 'Note de lancement' });
    expect(doc).toMatchObject({ stateLabel: 'Brouillon', category: 'todo', currentVersion: 1, templateName: 'Note de lancement', workingCopy: 'unchanged', archived: false });
    expect(g.version).toMatchObject({ version: 1, source: 'generated', stateAtCreation: 'brouillon', intact: true });
    expect(g.report.missing.map((m) => [m.label, m.reason])).toEqual([
      ['Projet — Responsable du projet', 'Donnée non renseignée'],
      ['A-2 — Échéance', 'Donnée non renseignée'],
    ]);
    expect(g.report.lists).toEqual([{ slot: 'actions', label: 'Actions', rows: 2 }]);
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('À compléter : responsable du projet');
    expect(xml).toContain('Moderniser l’intranet');
    expect(xml).toContain('pos:actions[A-1].titre');
    expect(xml).not.toContain('Action close');
    expect(readPart(g.version.absolutePath, 'word/header1.xml')).toContain('N-1');
    // Version figée : fichier en lecture seule, ligne immuable ; copie de travail distincte et modifiable.
    expect(statSync(g.version.absolutePath).mode & 0o222).toBe(0);
    expect(doc.workingPath).not.toBe(g.version.absolutePath);
    expect(sha256(readFileSync(doc.workingPath!))).toBe(g.version.sha256);
    const s = (app as unknown as { session: { db: { run: (q: string, ...a: unknown[]) => void } } }).session;
    expect(() => s.db.run('DELETE FROM document_versions WHERE id = ?', g.version.id)).toThrow(/IMMUTABLE/);
    const hist = await app.call('history.list', { entityId: doc.item.id });
    expect(hist.map((h) => h.action)).toEqual(['documents.generated', 'created']);
    expect((hist[0]!.data as { summary: string }).summary).toContain('2 valeurs absentes signalées');

    // UC-26 : ouverture de la copie de travail ; modification hors application (éditeur) détectée par empreinte.
    const open = await app.call('documents.pathToOpen', { documentId: doc.item.id });
    expect(open).toEqual({ path: doc.workingPath, readOnly: false, protectedView: false, activeContent: [] });
    // Ancienne version : gardée chiffrée, elle s'ouvre par une copie en lecture seule qui porte son nom.
    const older = await app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: g.version.id });
    expect(older).toEqual({ path: expect.stringContaining('project-os-copies-'), readOnly: true, protectedView: false, activeContent: [] });
    expect(basename(older.path)).toBe(g.version.fileName);
    expect(sha256(nodeRead(older.path))).toBe(g.version.sha256);
    editDocx(open.path, (x, name) => (name === 'word/document.xml' ? setControlText(setControlText(x, 'pos:objectif', 'Moderniser et simplifier l’intranet'), 'pos:actions[A-1].titre', 'Recenser les besoins des services') : x));
    expect((await app.call('documents.list', { projectId }))[0]!.workingCopy).toBe('modified');
    const synced = await app.call('documents.syncExternal', { projectId });
    expect(synced).toEqual([{ documentId: doc.item.id, ref: 'N-1', version: 2 }]);
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([]);
    const d2 = await app.call('documents.get', { documentId: doc.item.id });
    expect(d2.versions.map((v) => [v.version, v.source, v.intact])).toEqual([[1, 'generated', true], [2, 'external', true]]);
    expect(d2.workingCopy).toBe('unchanged');
    // Version 1 intacte (UC-27).
    expect(sha256(readFileSync(d2.versions[0]!.absolutePath))).toBe(g.version.sha256);
    expect(readPart(d2.versions[0]!.absolutePath)).toContain('Moderniser l’intranet');

    // UC-28 : divergences avec provenance ; la donnée a aussi évolué pour d'autres emplacements.
    await app.call('projects.update', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, fields: { responsable: 'Dominique' } });
    const a4 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Nouvelle action' });
    await app.call('items.update', { id: a2.id, rev: a2.rev, fields: { echeance: '2026-11-30' } });
    const div = await app.call('documents.divergences', { documentId: doc.item.id });
    expect(div).toMatchObject({ version: 2, baseVersion: 1, unavailable: null });
    const byKey = Object.fromEntries(div.divergences.map((d) => [d.key, d]));
    expect(byKey.objectif).toMatchObject({
      kind: 'document_changed',
      documentValue: 'Moderniser et simplifier l’intranet',
      referenceValue: 'Moderniser l’intranet',
      generatedValue: 'Moderniser l’intranet',
      provenance: 'Champ « Objectif » du projet PRJ « Refonte intranet »',
      applicable: true,
    });
    expect(byKey.responsable).toMatchObject({ kind: 'data_changed', documentValue: null, referenceValue: 'Dominique', applicable: false });
    expect(byKey['actions[A-1].titre']).toMatchObject({ kind: 'document_changed', itemId: a1.id, provenance: 'Titre de A-1 « Recenser les besoins »', applicable: true });
    expect(byKey['actions[A-2].echeance']).toMatchObject({ kind: 'data_changed', referenceValue: '30/11/2026' });
    expect(byKey[`actions[${a4.ref}]`]).toMatchObject({ kind: 'row_added', itemId: a4.id });
    expect(byKey.date).toBeUndefined();
    // Aucune correction silencieuse : les données n'ont pas bougé.
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');

    // Choix humain : reporter la valeur du document dans la donnée de référence (par le noyau, tracé).
    await expect(app.call('documents.applyDivergence', { documentId: doc.item.id, versionId: div.versionId, key: 'responsable' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const applied = await app.call('documents.applyDivergence', { documentId: doc.item.id, versionId: div.versionId, key: 'objectif' });
    expect(applied.divergences.divergences.map((d) => d.key)).not.toContain('objectif');
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser et simplifier l’intranet');
    await app.call('documents.applyDivergence', { documentId: doc.item.id, versionId: div.versionId, key: 'actions[A-1].titre' });
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Recenser les besoins des services');
    const projHist = await app.call('history.list', { entityId: projectId });
    expect(projHist[0]).toMatchObject({ action: 'updated', changes: [{ field: 'fields.objectif', before: 'Moderniser l’intranet', after: 'Moderniser et simplifier l’intranet' }] });
    const docHist = await app.call('history.list', { entityId: doc.item.id });
    expect(docHist.filter((h) => h.action === 'documents.divergence_applied')).toHaveLength(2);

    // UC-27 : statut par le workflow du noyau ; version validée ; nouvelle version sans remplacement.
    let item = await app.call('items.get', { id: doc.item.id });
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'a_valider' });
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'validee' });
    const validated = await app.call('documents.get', { documentId: doc.item.id });
    expect(validated).toMatchObject({ stateLabel: 'Validée', category: 'done', lastValidatedVersion: 2 });
    expect(validated.awaitingReview).toBe(false);
    expect(validated.lastValidatedStateLabel).toBe('Validée');
    const g3 = await app.call('documents.generate', { projectId, templateId: t.id, documentId: doc.item.id });
    expect(g3.version).toMatchObject({ version: 3, source: 'generated', stateAtCreation: 'validee' });
    expect(g3.document.lastValidatedVersion).toBe(2);
    // Nouvelle version d'un document validé : signalée « à examiner », statut inchangé (aucune règle universelle imposée).
    expect(g3.document).toMatchObject({ awaitingReview: true, stateLabel: 'Validée', currentVersion: 3 });
    expect((await app.call('documents.list', { projectId }))[0]!.awaitingReview).toBe(true);
    expect(g3.document.versions.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(readPart(g3.version.absolutePath)).toContain('Dominique');
    expect((await app.call('history.list', { entityId: doc.item.id }))[0]!.action).toBe('documents.new_version_after_validation');
    // La régénération reprend les données : plus de divergence sur la version 3 (hors date de génération).
    expect((await app.call('documents.divergences', { documentId: doc.item.id })).divergences).toEqual([]);

    // Recherche : titre, statut, texte du document.
    expect((await app.call('documents.search', { projectId, query: 'lancement' }))[0]!.matchedIn).toEqual(['title']);
    expect((await app.call('documents.search', { projectId, query: 'n-1' }))[0]!.matchedIn).toEqual(['ref', 'text']);
    expect((await app.call('documents.search', { projectId, query: 'validee' }))[0]!.matchedIn).toEqual(['state', 'text']);
    const hit = (await app.call('documents.search', { projectId, query: 'des services' }))[0]!;
    expect(hit.matchedIn).toEqual(['text']);
    expect(hit.excerpt).toContain('Recenser les besoins des services');
    expect(await app.call('documents.search', { projectId, query: 'introuvable' })).toEqual([]);

    // Archivage : masqué de la liste, figé, versions consultables.
    const archived = await app.call('documents.setArchived', { documentId: doc.item.id, archived: true });
    expect(archived).toMatchObject({ archived: true, archivedBy: 'Testeur' });
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(await app.call('documents.list', { projectId, includeArchived: true })).toHaveLength(1);
    await expect(app.call('documents.generate', { projectId, templateId: t.id, documentId: doc.item.id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await app.call('documents.pathToOpen', { documentId: doc.item.id })).readOnly).toBe(true);
    const before = await app.call('documents.get', { documentId: doc.item.id });

    // Persistance après réouverture.
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    const after = await app.call('documents.get', { documentId: doc.item.id });
    expect(after).toEqual(before);
    expect(after.versions.every((v) => v.intact)).toBe(true);
    expect((await app.call('documents.getTemplate', { templateId: t.id })).versions[0]!.status).toBe('published');
  });

  it('refus explicites : modèle non publié, autre méthode, projet clôturé ; rien n’est écrit', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'Brouillon', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await expect(app.call('documents.generate', { projectId, templateId: t.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('aucune version publiée') });
    const pub = await publishedTemplate();
    const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    await expect(app.call('documents.generate', { projectId: other, templateId: pub.id })).rejects.toMatchObject({ message: expect.stringContaining('autre méthode') });
    // Projet clôturé (UC-22) : consultable, plus modifiable.
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: p.rev, kind: 'approved', comment: 'Bilan fait.' });
    await expect(app.call('documents.generate', { projectId, templateId: pub.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await app.call('items.list', { projectId, typeKeys: ['note'] })).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents'))).toBe(false);
  });

  it('document validé puis modifié hors application : nouvelle version « à examiner », v1 validée conservée ; revalidation par le workflow', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
    let item = await app.call('items.transition', { id: g.document.item.id, rev: g.document.item.rev, to: 'a_valider' });
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'validee' });
    editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Retouché après validation') : x));
    await app.call('documents.syncExternal', { documentId: item.id });
    let d = await app.call('documents.get', { documentId: item.id });
    expect(d).toMatchObject({ stateLabel: 'Validée', currentVersion: 2, lastValidatedVersion: 1, awaitingReview: true });
    expect(sha256(readFileSync(d.versions[0]!.absolutePath))).toBe(g.version.sha256);
    // Circuit de la méthode : repasser en brouillon puis revalider → v2 devient la version validée.
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'brouillon' });
    expect((await app.call('documents.get', { documentId: item.id })).awaitingReview).toBe(false);
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'a_valider' });
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'validee' });
    d = await app.call('documents.get', { documentId: item.id });
    expect(d).toMatchObject({ lastValidatedVersion: 2, awaitingReview: false });
  });

  it('copie de travail supprimée hors application : recréée depuis la dernière version, sans perte', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
    const { rmSync } = await import('node:fs');
    rmSync(g.document.workingPath!);
    expect((await app.call('documents.get', { documentId: g.document.item.id })).workingCopy).toBe('missing');
    expect(await app.call('documents.syncExternal', { documentId: g.document.item.id })).toEqual([]);
    const o = await app.call('documents.pathToOpen', { documentId: g.document.item.id });
    expect(sha256(readFileSync(o.path))).toBe(g.version.sha256);
  });

  it('version altérée sur le disque : signalée, jamais ouverte comme si de rien n’était', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
    const { chmodSync } = await import('node:fs');
    const kept = surDisque(app, g.version.absolutePath);
    chmodSync(kept, 0o644);
    writeFileSync(kept, 'altéré');
    expect((await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!.intact).toBe(false);
    await expect(app.call('documents.pathToOpen', { documentId: g.document.item.id, versionId: g.version.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
  });

  it('import d’un fichier existant comme document géré, puis d’une nouvelle version ; divergence indisponible (sans modèle)', async () => {
    const src = join(env.root, 'existant.docx');
    copyFileSync(writeDocx(join(env.root, 'base.docx'), '<w:p><w:r><w:t>Compte rendu existant</w:t></w:r></w:p>', 'x'), src);
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: src, title: 'Existant' });
    expect(d.versions.map((v) => v.source)).toEqual(['imported']);
    expect((await app.call('documents.search', { projectId, query: 'compte rendu' })).map((h) => h.document.item.ref)).toEqual(['N-1']);
    const d2 = await app.call('documents.importVersion', { documentId: d.item.id, sourcePath: src, note: 'Relue' });
    expect(d2.versions.map((v) => [v.version, v.source, v.note])).toEqual([[1, 'imported', null], [2, 'imported', 'Relue']]);
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: templatePath.replace('.docx', '.pdf') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await app.call('documents.divergences', { documentId: d.item.id })).unavailable).toContain('n’est pas issue d’un modèle');
  });

  it('sauvegarde puis restauration : modèles, versions (fichiers en lecture seule) et empreintes intacts', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
    editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Modifié') : x));
    await app.call('documents.syncExternal', { projectId });
    const before = await app.call('documents.get', { documentId: g.document.item.id });
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: 'mot-de-passe-de-test' });
    const restored = join(env.workspacesDir, 'restaure');
    await app.call('backup.restore', { path: archive, directory: restored, password: 'mot-de-passe-de-test' });
    await app.call('workspace.open', { directory: restored });
    const after = await app.call('documents.get', { documentId: g.document.item.id });
    expect(after.versions.map((v) => [v.version, v.source, v.sha256, v.intact])).toEqual(before.versions.map((v) => [v.version, v.source, v.sha256, true]));
    expect(after.versions[0]!.absolutePath.startsWith(restored)).toBe(true);
    expect(after.workingCopy).toBe('unchanged');
    expect((await app.call('documents.divergences', { documentId: g.document.item.id })).divergences.map((d) => d.key)).toEqual(['objectif']);
    expect((await app.call('documents.getTemplate', { templateId: t.id })).versions[0]!.status).toBe('published');
  });

  it('modèle issu d’un paquet Word réel (styles, thème, en-tête, emplacement réparti sur deux runs)', async () => {
    const src = join(__dirname, '..', 'fixtures', 'documents', 'modele-word.docx');
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'Modèle Word', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const v = t.versions[0]!;
    expect(v.problems).toEqual([]);
    expect(v.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference']);
    await app.call('documents.setBindings', { versionId: v.id, bindings: bindings.filter((b) => v.slots.some((s) => s.slot === b.slot)) });
    await app.call('documents.publishTemplateVersion', { versionId: v.id });
    await actions();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note Word', fields: { redacteur: 'Camille' } });
    expect(g.report.missing.map((m) => m.label)).toEqual(['A-2 — Échéance']);
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('Refonte intranet');
    expect(xml).not.toContain('{{');
    expect(readPart(g.version.absolutePath, 'word/header1.xml')).toContain('N-1');
    // Les autres parties du paquet sont reprises à l'identique.
    expect(readPart(g.version.absolutePath, 'word/styles.xml')).toBe(readPart(src, 'word/styles.xml'));
  });
});

describe('bibliothèque générique, association facultative, personnalisation, conservation', () => {
  it('bibliothèque : modèles anonymes et sans appartenance, prévisualisables, sans métadonnées ni noms d’organisation', async () => {
    const lib = await app.call('documents.library');
    expect(lib.map((l) => l.key)).toEqual(['generique.note', 'generique.compte_rendu', 'generique.suivi', 'generique.note_cadrage', 'generique.fiche_projet', 'generique.pv_recette', 'generique.bilan_projet', 'generique.releve_decisions', 'generique.pv_mep', 'generique.dossier_exploitation']);
    const note = lib[0]!;
    expect(note.slots.map((x) => x.slot)).toEqual(['contenu', 'date', 'objet', 'projet', 'redacteur', 'reference', 'titre']);
    expect(note.paragraphs).toContain('Rédaction : ‹redacteur›');
    // Ajout à l'espace : copie propre à l'espace, brouillon, sans association.
    const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.compte_rendu' });
    expect(t).toMatchObject({ origin: 'library', originRef: 'generique.compte_rendu v1', methodKey: null, typeKey: null, methodName: null, draftVersion: 1, publishedVersion: null });
    const v = t.versions[0]!;
    expect(v.notices).toEqual([]);
    expect(v.slots.find((x) => x.slot === 'elements')).toMatchObject({ kind: 'list', columns: ['ref', 'statut', 'titre'] });
    const { ZipReader } = await import('../../src/backend/util/zip');
    const z = ZipReader.open(v.absolutePath);
    expect(z.entries.map((e) => e.name).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/settings.xml', 'word/styles.xml']);
    z.close();
    // Conservée sans association : aperçu possible, publication et génération expliquées, rien de supprimé.
    const pv = await app.call('documents.previewTemplate', { versionId: v.id });
    expect(pv.paragraphs).toContain('Date : ‹date›');
    expect((await app.call('documents.validateBindings', { versionId: v.id })).issues[0]!.message).toContain('Modèle sans association');
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('associez-le') });
    await expect(app.call('documents.previewTemplate', { versionId: v.id, projectId })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('documents.listTemplates', { methodKey: NOTE_METHOD_KEY })).toEqual([]);
    expect((await app.call('documents.listTemplates')).map((x) => x.id)).toEqual([t.id]);
    await expect(app.call('documents.addFromLibrary', { libraryKey: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Association décidée ensuite par l'utilisateur, puis correspondances, publication, génération.
    const a = await app.call('documents.associateTemplate', { templateId: t.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(a).toMatchObject({ methodKey: NOTE_METHOD_KEY, typeKey: 'note', typeLabel: 'Note' });
    await app.call('documents.setBindings', {
      versionId: v.id,
      bindings: [
        { slot: 'titre', kind: 'scalar', source: 'doc.title', label: 'Note — Titre' },
        { slot: 'date', kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
        { slot: 'participants', kind: 'scalar', source: 'project.fields.responsable', label: 'Projet — Responsable du projet' },
        { slot: 'synthese', kind: 'scalar', source: 'project.fields.objectif', label: 'Projet — Objectif' },
        { slot: 'elements', kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: [
          { column: 'ref', source: 'ref', label: 'Référence' }, { column: 'titre', source: 'title', label: 'Titre' }, { column: 'statut', source: 'state', label: 'Statut' },
        ] },
      ],
    });
    await app.call('documents.publishTemplateVersion', { versionId: v.id });
    await actions();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Compte rendu' });
    expect(readPart(g.version.absolutePath)).toContain('Moderniser l’intranet');
    expect(g.report.lists).toEqual([{ slot: 'elements', label: 'Actions', rows: 3 }]);
    // Une fois publié, le modèle ne change plus d'association : une copie permet de l'associer ailleurs.
    const other = noteMethod();
    other.key = 'test.autre';
    other.name = 'Autre méthode';
    await app.call('methods.importDefinition', { definition: other });
    await expect(app.call('documents.associateTemplate', { templateId: t.id, methodKey: 'test.autre', typeKey: 'note' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const copy = await app.call('documents.copyTemplate', { templateId: t.id, name: 'Compte rendu (autre méthode)', detach: true });
    expect((await app.call('documents.associateTemplate', { templateId: copy.id, methodKey: 'test.autre', typeKey: 'note' })).methodName).toBe('Autre méthode');
  });

  it('import sans rattachement : métadonnées identifiantes retirées par défaut (et dites) ; conservation sur choix explicite ; source intacte (formats:docx:export)', async () => {
    const src = writeDocx(join(env.root, 'avec-auteur.docx'), `<w:p><w:ins w:id="1" w:author="Camille Martin" w:initials="CM" w:date="2026-01-01T00:00:00Z"><w:r><w:t>Texte ajouté</w:t></w:r></w:ins><w:r><w:t> {{objet}}</w:t></w:r></w:p>`, 'x', IDENTIFYING_PROPS);
    const before = sha256(readFileSync(src));
    // Défaut : anonymat. L'écran (notice) dit ce qui a été retiré.
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'À préparer' });
    expect(t).toMatchObject({ methodKey: null, typeKey: null, origin: 'imported', scope: 'private' });
    const v = t.versions[0]!;
    expect(v.notices).toEqual([expect.stringMatching(/Métadonnées identifiantes retirées de cette copie : .*Auteur : Camille Martin.*Société : Exemple SA.*Responsable : Alex Petit/)]);
    // Contrôle R-16 : le retrait des métadonnées n'est pas présenté comme une anonymisation du contenu.
    expect(v.notices[0]).toContain('Le contenu visible (texte, noms, logos, images) n’a pas été modifié : relisez-le avant de partager le modèle.');
    expect(v.notices.join(' ')).not.toMatch(/anonymis/i);
    const core = readPart(v.absolutePath, 'docProps/core.xml');
    const appXml = readPart(v.absolutePath, 'docProps/app.xml');
    const body = readPart(v.absolutePath);
    for (const x of ['Camille Martin', 'Dominique Durand', 'Exemple SA', 'Alex Petit']) expect(core + appXml + body).not.toContain(x);
    expect(body).toContain('w:author="Anonyme"');
    expect(core).toContain('<dc:title>Note</dc:title>');
    expect(sha256(readFileSync(src))).toBe(before);
    // Conservation : choix explicite (modèle privé), signalée ; une copie anonymisée reste possible ensuite.
    const kept = await app.call('documents.importTemplate', { sourcePath: src, name: 'Avec métadonnées', metadata: 'keep' });
    expect(readPart(kept.versions[0]!.absolutePath, 'docProps/core.xml')).toContain('Camille Martin');
    expect(kept.versions[0]!.notices[0]).toMatch(/Métadonnées identifiantes présentes \(.*Auteur : Camille Martin/);
    expect(kept.versions[0]!.notices[0]).toContain('ce retrait ne modifie pas le contenu visible (texte, noms, logos, images), qui reste à relire');
    // Export hors de l'espace (partage, création d'une extension) : copie fidèle, ou anonymisée par l'adaptateur de D.
    const exported = await app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: join(env.root, 'partage-fidele.docx') });
    expect(exported.removed).toEqual([]);
    expect(exported.sha256).toBe(sha256(readFileSync(kept.versions[0]!.absolutePath)));
    // Un fichier de l'utilisateur voisin de la cible (`.part`) n'est jamais touché (CH-11, revue de la relance 3 de J).
    writeFileSync(join(env.root, 'partage-anonyme.docx.part'), 'fichier de l’utilisateur');
    const shared = await app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: join(env.root, 'partage-anonyme.docx'), anonymize: true });
    expect(readFileSync(join(env.root, 'partage-anonyme.docx.part'), 'utf8')).toBe('fichier de l’utilisateur');
    expect(shared.removed).toEqual(expect.arrayContaining(['Auteur : Camille Martin', 'Société : Exemple SA']));
    expect(readPart(shared.path, 'docProps/core.xml')).not.toContain('Camille Martin');
    expect(readPart(kept.versions[0]!.absolutePath, 'docProps/core.xml')).toContain('Camille Martin');
    await expect(app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: shared.path })).rejects.toMatchObject({ code: 'CONFLICT' });
    const anon = await app.call('documents.copyTemplate', { templateId: kept.id, name: 'Copie anonyme', anonymize: true });
    expect(anon).toMatchObject({ origin: 'copy', originRef: 'Avec métadonnées v1', methodKey: null });
    expect(readPart(anon.versions[0]!.absolutePath, 'docProps/core.xml')).not.toContain('Camille Martin');
    expect(readPart(kept.versions[0]!.absolutePath, 'docProps/core.xml')).toContain('Camille Martin');
    // Bibliothèque générique de l'espace : anonymisation imposée, sans rattachement.
    const lib = await app.call('documents.importTemplate', { sourcePath: src, name: 'Générique', library: true });
    expect(lib).toMatchObject({ scope: 'library', methodKey: null });
    expect(readPart(lib.versions[0]!.absolutePath, 'docProps/core.xml')).not.toContain('Camille Martin');
    await expect(app.call('documents.importTemplate', { sourcePath: src, name: 'X', library: true, metadata: 'keep' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [expect.objectContaining({ message: expect.stringContaining('sans rattachement et ses métadonnées identifiantes sont retirées') })],
    });
    // Le contenu visible est copié tel quel : seul l'utilisateur peut le relire (l'interface l'y invite).
    expect(readPart(lib.versions[0]!.absolutePath)).toContain('Texte ajouté');
    await expect(app.call('documents.associateTemplate', { templateId: lib.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('documents.importTemplate', { sourcePath: src, name: 'X', methodKey: NOTE_METHOD_KEY })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Filtres de la bibliothèque.
    expect((await app.call('documents.listTemplates', { scope: 'library' })).map((x) => x.name)).toEqual(['Générique']);
    expect((await app.call('documents.listTemplates', { association: 'none' })).length).toBe(4);
    expect(await app.call('documents.listTemplates', { association: 'associated' })).toEqual([]);
  });

  it('association puis dissociation volontaires ; modèle publié : rattachement conservé, copie vers un autre rattachement', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'À rattacher' });
    await app.call('documents.associateTemplate', { templateId: t.id, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    const d = await app.call('documents.dissociateTemplate', { templateId: t.id });
    expect(d).toMatchObject({ methodKey: null, typeKey: null });
    expect(d.versions[0]!.bindings).toEqual(bindings);
    const pub = await publishedTemplate();
    await expect(app.call('documents.dissociateTemplate', { templateId: pub.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    const other = noteMethod();
    other.key = 'test.autre';
    other.name = 'Autre méthode';
    await app.call('methods.importDefinition', { definition: other });
    const moved = await app.call('documents.copyTemplate', { templateId: pub.id, name: 'Pour l’autre méthode', methodKey: 'test.autre', typeKey: 'note' });
    expect(moved).toMatchObject({ methodKey: 'test.autre', typeKey: 'note', draftVersion: 1 });
    // D-672 : la seconde méthode comprend toutes les données du modèle, les correspondances suivent.
    expect(moved.versions[0]!.bindings).toEqual(bindings);
    expect(await app.call('documents.getTemplate', { templateId: pub.id })).toEqual(pub);
  });

  it('évolution du catalogue : méthode plus récente puis retirée, signalée sans rien retirer', async () => {
    const t = await publishedTemplate();
    expect((await app.call('documents.getTemplate', { templateId: t.id })).catalogNotices).toEqual([]);
    await app.call('methods.importDefinition', { definition: noteMethod('1.1.0') });
    expect((await app.call('documents.getTemplate', { templateId: t.id })).catalogNotices).toEqual([expect.stringContaining('Publié pour la version 1.0.0 de la méthode « Méthode de test documentaire ». La version 1.1.0 existe')]);
    await app.call('methods.deprecate', { key: NOTE_METHOD_KEY, version: '1.0.0', reason: 'Remplacée' });
    await app.call('methods.deprecate', { key: NOTE_METHOD_KEY, version: '1.1.0', reason: 'Retirée' });
    const after = await app.call('documents.getTemplate', { templateId: t.id });
    expect(after.catalogNotices[0]).toContain('est archivée');
    expect(after.versions).toEqual(t.versions);
    expect(await app.call('documents.listTemplates')).toHaveLength(1);
  });

  it('migration 0003 sur un espace au schéma livré 0002 (sans portée) : aucun modèle perdu, portée « privé » par défaut', async () => {
    const t = await publishedTemplate();
    const lib = await app.call('documents.addFromLibrary', { libraryKey: 'generique.note' });
    const free = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'Sans rattachement' });
    const before = await app.call('documents.listTemplates', { includeArchived: true });
    // Espace tel que produit par la version livrée (0001 puis 0002, sans la colonne scope).
    const s = (app as unknown as { session: { db: { exec: (q: string) => void; run: (q: string, ...a: unknown[]) => void; all: <T>(q: string) => T[] } } }).session;
    s.db.exec(`ALTER TABLE document_templates DROP COLUMN scope;`);
    s.db.run(`DELETE FROM _migrations WHERE id = 'documents.0003_portee'`);
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    const after = await app.call('documents.listTemplates', { includeArchived: true });
    expect(after.map((x) => [x.id, x.name, x.methodKey, x.origin, x.originRef, x.publishedVersion, x.draftVersion])).toEqual(
      before.map((x) => [x.id, x.name, x.methodKey, x.origin, x.originRef, x.publishedVersion, x.draftVersion]),
    );
    expect(after.every((x) => x.scope === 'private')).toBe(true);
    expect(after.map((x) => x.id).sort()).toEqual([t.id, lib.id, free.id].sort());
    const s2 = (app as unknown as { session: { db: { all: <T>(q: string) => T[] } } }).session;
    const ids = s2.db.all<{ id: string }>(`SELECT id FROM _migrations WHERE module = 'documents' ORDER BY rowid`).map((r) => r.id);
    // DOC-1a a ajouté `documents.0004` : 0003 est réappliquée après lui, 0002 reste appliquée avant.
    expect(ids.filter((x) => x === 'documents.0002_bibliotheque' || x === 'documents.0003_portee')).toEqual(['documents.0002_bibliotheque', 'documents.0003_portee']);
    expect((await app.call('documents.generate', { projectId, templateId: t.id, title: 'Après 0003' })).version.version).toBe(1);
  });

  it('migrations 0001 → 0002 → 0003 sur un espace existant : aucun modèle perdu, rattachements conservés, sauvegarde préalable', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
    // Ramène l'espace à l'état d'avant 0002 (schéma 0001), comme un espace créé par une version antérieure.
    const s = (app as unknown as { session: { db: { exec: (q: string) => void; run: (q: string, ...a: unknown[]) => void } } }).session;
    s.db.exec(`ALTER TABLE document_templates DROP COLUMN origin; ALTER TABLE document_templates DROP COLUMN origin_ref;
      ALTER TABLE document_templates DROP COLUMN scope; ALTER TABLE document_template_versions DROP COLUMN notices;`);
    s.db.run(`DELETE FROM _migrations WHERE id IN ('documents.0002_bibliotheque', 'documents.0003_portee')`);
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    const after = await app.call('documents.getTemplate', { templateId: t.id });
    expect(after).toMatchObject({ methodKey: NOTE_METHOD_KEY, typeKey: 'note', origin: 'imported', scope: 'private', publishedVersion: 1 });
    expect(after.versions.map((v) => [v.id, v.status, v.sha256, v.bindings])).toEqual(t.versions.map((v) => [v.id, v.status, v.sha256, v.bindings]));
    expect(after.versions[0]!.notices).toEqual([]);
    expect((await app.call('documents.get', { documentId: g.document.item.id })).versions.map((v) => v.intact)).toEqual([true]);
    expect((await app.call('backup.listAutomatic')).length).toBeGreaterThan(0);
    expect((await app.call('documents.generate', { projectId, templateId: t.id, title: 'Après migration' })).version.version).toBe(1);
  });

  it('copie d’un modèle publié : association et correspondances reprises (ou détachées), original intact', async () => {
    const t = await publishedTemplate();
    const c = await app.call('documents.copyTemplate', { templateId: t.id, name: 'Note adaptée' });
    expect(c).toMatchObject({ methodKey: NOTE_METHOD_KEY, typeKey: 'note', draftVersion: 1, publishedVersion: null });
    expect(c.versions[0]!.bindings).toEqual(t.versions[0]!.bindings);
    const d = await app.call('documents.copyTemplate', { templateId: t.id, name: 'Note libre', detach: true });
    expect(d).toMatchObject({ methodKey: null, typeKey: null });
    expect(d.versions[0]!.bindings).toEqual([]);
    expect(await app.call('documents.getTemplate', { templateId: t.id })).toEqual(t);
  });

  it('méthode retirée du catalogue (dépréciée) : import, validation, publication et génération restent possibles', async () => {
    const t = await publishedTemplate();
    await app.call('methods.deprecate', { key: NOTE_METHOD_KEY, version: '1.0.0', reason: 'Remplacée' });
    expect((await app.call('documents.listTemplates'))[0]!.methodName).toBe('Méthode de test documentaire');
    expect((await app.call('documents.sources', { methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).methodVersion).toBe('1.0.0');
    const t2 = await app.call('documents.importTemplate', { sourcePath: templatePath, name: 'Nouveau', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t2.typeLabel).toBe('Note');
    const nv = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: templatePath });
    const pub = await app.call('documents.publishTemplateVersion', { versionId: nv.versions[1]!.id });
    expect(pub.publishedVersion).toBe(2);
    expect((await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' })).version.version).toBe(1);
  });

  it('projet historique : une version publiée antérieure du modèle reste utilisable explicitement', async () => {
    const t = await publishedTemplate();
    const v2src = writeDocx(join(env.root, 'v2.docx'), `<w:p><w:r><w:t>Version 2 : {{projet}}</w:t></w:r></w:p>`, 'x');
    const nv = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: v2src });
    await app.call('documents.publishTemplateVersion', { versionId: nv.versions[1]!.id });
    const g1 = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Ancienne présentation', templateVersion: 1 });
    expect(g1.report.templateVersion).toBe(1);
    expect(readPart(g1.version.absolutePath)).toContain('pos:objectif');
    const g2 = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Nouvelle' });
    expect(g2.report.templateVersion).toBe(2);
    await expect(app.call('documents.generate', { projectId, templateId: t.id, title: 'X', templateVersion: 9 })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('type qui perd le trait « document » après migration : documents toujours listés, versions consultables', async () => {
    const t = await publishedTemplate();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note conservée' });
    const next = noteMethod('1.1.0');
    next.objectTypes.find((x) => x.key === 'note')!.traits = [];
    await app.call('methods.importDefinition', { definition: next });
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.migrate', { id: projectId, rev: p.rev, toVersion: '1.1.0' });
    const list = await app.call('documents.list', { projectId });
    expect(list.map((d) => d.item.ref)).toEqual(['N-1']);
    const d = await app.call('documents.get', { documentId: g.document.item.id });
    expect(d.versions.map((v) => v.intact)).toEqual([true]);
    expect((await app.call('documents.pathToOpen', { documentId: d.item.id, versionId: d.versions[0]!.id })).readOnly).toBe(true);
    // Aucun modèle supprimé : il reste listé, avec l'impact signalé.
    expect((await app.call('documents.listTemplates')).map((x) => x.id)).toEqual([t.id]);
  });
});

describe('demandes de la coordination (LIV-20260927-D-REP)', () => {
  it('inspection avant import (D-Q13) : liste ce qui sera retiré, n’écrit rien', async () => {
    const src = writeDocx(join(env.root, 'meta.docx'), undefined, undefined, IDENTIFYING_PROPS);
    const r = await app.call('documents.inspectFile', { sourcePath: src });
    expect(r.format).toBe('docx');
    expect(r.slots.length).toBe(8);
    expect(r.identifying).toEqual(expect.arrayContaining(['Auteur : Camille Martin', 'Dernière modification par : Dominique Durand', 'Société : Exemple SA', 'Responsable : Alex Petit']));
    // Remarques codées (revue de la relance 1 de I, C-I-8) : mêmes textes que `notices`, dans le même ordre.
    expect(r.remarks.map((x) => x.code)).toEqual(['identifying_metadata']);
    expect(r.remarks.map((x) => x.message)).toEqual(r.notices);
    expect(await app.call('documents.listTemplates')).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents'))).toBe(false);
    await expect(app.call('documents.inspectFile', { sourcePath: join(env.root, 'absent.docx') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('aide à la relecture (EC-33) : texte visible hors emplacements et images, avant import et pour un modèle de l’espace', async () => {
    const body = '<w:p><w:r><w:t xml:space="preserve">Rédigé par Camille Martin pour {{projet}}.</w:t></w:r></w:p><w:p><w:r><w:t>{{objectif}}</w:t></w:r></w:p>';
    const src = writeDocx(join(env.root, 'relire.docx'), body, 'Société Exemple', [{ name: 'word/media/logo.png', text: 'PNG-factice' }]);
    const r = await app.call('documents.inspectFile', { sourcePath: src });
    expect(r.review).toEqual({
      texts: [
        { part: 'Corps du document', text: 'Rédigé par Camille Martin pour […].' },
        { part: 'En-tête', text: 'Société Exemple' },
      ],
      totalTexts: 2,
      images: [{ name: 'logo.png', bytes: 'PNG-factice'.length }],
    });
    // Modèle de l'espace : par version, ou dernière version du modèle ; lecture seule.
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'À relire' });
    const events = (await app.call('history.list', { limit: 1000 })).length;
    expect(await app.call('documents.reviewTemplate', { versionId: t.versions[0]!.id })).toEqual(r.review);
    expect(await app.call('documents.reviewTemplate', { templateId: t.id })).toEqual(r.review);
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(events);
    await expect(app.call('documents.reviewTemplate', { templateId: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('provenance d’un document importé (H-3) : enregistrée sur l’objet par le noyau', async () => {
    const src = writeDocx(join(env.root, 'repris.docx'), '<w:p><w:r><w:t>Document repris</w:t></w:r></w:p>', 'x');
    const origin = { kind: 'import' as const, importId: 'imp-2026-001', sourceLabel: 'Dossier du projet repris' };
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: src, title: 'Repris', origin });
    expect(d.item.origin).toEqual(origin);
    expect((await app.call('items.get', { id: d.item.id })).origin).toEqual(origin);
    const plain = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: src, title: 'Sans provenance' });
    expect(plain.item.origin).toEqual({ kind: 'manual' });
    await expect(app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: src, title: 'X', origin: { kind: 'import', importId: '', sourceLabel: 'x' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('contenu actif d’un modèle (écart EC-31)', () => {
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const activeDocx = (name: string) =>
    writeDocx(join(env.root, name), undefined, 'Référence {{reference}}', [
      { name: 'word/vbaProject.bin', text: 'code' },
      {
        name: 'word/_rels/settings.xml.rels',
        text: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/attachedTemplate" Target="http://exemple.invalid/modele.dotm" TargetMode="External"/></Relationships>`,
      },
    ]);

  it('inspection : signalé ; import refusé sans confirmation, sans rien écrire ; accepté explicitement, tracé et visible', async () => {
    const path = activeDocx('actif.docx');
    const inspection = await app.call('documents.inspectFile', { sourcePath: path });
    expect(inspection.activeContent).toEqual([
      'Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.',
      'Ressource externe chargée à l’ouverture (modèle attaché : http://exemple.invalid/modele.dotm).',
    ]);
    expect(inspection.remarks.filter((x) => x.code === 'active_content').map((x) => x.message)).toEqual(inspection.activeContent.map((a) => `Contenu actif : ${a}`));
    expect(inspection.remarks.map((x) => x.message)).toEqual(inspection.notices);
    expect((await app.call('documents.inspectFile', { sourcePath: templatePath })).activeContent).toEqual([]);

    const before = (await app.call('documents.listTemplates', { includeArchived: true })).length;
    await expect(app.call('documents.importTemplate', { sourcePath: path, name: 'Actif' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: inspection.activeContent },
    });
    expect((await app.call('documents.listTemplates', { includeArchived: true })).length).toBe(before);

    const t = await app.call('documents.importTemplate', { sourcePath: path, name: 'Actif', acceptActiveContent: true });
    expect(t.versions[0]!.notices.filter((n) => n.startsWith('Contenu actif : '))).toHaveLength(2);
    const [ev] = await app.call('history.list', { entityId: t.id, limit: 1 });
    expect(ev!.data).toMatchObject({ activeContent: inspection.activeContent });
    // Copie d'un modèle déjà accepté : aucune nouvelle confirmation.
    await expect(app.call('documents.copyTemplate', { templateId: t.id, name: 'Copie de l’actif' })).resolves.toMatchObject({ name: 'Copie de l’actif' });
  });

  it('nouvelle version : même règle', async () => {
    const t = await publishedTemplate();
    const path = activeDocx('actif-v2.docx');
    await expect(app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: path })).rejects.toMatchObject({ code: 'VALIDATION' });
    const v2 = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: path, acceptActiveContent: true });
    expect(v2.versions).toHaveLength(2);
  });
});

