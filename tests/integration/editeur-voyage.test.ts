/**
 * EDITEUR, étape 6 (UC-16, UC-42) — une description avec `++souligné++` et un lien voyage sans transformation : fichier du projet
 * signé (à l'octet près, second poste), export de la Liste (CSV, classeur), document produit. Les marques sont gardées (P6). La
 * recherche lit le texte avec ses marques : constat écrit ici, aucun changement de la recherche (demande au journal de la fiche).
 * Postes simulés (deux applications dans un même processus) ; aucun essai ne dépend du jour.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { parseRichText } from '../../src/core/domain/rich-text';
import { parseCsv } from '../../src/core/imports/csv';
import { readSheet } from '../../src/core/imports/xlsx';
import { canonicalMarks } from '../../src/renderer/components/rich-editor/marks-text';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { METHOD_KEY, poste, signerOf, testEnv, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
/** Tel que l'éditeur l'écrit : texte canonique, adresses normalisées. */
const TEXT =
  '## Objet ++net++\n\nUn **point**, du ++souligné++ et un [lien vers le site](https://exemple.fr/page?a=1&b=2#ancre)\n\n' +
  '- [écrire à l’équipe](mailto:equipe@structure.example)\n- [intranet](http://intranet.structure.example/)\n\nC++ et i++ ; [x](javascript:alert(1))';
let env: TestEnv;
afterEach(() => env?.cleanup());

describe('le texte de l’essai est bien celui que l’éditeur écrit', () => {
  it('canonique, avec trois liens et deux soulignés', () => {
    expect(canonicalMarks(TEXT)).toBe(TEXT);
    const json = JSON.stringify(parseRichText(TEXT));
    expect(json.match(/"kind":"link"/g)).toHaveLength(3);
    expect(json.match(/"kind":"u"/g)).toHaveLength(2);
  });
});

describe('fichier du projet signé et autre poste', () => {
  it('la description traverse le fichier signé et ressort égale à l’octet chez le second poste', async () => {
    env = testEnv();
    const paul = await poste(env, 'Paul');
    const marie = await poste(env, 'Marie');
    await call(paul.app, 'projectfile.createSigner', {});
    const project = await call(paul.app, 'projects.create', { name: 'Texte riche', code: 'RCH', methodKey: METHOD_KEY });
    const card = await call(paul.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Carte décrite', fields: { description: TEXT } });
    const stored = (await call(paul.app, 'items.get', { id: card.id })).fields.description as string;
    expect(stored).toBe(TEXT);
    const out = join(env.root, 'recus');
    mkdirSync(out, { recursive: true });
    const file = join(out, 'riche.posprojet');
    await call(paul.app, 'projectfile.build', { projectId: project.id, filePath: file, plain: true });
    await call(marie.app, 'projectfile.recognize', { filePath: file, name: 'Paul' });
    const sha = (await call(marie.app, 'projectfile.inspect', { filePath: file })).bodySha256;
    await call(marie.app, 'projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint: await signerOf(marie.app, file) } });
    const atMarie = (await call(marie.app, 'items.get', { id: card.id })).fields.description as string;
    expect(Buffer.from(atMarie, 'utf8').equals(Buffer.from(TEXT, 'utf8'))).toBe(true);
  }, 120_000);
});

const VIEW = 'actions_detail';
async function exportsApp() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  def.views.push({ key: VIEW, label: 'Actions détaillées', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'Export riche', code: 'EXP', methodKey: NOTE_METHOD_KEY })).id as string;
  return { app, projectId };
}
const csvRows = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);

