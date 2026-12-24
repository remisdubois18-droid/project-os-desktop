/** D-541, relevé D-542 : le petit serveur face à un ordinateur admis, écarté ou inconnu qui cherche à le saturer. Les autres continuent, et il se retire. */
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readlinkSync, renameSync, symlinkSync } from 'node:fs';
import { createServer, request } from 'node:https';
import { connect as connectTcp, type AddressInfo, type Socket } from 'node:net';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { connect as connectTls } from 'node:tls';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { drawPair, signBytes } from '../../src/backend/modules/team/keys/curves';
import { deviceIdOf } from '../../src/backend/modules/team/keys/envelope';
import { carryTeam } from '../../src/backend/modules/team/transport/carry';
import { openTeamFolder } from '../../src/backend/shared/team-files';
import { NO_TICK } from '../../src/backend/shared/tick';
import { TEAM_LIMITS, teamEnvelopeSchema, teamSignedText, TeamTransportError, type TeamTransport } from '../../src/core/contracts/team';
import { TEAM_SERVER_LIMITS } from '../../src/core/contracts/team-server';
import { MEMBER_DEVICES } from '../../src/core/team/devices';
import { serverCertificate } from '../../src/team-server/certificate';
import { machineOf } from '../../src/team-server/seats';
import { TeamServer } from '../../src/team-server/server';
import { STORE_RULES, TeamStore } from '../../src/team-server/store';
import { DossierEquipe, lot, lots, octets } from '../helpers/equipe-dossier';
import { jamais, PosteServeur, ServeurEssai } from '../helpers/equipe-serveur';

const Mo = 1024 * 1024;
const REGLES = { ...STORE_RULES };
const LIMITES = { ...TEAM_SERVER_LIMITS };
const regle = (plus: Partial<Record<keyof typeof TEAM_SERVER_LIMITS, number>>): void => void Object.assign(TEAM_SERVER_LIMITS, plus);
let serveur: ServeurEssai;
let teamId: string;
let ana: PosteServeur;
const poste = (memberId = randomUUID()) => new PosteServeur(serveur, teamId, { memberId });
const projet = () => `project.${randomUUID()}.${randomUUID()}`;
const projet0 = projet();
const fichier = (n: number | string) => ({ scope: 'team', kind: 'file', name: `piece-${n}` }) as const;
async function admet(...postes: PosteServeur[]): Promise<void> {
  const seen = Object.fromEntries(serveur.store.heads().filter((h) => h.scope === 'team').map((h) => [h.deviceId, h.seq]));
  ana.equipe = { seen, devices: [ana.fiche(true), ...postes.map((p) => p.fiche())] };
  await ana.transport.heads(jamais);
}
const jeton = (p: PosteServeur) => (p.transport as unknown as { token: Promise<string> }).token;
/** Il ne reste que `place` octets avant la réserve, sur un disque que rien d'autre ne remplit. */
function disqueDe(place: number): void {
  const pris = () => [...(serveur.store as unknown as { usage: Map<string, { bytes: number }> }).usage.values()].reduce((n, u) => n + u.bytes, 0);
  const total = pris() + place;
  STORE_RULES.disk = () => Promise.resolve({ bsize: 1, bavail: STORE_RULES.freeBytes + total - pris(), files: 0, ffree: 0 });
}
/** Demande des lots, et ne lit jamais la réponse. */
/** Une connexion coupée avant d'aboutir est rendue aussi : Windows refuse d'emblée ce que Linux met en attente (recette du 24/12/2026). */
const rendue = (s: Socket, fait: (s: Socket) => void): Socket => s.on('error', () => undefined).on('close', () => fait(s));
const sourd = (chemin: string, t: string): Promise<Socket> => new Promise((fait) => {
  const s = connectTls({ host: '127.0.0.1', port: serveur.port, ca: serveur.cert, checkServerIdentity: () => undefined, ALPNProtocols: ['http/1.1'] }, () => {
    s.pause();
    s.write(`GET /v1/${chemin} HTTP/1.1\r\nhost: x\r\nauthorization: Bearer ${t}\r\n\r\n`);
    fait(s);
  });
  rendue(s, fait);
});
const attends = (ms: number) => new Promise((f) => setTimeout(f, ms));

beforeEach(async () => {
  serveur = await new ServeurEssai().demarre();
  teamId = randomUUID();
  ana = poste();
  ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
  await ana.transport.enter(jamais, (await serveur.access.code())!);
  await ana.transport.append('team', 1, lots(1, 1, 'ana'), jamais);
});
afterEach(async () => {
  vi.restoreAllMocks();
  Object.assign(STORE_RULES, REGLES);
  Object.assign(TEAM_SERVER_LIMITS, LIMITES);
  await serveur.retire();
});

