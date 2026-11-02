/**
 * T10, leçon 1 et choix 5 et 10 : la recherche n'écrit rien (aucun événement, aucune ligne de Journal, aucune ligne de table, aucune
 * « dernière activité »), ne change aucun nombre du portefeuille, et **rien de ce que l'on cherche n'est gardé** (balayage des octets
 * de l'espace et des réglages du poste après avoir cherché un mot qui n'existe nulle part). Le refus d'un appel direct d'un compte
 * non choisi est tracé sans les mots cherchés. Aucun essai ne dépend du jour.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SEARCH_SORTS } from '../../src/core/domain/search-rank';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ABSENT = 'qwertyzzabsent';

function snapshot(app: BackendApp): Record<string, string> {
  const db = app.requireSession().db;
  const out: Record<string, string> = {};
  for (const t of db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")) {
    out[t.name] = createHash('sha256').update(JSON.stringify(db.all(`SELECT * FROM "${t.name}" ORDER BY rowid`))).digest('hex');
  }
  return out;
}
function allBytes(dir: string): string[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  return walk(dir);
}

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Projet pomme', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action pomme', fields: { description: 'une description' } });
  await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion pomme', date: '2026-10-10' });
  return { app, p };
}

describe('t10 — aucune écriture, aucun nombre qui change', () => {
  it('toutes les tables, le Journal, le portefeuille et les listes sont identiques avant et après toutes les recherches', async () => {
    const { app, p } = await monde();
    const observe = async () => ({
      tables: snapshot(app),
      history: await app.call('history.list', { projectId: p.id, limit: 500 }),
      projects: await app.call('projects.list'),
      portfolio: await app.call('portfolio.overview', { today: '2026-10-19' }),
      items: await app.call('items.list', { projectId: p.id, typeKeys: ['action', 'decision', 'reunion'] }),
    });
    const before = await observe();
    for (const q of ['pomme', 'po', ABSENT, 'description', 'pomme absent']) {
      for (const sort of SEARCH_SORTS) {
        for (const flags of [{}, { includeArchived: true }, { includeTrash: true }, { includeArchived: true, includeTrash: true }]) await app.call('search.run', { query: q, sort, ...flags });
      }
    }
    await expect(app.call('search.run', { query: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('search.run', { query: 'ab', limit: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await observe()).toEqual(before);
  });

  it('en équipe, avec un compte à lecture partielle : tables identiques ; compte non choisi : refus tracé sans les mots cherchés', async () => {
    const { app } = await monde();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const dana = await app.call('access.createAccount', { name: 'Dana' });
    const role = await app.call('access.createRole', { name: 'Rôle', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }] });
    await app.call('access.assign', { accountId: dana.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: dana.id });
    const before = snapshot(app);
    for (const sort of SEARCH_SORTS) await app.call('search.run', { query: 'pomme', sort, includeTrash: true, includeArchived: true });
    expect(snapshot(app)).toEqual(before);
    // Compte non choisi : l'appel direct est refusé ; la trace ne contient pas ce qui était cherché.
    await app.call('access.leaveAccount');
    await expect(app.call('search.run', { query: ABSENT })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.id });
    const dump = JSON.stringify(Object.keys(snapshot(app)).map((t) => app.requireSession().db.all(`SELECT * FROM "${t}"`)));
    expect(dump).not.toContain(ABSENT);
  });
});

describe('t10 — rien de ce que l’on cherche n’est gardé (balayage des octets)', () => {
  it('un mot qui n’existe nulle part, cherché de toutes les façons, ne se retrouve ni dans l’espace, ni dans les réglages du poste', async () => {
    const { app } = await monde();
    for (const sort of SEARCH_SORTS) await app.call('search.run', { query: ABSENT, sort });
    await app.call('search.run', { query: `${ABSENT} pomme`, includeTrash: true });
    await expect(app.call('search.run', { query: ABSENT, limit: 500 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('workspace.close');
    const hits: string[] = [];
    for (const file of allBytes(env.root)) if (readFileSync(file).toString('latin1').includes(ABSENT) || readFileSync(file).toString('utf8').includes(ABSENT)) hits.push(file);
    expect(hits).toEqual([]);
    expect(allBytes(env.settingsDir).length).toBeGreaterThan(0);
  });
});
