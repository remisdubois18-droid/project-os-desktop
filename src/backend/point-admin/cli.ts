/**
 * Outil d'administration du point hors de l'application (chantier O, UC-42, lot C6) : construit par
 * `scripts/build-point.mjs` en `dist/point/point-admin.js`. Pour un point installé chez un exploitant (conteneur,
 * systemd, service Windows) ; mêmes fonctions que l'écran « Point de synchronisation sur ce poste ».
 *
 *   node point-admin.js sauvegarder <dossier du point> <archive.zip>   (point arrêté)
 *   node point-admin.js restaurer <archive.zip> <dossier vide ou absent>
 *   node point-admin.js empreinte <certificat.pem>
 *
 * Codes de sortie : 0 réussi, 1 refus (message en français sur la sortie d'erreur), 64 usage.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { backupPointDirectory, restorePointDirectory } from './archive';
import { certificateSha256 } from './certificate';

const USAGE = `Usage :
  point-admin sauvegarder <dossier du point> <archive.zip>
  point-admin restaurer <archive.zip> <dossier vide ou absent>
  point-admin empreinte <certificat.pem>
`;

async function run(args: string[]): Promise<number> {
  const [cmd, a, b] = args;
  if (cmd === 'sauvegarder' && a && b) {
    const r = await backupPointDirectory(resolve(a), resolve(b));
    process.stdout.write(`Sauvegarde écrite : ${r.files} fichiers, ${r.bytes} octets, SHA-256 ${r.sha256}\n`);
    return 0;
  }
  if (cmd === 'restaurer' && a && b) {
    const r = await restorePointDirectory(resolve(a), resolve(b));
    process.stdout.write(`Dossier du point restauré : ${r.files} fichiers, ${r.bytes} octets.\n`);
    return 0;
  }
  if (cmd === 'empreinte' && a) {
    process.stdout.write(`${certificateSha256(readFileSync(resolve(a)))}\n`);
    return 0;
  }
  process.stderr.write(USAGE);
  return 64;
}

run(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e: unknown) => {
    process.stderr.write(`${PosError.is(e) ? e.message : `Erreur : ${e instanceof Error ? e.message : String(e)}`}\n`);
    process.exit(1);
  },
);
