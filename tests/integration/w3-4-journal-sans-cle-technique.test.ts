/**
 * W3-4 (D-220), parcours « sauvegarde, restauration » : le Journal de l’espace, relu par une personne qui n’est pas informaticienne,
 * ne montre ni clé technique de lien (`depends_on`), ni identifiant de document (UUID), ni clé de méthode versionnée
 * (`builtin.simple@1.6.0`) dans la colonne « Élément ».
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod } from '../fixtures/documents/method';

let r: string;
let app: BackendApp;
beforeEach(() => {
  r = mkdtempSync(join(tmpdir(), 'pos-w34-journal-'));
  app = new BackendApp({
    settingsDir: join(r, 'reglages'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Camille',
  });
});
afterEach(() => {
  app.dispose();
  rmSync(r, { recursive: true, force: true });
});

async function decor() {
  await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'Espace' });
  const p1 = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const a = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Recenser' });
  const b = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Former' });
  await app.call('links.create', { projectId: p1, fromId: b.id, toId: a.id, kind: 'depends_on' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const p2 = (await app.call('projects.create', { name: 'Archives', methodKey: 'test.documents' })).id;
  const v1 = writeDocx(join(r, 'v1.docx'), p('Première'));
  const v2 = writeDocx(join(r, 'v2.docx'), p('Seconde'));
  const doc = await app.call('documents.importFile', { projectId: p2, typeKey: 'note', sourcePath: v1, title: 'Note de cadrage' });
  await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: v2 });
  const page = await app.call('backup.auditQuery', { limit: 200 });
  return (kind: string) => page.events.filter((e) => e.entityKind === kind).map((e) => e.subject);
}

describe('Journal : colonne « Élément » sans clé technique', () => {
  it('un lien de dépendance n’affiche pas sa clé technique', async () => {
    const sujets = await decor();
    expect(sujets('link').length).toBeGreaterThan(0);
    for (const s of sujets('link')) expect(s).not.toMatch(/depends_on|relates/);
  });

  it('un document est nommé par sa référence et son titre, pas par son identifiant', async () => {
    const sujets = await decor();
    expect(sujets('document').length).toBeGreaterThan(0);
    for (const s of sujets('document')) {
      expect(s).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
      expect(s).toContain('Note de cadrage');
    }
  });

  it('une méthode installée est nommée par son nom, pas par sa clé versionnée', async () => {
    const sujets = await decor();
    expect(sujets('method').length).toBeGreaterThan(0);
    for (const s of sujets('method')) expect(s).not.toMatch(/@\d|^[a-z]+\.[a-z]+/);
    // W4-1 (journal-3) : le NOM est lu, pas seulement l’absence de clé (un sujet constant « une méthode » rougit).
    expect(sujets('method')).toContain('Méthode de test documentaire (version 1.0.0)');
    expect(sujets('method')).not.toContain('une méthode');
  });

  it('une méthode dont le brouillon est archivé garde son nom (W4-1, journal-2)', async () => {
    await decor();
    const d = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'perso.chantiers', name: 'Suivi des chantiers' });
    await app.call('methods.archiveDraft', { key: 'perso.chantiers', version: d.version, checksum: d.checksum });
    const page = await app.call('backup.auditQuery', { limit: 200, elementTypes: ['method'] });
    const sujets = page.events.map((e) => e.subject);
    expect(sujets.filter((s) => s === `Suivi des chantiers (version ${d.version})`)).toHaveLength(2);
    expect(sujets).not.toContain('une méthode');
  });
});
