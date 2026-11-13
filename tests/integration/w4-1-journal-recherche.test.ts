/**
 * W4-1 (D-222), constats `journal-1` et `journal-2` de la revue g47 : en mode individuel (administrateur), le filtre
 * « Texte » du Journal et l’export CSV filtré trouvent ce que l’écran affiche (genre de lien en français, titre d’un
 * document, nom d’une méthode, y compris d’un brouillon archivé), SANS perdre ce qui était trouvé avant (mots cachés
 * « depends_on », identifiant du document, clé@version).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod } from '../fixtures/documents/method';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let r: string;
let app: BackendApp;
beforeEach(() => {
  r = mkdtempSync(join(tmpdir(), 'pos-w41-journal-'));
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
  await app.call('links.create', { projectId: p1, fromId: a.id, toId: b.id, kind: 'relates' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const p2 = (await app.call('projects.create', { name: 'Archives', methodKey: 'test.documents' })).id;
  const v1 = writeDocx(join(r, 'v1.docx'), p('Première'));
  const doc = await app.call('documents.importFile', { projectId: p2, typeKey: 'note', sourcePath: v1, title: 'Note de cadrage' });
  return { doc: doc.item };
}

const trouves = async (text: string, extra: Record<string, unknown> = {}) => (await app.call('backup.auditQuery', { limit: 200, text, ...extra })).events;

async function csvLignes(text: string): Promise<string> {
  const dest = join(r, `journal-${Math.abs([...text].reduce((h, c) => h * 31 + c.charCodeAt(0), 7))}.csv`);
  await app.call('backup.auditExportCsv', { destination: dest, password: PW, text });
  return decryptedText(dest);
}

describe('W4-1 journal-1 : le filtre « Texte » trouve le sujet affiché', () => {
  it('« dépendance » trouve le lien, en consultation et dans le CSV', async () => {
    await decor();
    const ev = await trouves('dépendance');
    expect(ev.some((e) => e.entityKind === 'link' && e.subject.includes('(dépendance)'))).toBe(true);
    expect(await csvLignes('dépendance')).toContain('(dépendance)');
  });

  it('« lien » trouve un lien « relates » et un lien d’un genre de module inconnu, tous deux lus « lien »', async () => {
    await decor();
    const session = app.requireSession();
    session.tx(() => session.record({ projectId: null, entityKind: 'link', entityId: 'l-inconnu', action: 'created', data: { kind: 'genre_de_module', fromId: 'x', toId: 'y' } }));
    const ev = await trouves('lien', { elementTypes: ['link'] });
    expect(ev.some((e) => e.subject.endsWith('(lien)') && e.subject.startsWith('A-1'))).toBe(true);
    expect(ev.some((e) => e.entityId === 'l-inconnu')).toBe(true);
  });

  it('le titre d’un document trouve l’événement du document, pas seulement celui de l’élément', async () => {
    await decor();
    const ev = await trouves('Note de cadrage');
    expect(ev.some((e) => e.entityKind === 'document')).toBe(true);
    expect((await csvLignes('Note de cadrage')).match(/Document;/g)?.length ?? 0).toBeGreaterThan(0);
  });

  it('le nom d’une méthode trouve l’événement de la méthode, en consultation et dans le CSV', async () => {
    await decor();
    const ev = await trouves('Méthode de test documentaire');
    expect(ev.some((e) => e.entityKind === 'method')).toBe(true);
    expect(await csvLignes('Méthode de test documentaire')).toContain('Méthode de test documentaire (version 1.0.0)');
  });

  it('tout ce qui était trouvé avant l’est encore (mot caché, identifiant du document, clé@version)', async () => {
    const { doc } = await decor();
    expect((await trouves('depends_on')).some((e) => e.entityKind === 'link')).toBe(true);
    expect((await trouves(doc.id)).some((e) => e.entityKind === 'document')).toBe(true);
    expect((await trouves('test.documents@1.0.0')).some((e) => e.entityKind === 'method')).toBe(true);
    expect((await trouves('Recenser')).length).toBeGreaterThan(0);
    expect(await trouves('zzz-introuvable')).toEqual([]);
  });

  it('le total suit le filtre (pagination)', async () => {
    await decor();
    const page = await app.call('backup.auditQuery', { text: 'dépendance', limit: 1 });
    expect(page.total).toBeGreaterThan(0);
  });
});

describe('W4-1 journal-2 : un brouillon de méthode archivé garde son nom', () => {
  it('les événements d’un brouillon archivé sont nommés, jamais « une méthode » ni une clé', async () => {
    await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'Espace' });
    const d1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'perso.chantiers', name: 'Suivi des chantiers' });
    const d2 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'perso.achats', name: 'Achats publics' });
    await app.call('methods.archiveDraft', { key: 'perso.chantiers', version: d1.version, checksum: d1.checksum });
    await app.call('methods.archiveDraft', { key: 'perso.achats', version: d2.version, checksum: d2.checksum });
    const ev = (await app.call('backup.auditQuery', { limit: 200, elementTypes: ['method'] })).events;
    const sujets = ev.map((e) => e.subject);
    expect(sujets.length).toBeGreaterThanOrEqual(4);
    expect(sujets).not.toContain('une méthode');
    expect(sujets.filter((s) => s === `Suivi des chantiers (version ${d1.version})`)).toHaveLength(2);
    expect(sujets.filter((s) => s === `Achats publics (version ${d2.version})`)).toHaveLength(2);
    for (const s of sujets) expect(s).not.toMatch(/@\d|perso\./);
    // Et on les retrouve par le nom.
    expect((await trouves('Suivi des chantiers')).length).toBeGreaterThanOrEqual(2);
  });
});
