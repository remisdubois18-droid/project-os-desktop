/**
 * SCHEMAS T2 — export SVG : produit par le service depuis la version rangée (relue et validée), jamais depuis l'écran.
 * Destination contrôlée comme les autres exports ; lecture seule (aucune écriture dans l'espace, aucun événement).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { diagramSvg } from '../../src/core/diagrams';
import { hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let documentId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' })).id;
  documentId = (await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte du projet', content: sampleMindmap() })).item.id;
});
afterEach(() => env.cleanup());

const events = () => Number(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n);

describe('SCHEMAS T2 — export SVG', () => {
  it('le fichier écrit est le SVG du noyau pour la version rangée ; aucune écriture dans l’espace', async () => {
    const before = events();
    const target = join(env.root, 'carte.svg');
    const r = await app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: target });
    expect(r).toMatchObject({ path: target, format: 'svg', version: 1, replaced: false });
    const svg = readFileSync(target, 'utf8');
    expect(svg).toBe(diagramSvg(sampleMindmap(), { title: 'Carte du projet' }).svg);
    expect(r.size).toBe(Buffer.byteLength(svg));
    expect(svg).not.toContain('tache-secrete-0001');
    expect(events()).toBe(before);
  });

  it('l’extension est complétée ; une version ancienne s’exporte par son identifiant', async () => {
    const d = await app.call('documents.saveDiagramVersion', { documentId, baseVersion: 1, content: sampleProcedure() });
    const r = await app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: join(env.root, 'sans-extension') });
    expect(r.path).toBe(join(env.root, 'sans-extension.svg'));
    expect(r.version).toBe(2);
    expect(readFileSync(r.path, 'utf8')).toContain('>Accueil</tspan>');
    const old = await app.call('documents.exportDiagram', { documentId, versionId: d.versions[0]!.id, format: 'svg', targetPath: join(env.root, 'v1.svg') });
    expect(old.version).toBe(1);
    expect(readFileSync(old.path, 'utf8')).toContain('>Refonte du site</tspan>');
  });

  it('libellés hostiles : le fichier exporté n’a ni balise ni attribut venu d’un libellé', async () => {
    const id = (await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: '<script>alert(0)</script>', content: hostileMindmap() })).item.id;
    const r = await app.call('documents.exportDiagram', { documentId: id, format: 'svg', targetPath: join(env.root, 'hostile.svg') });
    const svg = readFileSync(r.path, 'utf8');
    // Les balises seules sont examinées : un libellé peut contenir ces mots, il reste du texte échappé.
    const tags = (svg.match(/<[^>]*>/g) ?? []).join('\n');
    expect(tags).not.toMatch(/<script|<foreignObject|href=|\son[a-z]+=|<a[\s>]|<image/i);
    expect(svg.replace(/<[^>]*>/g, '')).not.toMatch(/[<>]/);
    expect(svg).toContain('<title>&lt;script&gt;alert(0)&lt;/script&gt;</title>');
  });

  it('destination : fichier existant gardé sans confirmation, remplacé avec ; jamais dans l’espace ; nom de programme refusé', async () => {
    const target = join(env.root, 'existe.svg');
    writeFileSync(target, 'ancien');
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    expect(await app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: target, overwrite: true })).toMatchObject({ replaced: true });
    expect(readFileSync(target, 'utf8')).toContain('<svg ');
    const inside = join(env.workspacesDir, 'ws', 'dedans.svg');
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: inside })).rejects.toBeDefined();
    expect(existsSync(inside)).toBe(false);
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: join(env.root, 'CON.svg') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: join(env.root, 'schema.exe') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.root, 'schema.exe.svg'))).toBe(false);
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: env.root })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('version non valide (copie de travail modifiée hors de l’application) : rien n’est exporté', async () => {
    const d = await app.call('documents.get', { documentId });
    writeFileSync(d.workingPath!, '{"schemaVersion":1,"kind":"mindmap","nodes":[{"id":"n1","label":"A","x":0,"y":0,"onload":"x"}],"edges":[]}');
    await app.call('documents.syncExternal', { documentId });
    const target = join(env.root, 'refuse.svg');
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: target })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(target)).toBe(false);
  });

  it('droits : un lecteur du projet exporte ; un compte sans accès est refusé, rien n’est écrit', async () => {
    const owner = await app.call('access.enableTeam', { confirm: true });
    const lecture = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } }] });
    const lecteur = await app.call('access.createAccount', { name: 'Lecteur' });
    await app.call('access.assign', { accountId: lecteur.id, roleId: lecture.id, scope: { kind: 'project', projectId } });
    const tiers = await app.call('access.createAccount', { name: 'Tiers' });
    await app.call('access.selectAccount', { accountId: lecteur.id });
    expect((await app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: join(env.root, 'lecteur.svg') })).version).toBe(1);
    await app.call('access.selectAccount', { accountId: tiers.id });
    const refused = join(env.root, 'tiers.svg');
    await expect(app.call('documents.exportDiagram', { documentId, format: 'svg', targetPath: refused })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(refused)).toBe(false);
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
  });
});