describe('place sur le disque', () => {
  it('disque plein : un administrateur écarte encore quelqu’un ; le reste est refusé', async () => {
    const bo = poste();
    await admet(bo);
    STORE_RULES.freeBytes = Number.MAX_SAFE_INTEGER;
    await expect(bo.transport.putBlob(fichier(1), Buffer.from('x'), jamais)).rejects.toMatchObject({ why: 'full' });
    await expect(bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais)).rejects.toMatchObject({ why: 'full' });
    await expect(ana.transport.append(projet(), 1, lots(1, 1, 'ana'), jamais)).rejects.toMatchObject({ why: 'full' });
    await ana.transport.append('team', 2, lots(2, 2, 'retrait'), jamais);
    ana.equipe = { seen: { [ana.deviceId]: 2 }, devices: [ana.fiche(true)] };
    await ana.transport.heads(jamais);
    expect(serveur.access.isActive(bo.deviceId)).toBe(false);
  });

  it('une personne ne prend pas plus de la moitié de la place, tous ses ordinateurs ensemble ; les autres déposent encore', async () => {
    const personne = randomUUID();
    const [bo, portable, chloe] = [poste(personne), poste(personne), poste()];
    await admet(bo, portable, chloe);
    disqueDe(200 * Mo);
    const plein = new Uint8Array(20 * Mo);
    const essaie = async (p: PosteServeur, n: string): Promise<boolean> => p.transport.putBlob(fichier(n), plein, jamais).then(() => true, (e: { why?: string }) => (expect(e.why).toBe('full'), false));
    let pris = 0;
    for (let n = 0; n < 8; n++) pris += Number(await essaie(n % 2 ? bo : portable, `bo-${n}`));
    expect(pris).toBeGreaterThanOrEqual(3);
    expect(pris).toBeLessThanOrEqual(5);
    expect(await essaie(chloe, 'chloe')).toBe(true);
    // Compté de nouveau après un redémarrage, et rendu quand un contenu part.
    await serveur.redemarre();
    expect(await essaie(bo, 'encore')).toBe(false);
    for (const n of [1, 3]) await bo.transport.removeBlob(fichier(`bo-${n}`), jamais);
    expect(await essaie(bo, 'encore')).toBe(true);
  });

  it('des ordinateurs inscrits puis abandonnés comptent encore ; ceux d’un ordinateur volé, non', async () => {
    const personne = randomUUID();
    const [bo, garde, jetable, suivant, chloe] = [poste(personne), poste(personne), poste(personne), poste(personne), poste()];
    await admet(bo, garde, chloe);
    for (const p of [bo, garde]) await p.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    const inscrit = (par: PosteServeur, p: PosteServeur) => {
      const { id, signKey } = p.fiche();
      return serveur.access.add(par.deviceId, { seq: 1, devices: [{ id, signKey }] }, { [par.deviceId]: 1 });
    };
    // Chacun inscrit le suivant : la suite entière compte.
    await inscrit(bo, jetable);
    await inscrit(jetable, suivant).catch(() => undefined);
    disqueDe(100 * Mo);
    await jetable.transport.putBlob(fichier('jetable'), new Uint8Array(40 * Mo), jamais);
    await admet(bo, garde, chloe);
    expect(serveur.access.isActive(jetable.deviceId)).toBe(false);
    const depose = (p: PosteServeur) => p.transport.putBlob(fichier(p.deviceId), new Uint8Array(20 * Mo), jamais);
    await expect(depose(garde)).rejects.toMatchObject({ why: 'full' });
    await serveur.redemarre();
    await expect(depose(garde)).rejects.toMatchObject({ why: 'full' });
    await depose(chloe);
    // L'ordinateur qui les a inscrits est écarté à son tour.
    await admet(garde, chloe);
    await depose(garde);
  });

  it('le nombre d’entrées du disque se partage aussi', async () => {
    const [bo, chloe] = [poste(), poste()];
    await admet(bo, chloe);
    STORE_RULES.disk = () => Promise.resolve({ bsize: 1, bavail: Number.MAX_SAFE_INTEGER, files: 65_536, ffree: STORE_RULES.freeFiles + 2_000 });
    // Des milliers de petits fichiers, joués par le compte.
    const compte = (serveur.store as unknown as { usage: Map<string, { blobs: Map<string, number> }> }).usage;
    await bo.transport.putBlob(fichier('bo'), Buffer.from('x'), jamais);
    for (let n = 0; n < 5_000; n++) compte.get(bo.deviceId)!.blobs.set(`joué ${n}`, 0);
    await expect(bo.transport.putBlob(fichier('bo-2'), Buffer.from('x'), jamais)).rejects.toMatchObject({ why: 'full' });
    await chloe.transport.putBlob(fichier('chloe'), Buffer.from('x'), jamais);
  });

  it('des envois simultanés ne se partagent pas la même place', async () => {
    const corps = new Uint8Array(20 * Mo);
    disqueDe(50 * Mo);
    await ana.transport.heads(jamais);
    const t = await jeton(ana);
    const empreinte = createHash('sha256').update(corps).digest('hex');
    // Chacun annonce sa taille, passe le contrôle, puis envoie.
    const envois = Array.from({ length: 8 }, (_, n) => {
      const req = request(`${serveur.origine}/v1/contenus/team/file/g${n}`, { method: 'PUT', ca: serveur.cert, checkServerIdentity: () => undefined, headers: { authorization: `Bearer ${t}`, 'content-length': corps.length, 'x-empreinte': empreinte } });
      const statut = new Promise<number>((fait) => req.on('response', (r) => (r.resume(), fait(r.statusCode!))).on('error', () => fait(0)));
      req.write(corps.subarray(0, 1));
      return { req, statut };
    });
    await attends(500);
    for (const { req } of envois) req.end(corps.subarray(1));
    const acceptes = (await Promise.all(envois.map((e) => e.statut))).filter((s) => s === 200).length;
    expect([1, 2]).toContain(acceptes);
    // La place promise est rendue à la fin.
    await serveur.store.putBlob(ana.deviceId, fichier('apres'), { size: 1, sha256: createHash('sha256').update('x').digest('hex') }, (async function* () { yield Buffer.from('x'); })());
  });

  it('la place comptée suit les fichiers : regroupement, retrait et relecture donnent le même compte', async () => {
    STORE_RULES.smallRuns = 8;
    const p = projet();
    for (let n = 1; n <= 20; n++) await ana.transport.append(p, n, [lot(n, 'a', 3_000)], jamais);
    await ana.transport.putBlob(fichier(1), new Uint8Array(4_096), jamais);
    const compte = (s: TeamStore) => (s as unknown as { usage: Map<string, { bytes: number }> }).usage.get(ana.deviceId)!;
    const relu = compte(await TeamStore.open(serveur.dossier, { readOnly: true }));
    const { bytes } = relu;
    expect(compte(serveur.store)).toEqual(relu);
    expect(bytes).toBeGreaterThan(60_000);
    await ana.transport.retire(p, 19, jamais);
    expect(compte(serveur.store).bytes).toBeLessThan(bytes);
  });
});

