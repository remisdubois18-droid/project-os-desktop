/**
 * D-1400 — saisie gardée pendant l'écriture, partie locale réelle : la même copie est refaite sous son identifiant, elle attend après un
 * arrêt brutal, et le verrouillage la remplace. Une copie d'une autre écriture n'est jamais touchée.
 */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { uiMigrations } from '../../src/backend/modules/ui';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

async function open(): Promise<{ app: BackendApp; directory: string }> {
  const e = testEnv();
  envs.push(e);
  const app = e.makeApp();
  const directory = join(e.workspacesDir, 'filet');
  await app.call('workspace.create', { directory, name: 'Filet', password: 'essai-chiffrement', rememberOnStation: true });
  return { app, directory };
}
const keep = (app: BackendApp, value: string, more: { id?: string; running?: boolean } = {}) =>
  app.call('ui.keepUnsaved', { ...more, place: 'Projets', route: null, projectId: null, fields: [{ label: 'Note', value }] });
const seen = async (app: BackendApp) => (await app.call('ui.unsaved')).map((c) => [c.id, c.running, c.fields[0]!.value]);

it('la même copie est refaite, jamais une seconde ; le verrouillage la prend à son compte', async () => {
  const { app } = await open();
  const { id } = await keep(app, 'Un', { running: true });
  expect((await keep(app, 'Un deux', { id, running: true })).id).toBe(id);
  expect(await seen(app)).toEqual([[id, true, 'Un deux']]);
  await keep(app, 'Un deux trois', { id });
  expect(await seen(app)).toEqual([[id, false, 'Un deux trois']]);
  // Copie retirée entre-temps (supprimée à l'accueil) : l'écriture en cours la refait.
  await app.call('ui.discardUnsaved', { id });
  await keep(app, 'Suite', { id, running: true });
  expect(await seen(app)).toEqual([[id, true, 'Suite']]);
});

it('une copie d’un autre poste ou d’une autre personne n’est jamais remplacée', async () => {
  const { app } = await open();
  const { id } = await keep(app, 'À quelqu’un d’autre', { running: true });
  const db = app.currentSession!.db;
  for (const change of ["UPDATE ui_unsaved_copies SET station_id = 'autre-poste'", "UPDATE ui_unsaved_copies SET kept_by = 'autre-personne'"]) {
    db.run(change);
    await expect(keep(app, 'Écrasé', { id, running: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }
  expect(db.get<{ fields: string }>('SELECT fields FROM ui_unsaved_copies WHERE id = ?', id)!.fields).toContain('À quelqu’un d’autre');
  await expect(keep(app, 'x', { id: newId(), running: true })).resolves.toMatchObject({});
});

it('espace d’une version précédente : une saisie déjà gardée l’a été par un verrouillage', () => {
  const db = new SqliteDb(':memory:');
  try {
    for (const m of uiMigrations.filter((x) => x.id < 'ui.0007')) m.up(db);
    db.run("INSERT INTO ui_unsaved_copies (id, place, fields, created_at) VALUES ('ancienne', 'Projets', '[]', '2026-12-20T10:00:00.000Z')");
    for (const m of uiMigrations.filter((x) => x.id >= 'ui.0007')) m.up(db);
    expect(db.get('SELECT id, running FROM ui_unsaved_copies')).toEqual({ id: 'ancienne', running: 0 });
  } finally {
    db.close();
  }
});
