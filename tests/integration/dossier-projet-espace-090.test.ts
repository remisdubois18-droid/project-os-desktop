/**
 * D-485 : l'espace réel livré en 0.9.0 (voir `rcd08-espace-livre-090.test.ts`), ouvert avec la version courante, dont chaque projet
 * reçoit son dossier puis revient dans l'Espace de travail. Ouvrir ne déplace rien ; après l'aller-retour, chaque ligne de chaque table
 * et chaque fichier sont ceux d'avant.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { PROJECTS_KEY_META } from '../../src/backend/workspace/project-keys';
import { SEAL_PACE } from '../../src/backend/workspace/seal-existing';
import { openWorkspaceDbWithPassword, testEnv, type TestEnv } from '../helpers/backend';

const FIXTURES = join(__dirname, '..', 'fixtures', 'espaces-livres');
const delivered = JSON.parse(readFileSync(join(FIXTURES, '0.9.0.json'), 'utf8')) as { motDePasseEspace: string; motDePasseSauvegarde: string };

let env: TestEnv;
const rythme = { ...SEAL_PACE };
beforeEach(() => {
  env = testEnv();
  // Le passage des anciens fichiers en chiffré (3 s après l'ouverture) a ses essais ; sur un poste lent, il déplacerait ceux d'ici.
  SEAL_PACE.startMs = 3_600_000;
});
afterEach(() => {
  Object.assign(SEAL_PACE, rythme);
  env.cleanup();
});

function files(root: string, at = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(join(root, at))) return out;
  for (const e of readdirSync(join(root, at), { withFileTypes: true })) {
    const rel = at ? `${at}/${e.name}` : e.name;
    // Copies de sécurité faites à l'ouverture.
    if (rel === 'backup') continue;
    if (e.isDirectory()) Object.assign(out, files(root, rel));
    else out[rel] = createHash('sha256').update(readFileSync(join(root, rel))).digest('hex');
  }
  return out;
}

/** Toutes les lignes de toutes les tables, triées ; `events` : le Journal ne fait que s'allonger, il est comparé à part. */
function rows(directory: string): Record<string, string[]> {
  const db = openWorkspaceDbWithPassword(directory, delivered.motDePasseEspace, { readOnly: true });
  try {
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
    const text = (_: string, v: unknown) => (Buffer.isBuffer(v) ? v.toString('base64') : v);
    return Object.fromEntries(tables.map((t) => [t, db.all(`SELECT * FROM "${t}"`).map((r) => JSON.stringify(r, text)).sort()]));
  } finally {
    db.close();
  }
}

it('espace livré en 0.9.0 : l’ouvrir ne déplace rien ; chaque projet part dans son dossier et en revient, lignes et fichiers identiques', { timeout: 120_000 }, async () => {
  const app = env.makeApp({ settingsDir: join(env.root, 'poste'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Poste de recette' });
  const directory = join(env.root, 'espace-090');
  const open = () => app.call('workspace.open', { directory, password: delivered.motDePasseEspace });
  await app.call('backup.restore', { path: join(FIXTURES, '0.9.0.posbackup'), directory, password: delivered.motDePasseSauvegarde });
  const restored = files(join(directory, 'files'));
  await open();
  await app.call('workspace.close', {});
  expect(files(join(directory, 'files'))).toEqual(restored);
  const before = rows(directory);
  for (const t of Object.keys(before).filter((name) => name.startsWith('project_folder') || name.startsWith('project_cop'))) expect(before[t], t).toEqual([]);

  await open();
  const projects = await app.call('projects.list', {});
  const documents: { projectId: string; id: string; sha: string }[] = [];
  const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
  for (const p of projects) for (const d of await app.call('documents.list', { projectId: p.id })) {
    const path = (await app.call('documents.get', { documentId: d.item.id })).workingPath;
    if (path !== null && existsSync(path)) documents.push({ projectId: p.id, id: d.item.id, sha: sha(path) });
  }
  expect(documents.length).toBeGreaterThan(0);
  const moved: string[] = [];
  for (const p of projects.filter((x) => x.status === 'active')) {
    const folder = join(env.root, 'entreprise', p.name.replace(/[^\p{L}\d ]/gu, '-'));
    mkdirSync(folder, { recursive: true });
    expect(await app.call('projectfolder.move', { projectId: p.id, folderPath: folder }), p.name).toMatchObject({ status: 'reachable', move: null });
    for (const d of documents.filter((x) => x.projectId === p.id)) {
      const path = (await app.call('documents.get', { documentId: d.id })).workingPath!;
      expect(path.startsWith(join(folder, 'Documents')), path).toBe(true);
      expect(sha(path)).toBe(d.sha);
    }
    moved.push(p.id);
  }
  expect(moved.length).toBeGreaterThan(1);
  expect(documents.some((d) => moved.includes(d.projectId))).toBe(true);
  await app.call('workspace.close', {});
  await open();
  for (const projectId of moved) expect(await app.call('projectfolder.bringBack', { projectId })).toMatchObject({ status: 'workspace', move: null });
  await app.call('workspace.close', {});

  expect(files(join(directory, 'files'))).toEqual(restored);
  expect(files(join(env.root, 'entreprise'))).toEqual({});
  const after = rows(directory);
  // Le Journal garde toutes ses lignes et en gagne ; les tables du dossier de projet sont vides, sauf la liste des fichiers mis de côté.
  for (const t of Object.keys(before)) {
    // La clé des projets et l'empreinte de la signature du poste restent : elles ouvriront et reconnaîtront les copies à venir.
    if (t === 'project_folder_asides' || t === 'project_copy_own_signatures') continue;
    if (t === 'workspace_meta') after[t] = after[t]!.filter((r) => !r.includes(PROJECTS_KEY_META));
    if (t === 'events' || t === 'event_chain') expect(before[t]!.filter((r) => !after[t]!.includes(r)), t).toEqual([]);
    // Dernière visite du compte du poste : l'espace a été rouvert.
    else if (t === 'actors') expect(after[t]!.length).toBe(before[t]!.length);
    else expect(after[t], t).toEqual(before[t]);
  }
});
