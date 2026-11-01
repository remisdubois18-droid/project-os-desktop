/** F3B partie B — gestes communs des essais de la fin de prêt (postes simulés, horloges injectées). */
import { call, type RelayKit, type Station } from './f3-montage';

export { call };

export const NOTICE = /^[0-9a-f-]{36}:(returned|taken_over):[0-9a-f]{64}$/;

/** Paul donne le projet à Marie (prêt). */
export const lend = (kit: RelayKit, to: string | null = 'Marie', until: string | null = '2026-11-14') =>
  call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to, until });

/** Marie reprend le fichier donné par Paul (le plus récent du dossier réservé) ; rend le chemin et l'aperçu. */
export async function take(kit: RelayKit, s: Station = kit.marie, name = kit.files().at(-1)!) {
  const path = `${kit.reserved}/${name}`;
  const view = await call(s.app, 'projectfile.inspect', { filePath: path });
  await call(s.app, 'projectfile.take', { filePath: path, expected: { bodySha256: view.bodySha256, offerId: view.relay.offer?.relayId ?? null, motiveRequired: view.relay.motiveRequired, signerFingerprint: view.signature.fingerprint } });
  return { path, view };
}

/** Marie rend le projet à Paul : un fichier `return` apparaît dans le dossier. */
export async function marieGivesBack(kit: RelayKit) {
  const projectId = (await call(kit.marie.app, 'projects.list', {}))[0].id as string;
  await call(kit.marie.app, 'projectfile.handBack', { projectId, plain: true });
  return projectId;
}

export const notices = async (s: Station) => (await call(s.app, 'projectfile.endNotices', {})).notices as Array<{ id: string; kind: string; projectName: string; fromName: string; text: string }>;

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import type { SecretStore } from '../../src/backend/app/secrets';
import { resignHeader } from './f1a-montage';

/** Fabrique un fichier du dossier à partir d'un vrai, en changeant son en-tête (le corps est gardé tel quel) : un fichier forgé cohérent. */
export function forgeFile(kit: RelayKit, sourceName: string, newName: string, mutate: (header: any) => void, signer?: SecretStore): string {
  const buf = readFileSync(`${kit.reserved}/${sourceName}`);
  const eol = buf.indexOf(0x0a);
  const header = JSON.parse(buf.subarray(0, eol).toString('utf8'));
  mutate(header);
  // Sans `signer` : l'en-tête réécrit garde l'ancienne signature, donc elle ne correspond plus (fichier forgé, jamais cru).
  // Avec `signer` : l'en-tête est resigné par le sceau de ce poste simulé (un fichier d'une personne que les autres ont reconnue).
  const out = Buffer.concat([Buffer.from(JSON.stringify(signer ? resignHeader(header, signer) : header), 'utf8'), buf.subarray(eol)]);
  writeFileSync(`${kit.reserved}/${newName}`, out);
  return `${kit.reserved}/${newName}`;
}

/** Nom du fichier de retour (Marie) et du don (Paul) dans le dossier réservé. */
export const names = (kit: RelayKit) => ({
  back: kit.files().find((f) => f.includes('-retour-'))!,
  gift: kit.files().find((f) => f.includes('-don-'))!,
});

export const folderListing = (kit: RelayKit): string[] => readdirSync(kit.reserved).sort();