describe('export de la Liste (P6 : les marques restent)', () => {
  it('CSV : souligné et lien lisibles ; une description qui commence par « ++ » reçoit l’apostrophe de protection', async () => {
    const { app, projectId } = await exportsApp();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Avec marques', fields: { description: TEXT } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Commence par un souligné', fields: { description: '++important++ puis [site](https://exemple.fr/)' } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Commence par un lien', fields: { description: '[site](https://exemple.fr/) puis ++important++' } });
    const target = join(env.root, 'riche.csv');
    await app.call('documents.exportView', { projectId, viewKey: VIEW, format: 'csv', targetPath: target });
    const byTitle = Object.fromEntries(csvRows(target).slice(1).map((r) => [r[1], r[2]]));
    expect(byTitle['Avec marques']).toBe(TEXT);
    // `+` en tête de cellule : apostrophe de protection contre les formules des tableurs (`csv.ts`), dite au guide.
    expect(byTitle['Commence par un souligné']).toBe("'++important++ puis [site](https://exemple.fr/)");
    expect(byTitle['Commence par un lien']).toBe('[site](https://exemple.fr/) puis ++important++');
  });

  it('classeur : souligné et lien lisibles, marques gardées', async () => {
    const { app, projectId } = await exportsApp();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Avec marques', fields: { description: TEXT } });
    const target = join(env.root, 'riche.xlsx');
    await app.call('documents.exportView', { projectId, viewKey: VIEW, format: 'xlsx', targetPath: target });
    const sheet = zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    const rows = readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
    const byTitle = Object.fromEntries(rows.slice(1).map((r) => [r[1], r[2] ?? '']));
    expect(byTitle['Avec marques']).toBe(TEXT);
    // Aucun lien de classeur n'est fabriqué : l'adresse est du texte de cellule.
    expect(zipEntries(target).some((e) => /hyperlink/i.test(e.data.toString('utf8')))).toBe(false);
  });
});

describe('document produit', () => {
  it('un champ texte long entre dans le document avec ses marques ; le lien y est du texte, pas un lien cliquable', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const def = noteMethod();
    const note = def.objectTypes.find((t) => t.key === 'note')!;
    note.fields = [...note.fields, { key: 'notes', label: 'Notes', type: 'longtext' }];
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'Doc riche', code: 'DOC', methodKey: NOTE_METHOD_KEY })).id as string;
    const src = writeDocx(join(env.root, 'Note.docx'), [p('Notes : {{notes}}'), '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'].join(''), 'En-tête');
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const bindings = [{ slot: 'notes', kind: 'scalar', source: 'doc.fields.notes', label: 'Note — Notes' }] as Binding[];
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    const templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id as string;
    const value = '++souligné++ et [le site](https://exemple.fr/page?a=1&b=2)';
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Note riche', fields: { notes: value } });
    expect(g.document.item.fields.notes).toBe(value);
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('++souligné++ et [le site](https://exemple.fr/page?a=1&amp;b=2)');
    expect(xml).not.toMatch(/w:hyperlink|HYPERLINK/);
  }, 60_000);
});

describe('recherche : constat (aucun changement de la recherche)', () => {
  it('le texte est lu avec ses marques : marques et adresse dans l’extrait, mot coupé par une marque non trouvé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Recherche', methodKey: 'builtin.simple' });
    // Exemple VALIDE d'un mot coupé par une marque : `**ré**union` est du gras sur « ré » (`ré++union++` n'est PAS un souligné :
    // `++` collé à une lettre reste du texte, voir la grammaire).
    const description = 'Préparer la **ré**union avec ++Jean++ Dupont et le [prestataire](https://fournisseur.example/contrat) demain';
    const cut = (await import('../../src/core/domain/rich-text')).parseRichText(description)[0]!;
    expect(cut.kind === 'paragraph' && cut.spans.map((s) => s.kind)).toEqual(['text', 'strong', 'text', 'u', 'text', 'link', 'text']);
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte cherchée', fields: { description } });
    // Témoin : la même phrase sans marque. Elle prouve que « réunion » se trouve quand aucune marque ne coupe le mot.
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte témoin', fields: { description: 'Préparer la réunion avec Jean Dupont demain' } });
    const run = (query: string): Promise<SearchResult> => app.call('search.run', { query }) as Promise<SearchResult>;
    const titles = (r: SearchResult): string[] => r.hits.map((h) => h.title).sort();
    // Constat 1 : les marques et l'adresse sont visibles dans l'extrait.
    const found = await run('prestataire');
    expect(found.hits).toHaveLength(1);
    expect(found.hits[0]!.snippet).toContain('**ré**union');
    expect(found.hits[0]!.snippet).toContain('[prestataire](https://fournisseur.example/contrat)');
    // Constat 2 : l'adresse d'un lien se trouve par un de ses morceaux.
    expect((await run('fournisseur')).hits).toHaveLength(1);
    // Constat 3 (limite connue EDITEUR-D4, demande E5 à la recherche) : un mot coupé par une marque n'est pas trouvé sous sa forme
    // entière ; seule la carte témoin, sans marque, l'est.
    const reunion = await run('réunion');
    expect(reunion.hits).toHaveLength(1);
    expect(titles(reunion)).toEqual(['Carte témoin']);
  });
});
