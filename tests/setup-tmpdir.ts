import { afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Les essais tournent en workers parallèles mais partagent le dossier temporaire du
// système : un temporaire `pos-managed-*` d'un essai peut fausser le comptage
// « avant/après » d'un autre fichier (reliquets attendus = zéro). Chaque worker
// reçoit ici son propre dossier temporaire.
const dir = mkdtempSync(join(tmpdir(), `pos-vitest-${process.env.VITEST_WORKER_ID ?? 'main'}-`));
process.env.TMPDIR = dir;
process.env.TMP = dir;
process.env.TEMP = dir;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* reliquats éventuels : le dossier reste sous le temporaire du système */
  }
});