describe('nombre', () => {
  it('une personne ne multiplie pas les suites ; celles en place avancent, et l’équipe passe toujours', async () => {
    const personne = randomUUID();
    const [bo, portable] = [poste(personne), poste(personne)];
    await admet(bo, portable);
    regle({ scopes: 3 });
    const p = projet();
    await bo.transport.append(p, 1, lots(1, 1), jamais);
    await bo.transport.append(projet(), 1, lots(1, 1), jamais);
    await portable.transport.append(projet(), 1, lots(1, 1), jamais);
    for (const q of [bo, portable]) await expect(q.transport.append(projet(), 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'full' });
    await bo.transport.append(p, 2, lots(2, 2), jamais);
    await bo.transport.append('team', 1, lots(1, 1), jamais);
    await ana.transport.append(projet(), 1, lots(1, 1), jamais);
    // La liste entière se lit toujours d'un coup.
    regle({ allScopes: 6 });
    await expect(ana.transport.append(projet(), 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'full' });
    await ana.transport.append('team', 2, lots(2, 2), jamais);
  });

  it('une suite vidée ou un contenu retiré compte encore : son dossier reste', async () => {
    const bo = poste();
    await admet(bo);
    regle({ scopes: 2 });
    const contenu = () => ({ scope: projet(), kind: 'file', name: 'x' }) as const;
    for (const ref of [contenu(), contenu()]) {
      await bo.transport.putBlob(ref, Buffer.from('x'), jamais);
      await bo.transport.removeBlob(ref, jamais);
    }
    await expect(bo.transport.putBlob(contenu(), Buffer.from('x'), jamais)).rejects.toMatchObject({ why: 'full' });
    await serveur.redemarre();
    await expect(bo.transport.append(projet(), 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'full' });
  });

  it('au-delà de sa part, une personne peut encore dire à l’équipe ce qui la concerne', async () => {
    const bo = poste();
    await admet(bo);
    await bo.transport.putBlob(fichier(1), new Uint8Array(4 * Mo), jamais);
    disqueDe(1 * Mo);
    await expect(bo.transport.append(projet(), 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'full' });
    await bo.transport.append('team', 1, lots(1, 1), jamais);
    STORE_RULES.teamBytes = 0;
    await expect(bo.transport.append('team', 2, lots(2, 2), jamais)).rejects.toMatchObject({ why: 'full' });
  });

  it('ni les contenus', async () => {
    const bo = poste();
    await admet(bo);
    regle({ blobs: 2 });
    for (const n of [1, 2, 2]) await bo.transport.putBlob(fichier(n), Buffer.from(`x${n}`), jamais);
    await expect(bo.transport.putBlob(fichier(3), Buffer.from('x'), jamais)).rejects.toMatchObject({ why: 'full' });
    await ana.transport.putBlob(fichier(3), Buffer.from('x'), jamais);
  });

  it('une liste pleine des portées permises reste lisible par un poste', () => {
    const tete = { scope: projet(), deviceId: randomUUID(), first: 9_999_999_999, seq: 9_999_999_999, sha256: 'a'.repeat(64) };
    expect(JSON.stringify(tete).length * (LIMITES.allScopes + LIMITES.scopes)).toBeLessThan(32 * Mo);
  });
});

