/** D-608 — image, alignement et couleurs dans une page, par l'API réelle : écrits dans le fichier Word, relus, exportés, retirés. */
import { mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { entryByPartName, invalidPackage, partText, readEntries } from '../../src/backend/modules/documents/package';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';
import { makeGif, makeJpeg, makePng } from '../fixtures/visionneuse/image-builder';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let typeKey: string;
let out: string;
let id: string;
const PLAN = makePng();
const b64 = (b: Buffer) => b.toString('base64');
const image = (picture: string, more: Partial<Extract<NativeEditBlock, { kind: 'image' }>> = {}): NativeEditBlock => ({ kind: 'image', picture, alt: 'Plan du hall', width: 80, height: 40, ...more });
const read = () => app.call('documents.readNative', { documentId: id });
const save = async (blocks: NativeEditBlock[], pictures?: { id: string; data: string }[]) => {
  const { latestVersion } = await read();
  await app.call('documents.saveNativeVersion', { documentId: id, baseVersion: latestVersion, blocks, ...(pictures ? { pictures } : {}) });
  // Copie à l'identique du fichier Word rangé.
  return (await app.call('documents.exportNative', { documentId: id, format: 'docx', targetPath: join(out, `v${latestVersion + 1}.docx`) })).path;
};
const parts = (path: string) => readEntries(path, invalidPackage('Fichier'), []);
const media = (path: string) => parts(path).map((e) => e.name).filter((n) => n.includes('media/'));
const xmlOf = (path: string, name: string) => partText(entryByPartName(parts(path), name)!)!;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' });
  projectId = project.id;
  typeKey = typesWithTrait((await app.call('projects.get', { id: projectId })).method.definition, 'document')[0]!.key;
  out = join(env.root, 'dehors');
  mkdirSync(out);
  id = (await app.call('documents.createPage', { projectId, typeKey, title: 'Accueil' })).item.id;
});
afterEach(() => env.cleanup());

const PAGE: NativeEditBlock[] = [
  { kind: 'title', text: 'Accueil', align: 'center', from: 0 },
  image('new-1', { align: 'center' }),
  { kind: 'text', text: '', align: 'right', spans: [{ kind: 'text', text: 'Porte ' }, { kind: 'strong', text: 'ouverte', color: 'C00000', fill: 'FFF2AB' }] },
  image('new-1', { alt: '', width: 20, height: 10 }),
];
const seen = (b: NativeBlock) => (b.kind === 'image' ? [b.alt, b.width, b.height, b.align] : [b.kind, 'text' in b ? b.text : '', 'align' in b ? b.align : undefined]);

