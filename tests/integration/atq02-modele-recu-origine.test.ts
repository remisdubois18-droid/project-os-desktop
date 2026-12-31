/**
 * ATQ-02 (audit du 21/12/2026) — un modèle à macros reçu (zone 3 de Windows) ne produit plus des documents marqués « créés ici ».
 * Par l'API réelle du module Documents : la zone du fichier choisi est relevée à l'import du modèle (et d'une nouvelle version),
 * gardée par version de modèle (table propre au poste `template_origin_marks`), reprise par une copie, et passée au document
 * généré (la plus grande zone gardée). Une version de modèle sans ligne (importée avant cette règle) est jugée prudemment : venue
 * d'Internet si elle porte du contenu actif.
 *
 * La lecture réelle du flux `Zone.Identifier` n'existe que sous Windows : `readZoneId` est remplacé ici par un double qui rend la
 * zone 3 pour les fichiers dont le nom contient « recu » (recette Windows pour la vraie marque, comme D-377).
 */
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { openingZone, templateZone } from '../../src/backend/modules/documents/origin-mark';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

vi.mock('../../src/backend/util/zone-mark', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/util/zone-mark')>();
  return { ...real, readZoneId: (path: string) => (/recu/i.test(path) ? 3 : null) };
});

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let scratch: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];
const db = () => (app as unknown as { session: { db: Parameters<typeof openingZone>[0] } }).session.db;

beforeEach(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'atq02-'));
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Modèles reçus' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', code: 'REF', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser' } })).id;
});
afterEach(() => {
  env.cleanup();
  rmSync(scratch, { recursive: true, force: true });
});

/** Copie d'un fichier du corpus sous un nom choisi (le double de `readZoneId` décide d'après le nom). */
const fichier = (corpus: string, name: string) => {
  const to = join(scratch, name);
  copyFileSync(join(CORPUS_DIR, corpus), to);
  return to;
};

async function publishedTemplate(sourcePath: string, name: string, acceptActiveContent = true) {
  const t0 = await app.call('documents.importTemplate', { sourcePath, name, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep', acceptActiveContent });
  await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings });
  return app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });
}

