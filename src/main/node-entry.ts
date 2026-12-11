/**
 * Amorce des processus Node séparés lancés par `utilityProcess` (SEC-02 ; `src/main/node-process-host.ts`).
 *
 * Un processus utilitaire d'Electron ne s'arrête pas de lui-même quand son programme a fini (le lien avec le processus
 * principal le garde en vie ; relevé sur Electron 44.10.2, aucun `beforeExit`), contrairement à un processus Node lancé
 * par `child_process.fork`. Cette amorce charge le module désigné par `POS_NODE_ENTRY` (chemin absolu, retiré de
 * l'environnement avant le chargement), puis, une fois le chargement fini, guette la fin de tout travail en cours :
 * quand il ne reste que les tubes de sortie de départ (ni minuterie, ni fichier, ni socket), elle vide la sortie et
 * termine avec `process.exitCode`. Un module qui appelle `process.exit` lui-même n'est pas concerné.
 */
import { pathToFileURL } from 'node:url';

const entry = process.env.POS_NODE_ENTRY;
delete process.env.POS_NODE_ENTRY;

/** Ressources actives hors celles du départ (tubes de sortie, présents tant que le processus vit). */
const baseline = new Map<string, number>();
for (const r of process.getActiveResourcesInfo()) baseline.set(r, (baseline.get(r) ?? 0) + 1);
function busy(): boolean {
  const seen = new Map<string, number>();
  for (const r of process.getActiveResourcesInfo()) seen.set(r, (seen.get(r) ?? 0) + 1);
  for (const [r, n] of seen) if (r !== 'PipeWrap' && r !== 'TTYWrap' && n > (baseline.get(r) ?? 0)) return true;
  return false;
}

function finish(): void {
  const code = typeof process.exitCode === 'number' ? process.exitCode : 0;
  process.stdout.write('', () => process.stderr.write('', () => process.exit(code)));
}

async function main(): Promise<void> {
  if (!entry) {
    process.stderr.write('Amorce : module à lancer non désigné.\n');
    process.exit(64);
  }
  try {
    await import(pathToFileURL(entry).href);
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`);
    process.exitCode = 1;
    return finish();
  }
  // Deux relevés successifs sans travail en cours : le programme a fini.
  let idle = 0;
  const watch = setInterval(() => {
    // La minuterie de guet elle-même est retirée du compte (`unref`).
    idle = busy() ? 0 : idle + 1;
    if (idle >= 2) {
      clearInterval(watch);
      finish();
    }
  }, 50);
  watch.unref();
}

void main();
