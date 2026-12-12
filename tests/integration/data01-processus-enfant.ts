/**
 * Processus enfant de `data01-lot-atomique.test.ts` (DATA-01, D-314) : ouvre l'espace, ouvre un lot, crée un projet et ses éléments **dans le lot**,
 * écrit « prêt » sur sa sortie, puis attend d'être tué (jamais de validation). Arguments : dossier des réglages, dossier des espaces, dossier de l'espace,
 * nombre d'éléments. Avec un cinquième argument `valider`, valide le lot avant d'écrire « prêt » (témoin : un lot validé survit au processus tué).
 */
import { BackendApp } from '../../src/backend/app/backend-app';

const [settingsDir, workspacesDir, directory, count, mode] = process.argv.slice(2);

async function main(): Promise<void> {
  const app = new BackendApp({
    settingsDir: settingsDir!,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: workspacesDir!,
    defaultUserName: 'Testeur',
    codeRequirement: 'off',
  });
  const must = async (method: string, params?: unknown, batch?: string): Promise<any> => {
    const r = await app.invoke(method, params, batch === undefined ? undefined : { batch });
    if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
    return r.data;
  };
  await must('workspace.open', { directory });
  const { id } = await must('batch.begin');
  const project = await must('projects.create', { name: 'Copie interrompue', methodKey: 'builtin.simple' }, id);
  for (let i = 0; i < Number(count); i++) await must('items.create', { projectId: project.id, typeKey: 'action', title: `Action ${i + 1}` }, id);
  if (mode === 'valider') await must('batch.commit', { id });
  process.stdout.write('prêt\n');
  setInterval(() => undefined, 1000);
}

main().catch((e: unknown) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(2);
});
