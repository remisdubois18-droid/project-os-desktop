// Aide d'essai commune (SAV-FINALISATION, T-A) : archive d'état initial d'un point de synchronisation.
//
// Une sauvegarde est toujours chiffrée dans l'application de bureau : l'essai demande donc au pont une
// sauvegarde CHIFFRÉE (mot de passe jetable), la déchiffre côté essai avec `decryptPayload`, puis
// écrit l'archive en clair sous un nom « .zip » — le « transport interne » que `startPoint` donne au
// point (« .posbackup » reste réservé aux fichiers chiffrés, SEC-01). Le produit ne lit aucune variable
// d'essai : tout passe par l'appel public `backup.create` avec mot de passe.
import { randomBytes } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { decryptPayload } from '../../../src/backend/modules/backup/crypto';

/** Produit `destination` (un `.zip`, en clair) depuis l'espace ouvert dans `page`, en passant par une sauvegarde chiffrée. */
export async function archiveInitiale(page: Page, destination: string): Promise<string> {
  if (!destination.toLowerCase().endsWith('.zip')) throw new Error(`archiveInitiale : « ${basename(destination)} » doit être un .zip`);
  const password = `essai-${randomBytes(12).toString('hex')}`;
  const chiffree = join(dirname(destination), `${basename(destination, '.zip')}-chiffree.posbackup`);
  const r = await page.evaluate(
    async ([destinationChiffree, motDePasse]) => {
      const res = await (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown): Promise<{ ok: boolean; error?: { code: string; message: string } }> } }).projectOs.invoke('backup.create', { destination: destinationChiffree, password: motDePasse });
      return res.ok ? null : `${res.error?.code} : ${res.error?.message}`;
    },
    [chiffree, password] as const,
  );
  if (r !== null) throw new Error(`backup.create (chiffrée) a échoué → ${r}`);
  try {
    const { plain } = await decryptPayload(chiffree, { password });
    writeFileSync(destination, plain);
  } finally {
    rmSync(chiffree, { force: true });
  }
  return destination;
}
