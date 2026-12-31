// Rejoue des essais comme si l'on était plus tard (VIT-26, audit du 31/12/2026, D-1445) : un essai qui cite une date fixe « à venir » échoue le jour où
// elle est passée, sans que rien n'ait changé, et bloque alors toutes les demandes. À lancer avant une remise :
//
//   npm run test:plus-tard                         tous les essais, dans 180 jours
//   npm run test:plus-tard -- 30                   tous les essais, dans 30 jours
//   npm run test:plus-tard -- 365 tests/integration/equipe-arrivee.test.ts
//
// Un échec ici qui n'existe pas aujourd'hui se corrige dans l'essai : `dansJours(30)` (tests/helpers/jours-a-venir.ts) à la place de la date écrite.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const JOURS = 180;

/** Comparent une date de l'essai à celle d'un fichier du disque, ou d'un autre processus, restée au vrai jour : ils échouent ici sans défaut. */
export const HORS = [
  'tests/integration/d1281-restauration-durable.test.ts',
  'tests/integration/documents-empreintes.test.ts',
  'tests/integration/equipe-dossier-projet.test.ts',
  'tests/integration/magasin-chiffre-passage.test.ts',
  'tests/unit/d338-mise-a-jour.test.ts',
];

/** @param {string[]} args @returns {{ jours: string, reste: string[] }} */
export function lire(args) {
  return /^-?\d{1,5}$/.test(args[0] ?? '') ? { jours: args[0], reste: args.slice(1) } : { jours: String(JOURS), reste: args };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { jours, reste } = lire(process.argv.slice(2));
  const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const jour = new Date(Date.now() + Number(jours) * 86_400_000).toLocaleDateString('fr-FR');
  console.log(`Essais joués comme si l'on était le ${jour} (dans ${jours} jours).`);
  const hors = reste.some((a) => /^tests[\\/]/.test(a)) ? [] : HORS.flatMap((f) => ['--exclude', f]);
  if (hors.length > 0) console.log(`Laissés de côté, faute de sens à une autre date : ${HORS.join(', ')}.`);
  const r = spawnSync(process.execPath, [join(racine, 'node_modules', 'vitest', 'vitest.mjs'), 'run', ...hors, ...reste], { cwd: racine, stdio: 'inherit', env: { ...process.env, POS_DANS_JOURS: jours } });
  process.exit(r.status ?? 1);
}
