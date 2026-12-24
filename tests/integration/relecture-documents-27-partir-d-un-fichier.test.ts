/** Relecture de la version 2, documents-27 : « Partir d'un fichier… » dit un fichier vide et la taille permise, au lieu d'une phrase générale. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { packageBytes } from '../../src/backend/modules/documents/package';
import { pageOdtParts } from '../../src/core/documents/open-formats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let out: string;
beforeAll(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  out = join(env.root, 'dehors');
  mkdirSync(out);
});
afterAll(() => env.cleanup());

const read = (name: string, content: string | Buffer) => {
  const sourcePath = join(out, name);
  writeFileSync(sourcePath, content);
  return app.call('documents.readPageFile', { sourcePath });
};
const refused = async (name: string, content: string | Buffer, message: string) => expect(read(name, content), name).rejects.toMatchObject({ code: 'VALIDATION', message });

it('fichier vide, ou qui n’a que des blancs : « Ce fichier est vide. »', async () => {
  for (const name of ['a.md', 'a.txt', 'a.html', 'a.odt']) await refused(name, '', 'Ce fichier est vide.');
  await refused('blancs.txt', ' \n\t\r\n  \n', 'Ce fichier est vide.');
  await refused('blancs.md', '\ufeff\n\n', 'Ce fichier est vide.');
});

it('fichier sans texte : dit, sans le croire vide', async () => {
  const none = 'Ce fichier ne contient aucun texte à reprendre.';
  await refused('images.html', '<p><img src="a.png"></p><script>x()</script>', none);
  const odt = pageOdtParts('', []).map((p) => ({ name: p.name, data: Buffer.from(p.text, 'utf8') }));
  await refused('rien.odt', packageBytes(odt, ['mimetype'], ['mimetype']), none);
});

it('un titre seul reste un fichier à reprendre', async () => {
  expect(await read('titre.md', '# Guide\n')).toMatchObject({ title: 'Guide', blocks: [], losses: [] });
});

it('fichier trop gros : la limite est dite', async () => {
  const advice = 'Partagez-le en plusieurs fichiers, puis recommencez.';
  for (const name of ['gros.md', 'gros.txt', 'gros.html']) await refused(name, 'mot\n'.repeat(600_000), `Ce fichier dépasse 2 Mio. ${advice}`);
  await refused('gros.odt', Buffer.alloc(20 * 1024 * 1024 + 1), `Ce fichier dépasse 20 Mio. ${advice}`);
});