describe('ATQ-02 — la zone d’un modèle reçu passe aux documents produits', () => {
  it('modèle .dotm reçu par courriel (zone 3) : sa zone est gardée, le document .docm généré est « venu d’Internet »', async () => {
    const t = await publishedTemplate(fichier('texte/note.dotm', 'recu-par-courriel.dotm'), 'Modèle reçu');
    expect(templateZone(db(), t.versions[0]!.id)).toBe(3);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle reçu' });
    expect(g.version.absolutePath.endsWith('.docm')).toBe(true);
    expect(openingZone(db(), g.document.item.id)).toBe(3);
    // L'ouverture rend l'avis de contenu actif (macros du modèle), comme pour un document reçu.
    const open = await app.call('documents.pathToOpen', { documentId: g.document.item.id });
    expect(open.activeContent?.join(' ')).toMatch(/Macros/);
  });

  it('témoin : le même modèle fait sur ce poste (aucune marque) produit un document « créé ici » (zone 0)', async () => {
    const t = await publishedTemplate(fichier('texte/note.dotm', 'local.dotm'), 'Modèle local');
    expect(templateZone(db(), t.versions[0]!.id)).toBe(0);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle local' });
    expect(openingZone(db(), g.document.item.id)).toBe(0);
  });

  it('une copie d’un modèle reçu reste « reçue » ; un document d’abord produit d’un modèle local monte à 3, jamais l’inverse', async () => {
    const recu = await publishedTemplate(fichier('texte/note.dotm', 'recu.dotm'), 'Reçu');
    const copie = await app.call('documents.copyTemplate', { templateId: recu.id, name: 'Copie du reçu' });
    expect(templateZone(db(), copie.versions[0]!.id)).toBe(3);

    const local = await publishedTemplate(fichier('texte/note.dotm', 'local.dotm'), 'Local');
    const g = await app.call('documents.generate', { projectId, templateId: local.id, title: 'Note' });
    expect(openingZone(db(), g.document.item.id)).toBe(0);
    // Nouvelle version du même document produite depuis le modèle reçu : la zone monte (la plus grande est gardée).
    await app.call('documents.generate', { projectId, templateId: recu.id, documentId: g.document.item.id });
    expect(openingZone(db(), g.document.item.id)).toBe(3);
    // Puis de nouveau depuis le modèle local : elle ne redescend pas.
    await app.call('documents.generate', { projectId, templateId: local.id, documentId: g.document.item.id });
    expect(openingZone(db(), g.document.item.id)).toBe(3);
  });

  it('nouvelle version d’un modèle, reçue : zone gardée sur cette version ; brouillon abandonné : la ligne part avec lui', async () => {
    const t = await publishedTemplate(fichier('texte/note.dotm', 'local.dotm'), 'Évolutif');
    const v2 = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: fichier('texte/note.dotm', 'recu-v2.dotm'), acceptActiveContent: true });
    const draft = v2.versions.find((v) => v.version === 2)!;
    expect(db().get<{ zone_id: number }>('SELECT zone_id FROM template_origin_marks WHERE template_version_id = ?', draft.id)?.zone_id).toBe(3);
    await app.call('ui.keepDraft', { kind: 'template', subjectId: draft.id, baseVersion: 1, content: '{}', open: true });
    await app.call('documents.discardTemplateDraft', { versionId: draft.id });
    expect(db().get('SELECT 1 AS x FROM ui_drafts WHERE subject_id = ?', draft.id)).toBeUndefined(); // D-1524
    expect(db().get('SELECT 1 AS x FROM template_origin_marks WHERE template_version_id = ?', draft.id)).toBeUndefined();
  });

  it('document produit AVANT cette règle depuis un modèle reçu (ligne posée à 0, ou aucune ligne) : venu d’Internet à l’ouverture', async () => {
    const recu = await publishedTemplate(fichier('texte/note.dotm', 'recu-avant.dotm'), 'Reçu avant');
    const g = await app.call('documents.generate', { projectId, templateId: recu.id, title: 'Ancien' });
    // Ce que l'ancienne règle avait écrit : zone 0 « créé ici ».
    db().run('UPDATE document_origin_marks SET zone_id = 0 WHERE document_id = ?', g.document.item.id);
    expect(openingZone(db(), g.document.item.id)).toBe(3);
    // Sans ligne (sauvegarde restaurée, génération plus ancienne) : de même.
    db().run('DELETE FROM document_origin_marks WHERE document_id = ?', g.document.item.id);
    expect(openingZone(db(), g.document.item.id)).toBe(3);
    // Témoin : un document produit depuis un modèle local reste « créé ici ».
    const local = await publishedTemplate(fichier('texte/note.dotm', 'local-avant.dotm'), 'Local avant');
    const g0 = await app.call('documents.generate', { projectId, templateId: local.id, title: 'Local' });
    db().run('DELETE FROM document_origin_marks WHERE document_id = ?', g0.document.item.id);
    expect(openingZone(db(), g0.document.item.id)).toBe(0);
  });

  it('version de modèle sans ligne (importée avant cette règle) : venue d’Internet si elle porte des macros, sinon créée ici', async () => {
    const macros = await publishedTemplate(fichier('texte/note.dotm', 'ancien.dotm'), 'Ancien à macros');
    const sans = await publishedTemplate(fichier('texte/note.docx', 'ancien.docx'), 'Ancien sans macros', false);
    db().run('DELETE FROM template_origin_marks');
    expect(templateZone(db(), macros.versions[0]!.id)).toBe(3);
    expect(templateZone(db(), sans.versions[0]!.id)).toBe(0);
    const g = await app.call('documents.generate', { projectId, templateId: macros.id, title: 'Depuis un ancien modèle' });
    expect(openingZone(db(), g.document.item.id)).toBe(3);
    const g0 = await app.call('documents.generate', { projectId, templateId: sans.id, title: 'Depuis un ancien modèle sans macros' });
    expect(openingZone(db(), g0.document.item.id)).toBe(0);
  });
});
