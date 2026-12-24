/**
 * TL3C-EXPORT-VUES, étape 1 — `documents.exportView` avec `itemIds` pour une vue de CHAQUE sorte (Kanban, Calendrier, Planning) :
 * le serveur de TL3B est inchangé ; ces essais prouvent que le croisement ne dépend ni de la sorte de vue ni de la Liste.
 * Ils sont VERTS D'EMBLÉE (aucun code serveur n'a changé dans ce lot) : ils ne sont pas présentés comme rouges.
 * Rien ne dépend du jour ni de la date du jour (dates fixes dans le passé ou le futur lointain, aucune date relative).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { exportView } from '../../src/backend/modules/documents/export-view';
import type { ModuleContext } from '../../src/backend/modules/types';
import { EXPORT_IDS_MAX } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { parseCsv } from '../../src/core/imports/csv';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewTable } from '../../src/core/domain/view-table';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let otherProjectItem: string;
const ids: Record<string, string> = {};

const KINDS = ['kanban', 'calendar', 'timeline'] as const;
const viewKeyOf = (k: (typeof KINDS)[number]) => `vue_${k}`;

function method(): MethodDefinition {
  const def = noteMethod();
  for (const kind of KINDS) def.views.push({ key: viewKeyOf(kind), label: `Vue ${kind}`, kind, typeKeys: ['action'], columns: ['ref', 'title', 'state'] });
  def.views.push({ key: 'vue_deux_types', label: 'Liste deux types', kind: 'list', typeKeys: ['action', 'note'], columns: ['ref', 'title', 'state'] });
  return def;
}

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  const other = (await app.call('projects.create', { name: 'Autre projet', code: 'OTH', methodKey: NOTE_METHOD_KEY })).id;
  const mk = async (key: string, typeKey: string, title: string, fields: Record<string, string> = {}) => {
    ids[key] = (await app.call('items.create', { projectId, typeKey, title, fields })).id;
  };
  await mk('a', 'action', 'Recenser les besoins', { echeance: '2031-10-15' });
  await mk('b', 'action', 'Rédiger le cahier');
  await mk('c', 'action', 'Planifier la recette', { echeance: '2031-12-01' });
  await mk('d', 'action', 'Valider le périmètre');
  await mk('n', 'note', 'Note de cadrage');
  otherProjectItem = (await app.call('items.create', { projectId: other, typeKey: 'action', title: 'Secret ailleurs', fields: {} })).id;
});
afterEach(() => env.cleanup());

const csvOf = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
const part = (file: string, name: string) => zipEntries(file).find((e) => e.name === name)!.data.toString('utf8');
const htmlWithoutDate = (html: string) => html.replace(/Produit par Project OS[^<]*/g, 'PIED');
const run = (viewKey: string, name: string, itemIds?: unknown, format = 'csv') =>
  app.call('documents.exportView', { projectId, viewKey, format, targetPath: join(env.root, name), ...(itemIds !== undefined ? { itemIds } : {}) } as never);
const written = () => readdirSync(env.root).filter((n) => n.endsWith('.csv') || n.includes('.part') || n.includes('project-os-tmp'));

async function expected(viewKey: string, only?: readonly string[]) {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const view = def.views.find((v) => v.key === viewKey)!;
  let items = await app.call('items.list', { projectId, typeKeys: view.typeKeys });
  if (only) items = items.filter((i) => only.includes(i.id));
  const t = viewTable(def, view, items, DEFAULT_VIEW_TABLE_OPTIONS, null);
  return [t.columns.map((c) => c.label), ...t.rows.map((r) => r.cells)];
}

