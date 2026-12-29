/** D-737 à D-739 — images d'un modèle de page, versions précédentes, copie et fichier d'un modèle, par l'API réelle. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativePictureInput } from '../../src/core/contracts/api/documents';
import { emptyDiagram } from '../../src/core/diagrams';
import { emptyProjectTemplate } from '../../src/core/project-templates';
import { pageTemplateFrom, type WorkTemplateContent } from '../../src/core/work-templates';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { ana, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';

const PLAN = makePng().toString('base64');
const image = (picture: string) => ({ kind: 'image' as const, picture, alt: 'Plan du hall', width: 80, height: 40 });
const page = (text: string): WorkTemplateContent => ({ kind: 'page', blocks: [{ kind: 'text', text }] });
const illustrated = (pictures: NativePictureInput[] = [{ id: 'new-1', data: PLAN }]): WorkTemplateContent => ({ kind: 'page', blocks: [{ kind: 'text', text: 'Voici' }, image('new-1')], pictures });

const carte = (label: string) => emptyDiagram('mindmap', label);

describe('sur un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  let out: string;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    out = join(env.root, 'dehors');
    mkdirSync(out);
  });
  afterEach(() => env.cleanup());

  it('une page garde son image dans le modèle, puis la rend dans un autre projet', async () => {
    const [un, deux] = [await app.call('projects.create', { name: 'Un', methodKey: 'builtin.simple' }), await app.call('projects.create', { name: 'Deux', methodKey: 'builtin.simple' })];
    const doc = await app.call('documents.createPage', { projectId: un.id, typeKey: 'document', title: 'Accueil', blocks: [{ kind: 'text', text: 'Voici' }, image('new-1')], pictures: [{ id: 'new-1', data: PLAN }] });
    const read = await app.call('documents.readNative', { documentId: doc.item.id });
    const shown = read.blocks.find((b) => b.kind === 'image')!;
    expect(pageTemplateFrom(read.blocks).lost.images).toBe(1);
    const { content, lost } = pageTemplateFrom(read.blocks, { [shown.picture]: PLAN });
    expect(lost.images).toBe(0);
    const t = await app.call('worktemplate.create', { title: 'Accueil', content: content! });
    const kept = (await app.call('worktemplate.read', { id: t.id })).content;
    if (kept.kind !== 'page') throw new Error('sorte');
    const copy = await app.call('documents.createPage', { projectId: deux.id, typeKey: 'document', title: 'Copie', blocks: kept.blocks, pictures: kept.pictures });
    const again = await app.call('documents.readNative', { documentId: copy.item.id });
    expect(again.blocks.find((b) => b.kind === 'image')).toMatchObject({ alt: 'Plan du hall', width: 80, height: 40 });
    expect(Object.keys(again.pictures ?? {})).toHaveLength(1);
  });

  it('une image absente, en trop ou qui n’en est pas une est refusée ; un lien étranger au Web aussi', async () => {
    const refused = (content: WorkTemplateContent) => expect(app.call('worktemplate.create', { title: 'X', content })).rejects.toMatchObject({ code: 'VALIDATION' });
    await refused(illustrated([]));
    await refused(illustrated([{ id: 'new-1', data: PLAN }, { id: 'new-2', data: PLAN }]));
    await refused(illustrated([{ id: 'new-1', data: Buffer.from('<svg onload="x"/>').toString('base64') }]));
    await refused({ kind: 'page', blocks: [{ kind: 'text', text: 'ici', spans: [{ kind: 'text', text: 'ici', href: 'file:///C:/x' }] }] });
  });

  it('chaque enregistrement garde le contenu d’avant ; renommer ou archiver n’en garde pas ; vingt au plus', async () => {
    let t = await app.call('worktemplate.create', { title: 'Note', content: page('0') });
    expect(await app.call('template.versions', { family: 'work', id: t.id })).toEqual([]);
    t = await app.call('worktemplate.update', { id: t.id, title: 'Autre nom', rev: t.rev });
    t = await app.call('worktemplate.update', { id: t.id, content: page('0'), rev: t.rev });
    expect(await app.call('template.versions', { family: 'work', id: t.id })).toEqual([]);
    for (let n = 1; n <= 22; n += 1) t = await app.call('worktemplate.update', { id: t.id, content: page(String(n)), rev: t.rev });
    const all = await app.call('template.versions', { family: 'work', id: t.id });
    expect(all).toHaveLength(20);
    const [last, first] = [await app.call('template.readVersion', { versionId: all[0]!.id }), await app.call('template.readVersion', { versionId: all.at(-1)!.id })];
    expect([last.outline, first.outline]).toEqual(['21', '2']);
    expect(last).toMatchObject({ title: 'Autre nom', templateId: t.id, template: { family: 'work', content: page('21') } });
    // Reprendre un état : l'opération ordinaire, qui garde à son tour l'état remplacé.
    await app.call('worktemplate.update', { id: t.id, content: page('2'), rev: t.rev });
    expect((await app.call('template.readVersion', { versionId: (await app.call('template.versions', { family: 'work', id: t.id }))[0]!.id })).outline).toBe('22');
    await expect(app.call('template.readVersion', { versionId: all.at(-1)!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('les versions s’effacent pour de bon : un nom retiré du modèle n’y reste pas', async () => {
    let t = await app.call('worktemplate.create', { title: 'Note', content: page('Appeler Alix Martin') });
    const other = await app.call('worktemplate.create', { title: 'Autre', content: page('a') });
    await app.call('worktemplate.update', { id: other.id, content: page('b'), rev: other.rev });
    t = await app.call('worktemplate.update', { id: t.id, content: page('Appeler'), rev: t.rev });
    await app.call('worktemplate.archive', { id: t.id, archived: true });
    expect(await app.call('template.forgetVersions', { family: 'work', id: t.id })).toEqual({ removed: 1 });
    expect(await app.call('template.forgetVersions', { family: 'work', id: t.id })).toEqual({ removed: 0 });
    expect(await app.call('template.versions', { family: 'work', id: t.id })).toEqual([]);
    expect(await app.call('template.versions', { family: 'work', id: other.id })).toHaveLength(1);
    expect((await app.call('worktemplate.read', { id: t.id })).content).toEqual(page('Appeler'));
    const said = JSON.stringify(await app.call('history.list', {}));
    expect(said).toContain('versions précédentes effacées');
    expect(said).not.toContain('Alix');
  });

  it('projet, schéma et message gardent aussi leurs états, sans se mélanger', async () => {
    const m = await app.call('communications.createTemplate', { title: 'Relance', subject: 'Un', body: 'Bonjour' });
    await app.call('communications.updateTemplate', { id: m.id, title: 'Relance', subject: 'Deux', body: 'Bonjour', rev: m.rev });
    const d = await app.call('documents.createDiagramTemplate', { title: 'Tableau', content: carte('Un') });
    await app.call('documents.updateDiagramTemplate', { id: d.id, content: carte('Deux'), rev: d.rev });
    const { content } = await app.call('projecttemplate.read', { id: (await app.call('projecttemplate.create', { title: 'P', content: emptyProjectTemplate((await app.call('methods.list', {})).find((x) => x.key === 'builtin.simple')! as never) })).id });
    const p = (await app.call('projecttemplate.list', {}))[0]!;
    await app.call('projecttemplate.update', { id: p.id, content: { ...content, roles: [{ key: 'r1', label: 'Chef' }] }, rev: p.rev });
    const outline = async (family: 'message' | 'diagram' | 'project', id: string) => {
      const kept = await app.call('template.versions', { family, id });
      expect(kept).toHaveLength(1);
      return (await app.call('template.readVersion', { versionId: kept[0]!.id })).outline;
    };
    expect(await outline('message', m.id)).toBe('Objet : Un\n\nBonjour');
    expect(await outline('diagram', d.id)).toContain('Un');
    expect(await outline('project', p.id)).not.toContain('Chef');
  });

  it('un modèle exporté se lit sans Project OS et se reprend à l’identique', async () => {
    const t = await app.call('worktemplate.create', { title: 'Accueil', content: illustrated() });
    const targetPath = join(out, 'accueil.posmodele');
    await app.call('template.exportFile', { family: 'work', id: t.id, targetPath });
    expect(JSON.parse(readFileSync(targetPath, 'utf8'))).toMatchObject({ nom: 'Accueil', texte: ['Voici', 'Image : Plan du hall (80 × 40 mm)'] });
    const read = await app.call('template.readFile', { filePath: targetPath });
    expect(read).toMatchObject({ title: 'Accueil', template: { family: 'work', content: illustrated() } });
    if (read.template.family !== 'work') throw new Error('sorte');
    await app.call('worktemplate.create', { title: read.title, content: read.template.content });
    expect(await app.call('worktemplate.list', {})).toHaveLength(2);
    await expect(app.call('template.exportFile', { family: 'work', id: t.id, targetPath })).rejects.toBeTruthy();
    const said = JSON.stringify(await app.call('history.list', {}));
    expect(said).toContain('exporté dans un fichier');
    expect(said).not.toContain('Voici');
  });

  it('un fichier étranger, trop récent, retouché ou au nom maquillé ne crée rien', async () => {
    const filePath = join(out, 'x.posmodele');
    const refused = async (value: unknown, code = 'VALIDATION') => {
      writeFileSync(filePath, typeof value === 'string' ? value : JSON.stringify(value));
      await expect(app.call('template.readFile', { filePath })).rejects.toMatchObject({ code });
    };
    // C-01 : un fichier absent, ou un dossier du chemin qui n'en est pas un, est dit introuvable.
    for (const absent of [join(out, 'absent.posmodele'), join(out, 'absent', 'x.posmodele')]) await expect(app.call('template.readFile', { filePath: absent })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const good = { format: 'project-os/modele', formatVersion: 1, sorte: 'work', nom: 'Note', texte: [], contenu: page('a') };
    await refused('bonjour');
    await refused({ ...good, format: 'autre' });
    await refused({ ...good, formatVersion: 2 }, 'UNSUPPORTED');
    await refused({ ...good, sorte: 'project' });
    await refused({ ...good, contenu: { kind: 'page', blocks: [{ kind: 'image', picture: 'p', alt: '', width: 1, height: 1 }] } });
    await refused({ ...good, nom: '\u202e' });
    writeFileSync(filePath, JSON.stringify({ ...good, nom: 'No\u202ete\n1' }));
    expect((await app.call('template.readFile', { filePath })).title).toBe('No te 1');
    expect(await app.call('worktemplate.list', {})).toEqual([]);
  });
});

describe('dans une équipe', () => {
  equipeAssemblee();
  it('un modèle remplacé par un collègue garde ici l’état d’avant, qui ne part jamais', async () => {
    const { bo } = await projetPartage();
    const m = await ana.call('worktemplate.create', { title: 'Commun', content: page('un') });
    await ana.call('worktemplate.share', { id: m.id });
    await tour(ana, bo);
    const chezBo = await bo.call('worktemplate.read', { id: m.id });
    await bo.call('worktemplate.update', { id: m.id, content: page('deux'), rev: chezBo.rev });
    await tour(bo, ana, bo);
    const [kept] = await ana.call('template.versions', { family: 'work', id: m.id });
    expect((await ana.call('template.readVersion', { versionId: kept!.id })).outline).toBe('un');
    expect(await ana.call('template.versions', { family: 'work', id: m.id })).toHaveLength(1);
  }, 120_000);
});
