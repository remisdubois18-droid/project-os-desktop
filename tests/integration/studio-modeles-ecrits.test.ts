/**
 * D-622, D-623 — créer et modifier un modèle Word, Excel ou PowerPoint dans Project OS : le fichier produit est un vrai modèle, il se
 * publie et sert à générer un document ; un brouillon se réécrit sans laisser d'ancien fichier, une version publiée reste intacte.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { packageBytes, readEntries } from '../../src/backend/modules/documents/package';
import { CREATED_FORMATS, type CreatedFormat, type SourceCatalog, type TemplateContent, type TemplateDetail } from '../../src/core/contracts/api/documents';
import { DESIGN_PART } from '../../src/core/documents/template-design';
import { insertScalar } from '../../src/core/documents/template-slots';
import { starterContent, TEMPLATE_STARTERS } from '../../src/core/documents/template-starters';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let methodKey: string;
let typeKey: string;
let catalog: SourceCatalog;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const m = (await app.call('methods.list', {})).find((x) => x.status === 'published')!;
  methodKey = m.key;
  const def = (await app.call('methods.get', { key: m.key, version: m.version })).definition;
  typeKey = def.objectTypes.find((t) => t.traits.includes('document'))!.key;
  catalog = await app.call('documents.sources', { methodKey, typeKey });
  projectId = (await app.call('projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey })).id;
});
afterEach(() => env.cleanup());

const create = (format: CreatedFormat, starter: string, name = 'Mon modèle') => app.call('documents.createTemplate', { format, name, methodKey, typeKey, ...starterContent(format, starter, name, catalog) });
const open = (t: TemplateDetail): Promise<TemplateContent> => app.call('documents.readTemplateContent', { versionId: t.versions.at(-1)!.id });
const entriesOf = (path: string) => readEntries(path, (d) => new Error(d) as never, []);
const contents = () => app.requireSession().db.all<{ n: number }>('SELECT count(*) AS n FROM document_template_versions')[0]!.n;

describe('créer un modèle dans Project OS', () => {
  const all = CREATED_FORMATS.flatMap((f) => TEMPLATE_STARTERS[f].map((s) => [f, s.key] as const));
  it.each(all)('%s, « %s » : sans problème, publié, et le document généré porte le nom du projet', async (format, starter) => {
    const t = await create(format, starter);
    const v = t.versions[0]!;
    expect(v.problems).toEqual([]);
    expect(v.notices).toEqual([]);
    expect(v.slots.map((s) => s.slot).sort()).toEqual(v.bindings.map((b) => b.slot).sort());
    const published = await app.call('documents.publishTemplateVersion', { versionId: v.id });
    expect(published.publishedVersion).toBe(1);
    const { document } = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Premier document' });
    const target = join(env.root, `sortie.${format}`);
    await app.call('documents.exportNative', { documentId: document.item.id, format: 'original', targetPath: target } as never);
    const parts = entriesOf(target);
    // `xl/workbook.xml` garde, cachés, les repères de relecture d'un classeur produit.
    const text = parts.filter((e) => e.name !== 'xl/workbook.xml').map((e) => e.data.toString('utf8')).join('\n');
    expect(text).toContain('Mon modèle');
    if (v.slots.length > 0) expect(text).toContain('Accueil des nouveaux');
    expect(text).not.toContain('{{');
    expect(parts.map((e) => e.name)).not.toContain(DESIGN_PART);
    expect(text).not.toContain('projectos-design');
  });

  it('dans le journal, le modèle est créé et non importé', async () => {
    const t = await create('docx', 'vide');
    const said = app.requireSession().db.all<{ action: string }>('SELECT action FROM events WHERE entity_id = ?', t.id).map((e) => e.action);
    expect(said).toEqual(['documents.template_created']);
    expect(t.originRef).toBe('Créé dans Project OS');
  });
});

describe('modifier un modèle', () => {
  it('Word : une donnée ajoutée se relie, le brouillon est réécrit et l’ancien contenu ne reste pas', async () => {
    const t = await create('docx', 'vide');
    const c = await open(t);
    const put = insertScalar(c.bindings, new Set(), catalog.scalars.find((s) => s.source === 'project.code')!);
    const saved = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: put.bindings, blocks: [{ kind: 'keep', from: 0 }, { kind: 'text', text: `Code : ${put.text}` }] });
    expect(saved.versionId).toBe(c.versionId);
    expect(saved.sha256).not.toBe(c.sha256);
    expect(saved.bindings).toEqual(put.bindings);
    const after = await app.call('documents.getTemplate', { templateId: t.id });
    expect(after.versions).toHaveLength(1);
    expect(after.versions[0]!.slots.map((s) => s.slot)).toEqual(['projet_code']);
    // Donnée retirée du texte : sa liaison part avec elle.
    const without = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: saved.sha256, bindings: saved.bindings, blocks: [{ kind: 'keep', from: 0 }, { kind: 'text', text: 'Rien' }] });
    expect(without.bindings).toEqual([]);
    expect(contents()).toBe(1);
  });

  it('modifié entre-temps : refus, rien n’est écrit', async () => {
    const t = await create('xlsx', 'grille');
    const c = await open(t);
    const design = structuredClone(c.design!);
    if (design.kind !== 'xlsx') throw new Error('classeur attendu');
    design.sheets[0]!.rows[0]![0]!.text = 'Autre titre';
    const send = () => app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: [], design });
    await send();
    await expect(send()).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await open(t)).design).toEqual(design);
  });

  it('version publiée : elle reste intacte, un brouillon la suit ; un second brouillon est refusé', async () => {
    const t = await create('pptx', 'avancement');
    const c = await open(t);
    await app.call('documents.publishTemplateVersion', { versionId: c.versionId });
    const design = structuredClone(c.design!);
    design.accent = '17703A';
    const p = { versionId: c.versionId, baseSha256: c.sha256, bindings: c.bindings, design };
    const saved = await app.call('documents.saveTemplateContent', p);
    expect(saved).toMatchObject({ version: 2, status: 'draft', design });
    expect(saved.bindings).toEqual(c.bindings);
    expect(await app.call('documents.readTemplateContent', { versionId: c.versionId })).toEqual({ ...c, status: 'published' });
    await expect(app.call('documents.saveTemplateContent', p)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('un classeur retouché ailleurs puis importé se modifie cellule par cellule, sans la composition d’origine', async () => {
    const t = await create('xlsx', 'suivi');
    const exported = join(env.root, 'modele.xlsx');
    await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: exported });
    const same = await app.call('documents.importTemplate', { sourcePath: exported, name: 'Le même' });
    expect((await open(same)).design?.kind).toBe('xlsx');
    const touched = join(env.root, 'retouche.xlsx');
    writeFileSync(touched, packageBytes(entriesOf(exported).map((e) => (e.name === 'xl/worksheets/sheet1.xml' ? { name: e.name, data: Buffer.from(e.data.toString('utf8').replace('Mon modèle', 'Retouché')) } : e)), ['[Content_Types].xml']));
    const other = await app.call('documents.importTemplate', { sourcePath: touched, name: 'Retouché' });
    const c = await open(other);
    expect(c.design).toBeUndefined();
    expect(c.sheets![0]!.rows[0]!.cells[0]!.text).toBe('Retouché');
    const saved = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: [], cells: [{ sheet: c.sheets![0]!.name, ref: 'A1', value: 'Corrigé ici' }] });
    expect(saved.sheets![0]!.rows[0]!.cells[0]!.text).toBe('Corrigé ici');
  });

  it('la composition renommée par un autre logiciel ne passe pas dans le fichier modifié', async () => {
    const t = await create('xlsx', 'suivi');
    const exported = join(env.root, 'modele.xlsx');
    await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: exported });
    const renamed = join(env.root, 'renomme.xlsx');
    const moved = (text: string) => text.replaceAll(DESIGN_PART.split('/').at(-1)!, 'item1.xml');
    writeFileSync(renamed, packageBytes(entriesOf(exported).map((e) => (e.name === DESIGN_PART ? { name: 'customXml/item1.xml', data: e.data } : /\.(rels|xml)$/.test(e.name) ? { name: e.name, data: Buffer.from(moved(e.data.toString('utf8'))) } : e)), ['[Content_Types].xml']));
    const other = await app.call('documents.importTemplate', { sourcePath: renamed, name: 'Renommé', methodKey, typeKey });
    const c = await open(other);
    const saved = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: [], cells: [{ sheet: c.sheets![0]!.name, ref: 'A1', value: 'Ici' }] });
    const out = join(env.root, 'sortie.xlsx');
    await app.call('documents.exportTemplateFile', { versionId: saved.versionId, targetPath: out });
    expect(entriesOf(out).map((e) => e.data.toString('utf8')).join('\n')).not.toContain('urn:project-os:template-design');
  });

  it('les longues notes de l’orateur sont écrites en entier, champ final compris ; trop de lignes sont refusées', async () => {
    const t = await create('pptx', 'vide');
    const c = await open(t);
    const design = structuredClone(c.design!);
    const put = insertScalar([], new Set(), catalog.scalars.find((s) => s.source === 'project.code')!);
    if (design.kind === 'pptx') design.slides[0]!.notes = `${'mot '.repeat(500)}fin ${put.text}`;
    const saved = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: put.bindings, design });
    expect(saved.bindings).toEqual(put.bindings);
    const many = structuredClone(design);
    if (many.kind === 'pptx') many.slides[0]!.notes = 'ligne\n'.repeat(70);
    await expect(app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: saved.sha256, bindings: [], design: many })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('un contenu qui n’est pas celui du format est refusé', async () => {
    const c = await open(await create('docx', 'vide'));
    await expect(app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, bindings: [], cells: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.createTemplate', { format: 'xlsx', name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
