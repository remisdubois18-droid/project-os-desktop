/** D-1167 à D-1169 : couleurs et totaux d'une liste dans les fichiers, relus ; couleurs d'un projet effacé. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldValues } from '../../src/core/contracts/entities';
import { ALL_TASKS_LISTS, type ListsLayout } from '../../src/core/ui/layout';
import { PROJECT_VAT } from '../../src/core/vat';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: ReturnType<typeof fakePrinter>;
let projectId: string;
let ids: string[];
let n = 0;
const target = (format: string) => join(env.root, `f-${++n}.${format}`);
const part = (path: string, name: string) => zipEntries(path).find((e) => e.name === name)!.data.toString('utf8');
const make = async (typeKey: string, title: string, fields: FieldValues = {}, to = projectId) => (await app.call('items.create', { projectId: to, typeKey, title, fields })).id;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Couleurs' });
  projectId = (await app.call('projects.create', { name: 'Écrans', code: 'ECR', methodKey: 'builtin.phases' })).id;
  const { project } = await app.call('projects.get', { id: projectId });
  await app.call('projects.update', { id: projectId, rev: project.rev, fields: { [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ttc', [PROJECT_VAT.rate]: 20 } });
  ids = [await make('marche', 'Lot un', { montant_initial: 1200 }), await make('marche', 'Lot deux', { montant_initial: 600 }), await make('marche', 'Lot <trois>')];
});
afterEach(() => env.cleanup());

const looks = () => ({ colors: { legend: [{ color: 'rouge' as const, words: 'Titre contient « <un> »' }, { color: 'vert' as const, words: 'Autre' }], ids: [{ color: 'rouge' as const, ids: [ids[0]!, projectId] }] }, totals: { montant_initial: 'sum' as const, title: 'sum' as const, absente: 'max' as const } });
const exported = (format: 'xlsx' | 'ods' | 'csv' | 'pdf', more: object = looks(), overwrite = target(format)) => app.call('documents.exportView', { projectId, viewKey: 'registre_marches', format, targetPath: overwrite, ...more });

it('une liste de projet : PDF coloré, légende échappée, total en HT', async () => {
  await exported('pdf');
  const { html } = printer.calls[0]!;
  expect(html.match(/<tr class="tint-rouge">/g)).toHaveLength(1);
  expect(html).toContain('<li class="tint-rouge">Rouge : Titre contient « &lt;un&gt; »</li>');
  expect(html).not.toContain('Vert');
  expect(html.replace(/<wbr>|[\s\u00a0\u202f]/g, '')).toMatch(/<trclass="totals">.*Somme:1500€HT/);
  // Sans couleur ni total : la page d'avant.
  await exported('pdf', {});
  expect(printer.calls[1]!.html).not.toMatch(/tint|totals/);
});

it('les classeurs gardent couleurs et totaux sous le tableau ; le .csv ne change pas', async () => {
  const xlsx = await exported('xlsx');
  expect(xlsx.rows).toBe(3);
  const sheet = part(xlsx.path, 'xl/worksheets/sheet1.xml');
  const text = (row: number) => [...(new RegExp(`<row r="${row}"[^>]*>(.*?)</row>`, 's').exec(sheet)?.[1] ?? '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]!.replace(/[\s\u00a0\u202f]/g, ' '));
  expect(text(1)).toContain('Objet du marché');
  expect(text(2)).toContain('Lot un');
  expect(text(6)).toEqual(['Somme : 1 500 € HT']);
  expect(text(8)).toEqual(['Rouge : Titre contient « &lt;un&gt; »']);
  const fills = part(xlsx.path, 'xl/styles.xml');
  expect(fills).toContain('FFFBD9D5');
  const styles = (row: number) => new Set([...new RegExp(`<row r="${row}"[^>]*>(.*?)</row>`, 's').exec(sheet)![1]!.matchAll(/<c r="[A-Z]+\d+"(?: s="(\d+)")?/g)].map((m) => m[1]));
  expect(styles(2).size).toBe(1);
  expect(styles(2)).toEqual(styles(8));
  expect(styles(3)).toEqual(new Set([undefined]));

  const ods = await exported('ods');
  const content = part(ods.path, 'content.xml');
  expect(content).toContain('fo:background-color="#FBD9D5"');
  expect(content.replace(/<text:s[^>]*>|[\s\u00a0\u202f]/g, '')).toContain('Somme:1500€HT');

  const [plain, looked] = [await exported('csv', {}), await exported('csv')];
  expect(readFileSync(looked.path)).toEqual(readFileSync(plain.path));
  await expect(exported('xlsx', { colors: { legend: [{ color: '#f00', words: '' }], ids: [] } })).rejects.toMatchObject({ code: 'VALIDATION' });
});

it('toutes les tâches : colonnes, ordre, couleurs et totaux de la liste', async () => {
  const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
  const a = await make('action', 'Première', { echeance: '2026-12-01' });
  const b = await make('action', 'Seconde', {}, other);
  const sheet = {
    kind: 'tasks' as const,
    projects: [{ projectId, ids: [a] }, { projectId: other, ids: [b] }],
    colors: { legend: [{ color: 'bleu' as const, words: 'Projet est Autre' }], ids: [{ color: 'bleu' as const, ids: [b] }] },
    list: { columns: [{ key: 'title', label: 'Titre' }, { key: 'due', label: 'Échéance' }], order: [b, a] },
  };
  await app.call('documents.exportSheet', { sheet, today: '2026-12-29', format: 'pdf', targetPath: target('pdf') });
  const { html } = printer.calls.at(-1)!;
  expect(html).toMatch(/<tr class="tint-bleu"><td>Seconde<\/td>.*<tr><td>Première<\/td><td>01\/12\/2026<\/td>/s);
  const xlsx = await app.call('documents.exportSheet', { sheet, today: '2026-12-29', format: 'xlsx', targetPath: target('xlsx') });
  expect(part(xlsx.path, 'xl/styles.xml')).toContain('FFDBE7FB');
  expect(part(xlsx.path, 'xl/worksheets/sheet1.xml')).toContain('Bleu : Projet est Autre');
});

it('un projet effacé quitte les couleurs communes ; une couleur qui ne citait que lui part entière', async () => {
  const gone = (await app.call('projects.create', { name: 'À effacer', methodKey: 'builtin.simple' })).id;
  const rule = (color: string, values: string[], more: object[] = []) => ({ color, rules: { match: 'all', groups: [{ match: 'all', rules: [{ field: 'project', op: 'any', values }, ...more] }] } });
  // « ou » : l'autre condition vaut seule, elle reste.
  const either = (...projects: string[][]) => ({ color: 'jaune', rules: { match: 'all', groups: [{ match: 'any', rules: [...projects.map((values) => ({ field: 'project', op: 'any', values })), { field: 'title', op: 'contains', values: ['urgent'] }] }] } });
  const data = { format: 'project-os/ui-lists', version: 1, projectId: ALL_TASKS_LISTS, lists: {}, colors: [rule('rouge', [gone], [{ field: 'title', op: 'contains', values: ['a'] }]), rule('vert', [gone, projectId]), either([gone]), rule('bleu', [projectId])] };
  await app.call('ui.setPreferences', { scope: `lists:${ALL_TASKS_LISTS}`, data: data as unknown as ListsLayout });
  const { project } = await app.call('projects.get', { id: gone });
  await app.call('projects.delete', { id: gone, rev: project.rev });
  await app.call('trash.purgeProject', { projectId: gone, confirmName: project.name });
  const kept = (await app.call('ui.getPreferences')).entries.find((e) => e.scope === `lists:${ALL_TASKS_LISTS}`)!.data as ListsLayout;
  expect(kept.colors).toEqual([rule('vert', [projectId]), either(), rule('bleu', [projectId])]);
});
