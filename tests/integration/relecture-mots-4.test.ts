/**
 * Relecture, défaut mots-4 (UC-16) : « Exporter… » du Planning et du Calendrier écrivait un fichier sans aucune date ni responsable (« Réf. ; Titre ;
 * Statut »). Méthode simple, dont ces vues ne règlent aucune colonne. Dates écrites à la main, en 2031.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { parseCsv } from '../../src/core/imports/csv';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const ids: Record<string, string> = {};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const add = async (key: string, typeKey: string, title: string, fields: Record<string, string>, parentId?: string) => {
  ids[key] = (await app.call('items.create', { projectId, typeKey, title, fields, ...(parentId ? { parentId } : {}) } as never)).id;
};
const exported = async (viewKey: string, format = 'csv', more: object = {}) => {
  const targetPath = join(env.root, `${viewKey}.${format}`);
  await app.call('documents.exportView', { projectId, viewKey, format, targetPath, overwrite: true, ...more } as never);
  return targetPath;
};
const csv = async (viewKey: string, more: object = {}) => parseCsv(readFileSync(await exported(viewKey, 'csv', more), 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
/** Ligne d'un élément, sans sa référence. */
const line = (rows: string[][], title: string) => rows.find((r) => r[1] === title)!.slice(2);

describe('les dates et le responsable sont dans le fichier', () => {
  beforeEach(async () => {
    await add('a', 'action', 'Recenser les besoins', { debut: '2031-01-13', echeance: '2031-01-17', responsable: 'Camille Martin' });
    await add('b', 'action', 'Rédiger le cahier', { echeance: '2031-01-20' });
    await add('c', 'action', 'Trier les idées', {});
    await add('m', 'mise_en_production', 'Ouvrir le service', { debut: '2031-02-03', responsable_bascule: 'Alex Durand' });
    await add('r', 'reunion', 'Point du lundi', { date_reunion: '2031-01-27' });
  });

  it('Planning, en CSV : ce qui est saisi, et rien d’inventé', async () => {
    const rows = await csv('planning');
    expect(rows[0]).toEqual(['Réf.', 'Titre', 'Statut', 'Début', 'Échéance', 'Responsable']);
    expect(line(rows, 'Recenser les besoins')).toEqual(['À faire', '13/01/2031', '17/01/2031', 'Camille Martin']);
    // Une échéance seule : le début reste vide, il n'a jamais été saisi.
    expect(line(rows, 'Rédiger le cahier')).toEqual(['À faire', '', '20/01/2031', '']);
    expect(line(rows, 'Trier les idées')).toEqual(['À faire', '', '', '']);
    // Un type qui n'a qu'une date, nommée à sa façon : elle est là.
    expect(line(rows, 'Ouvrir le service').slice(1)).toEqual(['', '03/02/2031', 'Alex Durand']);
  });

  it('Calendrier et Kanban : pareil, avec la date d’une réunion', async () => {
    const calendar = await csv('calendrier');
    expect(calendar[0]).toEqual(['Réf.', 'Titre', 'Statut', 'Début', 'Échéance', 'Responsable']);
    expect(line(calendar, 'Point du lundi').slice(1)).toEqual(['', '27/01/2031', '']);
    const board = await csv('kanban');
    expect(board[0]).toEqual(['Réf.', 'Titre', 'Statut', 'Début', 'Échéance', 'Responsable']);
    expect(line(board, 'Recenser les besoins')).toEqual(['À faire', '13/01/2031', '17/01/2031', 'Camille Martin']);
  });

  it('Excel : les mêmes valeurs que le CSV', async () => {
    const rows = await csv('planning');
    const sheet = zipEntries(await exported('planning', 'xlsx')).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    // Une date y est un nombre de jours, compté depuis le 30/12/1899 (D-1402).
    const day = (serial: string) => new Date(Date.UTC(1899, 11, 30 + Number(serial))).toISOString().slice(0, 10).split('-').reverse().join('/');
    const cells = [...sheet.matchAll(/<c [^>]*?(?:\/>|>(.*?)<\/c>)/gs)].flatMap(([, inside = '']) => {
      const serial = /<v>(\d+)<\/v>/.exec(inside)?.[1];
      return serial ? day(serial) : (/<t[^>]*>(.*?)<\/t>/s.exec(inside)?.[1] ?? []);
    });
    expect(cells).toEqual(rows.flat().filter((t) => t !== ''));
    expect(cells).toEqual(expect.arrayContaining(['Début', '13/01/2031', 'Camille Martin']));
  });
});