describe('connexions', () => {
  it('un ordinateur écarté qui ne lit pas ses réponses n’en fait garder que quelques-unes ; muet, il est coupé', async () => {
    const [bo, chloe] = [poste(), poste()];
    await admet(bo, chloe);
    const p = projet();
    await bo.transport.append(p, 1, lots(1, 14, 'bo', 800 * 1024), jamais);
    await admet(chloe);
    await bo.transport.heads(jamais);
    regle({ stallMs: 3_000 });
    const t = await jeton(bo);
    global.gc?.();
    const avant = process.memoryUsage().arrayBuffers;
    const prises = await Promise.all(Array.from({ length: 40 }, () => sourd(`lots/${p}/${bo.deviceId}?de=1&a=99`, t)));
    await attends(1_500);
    expect(process.memoryUsage().arrayBuffers - avant).toBeLessThan(80e6);
    expect(await chloe.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 1, to: 1 }, jamais)).toHaveLength(1);
    const prisesDe = () => (serveur as unknown as { server: { answers: { busy: Map<string, number> } } }).server.answers.busy.size;
    await expect.poll(prisesDe, { timeout: 15_000 }).toBe(0);
    for (const s of prises) s.destroy();
    expect((await bo.transport.read({ scope: p, deviceId: bo.deviceId, from: 1, to: 14 }, jamais)).length).toBeGreaterThan(1);
  }, 60_000);

  it('raccrocher en attendant son tour rend la place aux suivants', async () => {
    regle({ stallMs: 60_000 });
    const p = projet();
    await ana.transport.append(p, 1, lots(1, 14, 'ana', 800 * 1024), jamais);
    const t = await jeton(ana);
    const prises = await Promise.all(Array.from({ length: 12 }, () => sourd(`lots/${p}/${ana.deviceId}?de=1&a=99`, t)));
    await attends(500);
    const lu = ana.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 1, to: 1 }, jamais);
    for (const s of prises) s.destroy();
    expect(await lu).toHaveLength(1);
  }, 30_000);

  it('un ordinateur écarté ne prend pas les places, ni la part, de ceux que la personne garde', async () => {
    const personne = randomUUID();
    const [vole, garde] = [poste(personne), poste(personne)];
    await admet(vole, garde);
    const p = projet();
    await vole.transport.append(p, 1, lots(1, 14, 'bo', 800 * 1024), jamais);
    await admet(garde);
    await vole.transport.heads(jamais);
    const t = await jeton(vole);
    const prises = await Promise.all(Array.from({ length: 8 }, () => sourd(`lots/${p}/${vole.deviceId}?de=1&a=99`, t)));
    await attends(500);
    expect(await garde.transport.heads(AbortSignal.timeout(3_000))).not.toEqual([]);
    disqueDe(10 * Mo);
    await garde.transport.putBlob(fichier(1), new Uint8Array(Mo), jamais);
    for (const s of prises) s.destroy();
  });

  it('des demandes enchaînées sans attendre la réponse : la connexion est coupée, et rien ne reste tenu', async () => {
    const p = projet();
    await ana.transport.append(p, 1, lots(1, 14, 'ana', 800 * 1024), jamais);
    await ana.transport.putBlob(fichier(1), new Uint8Array(5 * Mo), jamais);
    const t = await jeton(ana);
    const demande = (chemin: string) => `GET /v1/${chemin} HTTP/1.1\r\nhost: x\r\nauthorization: Bearer ${t}\r\n\r\n`;
    for (const chemin of [`lots/${p}/${ana.deviceId}?de=1&a=99`, 'contenus/team/file/piece-1']) {
      for (const n of [2, 8]) {
        const s = connectTls({ host: '127.0.0.1', port: serveur.port, ca: serveur.cert, checkServerIdentity: () => undefined, ALPNProtocols: ['http/1.1'] });
        s.on('error', () => undefined).pause();
        s.write(demande(chemin).repeat(n));
        await attends(300);
        s.destroy();
      }
    }
    const tenues = () => (serveur as unknown as { server: { answers: { busy: Map<string, number> } } }).server.answers.busy.size;
    await expect.poll(tenues).toBe(0);
    if (process.platform === 'linux') await expect.poll(() => readdirSync('/proc/self/fd').filter((f) => { try { return readlinkSync(`/proc/self/fd/${f}`).startsWith(serveur.dossier); } catch { return false; } })).toEqual([]);
    // Deux demandes qui se suivent de près sont servies toutes les deux.
    const reponses = await new Promise<string>((fait) => {
      let recu = '';
      const s = connectTls({ host: '127.0.0.1', port: serveur.port, ca: serveur.cert, checkServerIdentity: () => undefined }, () => s.write(demande('etat').repeat(2)));
      s.on('data', (d: Buffer) => {
        recu += d.toString();
        if (recu.split('HTTP/1.1 200').length === 3) {
          s.destroy();
          fait(recu);
        }
      });
    });
    expect(reponses).toContain(teamId);
  });

  it('la présence se lit, se pose et se retire pendant de gros échanges de la même personne', async () => {
    const p = projet();
    await ana.transport.append(p, 1, lots(1, 14, 'ana', 800 * 1024), jamais);
    const t = await jeton(ana);
    const lues = await Promise.all(Array.from({ length: 6 }, () => sourd(`lots/${p}/${ana.deviceId}?de=1&a=99`, t)));
    const envoyees = await Promise.all(Array.from({ length: 6 }, () => sourd('etat', t).then((s) => s.resume())));
    for (const s of envoyees) s.write(`PUT /v1/recu HTTP/1.1\r\nhost: x\r\nauthorization: Bearer ${t}\r\ncontent-length: 1000\r\n\r\n{`);
    const { answers, arrivals } = (serveur as unknown as { server: Record<'answers' | 'arrivals', { busy: Map<string, number> }> }).server;
    await expect.poll(() => [answers, arrivals].map((f) => [...f.busy.values()])).toEqual([[4], [4]]);
    const vite = () => AbortSignal.timeout(2_000);
    await ana.transport.pulse(Buffer.from('ici'), vite());
    expect(await ana.transport.pulses(vite())).toHaveLength(1);
    await ana.transport.pulse(null, vite());
    expect(await ana.transport.pulses(vite())).toEqual([]);
    for (const s of [...lues, ...envoyees]) s.destroy();
  });

  it('un administrateur redevenu simple membre pendant l’attente n’a plus la liste des demandes d’entrée', async () => {
    const bo = poste();
    const nomme = async (admin: boolean) => {
      ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(admin)] };
      await ana.transport.heads(jamais);
    };
    await nomme(true);
    const p = projet();
    // Plus gros que ce que le réseau garde de lui-même.
    await bo.transport.append(p, 1, lots(1, 1, 'bo', 8 * Mo), jamais);
    const t = await jeton(bo);
    const prises = await Promise.all(Array.from({ length: 4 }, () => sourd(`lots/${p}/${bo.deviceId}?de=1&a=99`, t)));
    const { answers } = (serveur as unknown as { server: { answers: { busy: Map<string, number> } } }).server;
    await expect.poll(() => [...answers.busy.values()]).toEqual([4]);
    const s = await sourd('contenus/team/join', t);
    const recu = new Promise<string>((fait) => s.once('data', (d: Buffer) => fait(d.toString())));
    s.resume();
    await attends(200);
    await nomme(false);
    for (const prise of prises) prise.destroy();
    expect(await recu).toMatch(/^HTTP\/1\.1 403 /);
    s.destroy();
  });

  it('une demande servie ne laisse rien derrière elle', async () => {
    regle({ strangerMs: 29_987 });
    const posees = new Set<unknown>();
    const [pose, retire] = [globalThis.setTimeout, globalThis.clearTimeout];
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: () => void, ms?: number) => {
      const t = pose(f, ms);
      if (ms === 29_987) posees.add(t);
      return t;
    }) as typeof setTimeout);
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation((t) => (posees.delete(t), retire(t)));
    const s = connectTls({ host: '127.0.0.1', port: serveur.port, ca: serveur.cert, checkServerIdentity: () => undefined });
    s.on('error', () => undefined);
    for (let n = 0; n < 50; n++) {
      const lue = new Promise((f) => s.once('data', f));
      s.write('GET /v1/etat HTTP/1.1\r\nhost: x\r\n\r\n');
      await lue;
    }
    await expect.poll(() => posees.size).toBeLessThan(3);
    s.destroy();
  });

  it('une adresse partagée : des connexions d’inconnus n’en privent pas les personnes admises', async () => {
    regle({ peerConnections: 10 });
    const prises = await Promise.all(Array.from({ length: 30 }, () => sourd('etat', 'x'.repeat(20)).then((s) => s.resume())));
    await expect.poll(() => prises.filter((s) => !s.destroyed).length).toBeLessThanOrEqual(10);
    const neuf = poste();
    await admet(neuf);
    expect(await neuf.transport.heads(jamais)).not.toEqual([]);
    for (const s of prises) s.destroy();
  });

  it('ce qu’un ordinateur tenait au moment de son retrait est rendu à la personne', async () => {
    const personne = randomUUID();
    const [vole, garde] = [poste(personne), poste(personne)];
    await admet(vole, garde);
    const p = projet();
    await vole.transport.append(p, 1, lots(1, 14, 'bo', 800 * 1024), jamais);
    const t = await jeton(vole);
    const prises = await Promise.all(Array.from({ length: 8 }, () => sourd(`lots/${p}/${vole.deviceId}?de=1&a=99`, t)));
    await attends(500);
    await admet(garde);
    expect(await garde.transport.heads(AbortSignal.timeout(3_000))).not.toEqual([]);
    for (const s of prises) s.destroy();
  });

  it('une personne n’occupe que sa part des connexions, et les perd une fois écartée', async () => {
    regle({ personConnections: 5, strangers: 3 });
    const bo = poste();
    await admet(bo);
    await bo.transport.heads(jamais);
    const t = await jeton(bo);
    const ouvre = () => sourd('signes', t).then((s) => s.resume());
    const prises: Socket[] = [];
    for (let n = 0; n < 12; n++) prises.push(await ouvre());
    const tenues = () => prises.filter((s) => !s.destroyed).length;
    await expect.poll(tenues).toBeLessThanOrEqual(5);
    await admet();
    // Écarté, il redemande sur ses connexions : elles redeviennent celles d'un inconnu.
    for (const s of prises) if (!s.destroyed) s.write('GET /v1/etat HTTP/1.1\r\nhost: x\r\n\r\n');
    await expect.poll(tenues).toBeLessThanOrEqual(3);
    expect(await ana.transport.heads(jamais)).not.toEqual([]);
    for (const s of prises) s.destroy();
  });

  it('avec TLS aussi, des connexions muettes cèdent leur place avant d’avoir rien négocié', async () => {
    regle({ strangers: 20 });
    const prises = await Promise.all(Array.from({ length: 60 }, () => new Promise<Socket>((fait) => {
      const s = connectTcp(serveur.port, '127.0.0.1', () => fait(s));
      rendue(s, fait).resume();
    })));
    await expect.poll(() => prises.filter((s) => !s.destroyed).length).toBeLessThanOrEqual(20);
    const neuf = poste();
    await admet(neuf);
    expect(await neuf.transport.heads(jamais)).not.toEqual([]);
    for (const s of prises) s.destroy();
  });

  it('une machine se compte par son réseau en IPv6', () => {
    expect(['192.0.2.7', '::ffff:192.0.2.7', '2001:db8:1:2::1', '2001:0db8:1:2:aaaa:0:0:1', '2001:db8::1', 'fe80::1'].map(machineOf)).toEqual(['192.0.2.7', '::ffff:192.0.2.7', '2001:db8:1:2', '2001:db8:1:2', '2001:db8:0:0', 'fe80:0:0:0']);
  });

  it('derrière un relais, des inconnus qui traînent cèdent leur place', async () => {
    const libre = new TeamServer({ store: serveur.store, access: serveur.access, tls: null, origin: 'https://equipe.exemple.fr' });
    const port = await libre.listen(0, '127.0.0.1');
    const prises: Socket[] = [];
    const tenues = () => prises.filter((s) => !s.destroyed).length;
    try {
      regle({ strangerMs: 2_000 });
      for (let n = 0; n < 1_500; n += 100) prises.push(...(await Promise.all(Array.from({ length: 100 }, () => new Promise<Socket>((fait) => {
        const s = connectTcp(port, '127.0.0.1', () => {
          s.write('POST /v1/entree HTTP/1.1\r\nhost: x\r\ncontent-length: 100\r\n\r\n{');
          fait(s);
        });
        rendue(s, fait);
      })))));
      await expect.poll(tenues).toBeLessThanOrEqual(LIMITES.strangers);
      expect((await fetch(`http://127.0.0.1:${port}/v1/etat`)).status).toBe(200);
      await expect.poll(tenues, { timeout: 8_000 }).toBe(0);
    } finally {
      for (const s of prises) s.destroy();
      await libre.close();
    }
  }, 30_000);
});

