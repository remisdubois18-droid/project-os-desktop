/** Le petit serveur d'équipe dans son propre processus (D-542) : on l'arrête net, à une étape précise s'il le faut. Assemblé par `postes.ts`, jamais livré. */
import { join } from 'node:path';
import { serverAddressText } from '../../src/core/contracts/team-server';
import { Access, SERVER_DIR } from '../../src/team-server/access';
import { serverCertificate } from '../../src/team-server/certificate';
import { TeamServer } from '../../src/team-server/server';
import { TeamStore } from '../../src/team-server/store';
import { armer, etapes, surveillerDisque } from './mort';

const [, , dossier, port] = process.argv as [string, string, string, string];
surveillerDisque();
const store = await TeamStore.open(dossier);
const access = await Access.open(dossier, store.teamId);
const tls = await serverCertificate(join(dossier, SERVER_DIR));
if (store.isEmpty && (await access.code()) === null) await access.drawCode();
const ecoute = await new TeamServer({ store, access, tls, origin: null, listenMs: 1_500 }).listen(Number(port), '127.0.0.1');
const adresse = (code: string | null): string => serverAddressText({ origin: `https://127.0.0.1:${ecoute}`, pin: tls.pin, code });

// L'essai a disparu : ne pas rester derrière lui.
process.on('disconnect', () => process.exit());
process.on('message', (m: { id: number; ordre: string; args: { etape: number | null } }) => {
  if (m.ordre === 'armer') armer(m.args.etape);
  process.send!({ id: m.id, ok: true, valeur: m.ordre === 'etapes' ? etapes() : m.ordre === 'lots' ? store.heads() : null });
});
process.send!({ id: 0, ok: true, valeur: { port: ecoute, adresse: adresse(null), neuve: adresse(await access.code()) } });
