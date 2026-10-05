/**
 * Dossier temporaire privé d'un essai (MC23-P-2, MC23-L-4) : dossier temporaire du processus dirigé vers un dossier propre
 * à l'essai, noms créés dedans observés (`fs.watch`), puis variables rétablies. Un essai qui vérifie qu'aucun dossier
 * temporaire ne reste ne compte ainsi que les siens (jamais le dossier partagé), et prouve que le dossier a bien été créé
 * (non-vacuité).
 */
import { mkdtempSync, watch, type FSWatcher } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Variables lues par `os.tmpdir()` : `TMPDIR` hors Windows ; `TEMP` puis `TMP` sous Windows (MC36-L-2). */
const TMP_VARS = ['TMPDIR', 'TEMP', 'TMP'] as const;

/**
 * Dirige le dossier temporaire du processus vers `dir`, sur toute plateforme ; rend la fonction qui rétablit les
 * variables. Vérifie que `os.tmpdir()` (lu par le produit) rend bien `dir` : sans quoi un essai « rien n'est resté »
 * réussirait sans rien prouver (MC36-L-2 e).
 */
export function redirectTmp(dir: string): () => void {
  const saved = TMP_VARS.map((k) => [k, process.env[k]] as const);
  const restore = () => {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  for (const k of TMP_VARS) process.env[k] = dir;
  if (tmpdir() !== dir) {
    restore();
    throw new Error(`Dossier temporaire non redirigé : os.tmpdir() rend « ${tmpdir()} », attendu « ${dir} ».`);
  }
  return restore;
}

/**
 * Exécute `fn` avec le dossier temporaire privé. `watchDir` : `fs.watch`, remplaçable par un essai seulement (MC39-L-1 :
 * un observateur qui ne peut pas être créé ne laisse jamais les variables redirigées).
 */
export async function withPrivateTmp<T>(parent: string, fn: (tmp: string) => Promise<T>, watchDir: typeof watch = watch): Promise<{ result: T; tmp: string; created: string[] }> {
  const tmp = mkdtempSync(join(parent, 'tmp-prive-'));
  const created = new Set<string>();
  // Garde d'abord (MC38-L-3) : si la redirection échoue, aucun observateur n'est créé ; l'observateur est créé dans le
  // `try` (MC39-L-1) : s'il lève, les variables sont rétablies.
  const restore = redirectTmp(tmp);
  let watcher: FSWatcher | undefined;
  try {
    watcher = watchDir(tmp, (_event, name) => {
      if (name) created.add(String(name));
    });
    const result = await fn(tmp);
    // Attend les évènements du système de fichiers avec une échéance (2 s) plutôt qu'un délai fixe : sous macOS, FSEvents
    // peut les regrouper ou les retarder (MC24-L-4) ; sous Linux (inotify), ils sont déjà en file.
    const deadline = Date.now() + 2_000;
    let seen = -1;
    while (Date.now() < deadline && (created.size === 0 || created.size !== seen)) {
      seen = created.size;
      await new Promise((r) => setTimeout(r, 50));
    }
    return { result, tmp, created: [...created] };
  } finally {
    watcher?.close();
    restore();
  }
}