it('un faux serveur ne fait pas lire un contenu sans fin', async () => {
  let demandes = 0;
  const { key, cert } = await serverCertificate(join(serveur.dossier, 'serveur'));
  const faux = createServer({ key, cert }, (_q, r) => {
    demandes += 1;
    r.end('x');
  });
  await new Promise<void>((f) => faux.listen(0, '127.0.0.1', f));
  try {
    Object.defineProperty(serveur, 'origine', { value: `https://127.0.0.1:${(faux.address() as AddressInfo).port}` });
    expect(await poste().transport.getBlob({ scope: 'team', kind: 'join', name: 'x' }, jamais)).toBeNull();
    expect(demandes).toBe(TEAM_LIMITS.devices);
  } finally {
    faux.closeAllConnections();
    faux.close();
  }
});

describe('beaucoup d’ordinateurs', () => {
  const cles = (n: number): { id: string; signKey: string }[] => Array.from({ length: n }, () => {
    const signKey = drawPair('ed25519').publicKey;
    return { id: deviceIdOf(signKey), signKey };
  });
  const inscrit = (par: PosteServeur, devices: { id: string; signKey: string }[]) => serveur.access.add(par.deviceId, { seq: 1, devices }, { [par.deviceId]: 1 });

  it('une personne inscrit elle-même autant d’ordinateurs que l’équipe en admet ; au-delà, un administrateur passe d’abord', async () => {
    const bo = poste();
    await admet(bo);
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    const siens = cles(MEMBER_DEVICES + 1);
    for (let n = 0; n < MEMBER_DEVICES; n += 16) await inscrit(bo, siens.slice(n, Math.min(n + 16, MEMBER_DEVICES)));
    await expect(inscrit(bo, siens.slice(-1))).rejects.toMatchObject({ reason: 'denied' });
    expect(siens.filter((d) => serveur.access.isActive(d.id))).toHaveLength(MEMBER_DEVICES);
    // La liste d'un administrateur en admet la moitié : le compte repart d'autant, et ceux qu'elle écarte comptent encore.
    const admis = siens.slice(0, MEMBER_DEVICES / 2);
    ana.equipe = { seen: { [ana.deviceId]: 1, [bo.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(), ...admis.map((d) => ({ ...d, memberId: bo.memberId, admin: false }))] };
    await ana.transport.heads(jamais);
    expect(siens.filter((d) => serveur.access.isActive(d.id))).toHaveLength(admis.length);
    const suite = cles(MEMBER_DEVICES / 2 + 1);
    await inscrit(bo, suite.slice(1));
    await expect(inscrit(bo, suite.slice(0, 1))).rejects.toMatchObject({ reason: 'denied' });
  });

  it('plus de cinq cent douze ordinateurs en tout : la liste passe encore, et un retrait aussi', async () => {
    const [bo, chloe] = [poste(), poste()];
    const anciens = cles(700);
    const seen = { [ana.deviceId]: 1, ...Object.fromEntries(anciens.map((d) => [d.id, 1])) };
    const fiches = anciens.map((d) => ({ ...d, memberId: bo.memberId, admin: false }));
    ana.equipe = { seen, devices: [ana.fiche(true), bo.fiche(), chloe.fiche(), ...fiches] };
    await ana.transport.heads(jamais);
    expect([bo.deviceId, chloe.deviceId, anciens.at(-1)!.id].map((id) => serveur.access.isActive(id))).toEqual([true, true, true]);
    await serveur.redemarre();
    ana.equipe = { seen, devices: [ana.fiche(true), chloe.fiche()] };
    await ana.transport.heads(jamais);
    expect([bo.deviceId, chloe.deviceId, anciens.at(-1)!.id].map((id) => serveur.access.isActive(id))).toEqual([false, true, false]);
    await expect(bo.transport.putBlob(fichier(1), Buffer.from('x'), jamais)).rejects.toBeInstanceOf(TeamTransportError);
  });

  it('les siens ne cachent ni un contenu, ni la présence des autres', async () => {
    const [bo, chloe] = [poste(), poste()];
    const siens = cles(600);
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(), chloe.fiche(), ...siens.map((d) => ({ ...d, memberId: bo.memberId, admin: false }))] };
    await ana.transport.heads(jamais);
    // Bo dépose partout un faux du même nom, avant le vrai.
    const faux = Buffer.from('faux');
    for (const { id } of siens) await serveur.store.putBlob(id, fichier(1), { size: faux.length, sha256: octets(faux) }, Readable.from([faux]));
    await ana.transport.putBlob(fichier(1), Buffer.from('vrai'), jamais);
    expect(Buffer.from((await chloe.transport.getBlob(fichier(1), jamais, (b) => Buffer.from(b).toString() === 'vrai'))!).toString()).toBe('vrai');

    const { pulses } = (serveur as unknown as { server: { pulses: Map<string, { at: number; data: string }> } }).server;
    for (const { id } of siens) pulses.set(id, { at: Date.now(), data: '' });
    await ana.transport.pulse(Buffer.from('ici'), jamais);
    const vus = await chloe.transport.pulses(jamais);
    expect(vus).toHaveLength(TEAM_LIMITS.devices);
    expect(vus.map((p) => p.deviceId)).toContain(ana.deviceId);
  });
});

