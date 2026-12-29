/** D-693 et D-694 — diapositives libres : blocs posés où l'on veut, graphique et frise remplis par le projet dans un vrai fichier PowerPoint. */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readEntries } from '../../src/backend/modules/documents/package';
import type { Binding, SourceCatalog } from '../../src/core/contracts/api/documents';
import { templateDesignSchema, type DeckDesign, type FreeBlock } from '../../src/core/contracts/api/documents-template-editor';
import { insertList } from '../../src/core/documents/template-slots';
import { testEnv, type TestEnv } from '../helpers/backend';

const IMAGE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const textes = (xml: string) => [...xml.matchAll(/<(?:a:t|c:v)>([^<]*)<\/(?:a:t|c:v)>/g)].map((m) => m[1]!.replace(/[\u{E0000}-\u{E007F}]/gu, '')).filter((t) => t !== '');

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
  typeKey = (await app.call('methods.get', { key: m.key, version: m.version })).definition.objectTypes.find((t) => t.traits.includes('document'))!.key;
  catalog = await app.call('documents.sources', { methodKey, typeKey });
  projectId = (await app.call('projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey })).id;
});
afterEach(() => env.cleanup());

/** Une liste du projet et ses emplacements, comme l'éditeur les pose. */
function liste(bindings: Binding[], type: string, colonnes: string[]): { bindings: Binding[]; row: string[] } {
  const l = catalog.lists.find((x) => x.typeKey === type)!;
  return insertList(bindings, new Set(), { typeKey: type, label: l.label, filter: 'all', columns: colonnes.map((c) => l.columns.find((x) => x.label.includes(c))!).map(({ source, label }) => ({ source, label })) });
}

const presentation = (blocks: FreeBlock[], title = 'Où en est le projet'): DeckDesign => ({ kind: 'pptx', accent: '2B5797', slides: [{ kind: 'free', title, blocks }] });

async function produit(design: DeckDesign, bindings: Binding[]) {
  const t = await app.call('documents.createTemplate', { format: 'pptx', name: 'Point', methodKey, typeKey, design, bindings });
  const versionId = t.versions[0]!.id;
  await app.call('documents.publishTemplateVersion', { versionId });
  const { document } = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Point du mois' });
  const targetPath = join(env.root, 'sortie.pptx');
  await app.call('documents.exportNative', { documentId: document.item.id, format: 'original', targetPath, overwrite: true } as never);
  const parts = new Map(readEntries(targetPath, (d) => new Error(d) as never, []).map((e) => [e.name, e.data]));
  return { template: t, versionId, documentId: document.item.id, parts, slide: parts.get('ppt/slides/slide1.xml')!.toString('utf8') };
}
const risques = async (n: number) => {
  for (let i = 0; i < n; i++) await app.call('items.create', { projectId, typeKey: 'risque', title: `Risque ${i + 1}` });
};

