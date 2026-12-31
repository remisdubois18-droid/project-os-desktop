/**
 * D-1492 et D-1493 — un document écrit les données comme l'écran : montants avec leurs milliers et leur devise, descriptions mises en
 * forme sans leurs signes. Par l'API réelle, sur la méthode fournie « Méthode par phases » : modèles Word, PowerPoint et Excel,
 * relecture, saisie dans l'éditeur, impression, écart reporté dans la fiche, document produit avant ces décisions.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { stripMarkers } from '../../src/core/documents/pptx-divergence';
import { editDocx, readPart } from '../fixtures/documents/docx-builder';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const METHOD = 'builtin.phases';
const DESCRIPTION = 'Appeler **la commission** avant le *15 janvier*, voir [le plan](https://exemple.fr/plan).\n\n- vérifier les issues\n- compter les extincteurs';
const WRITTEN = 'Appeler la commission avant le 15 janvier, voir le plan (https://exemple.fr/plan).\n\n• vérifier les issues\n• compter les extincteurs';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let actionId: string;
let bindings: Binding[];
const usual = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const src = await app.call('documents.sources', { methodKey: METHOD, typeKey: 'document' });
  const budget = src.scalars.find((s) => s.label.includes('Budget envisagé'))!;
  const list = (typeKey: string, slot: string, labels: Record<string, string>): Binding => {
    const l = src.lists.find((x) => x.typeKey === typeKey)!;
    return { slot, kind: 'list', typeKey, label: l.label, filter: 'all', columns: Object.entries(labels).map(([column, label]) => ({ column, label, source: l.columns.find((c) => c.label === label)!.source })) } as Binding;
  };
  bindings = [
    { slot: 'budget', kind: 'scalar', source: budget.source, label: 'Budget envisagé' } as Binding,
    list('ligne_budgetaire', 'lignes', { objet: 'Objet de la dépense', prevu: 'Montant prévu', paye: 'Montant payé' }),
    list('action', 'actions', { titre: 'Titre', description: 'Description' }),
  ];
  const field = budget.source.split('.').at(-1)!;
  projectId = (await app.call('projects.create', { name: 'Rénovation', code: 'REN', methodKey: METHOD, fields: { [field]: 1250000 } })).id;
  const [prevu, paye] = ['prevu', 'paye'].map((k) => (bindings[1] as Extract<Binding, { kind: 'list' }>).columns.find((c) => c.column === k)!.source.split('.').at(-1)!);
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Gros œuvre', fields: { [prevu!]: 1234942.47, [paye!]: 640230 } });
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Études', fields: { [prevu!]: 86400, [paye!]: 0 } });
  actionId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer la visite', fields: { description: DESCRIPTION } })).id;
});
afterEach(() => env.cleanup());

const WORD = [
  { kind: 'title', text: 'Point' },
  { kind: 'field', label: 'Budget', text: '{{budget}}' },
  { kind: 'table', columns: ['Objet', 'Prévu', 'Payé'], rows: [{ cells: ['{{lignes.objet}}', '{{lignes.prevu}}', '{{lignes.paye}}'] }] },
  { kind: 'table', columns: ['Titre', 'Description'], rows: [{ cells: ['{{actions.titre}}', '{{actions.description}}'] }] },
];
const DECK = {
  kind: 'pptx',
  accent: '1F4E79',
  slides: [
    { kind: 'table', title: 'Budget {{budget}}', columns: ['Objet', 'Prévu', 'Payé'], rows: [['{{lignes.objet}}', '{{lignes.prevu}}', '{{lignes.paye}}']] },
    { kind: 'table', title: 'Actions', columns: ['Titre', 'Description'], rows: [['{{actions.titre}}', '{{actions.description}}']] },
  ],
};
const BOOK = { kind: 'xlsx', accent: '1F4E79', sheets: [{ name: 'Actions', widths: [30, 60], rows: [[{ text: '{{budget}}', look: 'cell' }], [{ text: '{{actions.titre}}', look: 'cell' }, { text: '{{actions.description}}', look: 'cell' }]] }] };

async function produce(format: 'docx' | 'pptx' | 'xlsx') {
  const used = format === 'xlsx' ? bindings.filter((b) => b.slot !== 'lignes') : bindings;
  const t = await app.call('documents.createTemplate', { format, name: `Modèle ${format}`, methodKey: METHOD, typeKey: 'document', bindings: used, ...(format === 'docx' ? { blocks: WORD } : { design: format === 'pptx' ? DECK : BOOK }) } as never);
  const content = await app.call('documents.readTemplateContent', { versionId: t.versions[0]!.id });
  const saved = await app.call('documents.saveTemplateContent', { versionId: content.versionId, baseSha256: content.sha256, bindings: used, ...(format === 'docx' ? { blocks: WORD } : { design: format === 'pptx' ? DECK : BOOK }) } as never);
  await app.call('documents.publishTemplateVersion', { versionId: saved.versionId });
  const g = await app.call('documents.generate', { projectId, templateId: t.id, title: `Point ${format}` });
  return { documentId: g.document.item.id, path: g.document.workingPath! };
}
type Table = Extract<NativeBlock, { kind: 'table' }>;
const tables = (blocks: readonly NativeBlock[]) => blocks.filter((b): b is Table => b.kind === 'table');
const textOf = async (documentId: string) => usual((await app.call('documents.previewFile', { documentId })).paragraphs.join('\n'));
const read = (documentId: string) => app.call('documents.readNative', { documentId });
const descriptionOf = async () => (await app.call('items.get', { id: actionId })).fields.description;

describe('D-1492 : montants', () => {
  it('Word, PowerPoint et Excel les écrivent comme une liste, sans couper le « € » du nombre', async () => {
    const word = await read((await produce('docx')).documentId);
    expect(word.blocks.map((b) => b.kind)).not.toContain('locked');
    expect(word.blocks.find((b) => b.kind === 'field')).toMatchObject({ label: 'Budget', text: expect.stringMatching(/^1\s250\s000\s€$/) as string });
    const cells = tables(word.blocks)[0]!.rows.map((r) => r.cells);
    // Un montant de la colonne a des centimes : tous en montrent.
    expect(cells.map((r) => r.map(usual))).toEqual([['Gros œuvre', '1 234 942,47 €', '640 230 €'], ['Études', '86 400,00 €', '0 €']]);
    expect(cells.flat().filter((c) => c.includes('€') && /\d €| \d/.test(c))).toEqual([]);

    const deck = usual(stripMarkers(readZipPart((await produce('pptx')).path, 'ppt/slides/slide1.xml')).replace(/<[^>]+>/g, '|'));
    for (const t of ['1 250 000 €', '1 234 942,47 €', '86 400,00 €']) expect(deck).toContain(`|${t}|`);
    expect(await textOf((await produce('xlsx')).documentId)).toContain('1 250 000 €');
  });

  it('un montant corrigé dans le document revient dans la fiche ; une régénération ne montre aucun écart', async () => {
    const { documentId, path } = await produce('docx');
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);
    const xml = readPart(path);
    const amount = /86[\s\u00a0\u202f]400,00[\s\u00a0\u202f]€/.exec(xml)![0];
    editDocx(path, (x) => x.replace(amount, '90 000,50 €'));
    await app.call('documents.syncExternal', { projectId });
    const d = await app.call('documents.divergences', { documentId });
    expect(d.divergences).toHaveLength(1);
    expect(d.divergences[0]).toMatchObject({ kind: 'document_changed', documentValue: '90 000,50 €', applicable: true });
    const after = await app.call('documents.applyDivergence', { documentId, versionId: d.versionId, key: d.divergences[0]!.key });
    expect(after.divergences.divergences).toEqual([]);
    const lines = await app.call('items.list', { projectId, typeKeys: ['ligne_budgetaire'] });
    expect(lines.some((i) => Object.values(i.fields).includes(90000.5))).toBe(true);
  });
});

describe('D-1493 : descriptions', () => {
  it('Word garde le gras et l’italique, la page reste modifiable et s’imprime de même', async () => {
    const { documentId, path } = await produce('docx');
    expect(readPart(path)).not.toMatch(/\*\*|\]\(/);
    const doc = await read(documentId);
    expect(doc.blocks.map((b) => b.kind)).not.toContain('locked');
    const row = tables(doc.blocks)[1]!.rows[0]!;
    expect(row.cells).toEqual(['Préparer la visite', WRITTEN]);
    expect(row.links[1]![0]!.spans!.filter((s) => s.kind !== 'text')).toEqual([{ kind: 'strong', text: 'la commission' }, { kind: 'em', text: '15 janvier' }]);

    // Un mot changé dans l'éditeur : le reste garde sa mise en forme, et la valeur reste reliée.
    const at = doc.blocks.indexOf(tables(doc.blocks)[1]!);
    const edits: NativeEditBlock[] = doc.blocks.map((_, from) => ({ kind: 'keep', from }));
    const t = tables(doc.blocks)[1]!;
    edits[at] = { kind: 'table', from: at, columns: t.columns, rows: [{ from: 0, cells: [row.cells[0]!, WRITTEN.replace('15 janvier', '20 janvier')] }] };
    await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const saved = tables((await read(documentId)).blocks)[1]!.rows[0]!;
    expect(saved.links[1]![0]!.spans!.filter((s) => s.kind !== 'text')).toEqual([{ kind: 'strong', text: 'la commission' }, { kind: 'em', text: '20 janvier' }]);

    await app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'point.pdf') });
    expect(printer.calls.at(-1)!.html).toContain('<strong>la commission</strong>');
    expect(printer.calls.at(-1)!.html).toContain('<em>20 janvier</em>');
    await app.call('documents.exportNative', { documentId, format: 'html', targetPath: join(env.root, 'point.html') });
  });

  it('PowerPoint garde la mise en forme, Excel et la recherche écrivent le texte sans signe', async () => {
    const deck = await produce('pptx');
    const slide = stripMarkers(readZipPart(deck.path, 'ppt/slides/slide2.xml'));
    expect(slide).toMatch(/<a:rPr[^>]* b="1"[^>]*>(?:(?!<\/a:r>).)*la commission<\/a:t>/s);
    expect(slide).toMatch(/<a:rPr[^>]* i="1"[^>]*>(?:(?!<\/a:r>).)*15 janvier<\/a:t>/s);
    expect(slide).not.toMatch(/\*\*|\]\(/);
    expect((await app.call('documents.divergences', { documentId: deck.documentId })).divergences).toEqual([]);
    const book = await produce('xlsx');
    expect(await textOf(book.documentId)).toContain(WRITTEN.split('\n')[0]!);
    expect(await textOf(book.documentId)).not.toMatch(/\*\*|\]\(/);
  });

  it('une ligne changée dans Word revient dans la fiche, le reste de la description garde sa mise en forme', async () => {
    const { documentId, path } = await produce('docx');
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);
    editDocx(path, (x) => x.replace('• compter les extincteurs', '• compter les extincteurs et les vérifier'));
    await app.call('documents.syncExternal', { projectId });
    const d = await app.call('documents.divergences', { documentId });
    expect(d.divergences.map((x) => [x.kind, x.applicable])).toEqual([['document_changed', true]]);
    const after = await app.call('documents.applyDivergence', { documentId, versionId: d.versionId, key: d.divergences[0]!.key });
    expect(after.divergences.divergences).toEqual([]);
    expect(await descriptionOf()).toBe(DESCRIPTION.replace('extincteurs', 'extincteurs et les vérifier'));
  });

  it('une ligne ajoutée avec un tiret ou une étoile ne retire rien aux autres, et l’écart se ferme', async () => {
    const { documentId, path } = await produce('docx');
    const line = '• compter les extincteurs';
    for (const typed of ['- prévenir l’accueil', 'compter 3 * 4 * 2 m']) {
      editDocx(path, (x) => x.replace(/(• compter les extincteurs<\/w:t>)/, `$1<w:br/><w:t xml:space="preserve">${typed}</w:t>`));
      await app.call('documents.syncExternal', { projectId });
      const d = await app.call('documents.divergences', { documentId });
      expect(d.divergences, typed).toHaveLength(1);
      expect(d.divergences[0]!.documentValue).toContain(line);
      expect((await app.call('documents.applyDivergence', { documentId, versionId: d.versionId, key: d.divergences[0]!.key })).divergences.divergences).toEqual([]);
    }
    expect(await descriptionOf()).toBe(`${DESCRIPTION}\ncompter 3 * 4 * 2 m\n- prévenir l’accueil`);
  });

  it('« Mettre à jour depuis les données » prend le texte et la mise en forme de la donnée', async () => {
    const { documentId } = await produce('docx');
    const doc = await read(documentId);
    const at = doc.blocks.indexOf(tables(doc.blocks)[1]!);
    const save = (text: string, version: number, cell: string) => {
      const edits: NativeEditBlock[] = doc.blocks.map((_, from) => ({ kind: 'keep', from }));
      edits[at] = { kind: 'table', from: at, columns: ['Titre', 'Description'], rows: [{ from: 0, cells: [cell, text] }] };
      return app.call('documents.saveNativeVersion', { documentId, baseVersion: version, blocks: edits });
    };
    const forms = async () => tables((await read(documentId)).blocks)[1]!.rows[0]!.links[1]![0]!.spans!.filter((s) => s.kind !== 'text');
    const it0 = await app.call('items.get', { id: actionId });
    await app.call('items.update', { id: actionId, rev: it0.rev, fields: { description: 'Rien de pressé : **appeler** *lundi*' } });
    await save('Rien de pressé : appeler lundi', 1, 'Préparer la visite');
    expect(await forms()).toEqual([{ kind: 'strong', text: 'appeler' }, { kind: 'em', text: 'lundi' }]);
    // Deux mots changés à la main dans un même enregistrement.
    await save('Rien de très pressé : appeler vite lundi', 2, 'Préparer la visite');
    expect(await forms()).toEqual([{ kind: 'strong', text: 'appeler' }, { kind: 'em', text: 'lundi' }]);
  });

  it('un document produit avant, avec ses signes, ne montre aucun écart ; sa valeur changée revient telle quelle', async () => {
    const { documentId, path } = await produce('docx');
    // Ce que la 0.10.12 écrivait : le texte et ses signes, dans un seul passage.
    const db = app.requireSession().db;
    db.exec('DROP TRIGGER IF EXISTS document_versions_no_update');
    const row = db.get<{ id: string; reference_values: string }>('SELECT id, reference_values FROM document_versions WHERE document_id = ? AND version = 1', documentId)!;
    const values = JSON.parse(row.reference_values) as Record<string, { text: string }>;
    const key = Object.keys(values).find((k) => k.endsWith('.description'))!;
    values[key]!.text = DESCRIPTION;
    db.run('UPDATE document_versions SET reference_values = ? WHERE id = ?', JSON.stringify(values), row.id);
    const old = (text: string) => (x: string) => {
      const run = `<w:r><w:t xml:space="preserve">${text.split('\n').join('</w:t><w:br/><w:t xml:space="preserve">')}</w:t></w:r>`;
      return x.replace(/(<w:tag w:val="pos:actions\[[^"]*description"\/>(?:(?!<w:sdtContent>).)*<w:sdtContent>).*?(<\/w:sdtContent>)/s, `$1${run}$2`);
    };
    editDocx(path, old(DESCRIPTION));
    await app.call('documents.syncExternal', { projectId });
    expect((await app.call('documents.divergences', { documentId })).divergences).toEqual([]);
    editDocx(path, old(DESCRIPTION.replace('la commission', 'le jury')));
    await app.call('documents.syncExternal', { projectId });
    const d = await app.call('documents.divergences', { documentId });
    expect(d.divergences).toHaveLength(1);
    await app.call('documents.applyDivergence', { documentId, versionId: d.versionId, key: d.divergences[0]!.key });
    expect(await descriptionOf()).toBe(DESCRIPTION.replace('la commission', 'le jury'));
  });
});