for (const kind of KINDS) {
  const viewKey = viewKeyOf(kind);
  describe(`vue ${kind}`, () => {
    it('un sous-ensemble : le fichier est la table de la vue sur ces lignes, rangée par référence (P4), dans le désordre demandé', async () => {
      const shown = [ids.d!, ids.a!, ids.c!];
      const r = await run(viewKey, `${kind}-sub.csv`, shown);
      expect(r.rows).toBe(3);
      const got = csvOf(join(env.root, `${kind}-sub.csv`));
      expect(got).toEqual(await expected(viewKey, shown));
      const refs = got.slice(1).map((row) => Number(row[0]!.replace(/\D/g, '')));
      expect(refs).toEqual([...refs].sort((x, y) => x - y));
    });

    it('toutes les lignes demandées : fichier identique à celui sans `itemIds` (CSV à l’octet, xlsx, ods, document remis à l’imprimeur)', async () => {
      const every = [ids.a!, ids.b!, ids.c!, ids.d!];
      await run(viewKey, `${kind}-sans.csv`);
      await run(viewKey, `${kind}-avec.csv`, every);
      expect(readFileSync(join(env.root, `${kind}-avec.csv`)).equals(readFileSync(join(env.root, `${kind}-sans.csv`)))).toBe(true);
      await run(viewKey, `${kind}-1.xlsx`, undefined, 'xlsx');
      await run(viewKey, `${kind}-2.xlsx`, every, 'xlsx');
      expect(part(join(env.root, `${kind}-2.xlsx`), 'xl/worksheets/sheet1.xml')).toBe(part(join(env.root, `${kind}-1.xlsx`), 'xl/worksheets/sheet1.xml'));
      await run(viewKey, `${kind}-1.ods`, undefined, 'ods');
      await run(viewKey, `${kind}-2.ods`, every, 'ods');
      expect(part(join(env.root, `${kind}-2.ods`), 'content.xml')).toBe(part(join(env.root, `${kind}-1.ods`), 'content.xml'));
      await run(viewKey, `${kind}-1.pdf`, undefined, 'pdf');
      await run(viewKey, `${kind}-2.pdf`, every, 'pdf');
      expect(htmlWithoutDate(printer.calls[1]!.html)).toBe(htmlWithoutDate(printer.calls[0]!.html));
    });

    it('un identifiant d’un autre type, d’un autre projet ou inventé est ignoré ; une ligne sans date reste exportée', async () => {
      const r = await run(viewKey, `${kind}-ign.csv`, [ids.b!, ids.n!, otherProjectItem, 'inconnu', '../x', '__proto__']);
      expect(r.rows).toBe(1);
      const text = readFileSync(join(env.root, `${kind}-ign.csv`), 'utf8');
      expect(text).toContain('Rédiger le cahier');
      for (const s of ['Note de cadrage', 'Secret ailleurs']) expect(text).not.toContain(s);
    });

    it('formes hostiles : refus VALIDATION en entier, aucun fichier', async () => {
      const bad: unknown[] = [[], [ids.a!, ''], [ids.a!, 'x'.repeat(65)], [ids.a!, 12], [ids.a!, { id: ids.a }], [ids.a!, [ids.a]], [ids.a!, null], ids.a];
      for (const value of bad) await expect(run(viewKey, `${kind}-bad.csv`, value)).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(written()).toEqual([]);
    });

    it('un élément supprimé est ignoré ; zéro ligne après croisement : « Aucune ligne à exporter. », ni fichier ni .part', async () => {
      const t = await app.call('items.get', { id: ids.d! });
      await app.call('items.delete', { id: t.id, rev: t.rev } as never);
      expect((await run(viewKey, `${kind}-del.csv`, [ids.a!, ids.d!])).rows).toBe(1);
      await expect(run(viewKey, `${kind}-zero.csv`, [ids.d!, otherProjectItem])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucune ligne à exporter.' });
      expect(existsSync(join(env.root, `${kind}-zero.csv`))).toBe(false);
      expect(readdirSync(env.root).filter((n) => n.includes('zero') || n.includes('project-os-tmp'))).toEqual([]);
    });

    it('aucune écriture dans le projet : l’historique est identique avant et après', async () => {
      const count = async () => (await app.call('history.list', { projectId } as never)).length;
      const before = await count();
      await run(viewKey, `${kind}-w.csv`, [ids.a!]);
      await run(viewKey, `${kind}-w2.csv`);
      expect(await count()).toBe(before);
    });
  });
}

describe('vue à plusieurs types', () => {
  it('le sous-ensemble garde l’ordre par référence, les deux types sont lus', async () => {
    await run('vue_deux_types', 'deux.csv', [ids.n!, ids.b!]);
    const rows = csvOf(join(env.root, 'deux.csv')).slice(1);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r[1]).sort()).toEqual(['Note de cadrage', 'Rédiger le cahier']);
  });
});

