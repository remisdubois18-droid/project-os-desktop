import { afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OPTIONS_RETRAIT_TEMPORAIRE } from './helpers/dossier-essai';

// Les essais tournent en workers parallèles mais partagent le dossier temporaire du
// système : un temporaire `pos-managed-*` d'un essai peut fausser le comptage
// « avant/après » d'un autre fichier (reliquets attendus = zéro). Chaque worker
// reçoit ici son propre dossier temporaire, sous la forme que rend `os.tmpdir()` (sous Windows, éventuellement
// le nom court 8.3 de `%TEMP%` : état réel du poste, laissé visible à toute la suite, D-229).
const dir = mkdtempSync(join(tmpdir(), `pos-vitest-${process.env.VITEST_WORKER_ID ?? 'main'}-`));
process.env.TMPDIR = dir;
process.env.TMP = dir;
process.env.TEMP = dir;

afterAll(() => {
  try {
    // D228-PORT-0 : reprises bornées pour un verrou passager (antivirus, indexation de Windows).
    rmSync(dir, OPTIONS_RETRAIT_TEMPORAIRE);
  } catch {
    /* reliquats éventuels : le dossier reste sous le temporaire du système */
  }
});