describe('fichier produit', () => {
  it('chaque bloc est à sa place, et la composition se rouvre telle quelle', async () => {
    const blocks: FreeBlock[] = [
      { kind: 'text', ...at(100, 200, 400, 200), text: 'Première ligne\nSeconde ligne', size: 24, bold: true, align: 'center', fill: 'accent' },
      { kind: 'table', ...at(600, 200, 800, 97), columns: ['A', 'B'], rows: [['1', '2']] },
    ];
    const { slide, versionId } = await produit(presentation(blocks), []);
    // 1 unité de la grille : 7 620 unités du fichier.
    expect(slide).toContain('<a:off x="762000" y="1524000"/><a:ext cx="3048000" cy="1524000"/>');
    expect(slide).toContain('<a:off x="4572000" y="1524000"/>');
    expect(textes(slide)).toEqual(expect.arrayContaining(['Première ligne', 'Seconde ligne', 'A', '2']));
    const lu = await app.call('documents.readTemplateContent', { versionId });
    expect(lu.design).toEqual(presentation(blocks));

    // Deux images sur la même diapositive, dont une montrée deux fois : ses octets ne s'écrivent qu'une fois.
    const id = createHash('sha256').update(Buffer.from(IMAGE, 'base64')).digest('hex');
    const image = (x: number): FreeBlock => ({ kind: 'image', ...at(x, 600, 200, 200), picture: { id, alt: 'Plan' } });
    const avec = await app.call('documents.saveTemplateContent', { versionId, baseSha256: lu.sha256, design: presentation([...blocks, image(100), { kind: 'image', ...at(400, 600, 200, 200) }, image(700)]), pictures: [{ id, data: IMAGE }], bindings: [] });
    expect(avec.pictures?.[id]).toBeDefined();
    const fichier = join(env.root, 'modele.pptx');
    await app.call('documents.exportTemplateFile', { versionId: avec.versionId, targetPath: fichier });
    const ecrit = readEntries(fichier, (d) => new Error(d) as never, []);
    expect(ecrit.filter((e) => e.name.startsWith('ppt/media/'))).toHaveLength(1);
    expect(ecrit.find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8').match(/<p:pic>/g)).toHaveLength(2);
  });

  it('un graphique compte les éléments du projet, sans objet incorporé, et une liste vide le dit', async () => {
    const { bindings, row } = liste([], 'risque', ['Statut']);
    const design = presentation([{ kind: 'chart', ...at(100, 200, 700, 500), form: 'column', title: 'Risques par statut', category: row[0]! }]);
    const vide = await produit(design, bindings);
    expect(textes(vide.parts.get('ppt/charts/chart1.xml')!.toString('utf8'))).toEqual(['Risques par statut', 'Nombre', 'Aucun élément', '0']);
    await risques(3);
    const { document } = await app.call('documents.generate', { projectId, templateId: vide.template.id, title: 'Suivant' });
    const targetPath = join(env.root, 'suivant.pptx');
    await app.call('documents.exportNative', { documentId: document.item.id, format: 'original', targetPath } as never);
    const entries = readEntries(targetPath, (d) => new Error(d) as never, []);
    const chart = textes(entries.find((e) => e.name === 'ppt/charts/chart1.xml')!.data.toString('utf8'));
    expect(chart.slice(0, 2)).toEqual(['Risques par statut', 'Nombre']);
    expect(chart.at(-1)).toBe('3');
    expect(entries.filter((e) => /embeddings|customXml/.test(e.name))).toEqual([]);
    // Rien à relire dans un graphique : aucun écart inventé.
    expect((await app.call('documents.divergences', { documentId: document.item.id })).divergences).toEqual([]);
  });

  it('une frise répète son repère pour chaque étape, à des places distinctes', async () => {
    const { bindings, row } = liste([], '@etapes', ['Étape', 'Fin prévue', 'Statut']);
    const { slide, documentId } = await produit(presentation([{ kind: 'timeline', ...at(80, 250, 1440, 300), label: row[0]!, date: row[1]!, detail: row[2]! }]), bindings);
    const items = [...slide.matchAll(/name="Élément de la frise"[\s\S]*?<a:off x="(\d+)"/g)].map((m) => Number(m[1]));
    const phases = (await app.call('methods.get', { key: methodKey, version: (await app.call('methods.list', {})).find((x) => x.key === methodKey && x.status === 'published')!.version })).definition.phases;
    expect(items).toHaveLength(phases.length);
    expect(new Set(items).size).toBe(phases.length);
    expect(textes(slide)).toEqual(expect.arrayContaining(phases.map((p) => p.label)));
    const ids = [...slide.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);
  });

  it('SD-14 : une frise étroite montre moins de repères et ne coupe aucune date', async () => {
    const { bindings, row } = liste([], '@etapes', ['Étape', 'Fin prévue']);
    const { slide } = await produit(presentation([{ kind: 'timeline', ...at(80, 250, 300, 300), label: row[0]!, date: row[1]! }]), bindings);
    const shown = slide.match(/name="Élément de la frise"/g)!.length;
    expect(shown).toBeLessThan(5);
    expect(textes(slide).some((t) => /^et \d+ autres$/.test(t))).toBe(true);
    expect(slide).toContain('lIns="25400"');
  });

  it('une longue frise s’arrête à douze repères et dit combien il en reste', async () => {
    await risques(15);
    const { bindings, row } = liste([], 'risque', ['Titre', 'Statut']);
    const { slide, documentId } = await produit(presentation([{ kind: 'timeline', ...at(80, 250, 1440, 300), label: row[0]!, date: row[1]! }]), bindings);
    expect(slide.match(/name="Élément de la frise"/g)).toHaveLength(12);
    expect(textes(slide)).toContain('et 4 autres');
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);
  });
});

it('un bloc hors de la diapositive ou une donnée tapée à la main est refusé', () => {
  const ok = (b: unknown) => templateDesignSchema.safeParse(presentation([b as FreeBlock])).success;
  expect(ok({ kind: 'text', ...at(0, 0, 1600, 900), text: '', size: 18 })).toBe(true);
  expect(ok({ kind: 'text', ...at(100, 0, 1600, 900), text: '', size: 18 })).toBe(false);
  expect(ok({ kind: 'chart', ...at(0, 0, 400, 400), form: 'pie', title: '', category: 'Statut' })).toBe(false);
});
