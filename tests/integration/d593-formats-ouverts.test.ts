/** D-593 — formats ouverts par l'API réelle : une page tirée d'un fichier Markdown, puis écrite dans chaque format. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';

const SOURCE = '# Guide d’accueil\n\nBonjour **à tous**, voir [le site](https://exemple.org/).\n\n## Étapes\n\n1. Ouvrir\n    - la porte\n2. Entrer\n- [x] Badge\n\n| Lieu | Heure |\n| --- | --- |\n| Hall | 9 h |\n';
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let typeKey: string;
let out: string;
const file = (name: string, content: string | Buffer) => {
  writeFileSync(join(out, name), content);
  return join(out, name);
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' });
  projectId = project.id;
  typeKey = typesWithTrait((await app.call('projects.get', { id: projectId })).method.definition, 'document')[0]!.key;
  out = join(env.root, 'dehors');
  mkdirSync(out);
});
afterEach(() => env.cleanup());

describe('D-593 — formats ouverts', () => {
  it('Markdown vers page, puis page vers Markdown, HTML, OpenDocument et texte', async () => {
    const read = await app.call('documents.readPageFile', { sourcePath: file('accueil.md', SOURCE) });
    expect(read).toMatchObject({ title: 'Guide d’accueil', losses: [], fileName: 'accueil.md' });
    const doc = await app.call('documents.createPage', { projectId, typeKey, title: read.title!, blocks: read.blocks });
    const save = async (format: 'md' | 'html' | 'odt' | 'txt') => {
      const r = await app.call('documents.exportNative', { documentId: doc.item.id, format, targetPath: join(out, `page.${format}`) });
      expect(r).toMatchObject({ format, version: 1, losses: format === 'txt' ? [expect.stringContaining('le gras')] : [] });
      return r.path;
    };
    // Le document Word intermédiaire n'a rien perdu : le Markdown relu est celui de départ.
    expect(readFileSync(await save('md'), 'utf8')).toBe(SOURCE);
    expect(readFileSync(await save('html'), 'utf8')).toContain('<a href="https://exemple.org/">le site</a>');
    expect(readFileSync(await save('txt'), 'utf8')).toContain('le site (https://exemple.org/)');
    const odt = await save('odt');
    const text = adapterFor(odt).read(odt).text;
    for (const part of ['Guide d’accueil', 'Bonjour à tous', 'la porte', 'Badge', 'Hall']) expect(text).toContain(part);
    expect(readFileSync(odt).subarray(30, 38).toString('latin1')).toBe('mimetype');
    // D-609 : la page web et le texte OpenDocument se relisent, avec les mêmes blocs.
    for (const sourcePath of [odt, join(out, 'page.html')]) expect(await app.call('documents.readPageFile', { sourcePath })).toMatchObject({ title: 'Guide d’accueil', losses: [], blocks: read.blocks });
  });

  it('refus dits : autre type de fichier, image renommée, fichier trop gros, document qui n’est pas de Word, fichier déjà là', async () => {
    const refused = (sourcePath: string) => expect(app.call('documents.readPageFile', { sourcePath })).rejects;
    await refused(file('a.pdf', '%PDF')).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('OpenDocument (.odt)') });
    await refused(file('a.odt', 'pas un paquet')).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('OpenDocument') });
    await refused(file('a.md', Buffer.from([137, 80, 78, 71, 0, 0, 0, 13, 73, 72, 0, 1, 2, 3, 4, 5]))).toMatchObject({ code: 'VALIDATION' });
    await refused(file('gros.txt', 'a\n'.repeat(1_100_000))).toBeTruthy();
    const other = await app.call('documents.importFile', { projectId, typeKey, sourcePath: file('notes.txt', 'Bonjour'), title: 'Notes' });
    await expect(app.call('documents.exportNative', { documentId: other.item.id, format: 'odt', targetPath: join(out, 'x.odt') })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    const page = await app.call('documents.createPage', { projectId, typeKey, title: 'P' });
    file('p.md', 'à garder');
    await expect(app.call('documents.exportNative', { documentId: page.item.id, format: 'md', targetPath: join(out, 'p.md') })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(join(out, 'p.md'), 'utf8')).toBe('à garder');
  });

  it('texte de Windows : accents lus', async () => {
    const read = await app.call('documents.readPageFile', { sourcePath: file('ancien.txt', Buffer.from('R\u00e9union du march\u00e9', 'latin1')) });
    expect(read.blocks).toMatchObject([{ kind: 'text', text: 'Réunion du marché' }]);
  });
});
