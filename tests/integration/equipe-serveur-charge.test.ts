/** D-541 : le petit serveur face au nombre. Ce qui est pareil pour tous ne se fait, ne se garde et ne se redit qu'une fois. */
import { randomUUID } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { connect as connectTls, type TLSSocket } from 'node:tls';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { TeamHead, TeamSeen } from '../../src/core/contracts/team';
import { TEAM_SERVER_LIMITS, type AccessDevice } from '../../src/core/contracts/team-server';
import { drawPair } from '../../src/backend/modules/team/keys/curves';
import { deviceIdOf } from '../../src/backend/modules/team/keys/envelope';
import { Access, SERVER_DIR } from '../../src/team-server/access';
import { lots } from '../helpers/equipe-dossier';
import { jamais, PosteServeur, ServeurEssai } from '../helpers/equipe-serveur';

let serveur: ServeurEssai;
let teamId: string;
let ana: PosteServeur;
const attends = (ms: number) => new Promise((f) => setTimeout(f, ms));
const poste = () => new PosteServeur(serveur, teamId);
async function admet(...postes: PosteServeur[]): Promise<void> {
  ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), ...postes.map((p) => p.fiche())] };
  await ana.transport.heads(jamais);
}
const trie = (heads: readonly TeamHead[]) => [...heads].sort((a, b) => (`${a.deviceId} ${a.scope}` < `${b.deviceId} ${b.scope}` ? -1 : 1));
const jeton = (p: PosteServeur) => (p.transport as unknown as { token: Promise<string> }).token;

beforeEach(async () => {
  serveur = await new ServeurEssai().demarre();
  teamId = randomUUID();
  ana = poste();
  ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
  await ana.transport.enter(jamais, (await serveur.access.code())!);
  await ana.transport.append('team', 1, lots(1, 1, 'ana'), jamais);
});
afterEach(() => serveur.retire());

it('dire ce que l’on a reçu ne réveille pas toute l’équipe, sauf la première fois', async () => {
  const bo = poste();
  await admet(bo);
  const reveils: string[] = [];
  serveur.store.onChange((id) => reveils.push(id));
  for (let n = 0; n < 5; n++) await bo.transport.acknowledge({ team: { [ana.deviceId]: 1 } }, jamais);
  expect(reveils).toEqual([bo.deviceId]);
});

it('la liste de tous les lots se garde une fois, pas une fois par ordinateur qui la demande', async () => {
  const membres = Array.from({ length: 40 }, () => poste());
  await admet(...membres);
  for (const p of membres) await p.transport.signs(jamais);
  // Une grande équipe : vingt mille suites, jouées par le compte.
  const { streams } = serveur.store as unknown as { streams: Map<string, Map<string, object>> };
  const suite = { runs: [], first: 1, last: 1, sha256: 'a'.repeat(64) };
  for (let i = 0; i < 500; i++) streams.set(randomUUID(), new Map(Array.from({ length: 40 }, () => [`project.${randomUUID()}.${randomUUID()}`, suite])));
  global.gc?.();
  const avant = process.memoryUsage().arrayBuffers;
  const demandes = await Promise.all(membres.map(async (p) => {
    const t = await jeton(p);
    return new Promise<TLSSocket>((fait) => {
      const s = connectTls({ host: '127.0.0.1', port: serveur.port, ca: serveur.cert, checkServerIdentity: () => undefined }, () => {
        s.pause();
        s.write(`GET /v1/lots HTTP/1.1\r\nhost: x\r\nauthorization: Bearer ${t}\r\n\r\n`);
        fait(s);
      });
      s.on('error', () => undefined);
    });
  }));
  await attends(1_500);
  expect(process.memoryUsage().arrayBuffers - avant).toBeLessThan(80e6);
  for (const s of demandes) s.destroy();
}, 30_000);

it('un ordinateur à qui le serveur ne redit que les changements connaît la même liste qu’un nouveau venu', async () => {
  const [bo, chloe] = [poste(), poste()];
  await admet(bo, chloe);
  const portees = ['team', ...Array.from({ length: 3 }, () => `project.${randomUUID()}.${randomUUID()}`)];
  const seqs = new Map<string, number>([[`${ana.deviceId} team`, 1]]);
  const depose = async (p: PosteServeur, scope: string, n: number) => {
    const k = `${p.deviceId} ${scope}`;
    const de = (seqs.get(k) ?? 0) + 1;
    await p.transport.append(scope, de, lots(de, de + n - 1, 'x'), jamais);
    seqs.set(k, de + n - 1);
  };
  for (let tour = 0; tour < 12; tour++) {
    await depose(tour % 2 ? ana : bo, portees[tour % 4]!, 1 + (tour % 3));
    if (tour === 7) await ana.transport.retire(portees[1]!, 2, jamais);
    // Le serveur redémarre : ses repères changent.
    if (tour === 9) await serveur.redemarre();
    if (tour % 3 !== 2) continue;
    expect(trie(await chloe.transport.heads(jamais))).toEqual(trie(serveur.store.heads()));
  }
}, 20_000);

it('des centaines de départs ne recopient pas des centaines de fois l’équipe ; chacun garde ce qu’il pouvait lire', async () => {
  const cle = (admin = false): AccessDevice => {
    const { publicKey } = drawPair('ed25519');
    return { id: deviceIdOf(publicKey), memberId: randomUUID(), signKey: publicKey, admin };
  };
  const partants = Array.from({ length: 300 }, () => cle());
  const depose: TeamSeen = Object.fromEntries([ana.deviceId, ...partants.map((d) => d.id)].map((id) => [id, 1]));
  let reste: AccessDevice[] = [ana.fiche(true), ...partants];
  await serveur.access.replace(ana.deviceId, { seen: { ...depose }, devices: reste }, depose);
  const attendus = new Map<string, TeamSeen>();
  for (const [i, d] of partants.entries()) {
    depose[ana.deviceId] = i + 2;
    depose[partants[(i * 7) % 300]!.id]! += 1;
    reste = reste.filter((r) => r.id !== d.id);
    attendus.set(d.id, { ...depose });
    await serveur.access.replace(ana.deviceId, { seen: { ...depose }, devices: reste }, depose);
  }
  // Un écarté revient : la suite de la liste ne change pas pour les autres.
  const revenu = partants[100]!;
  await serveur.access.replace(ana.deviceId, { seen: { ...depose }, devices: [...reste, revenu] }, depose);
  attendus.delete(revenu.id);
  for (const access of [serveur.access, await Access.open(serveur.dossier, teamId)]) for (const [id, seen] of attendus) expect(access.untilOf(id)).toEqual(seen);
  const fichier = join(serveur.dossier, SERVER_DIR, 'acces.json');
  expect(statSync(fichier).size).toBeLessThan(200_000);
  expect(JSON.parse(readFileSync(fichier, 'utf8'))).toMatchObject({ teamId });
}, 20_000);

it('le plus gros contenu permis passe sur une ligne lente : c’est le silence qui coupe, pas la durée', () => {
  const debit = TEAM_SERVER_LIMITS.blobBytes / ((serveur as unknown as { server: { server: { requestTimeout: number } } }).server.server.requestTimeout / 1000);
  expect(debit).toBeLessThan(32_000);
});
