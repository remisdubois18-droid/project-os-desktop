/**
 * documents-29 (relecture de la version 2) : un total de la méthode (D-611) se choisit comme donnée d'un modèle de document, pour le
 * document et pour chaque ligne d'une liste. Il se lit : rien ne se reporte vers lui.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateBindings } from '../../src/core/documents/sources';
import { editDocx, p, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { methodeTotaux } from '../fixtures/totaux';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let actionId: string;

const method = (): MethodDefinition => {
  const def = methodeTotaux();
  def.objectTypes.push({
    key: 'compte', label: 'Compte rendu', pluralLabel: 'Comptes rendus', refPrefix: 'D', traits: ['document'], fields: [],
    rollups: [
      { key: 'total', label: 'Total des actions', typeKey: 'action', via: 'links', op: 'sum', field: 'cout' },
      { key: 'part', label: 'Part terminée', typeKey: 'action', via: 'links', op: 'done' },
    ],
  });
  return def;
};
const row = (cells: string[]) => `<w:tr>${cells.map((c) => `<w:tc>${p(c)}</w:tc>`).join('')}</w:tr>`;
const BINDINGS: Binding[] = [
  { slot: 'total', kind: 'scalar', source: 'rollup.total', label: 'Compte rendu — Total des actions' },
  { slot: 'part', kind: 'scalar', source: 'rollup.part', label: 'Compte rendu — Part terminée' },
  { slot: 'lots', kind: 'list', typeKey: 'lot', label: 'Lots', filter: 'all', columns: [{ column: 'titre', source: 'title', label: 'Titre' }, { column: 'budget', source: 'rollup.budget', label: 'Budget des actions' }] },
];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Chantier', code: 'CH', methodKey: 'essai.totaux' })).id;
  const lot = await app.call('items.create', { projectId, typeKey: 'lot', title: 'Lot 1' });
  await app.call('items.create', { projectId, typeKey: 'lot', title: 'Lot vide' });
  actionId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'A', fields: { lot: lot.id, cout: 1200.5 } })).id;
  const body = [p('Total : {{total}}'), p('Fait : {{part}}'), `<w:tbl>${row(['Lot', 'Budget'])}${row(['{{lots.titre}}', '{{lots.budget}}'])}</w:tbl>`].join('');
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'modele.docx'), body, 'Entête'), name: 'Compte', methodKey: 'essai.totaux', typeKey: 'compte' });
  templateId = t.id;
  const versionId = t.versions[0]!.id;
  const catalog = await app.call('documents.sources', { methodKey: 'essai.totaux', typeKey: 'compte' });
  expect(catalog.scalars).toContainEqual({ source: 'rollup.total', label: 'Compte rendu — Total des actions', group: 'Compte rendu' });
  expect(catalog.lists.find((l) => l.typeKey === 'lot')!.columns).toContainEqual({ source: 'rollup.budget', label: 'Budget des actions', group: 'Lot' });
  await app.call('documents.setBindings', { versionId, bindings: BINDINGS });
  await app.call('documents.publishTemplateVersion', { versionId });
});
afterEach(() => env.cleanup());

const text = async (documentId: string) => {
  const versions = (await app.call('documents.get', { documentId })).versions;
  return JSON.stringify((await app.call('documents.readNative', { documentId, versionId: versions.at(-1)!.id })).blocks).replace(/[\u202f\u00a0]/g, ' ');
};

describe('documents-29 : totaux de la méthode dans un document', () => {
  it('écrits comme dans la fiche et les listes, puis repris à la régénération', async () => {
    const id = (await app.call('documents.generate', { projectId, templateId, title: 'Compte 1' })).document.item.id;
    const first = await text(id);
    expect(first).toContain('1 200,50 €');
    // Le document vient d'être créé : aucune action ne lui est encore reliée.
    expect(first).toContain('À compléter : total des actions');
    await app.call('links.create', { projectId, fromId: id, toId: actionId, kind: 'relates' });
    await app.call('documents.generate', { projectId, templateId, title: 'Compte 1', documentId: id });
    const second = await text(id);
    expect(second).toMatch(/Total : [^"]*1 200,50 €/);
    expect(second).toContain('0 % (0 sur 1)');
  });

  it('un total changé dans le fichier est dit, sans se reporter dans une donnée', async () => {
    const id = (await app.call('documents.generate', { projectId, templateId, title: 'Compte 1' })).document.item.id;
    await app.call('links.create', { projectId, fromId: id, toId: actionId, kind: 'relates' });
    await app.call('documents.generate', { projectId, templateId, title: 'Compte 1', documentId: id });
    const open = await app.call('documents.pathToOpen', { documentId: id });
    editDocx(open.path, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:total', '9 €') : x));
    await app.call('documents.syncExternal', { documentId: id });
    const r = await app.call('documents.divergences', { documentId: id });
    const total = r.divergences.find((d) => d.slot === 'total')!;
    expect(total).toMatchObject({ kind: 'document_changed', applicable: false, notApplicableReason: 'Un total se calcule : modifiez les éléments qu’il compte.' });
  });

  it('un total retiré de la méthode bloque la publication, avec son nom', () => {
    const def = method();
    const compte = def.objectTypes.find((t) => t.key === 'compte')!;
    compte.rollups = [{ ...compte.rollups![0]!, key: 'total_2' }];
    const slots = [{ slot: 'total', kind: 'scalar' as const, columns: [] }, { slot: 'part', kind: 'scalar' as const, columns: [] }];
    const issues = validateBindings(BINDINGS.slice(0, 2), slots as never, { def, docTypeKey: 'compte' });
    expect(issues.map((i) => i.message)).toEqual([
      '« total » : le total « Total des actions » du type « Compte rendu » n’existe plus dans la méthode « Essai des totaux » (version 1.0.0). Un total de même nom existe : « Total des actions ».',
      '« part » : le total « Part terminée » du type « Compte rendu » n’existe plus dans la méthode « Essai des totaux » (version 1.0.0).',
    ]);
    expect(issues[0]!.suggestion).toEqual({ source: 'rollup.total_2', label: 'Total des actions' });
  });
});