describe('bornes', () => {
  it('EXPORT_IDS_MAX identifiants dont un seul connu : accepté', async () => {
    const list = [ids.a!, ...Array.from({ length: EXPORT_IDS_MAX - 1 }, (_, i) => `id-${i}`)];
    expect((await run(viewKeyOf('kanban'), 'borne.csv', list)).rows).toBe(1);
    await expect(run(viewKeyOf('kanban'), 'trop.csv', [...list, 'de-trop'])).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('statut du projet (constaté, jamais décidé à la place du propriétaire)', () => {
  it('projet clôturé puis archivé : l’export est une lecture, il réussit comme avant', async () => {
    const before = await run(viewKeyOf('calendar'), 'actif.csv', [ids.a!, ids.c!]);
    const p = await app.call('projects.get', { id: projectId });
    const closed = await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const afterClose = await run(viewKeyOf('calendar'), 'clos.csv', [ids.a!, ids.c!]).catch((e: unknown) => e);
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    const afterArchive = await run(viewKeyOf('calendar'), 'archive.csv', [ids.a!, ids.c!]).catch((e: unknown) => e);
    // Le constat est écrit dans la fiche : si l'un des deux refuse, l'essai le dit au lieu de passer en silence.
    expect(before.rows).toBe(2);
    expect({ clos: (afterClose as { rows?: number }).rows ?? String(afterClose), archive: (afterArchive as { rows?: number }).rows ?? String(afterArchive) }).toEqual({ clos: 2, archive: 2 });
  });
});

describe('lecture partielle servie par `items.list` (copie partielle simulée), sur une vue de chaque sorte', () => {
  async function partialCtx(readable: string[]) {
    const detail = await app.call('projects.get', { id: projectId });
    const full = await app.call('items.list', { projectId, typeKeys: ['action', 'note'] });
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') }, projects: app.requireSession().projects, items: { requireWhole: () => undefined } }),
      app: {
        call: async (method: string) => {
          calls.push(method);
          if (method === 'projects.get') return detail;
          if (method === 'items.list') return full.filter((i) => readable.includes(i.id));
          if (method === 'projects.columnValues') return {};
          throw new Error(`appel inattendu ${method}`);
        },
      },
      print: { htmlToPdf: async () => new Uint8Array() },
    } as unknown as ModuleContext;
    return { ctx, calls };
  }
  for (const kind of KINDS) {
    it(`${kind} : aucune ligne non lue ne sort, le nombre rendu est celui des lignes lues, le fichier est celui d’un export sans choix du même compte`, async () => {
      const { ctx, calls } = await partialCtx([ids.a!]);
      const base = { projectId, viewKey: viewKeyOf(kind), format: 'csv' } as const;
      const r = await exportView(ctx, { ...base, targetPath: join(env.root, `p-${kind}.csv`), itemIds: [ids.a!, ids.b!, ids.c!, ids.d!] } as never);
      await exportView(ctx, { ...base, targetPath: join(env.root, `p-${kind}-sans.csv`) } as never);
      const text = readFileSync(join(env.root, `p-${kind}.csv`), 'utf8');
      expect(r.rows).toBe(1);
      expect(text).toContain('Recenser les besoins');
      for (const secret of ['Rédiger le cahier', 'Planifier la recette', 'Valider le périmètre']) expect(text).not.toContain(secret);
      expect(readFileSync(join(env.root, `p-${kind}.csv`)).equals(readFileSync(join(env.root, `p-${kind}-sans.csv`)))).toBe(true);
      expect(calls.filter((m) => m !== 'projects.get' && m !== 'items.list' && m !== 'projects.columnValues')).toEqual([]);
    });
  }
});
