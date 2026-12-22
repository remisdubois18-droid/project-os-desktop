/** Espace de travail à deux projets pour les essais de la sauvegarde de l'ensemble (D-485) : École a son dossier, Gymnase n'en a pas. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { SHARED_FOLDER_RULES } from '../../src/backend/modules/projectfolder/shared-folder-rules';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv } from './backend';

export const PASSWORD = 'essai-sauvegarde-ensemble';
const DAY = 86_400_000;

/** Tous les fichiers sous un dossier, avec leur empreinte. */
export const tree = (root: string, at = ''): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!existsSync(join(root, at))) return out;
  for (const e of readdirSync(join(root, at), { withFileTypes: true })) {
    const rel = at ? `${at}/${e.name}` : e.name;
    if (e.isDirectory()) Object.assign(out, tree(root, rel));
    else out[rel] = createHash('sha256').update(readFileSync(join(root, rel))).digest('hex');
  }
  return out;
};

export async function twoProjects() {
  const env = testEnv();
  const rules = { ...SHARED_FOLDER_RULES };
  // Un contrôle vieux de quelques millisecondes est refait : les essais n'attendent pas.
  SHARED_FOLDER_RULES.reachableForMs = 5;
  SHARED_FOLDER_RULES.unreachableForMs = 5;
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) });
  const app = env.makeApp({ vault, clock: () => new Date(clock.t) });
  const ws = join(env.workspacesDir, 'ws');
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest);
  await app.call('workspace.create', { password: PASSWORD, rememberOnStation: true, directory: ws, name: 'Mes projets' });
  await app.call('methods.importDefinition', { definition: noteMethod() });

  const source = (name: string, content: string | Buffer) => {
    mkdirSync(join(env.root, 'recu'), { recursive: true });
    writeFileSync(join(env.root, 'recu', name), content);
    return join(env.root, 'recu', name);
  };
  const create = async (name: string, code: string) => {
    const id = (await app.call('projects.create', { name, code, methodKey: NOTE_METHOD_KEY })).id;
    await app.call('documents.importFile', { projectId: id, typeKey: 'note', title: 'Note', sourcePath: source('note.txt', `Note de ${name}`) });
    const task = (await app.call('items.create', { projectId: id, typeKey: 'action', title: 'Choisir le lieu' })).id;
    await app.call('cardfile.add', { itemId: task, sourcePath: source('plan.txt', `Plan de ${name}`) });
    return { id, task };
  };
  const school = await create('École', 'ECO');
  const gym = await create('Gymnase', 'GYM');
  const folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  await app.call('projectfolder.move', { projectId: school.id, folderPath: folder });

  return {
    env,
    app,
    ws,
    dest,
    folder,
    clock,
    source,
    school,
    gym,
    schedule: (keep: number | null) => app.call('backup.scheduleSet', { destination: dest, rhythm: { kind: 'daily', time: '12:00' }, keep, password: PASSWORD }),
    /** Un jour passe, la sauvegarde programmée se fait. */
    nextDay: () => {
      clock.t += DAY;
      return app.call('backup.scheduleRunNow');
    },
    copies: () => readdirSync(dest).filter((n) => n.endsWith('.posbackup')).sort(),
    cleanup: () => {
      Object.assign(SHARED_FOLDER_RULES, rules);
      env.cleanup();
    },
  };
}
export type TwoProjects = Awaited<ReturnType<typeof twoProjects>>;