it('un trou entre les deux places n’est sans suite que si l’auteur est encore là pour redéposer', async () => {
  const [bo, parti] = [poste(), poste()];
  await admet(bo, parti);
  for (const p of [bo, parti]) await p.transport.append(projet0, 1, lots(1, 1), jamais);
  await admet(bo);
  const essaie = (qui: string, cle: string | null) => carryTeam(teamId, {
    heads: () => Promise.resolve([{ scope: projet0, deviceId: qui, first: 11, seq: 20, sha256: '0'.repeat(64) }]), listBlobs: () => Promise.resolve([]),
  } as unknown as TeamTransport, ana.transport, {
    identity: () => ana.identity, offer: () => null, isEntering: () => false, isAdmin: () => true, isOut: () => false, signKeyOf: () => cle, access: () => ({ memberId: ana.memberId, seen: {}, devices: [ana.fiche(true), bo.fiche()] }),
  }, jamais);
  expect(await essaie(bo.deviceId, bo.fiche().signKey)).toBe('whole');
  expect(await essaie(parti.deviceId, parti.fiche().signKey)).toBe('partly');
  expect(await essaie(randomUUID(), null)).toBe('partly');
});

describe('quitter un dossier partagé abîmé pour le serveur : le reste passe, et c’est dit', () => {
  const signe = ({ identity }: PosteServeur, n: number): Uint8Array => {
    const { signature: _s, ...reste } = teamEnvelopeSchema.parse(JSON.parse(Buffer.from(lot(n)).toString('utf8')));
    const seal = { ...reste, header: { ...reste.header, teamId: identity.teamId, deviceId: identity.deviceId, stamp: `${'0'.repeat(15)}:0000:${identity.deviceId}` } };
    const { data, ...bare } = seal;
    const signature = signBytes(identity.signing, Buffer.from(teamSignedText({ ...bare, data: octets(Buffer.from(data)) })));
    return Buffer.from(canonicalJson({ ...seal, signature }));
  };
  const cas = {
    'dossier intact': ['bo', null, 'whole'],
    'suite de lots remplacée par un lien': ['bo', ['team'], 'partly'],
    'ordinateur entier remplacé par un lien': ['bo', [], 'partly'],
    'dossier de l’administrateur lui-même remplacé par un lien': ['ana', [], 'partly'],
  } as const;
  it.each(Object.entries(cas))('%s', async (_nom, [qui, abime, attendu]) => {
    const equipe = new DossierEquipe();
    const neuf = await new ServeurEssai().demarre();
    try {
      const [anaS, boS] = [new PosteServeur(neuf, equipe.teamId), new PosteServeur(neuf, equipe.teamId)];
      anaS.equipe = { seen: {}, devices: [anaS.fiche(true), boS.fiche()] };
      await anaS.transport.enter(jamais, (await neuf.access.code())!);
      const [a, b] = [equipe.poste(anaS.deviceId), equipe.poste(boS.deviceId)];
      await openTeamFolder({ folder: equipe.partage, create: equipe.teamId }, NO_TICK);
      await a.transport.append('team', 1, [signe(anaS, 1)], jamais);
      await a.transport.putBlob(fichier(1), Buffer.from('plan'), jamais);
      await b.transport.append('team', 1, [signe(boS, 1)], jamais);
      if (abime !== null) {
        const dossier = equipe.dossier((qui === 'bo' ? b : a).deviceId, ...abime);
        renameSync(dossier, join(equipe.racine, 'ailleurs'));
        symlinkSync(join(equipe.racine, 'ailleurs'), dossier, 'junction');
      }
      const cles = new Map([anaS, boS].map((p) => [p.deviceId, p.identity.signing.publicKey]));
      const porte = {
        identity: () => anaS.identity, offer: () => null, isEntering: () => false, isAdmin: () => true, isOut: () => false, signKeyOf: (id: string) => cles.get(id) ?? null,
        access: () => ({ memberId: anaS.memberId, seen: { [anaS.deviceId]: 1, [boS.deviceId]: 1 }, devices: [anaS.fiche(true), boS.fiche()] }),
      };
      expect(await carryTeam(equipe.teamId, equipe.poste(anaS.deviceId).transport, anaS.transport, porte, jamais)).toBe(attendu);
      expect(Buffer.from((await anaS.transport.getBlob(fichier(1), jamais)) ?? '').toString()).toBe(qui === 'ana' ? '' : 'plan');
      expect(neuf.store.heads().map((h) => h.deviceId).sort()).toEqual((abime === null ? [anaS, boS] : qui === 'bo' ? [anaS] : [boS]).map((p) => p.deviceId).sort());
    } finally {
      await neuf.retire();
      equipe.retire();
    }
  });
});