describe('un élément qui a des sous-éléments : les dates que l’écran montre', () => {
  beforeEach(async () => {
    await add('lot', 'action', 'Lot daté', { debut: '2031-01-13', echeance: '2031-02-14', responsable: 'Camille Martin' });
    await add('a', 'action', 'Première étape', { debut: '2031-01-14', echeance: '2031-01-15' }, ids.lot);
    await add('b', 'action', 'Seconde étape', { debut: '2031-01-16', echeance: '2031-01-21' }, ids.lot);
    await add('nu', 'action', 'Lot sans dates', {});
    await add('c', 'action', 'Étape datée', { debut: '2031-01-22', echeance: '2031-01-28' }, ids.nu);
    await add('vide', 'action', 'Lot aux étapes sans date', { echeance: '2031-03-03' });
    await add('d', 'action', 'Étape sans date', {}, ids.vide);
  });

  it('Planning et Calendrier : du premier début à la dernière fin, même si les sous-éléments ne sont pas exportés', async () => {
    for (const viewKey of ['planning', 'calendrier']) {
      for (const more of [{}, { itemIds: [ids.lot, ids.nu, ids.vide] }]) {
        const rows = await csv(viewKey, more);
        expect(line(rows, 'Lot daté').slice(1), viewKey).toEqual(['14/01/2031', '21/01/2031', 'Camille Martin']);
        expect(line(rows, 'Lot sans dates').slice(1), viewKey).toEqual(['22/01/2031', '28/01/2031', '']);
        // Aucun sous-élément daté : ses dates propres, sans début inventé.
        expect(line(rows, 'Lot aux étapes sans date').slice(1), viewKey).toEqual(['', '03/03/2031', '']);
      }
    }
  });

  it('Kanban : la carte montre l’échéance saisie, le fichier aussi', async () => {
    expect(line(await csv('kanban'), 'Lot daté').slice(1)).toEqual(['13/01/2031', '14/02/2031', 'Camille Martin']);
  });
});

describe('ce qui ne change pas', () => {
  const withMethod = async (change: (def: MethodDefinition) => void, base: MethodDefinition = simpleMethod) => {
    const def = structuredClone(base) as MethodDefinition;
    def.key = 'essai.colonnes';
    def.version = '1.0.0';
    change(def);
    await app.call('methods.importDefinition', { definition: def });
    projectId = (await app.call('projects.create', { name: 'Autre projet', code: 'AUT', methodKey: def.key })).id;
  };

  it('une vue qui a ses colonnes réglées les garde, telles quelles', async () => {
    await withMethod((def) => {
      for (const v of def.views) if (v.kind === 'timeline' || v.kind === 'calendar') v.columns = ['title', 'priorite', 'echeance'];
    });
    await add('lot', 'action', 'Lot daté', { echeance: '2031-02-14' });
    await add('a', 'action', 'Étape', { echeance: '2031-01-15' }, ids.lot);
    for (const viewKey of ['planning', 'calendrier']) {
      const rows = await csv(viewKey);
      expect(rows[0]).toEqual(['Titre', 'Priorité', 'Échéance']);
      expect(rows.find((r) => r[0] === 'Lot daté')!.at(-1)).toBe('14/02/2031');
    }
  });

  it('une Liste sans colonnes réglées garde les siennes : son écran ne montre pas ces dates', async () => {
    await withMethod((def) => void delete def.views.find((v) => v.key === 'actions')!.columns);
    await add('a', 'action', 'Étape', { echeance: '2031-01-15' });
    expect((await csv('actions'))[0]!.slice(0, 3)).toEqual(['Réf.', 'Titre', 'Statut']);
    expect((await csv('actions'))[0]).not.toContain('Échéance');
  });

  it('une vue dont aucun type n’a de responsable n’écrit pas cette colonne', async () => {
    await withMethod((def) => void (def.views.find((v) => v.key === 'calendrier')!.typeKeys = ['reunion']));
    expect((await csv('calendrier'))[0]).toEqual(['Réf.', 'Objet', 'Statut', 'Échéance']);
  });
});

it('méthode dont le Calendrier ne montre pas les sous-éléments : la période est celle du Planning', async () => {
  const hybrid = METHOD_LIBRARY.map((e) => e.definition).filter((m) => m.key === 'pret.hybride').at(-1)!;
  await app.call('methods.importDefinition', { definition: { ...structuredClone(hybrid), key: 'essai.hybride', version: '1.0.0' } as never });
  projectId = (await app.call('projects.create', { name: 'Autre projet', code: 'AUT', methodKey: 'essai.hybride' })).id;
  const roles = (typeKey: string) => hybrid.objectTypes.find((t) => t.key === typeKey)!.roles!;
  const calendar = hybrid.views.find((v) => v.kind === 'calendar')!;
  expect(calendar.typeKeys).not.toContain('tache');
  await add('it', 'iteration', 'Première itération', { [roles('iteration').start!]: '2031-01-06', [roles('iteration').due!]: '2031-01-31' });
  await add('ta', 'tache', 'Une tâche', { [roles('tache').start!]: '2031-01-07', [roles('tache').due!]: '2031-01-20' }, ids.it);
  const rows = await csv(calendar.key);
  expect(rows[0]).toEqual(expect.arrayContaining(['Début', 'Échéance']));
  expect(rows.find((r) => r[1] === 'Première itération')!.slice(3, 5)).toEqual(['07/01/2031', '20/01/2031']);
  expect(rows.some((r) => r[1] === 'Une tâche')).toBe(false);
});
