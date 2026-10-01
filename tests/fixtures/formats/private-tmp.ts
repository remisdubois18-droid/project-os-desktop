/**
 * Dossier temporaire privé d'un essai (MC23-P-2, MC23-L-4) : `TMPDIR` dirigé vers un dossier propre à l'essai, noms
 * créés dedans observés (`fs.watch`), puis `TMPDIR` rétabli. Un essai qui vérifie qu'aucun dossier temporaire ne reste
 * ne compte ainsi que les siens (jamais le `/tmp` partagé), et prouve que le dossier a bien été créé (non-vacuité).
 */
import { mkdtempSync, watch } from 'node:fs';
import { join } from 'node:path';

export async function withPrivateTmp<T>(parent: string, fn: (tmp: string) => Promise<T>): Promise<{ result: T; tmp: string; created: string[] }> {
  const tmp = mkdtempSync(join(parent, 'tmp-prive-'));
  const created = new Set<string>();
  const watcher = watch(tmp, (_event, name) => {
    if (name) created.add(String(name));
  });
  const saved = process.env['TMPDIR'];
  process.env['TMPDIR'] = tmp;
  try {
    const result = await fn(tmp);
    // Laisse passer les derniers évènements du système de fichiers.
    await new Promise((r) => setTimeout(r, 50));
    return { result, tmp, created: [...created] };
  } finally {
    watcher.close();
    if (saved === undefined) delete process.env['TMPDIR'];
    else process.env['TMPDIR'] = saved;
  }
}