describe('D-608 — image, alignement, couleurs', () => {
  it('une page avec image se relit telle quelle ; la même image posée deux fois n’est rangée qu’une fois', async () => {
    const v = await save(PAGE, [{ id: 'new-1', data: b64(PLAN) }]);
    const doc = await read();
    expect(doc.blocks.map(seen)).toEqual([['title', 'Accueil', 'center'], ['Plan du hall', 80, 40, 'center'], ['text', 'Porte ouverte', 'right'], ['', 20, 10, undefined]]);
    expect(doc.blocks[2]).toMatchObject({ spans: [{ kind: 'text', text: 'Porte ' }, { kind: 'strong', text: 'ouverte', color: 'C00000', fill: 'FFF2AB' }] });
    const picture = (doc.blocks[1] as { picture: string }).picture;
    expect(doc.pictures).toEqual({ [picture]: { mime: 'image/png', data: b64(PLAN) } });
    expect(media(v)).toHaveLength(1);
    expect(xmlOf(v, '[Content_Types].xml')).toContain('Extension="png"');
    const ids = [...xmlOf(v, 'word/document.xml').matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
  });

  it('décrire, redimensionner, retirer, puis remettre une image d’une version passée', async () => {
    await save(PAGE, [{ id: 'new-1', data: b64(PLAN) }]);
    const picture = ((await read()).blocks[1] as { picture: string }).picture;
    const v3 = await save([{ kind: 'keep', from: 0 }, image(picture, { alt: 'Hall & <entrée> "A"', width: 160, height: 80, from: 1 }), { kind: 'keep', from: 2 }]);
    expect((await read()).blocks.map(seen)[1]).toEqual(['Hall & <entrée> "A"', 160, 80, undefined]);
    expect(media(v3)).toHaveLength(1);
    const v4 = await save([{ kind: 'keep', from: 0 }, { kind: 'keep', from: 2 }]);
    expect(media(v4)).toEqual([]);
    expect(xmlOf(v4, 'word/_rels/document.xml.rels')).not.toContain('media/');
    // Une fusion ou une annulation cite une image que cette version n'a plus : elle est reprise de la version qui l'a.
    const v5 = await save([{ kind: 'keep', from: 0 }, { kind: 'keep', from: 1 }, image(picture)]);
    expect(media(v5)).toHaveLength(1);
    expect(Object.keys((await read()).pictures!)).toEqual([picture]);
  });

  it('refus, rien d’écrit : image inconnue, autre format, octets cachés, base64 abîmé', async () => {
    const refused = async (pictures: { id: string; data: string }[] | undefined, message: RegExp) => {
      await expect(save(PAGE, pictures)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(message) });
      expect((await read()).latestVersion).toBe(1);
    };
    await refused(undefined, /image/i);
    await refused([{ id: 'new-1', data: b64(makeGif()) }], /PNG et JPEG/);
    await refused([{ id: 'new-1', data: b64(Buffer.concat([PLAN, Buffer.from('caché')])) }], /pas acceptée/);
    await refused([{ id: 'new-1', data: '***' }], /pas acceptée/);
  });

  it('exports : page web et OpenDocument portent l’image et les couleurs, le Markdown dit ce qu’il perd', async () => {
    await save(PAGE, [{ id: 'new-1', data: b64(PLAN) }]);
    const exported = async (format: 'md' | 'html' | 'odt' | 'txt') => app.call('documents.exportNative', { documentId: id, format, targetPath: join(out, `p.${format}`) });
    const html = readFileSync((await exported('html')).path, 'utf8');
    expect(html).toContain(`src="data:image/png;base64,${b64(PLAN)}"`);
    expect(html).toMatch(/color: #C00000; background-color: #FFF2AB/);
    expect(html).toContain('text-align: center');
    const md = await exported('md');
    expect(readFileSync(md.path, 'utf8')).toContain('Image : Plan du hall');
    expect(md.losses!.join()).toMatch(/images.*couleurs|couleurs.*images/);
    const odt = await exported('odt');
    expect(odt.losses).toEqual([]);
    expect(adapterFor(odt.path).read(odt.path).text).toContain('Porte ouverte');
    expect(media(odt.path).length + parts(odt.path).filter((e) => e.name.startsWith('Pictures/')).length).toBe(1);
    const back = await app.call('documents.readPageFile', { sourcePath: odt.path });
    expect(back.blocks).toContainEqual(expect.objectContaining({ align: 'right', spans: [{ kind: 'text', text: 'Porte ' }, { kind: 'strong', text: 'ouverte', color: 'C00000', fill: 'FFF2AB' }] }));
  });

  it('un JPEG entre aussi ; LibreOffice ouvre le fichier Word et y trouve l’image', async () => {
    const v = await save(PAGE, [{ id: 'new-1', data: b64(makeJpeg()) }]);
    expect(Object.values((await read()).pictures!)[0]!.mime).toBe('image/jpeg');
    try {
      execFileSync('soffice', ['--version'], { timeout: 20_000 });
    } catch {
      return; // Poste sans LibreOffice.
    }
    execFileSync('soffice', [`-env:UserInstallation=${pathToFileURL(join(env.root, 'lo')).href}`, '--headless', '--convert-to', 'odt', '--outdir', out, v], { timeout: 90_000, stdio: 'ignore' });
    expect(parts(join(out, 'v2.odt')).filter((e) => e.name.startsWith('Pictures/'))).toHaveLength(1);
  }, 120_000);
});
