/**
 * D-675 à D-678 — modèles plus proches d'Office : pages de l'aperçu, images et logo d'une présentation, en-tête et pied de page Word.
 * Tout passe par l'API réelle ; la conversion en pages est jouée sans convertisseur, puis avec LibreOffice quand le poste l'a.
 */
import { createHash } from 'node:crypto';
import { readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { packageBytes, readEntries, type Entry } from '../../src/backend/modules/documents/package';
import { RUNNING_PAGE, RUNNING_PAGES, type CreatedFormat, type DeckDesign, type SourceCatalog, type TemplateContent, type TemplateDetail } from '../../src/core/contracts/api/documents';
import { insertScalar } from '../../src/core/documents/template-slots';
import { starterContent } from '../../src/core/documents/template-starters';
import { makeGif, makeJpeg, makePng } from '../fixtures/visionneuse/image-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { estLibreOffice, exigerLibreOffice } from '../helpers/exigence-composants.mjs';

let env: TestEnv;
let app: BackendApp;
let methodKey: string;
let typeKey: string;
let catalog: SourceCatalog;
let projectId: string;
const converter = process.env[CONVERTER_ENV];
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const m = (await app.call('methods.list', {})).find((x) => x.status === 'published')!;
  methodKey = m.key;
  typeKey = (await app.call('methods.get', { key: m.key, version: m.version })).definition.objectTypes.find((t) => t.traits.includes('document'))!.key;
  catalog = await app.call('documents.sources', { methodKey, typeKey });
  projectId = (await app.call('projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey })).id;
});
afterEach(() => {
  if (converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = converter;
  resetConverterCache();
  return env.cleanup();
});

const create = (format: CreatedFormat, starter = 'vide') => app.call('documents.createTemplate', { format, name: 'Mon modèle', methodKey, typeKey, ...starterContent(format, starter, 'Mon modèle', catalog) });
const open = (t: TemplateDetail): Promise<TemplateContent> => app.call('documents.readTemplateContent', { versionId: t.versions.at(-1)!.id });
const idOf = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const sent = (b: Buffer) => ({ id: idOf(b), data: b.toString('base64') });
const entriesOf = (path: string): Entry[] => readEntries(path, (d) => new Error(d) as never, []);
const fileOf = async (versionId: string, name: string): Promise<Entry[]> => {
  const targetPath = join(env.root, name);
  await app.call('documents.exportTemplateFile', { versionId, targetPath });
  return entriesOf(targetPath);
};
const generated = async (t: TemplateDetail, format: CreatedFormat): Promise<Entry[]> => {
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const { document } = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Premier' });
  const targetPath = join(env.root, `genere.${format}`);
  await app.call('documents.exportNative', { documentId: document.item.id, format: 'original', targetPath } as never);
  return entriesOf(targetPath);
};
const textOf = (entries: Entry[], name: RegExp) => entries.filter((e) => name.test(e.name)).map((e) => e.data.toString('utf8')).join('\n');
const named = (entries: Entry[], name: RegExp) => entries.map((e) => e.name).filter((n) => name.test(n));

describe('D-676 — images et logo d’une présentation', () => {
  const save = (c: TemplateContent, design: DeckDesign, pictures: ReturnType<typeof sent>[]) => app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: c.bindings, design, pictures });
  const deck = (c: TemplateContent) => structuredClone(c.design) as DeckDesign;

  it('image à côté du texte, seule, et logo : relus tels quels, rangés une fois, gardés dans le document généré', async () => {
    const [png, jpeg] = [makePng(), makeJpeg()];
    const t = await create('pptx', 'avancement');
    const c = await open(t);
    const design = deck(c);
    design.logo = { id: idOf(png), alt: 'Logo' };
    design.slides.push({ kind: 'bullets', title: 'Le plan', items: ['Étage 1'], picture: { id: idOf(png), alt: 'Plan' }, notes: '' }, { kind: 'image', title: 'La salle', picture: { id: idOf(jpeg), alt: 'Photo' }, caption: 'Au rez-de-chaussée', notes: '' });
    const saved = await save(c, design, [sent(png), sent(jpeg)]);
    expect(saved.design).toEqual(design);
    expect(Object.keys(saved.pictures!).sort()).toEqual([idOf(png), idOf(jpeg)].sort());
    // Enregistré de nouveau sans renvoyer les octets : ils sont déjà dans le fichier.
    const again = await save(saved, { ...design, accent: '17703A' }, []);
    expect(again.pictures).toEqual(saved.pictures);
    const media = (e: Entry[]) => e.filter((x) => x.name.startsWith('ppt/media/')).map((x) => idOf(x.data));
    expect(new Set(media(await fileOf(c.versionId, 'modele.pptx')))).toEqual(new Set([idOf(png), idOf(jpeg)]));
    const out = await generated(t, 'pptx');
    expect(new Set(media(out))).toEqual(new Set([idOf(png), idOf(jpeg)]));
    expect(textOf(out, /slides\/slide\d+\.xml$/)).toContain('Au rez-de-chaussée');
    // Retirées de la composition, elles quittent le fichier.
    const { logo: _logo, ...bare } = design;
    const none = await save(again, { ...bare, slides: design.slides.slice(0, 1) }, []);
    expect(none.pictures ?? {}).toEqual({});
    expect(media(await fileOf(none.versionId, 'sans.pptx'))).toEqual([]);
  });

  it('image absente, ou dont le contenu n’est pas celui annoncé : refusée, rien n’est écrit', async () => {
    const c = await open(await create('pptx', 'avancement'));
    const design = deck(c);
    design.logo = { id: idOf(makePng()), alt: 'Logo' };
    await expect(save(c, design, [])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(save(c, design, [{ id: idOf(makePng()), data: makeGif().toString('base64') }])).rejects.toMatchObject({ code: 'VALIDATION' });
    const text = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>');
    await expect(save(c, { ...design, logo: { id: idOf(text), alt: '' } }, [sent(text)])).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.readTemplateContent', { versionId: c.versionId })).sha256).toBe(c.sha256);
  });
});

describe('D-678 — en-tête et pied de page', () => {
  const keep = (c: TemplateContent) => c.blocks!.map((_, from) => ({ kind: 'keep' as const, from }));
  const save = (c: TemplateContent, running: object, more: object = {}) => app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: c.bindings, blocks: keep(c), running, ...more } as never) as Promise<TemplateContent>;
  const EMPTY = { left: '', center: '', right: '' };

  it('texte, donnée, numéro de page et logo : relus tels quels, remplis à la création du document', async () => {
    const t = await create('docx');
    const c = await open(t);
    expect(c.running).toEqual({ header: null, footer: null, skipFirst: false, refusal: null });
    const put = insertScalar(c.bindings, new Set(), catalog.scalars.find((s) => s.source === 'project.name')!);
    const logo = makePng();
    const header = { left: 'Service & accueil', center: '', right: put.text, logo: idOf(logo) };
    const footer = { left: '', center: 'Interne', right: `Page ${RUNNING_PAGE} sur ${RUNNING_PAGES}` };
    const saved = await save(c, { header, footer, skipFirst: true }, { bindings: put.bindings, pictures: [sent(logo)] });
    expect(saved.running).toEqual({ header, footer, skipFirst: true, refusal: null });
    expect(saved.bindings).toEqual(put.bindings);
    expect(saved.pictures![idOf(logo)]!.data).toBe(logo.toString('base64'));
    // Seul le pied change : l'en-tête et son logo restent.
    const next = await save(saved, { footer: { ...footer, center: '' }, skipFirst: false });
    expect(next.running).toEqual({ header, footer: { ...footer, center: '' }, skipFirst: false, refusal: null });
    // Images choisies ici : rien à vérifier dans le fichier.
    expect((await app.call('documents.getTemplate', { templateId: t.id })).versions[0]!.notices).toEqual([]);
    const out = await generated(t, 'docx');
    expect(textOf(out, /^word\/header\d*\.xml$/)).toContain('Accueil des nouveaux');
    expect(textOf(out, /^word\/header\d*\.xml$/)).not.toContain('{{');
    expect(textOf(out, /^word\/footer\d*\.xml$/)).toMatch(/PAGE.*NUMPAGES/s);
    expect(out.some((e) => e.name.startsWith('word/media/') && idOf(e.data) === idOf(logo))).toBe(true);
  });

  it('logo JPEG accepté ; autre type, ou octets jamais envoyés : refusés', async () => {
    const c = await open(await create('docx'));
    const footer = { ...EMPTY, logo: idOf(makeJpeg()) };
    await expect(save(c, { footer, skipFirst: false })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('logo est introuvable') });
    await expect(save(c, { footer: { ...EMPTY, logo: idOf(makeGif()) }, skipFirst: false }, { pictures: [sent(makeGif())] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const saved = await save(c, { footer, skipFirst: false }, { pictures: [sent(makeJpeg())] });
    expect(saved.running!.footer).toEqual(footer);
  });

  it('retirés : ni partie, ni image, ni lien ne restent ; la page n’a pas bougé', async () => {
    const t = await create('docx');
    const c = await open(t);
    const before = named(await fileOf(c.versionId, 'avant.docx'), /./).sort();
    const saved = await save(c, { header: { ...EMPTY, left: 'A', logo: idOf(makePng()) }, footer: { ...EMPTY, right: 'B' }, skipFirst: true }, { pictures: [sent(makePng())] });
    const bare = await save(saved, { header: null, footer: null, skipFirst: false });
    expect(bare.running).toEqual(c.running);
    expect(bare.blocks).toEqual(c.blocks);
    const after = await fileOf(c.versionId, 'apres.docx');
    expect(named(after, /./).sort()).toEqual(before);
    expect(textOf(after, /\[Content_Types\]|document\.xml/)).not.toMatch(/(header|footer)(\d|Reference)/);
  });

  it('en-tête venu de Word : montré, gardé tant qu’on n’y touche pas, remplacé sur demande', async () => {
    const c0 = await open(await create('docx'));
    const made = await save(c0, { header: { ...EMPTY, left: 'Écrit' }, footer: { ...EMPTY, left: 'Pied' }, skipFirst: false });
    const foreign = (await fileOf(made.versionId, 'x.docx')).map((e) => (/^word\/header\d*\.xml$/.test(e.name) ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('Écrit', 'Venu de Word').replace('</w:hdr>', '<w:p><w:r><w:t>Ligne 2</w:t></w:r></w:p></w:hdr>')) } : e));
    const sourcePath = join(env.root, 'venu.docx');
    writeFileSync(sourcePath, packageBytes(foreign));
    const t = await app.call('documents.importTemplate', { sourcePath, name: 'Venu', methodKey, typeKey });
    const c = await open(t);
    expect(c.running).toMatchObject({ header: null, headerElsewhere: expect.stringContaining('Venu de Word'), refusal: null });
    const kept = await save(c, { footer: { ...EMPTY, left: 'Autre pied' }, skipFirst: false });
    expect(kept.running).toMatchObject({ headerElsewhere: c.running!.headerElsewhere, footer: { left: 'Autre pied' } });
    const own = await save(kept, { header: { ...EMPTY, center: 'Le mien' }, skipFirst: false });
    expect(own.running).toMatchObject({ header: { ...EMPTY, center: 'Le mien' }, refusal: null });
    expect(own.running!.headerElsewhere).toBeUndefined();
    expect(named(await fileOf(c.versionId, 'y.docx'), /^word\/header/)).toHaveLength(1);
  });

  it('une image de la page devient le logo dans le même enregistrement', async () => {
    const c = await open(await create('docx'));
    const [id, data] = [idOf(makePng()), makePng().toString('base64')];
    const shown = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: [], blocks: [...keep(c), { kind: 'image', picture: 'new-1', alt: '', width: 40, height: 20 }], pictures: [{ id: 'new-1', data }] });
    const saved = await save({ ...shown, blocks: c.blocks }, { header: { ...EMPTY, logo: id }, skipFirst: false });
    expect(saved.running!.header!.logo).toBe(id);
    expect(saved.blocks!.some((b) => b.kind === 'image')).toBe(false);
  });

  it('réglage de première page éteint dans Word : lu éteint, puis allumé d’ici', async () => {
    const c0 = await open(await create('docx'));
    const parts = (await fileOf(c0.versionId, 'x.docx')).map((e) => (e.name === 'word/document.xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('</w:sectPr>', '<w:titlePg w:val="0"/></w:sectPr>')) } : e));
    const sourcePath = join(env.root, 'eteint.docx');
    writeFileSync(sourcePath, packageBytes(parts));
    const c = await open(await app.call('documents.importTemplate', { sourcePath, name: 'Éteint', methodKey, typeKey }));
    expect(c.running!.skipFirst).toBe(false);
    expect((await save(c, { header: { ...EMPTY, left: 'A' }, skipFirst: true })).running!.skipFirst).toBe(true);
    expect(textOf(await fileOf(c.versionId, 'z.docx'), /document\.xml$/).match(/<w:titlePg/g)).toHaveLength(1);
  });

  it('plusieurs parties : rien ne s’écrit, la raison est dite', async () => {
    const c0 = await open(await create('docx'));
    const parts = (await fileOf(c0.versionId, 'x.docx')).map((e) => (e.name === 'word/document.xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('<w:sectPr', '<w:p><w:pPr><w:sectPr/></w:pPr></w:p><w:sectPr')) } : e));
    const sourcePath = join(env.root, 'parties.docx');
    writeFileSync(sourcePath, packageBytes(parts));
    const c = await open(await app.call('documents.importTemplate', { sourcePath, name: 'Parties', methodKey, typeKey }));
    expect(c.running!.refusal).toMatch(/plusieurs parties/);
    await expect(save(c, { header: { ...EMPTY, left: 'A' }, skipFirst: false })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

const temporary = () => readdirSync(tmpdir()).filter((n) => n.startsWith('project-os-apercu-modele-'));
const real = await converterStatus(true);
const libreOffice = exigerLibreOffice(real.state === 'available' && estLibreOffice(real.path), real.detail);

describe('D-675 — pages de l’aperçu', () => {
  it('sans LibreOffice : refus qui dit quoi faire, aucun fichier provisoire ne reste', async () => {
    const t = await create('docx');
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    await expect(app.call('documents.viewTemplate', { versionId: t.versions[0]!.id })).rejects.toMatchObject({ code: 'UNSUPPORTED', details: { converter: 'absent', family: 'text' } });
    expect(temporary()).toEqual([]);
  });

  it.skipIf(!libreOffice)('LibreOffice réel : Word, Excel et PowerPoint en PDF, sur un projet ou des données d’exemple, sans rien écrire', async () => {
    const rows = () => app.requireSession().db.all<{ n: number }>('SELECT (SELECT count(*) FROM events) + (SELECT count(*) FROM items) AS n')[0]!.n;
    for (const [format, starter] of [['docx', 'vide'], ['xlsx', 'grille'], ['pptx', 'avancement']] as const) {
      const t = await create(format, starter);
      const before = rows();
      for (const about of [{}, { projectId }]) {
        const r = await app.call('documents.viewTemplate', { versionId: t.versions[0]!.id, ...about });
        expect(Buffer.from(r.dataBase64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
        expect(r.fileName.endsWith(`.${format}`)).toBe(true);
        expect(r.notes === undefined).toBe(format !== 'pptx');
      }
      expect(rows()).toBe(before);
    }
    expect(temporary()).toEqual([]);
  }, 180_000);
});
