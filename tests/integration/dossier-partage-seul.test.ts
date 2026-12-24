/** Une personne sans équipe, avec ses documents sur un dossier partagé : ce que D-538 ajoute pour les équipes ne lui coûte rien et ne la gêne pas. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sharedFolders } from '../../src/backend/shared/folders';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { projectFoldersOf } from '../../src/backend/workspace/project-folders';
import { testEnv, type TestEnv } from '../helpers/backend';

const REGLES = { ...SHARED_FOLDER_RULES };
const vrai = sharedFolders.run.bind(sharedFolders) as (...a: unknown[]) => Promise<unknown>;
let env: TestEnv;
let app: BackendApp;
let commun: string;
let projet: string;
/** Gestes demandés au dossier partagé, avec le nom du fichier visé. */
const gestes: string[] = [];
/** Appelé avant de rendre la réponse d'un geste. */
let avantReponse: (geste: string) => Promise<void> = () => Promise.resolve();

const fichier = (texte: string) => {
  const chemin = join(env.root, 'plan.txt');
  writeFileSync(chemin, texte);
  return chemin;
};
const importe = async () => (await app.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Plan', sourcePath: fichier('un') })).item.id;
const rouvre = async () => {
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: join(env.root, 'espace') });
  gestes.length = 0;
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  commun = join(env.root, 'serveur');
  mkdirSync(commun);
  TEST_SERVERS.push(commun);
  await app.call('workspace.create', { directory: join(env.root, 'espace'), name: 'Seul' });
  projet = (await app.call('projects.create', { name: 'Seul', code: 'SEUL', methodKey: 'builtin.simple' })).id;
  gestes.length = 0;
  vi.spyOn(sharedFolders, 'run').mockImplementation((async (...a: unknown[]) => {
    const args = a[3] as { path?: string };
    gestes.push(`${a[2] as string} ${args.path === undefined ? '' : basename(args.path)}`);
    const reponse = await vrai(...a);
    await avantReponse(a[2] as string);
    return reponse;
  }) as never);
});
afterEach(() => {
  avantReponse = () => Promise.resolve();
  vi.restoreAllMocks();
  Object.assign(SHARED_FOLDER_RULES, REGLES);
  TEST_SERVERS.length = 0;
  env.cleanup();
});

describe('Personne seule, dossier partagé', () => {
  it('ouvrir un document ne relit pas toutes ses versions', async () => {
    await app.call('documents.setFolder', { folderPath: commun });
    const id = await importe();
    for (const texte of ['deux', 'trois', 'quatre']) await app.call('documents.importVersion', { documentId: id, sourcePath: fichier(texte) });
    await rouvre();
    await app.call('documents.pathToOpen', { documentId: id });
    expect(gestes.filter((g) => g.startsWith('readWhole'))).toHaveLength(1);
  });

  it.each(['commun', 'projet'] as const)('enregistrer une modification ne demande rien de plus au dossier, et ne dépend de rien d’autre (%s)', async (ou) => {
    const id = await importe();
    await (ou === 'commun' ? app.call('documents.setFolder', { folderPath: commun }) : app.call('projectfolder.move', { projectId: projet, folderPath: commun }));
    writeFileSync((await app.call('documents.pathToOpen', { documentId: id })).path, 'deux');
    gestes.length = 0;
    avantReponse = (geste) => (geste === 'names' ? Promise.reject(new Error('dossier muet')) : Promise.resolve());
    await app.call('documents.syncExternal', { projectId: projet, automatic: true });
    expect((await app.call('documents.get', { documentId: id })).versions).toHaveLength(2);
    expect(gestes.filter((g) => g.startsWith('names'))).toEqual([]);
  });

  describe('Espace de travail fermé pendant le contrôle du dossier du projet', () => {
    /** Ferme l'Espace de travail pendant que le dossier répond, puis rend l'issue du geste. */
    const fermePendant = async (geste: () => Promise<unknown>) => {
      let lache: () => void = () => undefined;
      const retenu = new Promise<void>((fait) => (lache = fait));
      let demande: () => void = () => undefined;
      const demandee = new Promise<void>((fait) => (demande = fait));
      avantReponse = (nom) => {
        if (nom !== 'state') return Promise.resolve();
        demande();
        return retenu;
      };
      const issue = geste().then(() => 'fait', (e: { code?: string; message: string }) => e.code ?? e.message);
      await demandee;
      await app.call('workspace.close');
      lache();
      return issue;
    };
    let id: string;
    beforeEach(async () => {
      id = await importe();
      await app.call('projectfolder.move', { projectId: projet, folderPath: commun });
      Object.assign(SHARED_FOLDER_RULES, { reachableForMs: 0, unreachableForMs: 0 });
    });

    it('l’état du dossier le dit', async () => {
      expect(await fermePendant(() => app.call('projectfolder.state', { projectId: projet }))).toBe('WORKSPACE_NOT_OPEN');
    });
    it('l’ouverture d’un document se refuse sans erreur interne', async () => {
      expect(await fermePendant(() => app.call('documents.pathToOpen', { documentId: id }))).toBe('CONFLICT');
    });
    it('le contrôle d’avant un appel s’arrête sans rien lire', async () => {
      const dossiers = projectFoldersOf(app.requireSession().db)!;
      expect(await fermePendant(() => dossiers.ready(projet)!)).toBe('fait');
    });
  });
});
