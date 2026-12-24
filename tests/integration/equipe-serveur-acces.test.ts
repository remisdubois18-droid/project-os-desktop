/** D-541 : qui le petit serveur reconnaît, quand quelqu'un abuse de sa place ou que le serveur a perdu la sienne. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawPair, signBytes } from '../../src/backend/modules/team/keys/curves';
import { deviceIdOf } from '../../src/backend/modules/team/keys/envelope';
import { canonicalJson } from '../../src/core/domain/canonical';
import { teamSignedText } from '../../src/core/contracts/team';
import { packFrames, TEAM_SERVER_LIMITS } from '../../src/core/contracts/team-server';
import { CODE_FILE, SERVER_DIR } from '../../src/team-server/access';
import { STORE_RULES } from '../../src/team-server/store';
import { lot, lots, octets } from '../helpers/equipe-dossier';
import { jamais, PosteServeur, ServeurEssai } from '../helpers/equipe-serveur';

const REGLES = { ...STORE_RULES };
const LIMITES = { ...TEAM_SERVER_LIMITS };
const Mo = 1024 * 1024;
let serveur: ServeurEssai;
let teamId: string;
let ana: PosteServeur;
const poste = (memberId: string = randomUUID()) => new PosteServeur(serveur, teamId, { memberId });
type Brut = (m: string, p: string, a: object) => Promise<{ body: Buffer }>;
const brut = (p: PosteServeur): Brut => (p.transport as unknown as { ask: Brut }).ask.bind(p.transport);
const admis = (...ps: PosteServeur[]) => ps.map((p) => serveur.access.isActive(p.deviceId));
const ditListe = (p: PosteServeur, seen: object, ...devices: object[]) => brut(p)('PUT', 'acces', { signal: jamais, body: JSON.stringify({ seen, devices }) });
const refus = (geste: Promise<unknown>) => geste.then(() => 'accepté', (e: { why?: string; reason?: string }) => e.why ?? e.reason);
async function liste(seq: number, ...postes: PosteServeur[]): Promise<void> {
  ana.equipe = { seen: { [ana.deviceId]: seq }, devices: [ana.fiche(true), ...postes.map((p) => p.fiche())] };
  await ana.transport.heads(jamais);
}
async function inscrit(par: PosteServeur, n: number): Promise<PosteServeur[]> {
  const siens = Array.from({ length: n }, () => poste(par.memberId));
  for (let i = 0; i < n; i += 16) await brut(par)('POST', 'acces', { signal: jamais, body: JSON.stringify({ seq: 1, devices: siens.slice(i, i + 16).map((p) => ({ id: p.deviceId, signKey: p.identity.signing.publicKey })) }) });
  return siens;
}
const recu = (portees: number) => Object.fromEntries(Array.from({ length: portees }, () => [`project.${randomUUID()}.${randomUUID()}`, Object.fromEntries(Array.from({ length: 20 }, () => [randomUUID(), 1]))]));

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

describe('retirer un administrateur malveillant', () => {
  let eve: PosteServeur;
  let bo: PosteServeur;
  beforeEach(async () => {
    [eve, bo] = [poste(), poste()];
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), eve.fiche(true), bo.fiche()] };
    await ana.transport.heads(jamais);
    await eve.transport.heads(jamais);
  });
  const retraitParAna = async () => {
    await ana.transport.append('team', 2, lots(2, 2, 'retrait'), jamais);
    await liste(2, bo);
  };
  /** Lot d'équipe valable, d'un ordinateur dont personne n'a entendu parler. */
  async function fantome(): Promise<string> {
    const cle = drawPair('ed25519');
    const deviceId = deviceIdOf(cle.publicKey);
    const zeros = (n: number) => Buffer.alloc(n).toString('base64');
    const header = { format: 'project-os/team-op', version: 1, teamId, scope: { kind: 'team' }, deviceId, seq: 1, previous: null, stamp: `${'0'.repeat(15)}:0000:${deviceId}`, seen: {}, teamSeen: {}, keyId: teamId };
    const data = Buffer.from('rien').toString('base64');
    const open = { header, iv: zeros(12), tag: zeros(16) };
    const signature = signBytes(cle, Buffer.from(teamSignedText({ ...open, data: octets(Buffer.from(data)) } as never)));
    await brut(eve)('POST', 'reprise/team?de=1', { signal: jamais, body: packFrames([Buffer.from(canonicalJson({ ...open, data, signature }))]), headers: { 'x-cle': cle.publicKey } });
    return deviceId;
  }

  it('sa liste cite les lots d’un ordinateur inventé : elle ne retient pas son retrait', async () => {
    await ditListe(eve, { [ana.deviceId]: 1, [await fantome()]: 1 }, ana.fiche(true), eve.fiche(true), bo.fiche());
    await retraitParAna();
    expect(admis(ana, eve, bo)).toEqual([true, false, true]);
  });
  it('sa liste cite un second ordinateur à elle, déjà sorti', async () => {
    const eve2 = poste(eve.memberId);
    await ditListe(eve, { [ana.deviceId]: 1 }, ana.fiche(true), eve.fiche(true), eve2.fiche(true), bo.fiche());
    await eve2.transport.append('team', 1, lots(1, 2, 'illisible'), jamais);
    await ditListe(eve, { [ana.deviceId]: 1, [eve2.deviceId]: 2 }, ana.fiche(true), eve.fiche(true), bo.fiche());
    await retraitParAna();
    expect(admis(ana, eve, bo)).toEqual([true, false, true]);
  });
  it('elle écarte tout le monde : un nouveau code rend vraiment la main, même si elle réagit et que le serveur redémarre', async () => {
    await ditListe(eve, { [ana.deviceId]: 1, [await fantome()]: 1 }, eve.fiche(true));
    expect(admis(ana, eve, bo)).toEqual([false, true, false]);
    ana.equipe = null;
    expect(await ana.transport.enter(jamais, await serveur.access.drawCode())).toBe('admin');
    expect(await refus(ditListe(eve, { [ana.deviceId]: 1 }, eve.fiche(true)))).toBe('denied');
    await serveur.redemarre();
    await liste(1, bo);
    expect(admis(ana, eve, bo)).toEqual([true, false, true]);
  });
  it('reprendre la main ne change pas ce que les ordinateurs déjà sortis peuvent lire', async () => {
    const sortis = Array.from({ length: 5 }, () => poste());
    for (let n = 0; n <= 5; n++) {
      if (n > 0) await ana.transport.append('team', n + 1, lots(n + 1, n + 1, 'ana'), jamais);
      // Le lot de Bo arrive avec la sortie du troisième : les suivants le lisent parce que lui le lit.
      if (n === 3) await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
      ana.equipe = { seen: { [ana.deviceId]: n + 1, ...(n >= 3 ? { [bo.deviceId]: 1 } : {}) }, devices: [ana.fiche(true), bo.fiche(), ...sortis.slice(n).map((p) => p.fiche())] };
      await ana.transport.heads(jamais);
    }
    const lisible = () => [0, 1, 3, 4].map((i) => [ana, bo].map((p) => serveur.access.untilOf(sortis[i]!.deviceId)?.[p.deviceId]));
    const avant = [[2, undefined], [3, undefined], [5, 1], [6, 1]];
    expect(lisible()).toEqual(avant);
    await sortis[2]!.transport.enter(jamais, await serveur.access.drawCode());
    expect(lisible()).toEqual(avant);
    await serveur.redemarre();
    expect(lisible()).toEqual(avant);
  });
  it('un administrateur seulement en retard ne défait pas la liste d’un autre', async () => {
    const eva = poste();
    await ana.transport.append('team', 2, lots(2, 2, 'nomme'), jamais);
    ana.equipe = { seen: { [ana.deviceId]: 2 }, devices: [ana.fiche(true), eve.fiche(true), bo.fiche(), eva.fiche(true)] };
    await ana.transport.heads(jamais);
    await eva.transport.append('team', 1, lots(1, 1, 'ecarte'), jamais);
    await ditListe(eva, { [ana.deviceId]: 2, [eva.deviceId]: 1 }, ana.fiche(true), eve.fiche(true), eva.fiche(true));
    // Ne connaît pas encore Eva, puis la croit simple membre.
    for (const deEva of [[], [eva.fiche()]]) expect(await refus(ditListe(eve, { [ana.deviceId]: 1 }, ana.fiche(true), eve.fiche(true), bo.fiche(), ...deEva))).toBe('stale');
    expect(admis(ana, eve, eva, bo)).toEqual([true, true, true, false]);
  });
});

describe('un simple membre', () => {
  let bo: PosteServeur;
  const pris = () => [...(serveur.store as unknown as { usage: Map<string, { bytes: number }> }).usage.values()].reduce((n, u) => n + u.bytes, 0);
  beforeEach(async () => {
    bo = poste();
    await liste(1, bo);
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
  });

  it('ce que ses ordinateurs disent avoir reçu est compté ensemble, oublié à leur sortie, et ne vide pas le disque', async () => {
    const siens = await inscrit(bo, 4);
    const dits = [];
    const accuse = (p: PosteServeur, recus: object) => refus(brut(p)('PUT', 'recu', { signal: jamais, body: JSON.stringify(recus) }));
    for (const p of siens) dits.push(await accuse(p, recu(3_800)));
    expect(dits).toEqual(['accepté', 'accepté', 'full', 'full']);
    await serveur.redemarre();
    expect(await accuse(siens[2]!, recu(3_800))).toBe('full');
    // Ce n'est qu'un signe de vie : son refus n'arrête pas un passage.
    expect(await refus(siens[2]!.transport.acknowledge(recu(3_800), jamais))).toBe('accepté');
    STORE_RULES.disk = () => Promise.resolve({ bsize: 1, bavail: STORE_RULES.freeBytes, files: 0, ffree: 0 });
    expect(await accuse(bo, { team: { [ana.deviceId]: 1 } })).toBe('full');
    STORE_RULES.disk = REGLES.disk;
    // Bo sort, puis revient : la place de ses ordinateurs est rendue.
    await ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais);
    ana.equipe = { seen: { [ana.deviceId]: 2, [bo.deviceId]: 1 }, devices: [ana.fiche(true)] };
    await ana.transport.heads(jamais);
    expect(serveur.store.signs()).toEqual([]);
  }, 30_000);

  it('changer d’ordinateur ne lui rend pas toute sa part du disque', async () => {
    const chloe = poste();
    STORE_RULES.disk = () => Promise.resolve({ bsize: 1, bavail: STORE_RULES.freeBytes + 40 * Mo - pris(), files: 0, ffree: 0 });
    for (let tour = 0; tour < 5; tour++) {
      const jetable = poste(bo.memberId);
      await liste(1, bo, chloe, jetable);
      for (let n = 0; (await refus(jetable.transport.putBlob({ scope: 'team', kind: 'file', name: `f${tour}-${n}` }, new Uint8Array(Mo), jamais))) === 'accepté'; n++);
      await liste(1, bo, chloe);
    }
    expect(await refus(chloe.transport.putBlob({ scope: 'team', kind: 'file', name: 'chloe' }, new Uint8Array(Mo), jamais))).toBe('accepté');
  }, 30_000);

  it('ni la borne des contenus et des suites ; et l’équipe entière a la sienne', async () => {
    Object.assign(TEAM_SERVER_LIMITS, { blobs: 4, scopes: 4, allBlobs: 10 });
    let [contenus, suites] = [0, 0];
    for (let tour = 0; tour < 4; tour++) {
      const jetable = poste(bo.memberId);
      await liste(1, bo, jetable);
      for (let n = 0; n < 6; n++) {
        contenus += (await refus(jetable.transport.putBlob({ scope: 'team', kind: 'file', name: `f${tour}-${n}` }, new Uint8Array(1), jamais))) === 'accepté' ? 1 : 0;
        suites += (await refus(jetable.transport.append(`project.${randomUUID()}.${randomUUID()}`, 1, lots(1, 1), jamais))) === 'accepté' ? 1 : 0;
      }
      await liste(1, bo);
    }
    // Huit suites en tout, dont « équipe » pour trois de ses ordinateurs.
    expect([contenus, suites]).toEqual([8, 5]);
    const siens = [];
    for (let n = 0; n < 4; n++) siens.push(await refus(ana.transport.putBlob({ scope: 'team', kind: 'file', name: `ana-${n}` }, new Uint8Array(1), jamais)));
    expect(siens).toEqual(['accepté', 'accepté', 'full', 'full']);
  }, 30_000);

  it('ses invitations, remplies de fausses demandes, ne ferment pas l’entrée à qu’un administrateur invite', async () => {
    Object.assign(TEAM_SERVER_LIMITS, { allGuestBlobs: 16 });
    const demande = (name: string) => ({ scope: 'team', kind: 'join', name }) as const;
    let passees = 0;
    for (let porte = 0; porte < 4; porte++) {
      await bo.transport.putBlob(demande(`porte-${porte}`), lot(1), jamais);
      const faux = poste();
      faux.offre = `porte-${porte}`;
      for (let n = 0; n < 4; n++) passees += (await refus(faux.transport.putBlob(demande(`d-${porte}-${n}`), lot(1), jamais))) === 'accepté' ? 1 : 0;
    }
    expect(passees).toBe(8);
    await ana.transport.putBlob(demande('vraie'), lot(1), jamais);
    const zoe = poste();
    zoe.offre = 'vraie';
    expect(await refus(zoe.transport.putBlob(demande('zoe'), lot(1), jamais))).toBe('accepté');
  });

  it('ni celle que l’équipe garde pour ses propres lots, quand le disque est plein', async () => {
    Object.assign(STORE_RULES, { teamBytes: 24_000, disk: () => Promise.resolve({ bsize: 1, bavail: STORE_RULES.freeBytes + 400_000 - pris(), files: 0, ffree: 0 }) });
    const passes = [];
    for (let tour = 0; tour < 5; tour++) {
      const jetable = poste(bo.memberId);
      await liste(1, bo, jetable);
      for (let n = 0; (await refus(jetable.transport.putBlob({ scope: 'team', kind: 'file', name: `f${tour}-${n}` }, new Uint8Array(4_096), jamais))) === 'accepté'; n++);
      passes.push(await refus(jetable.transport.append('team', 1, [Buffer.concat([lot(1), Buffer.alloc(8_000, 32)])], jamais)));
      await liste(1, bo);
    }
    expect(passes).toEqual(['accepté', 'accepté', 'accepté', 'full', 'full']);
  });

  it('écarté pendant qu’il envoie un gros contenu, il est coupé', async () => {
    Object.assign(TEAM_SERVER_LIMITS, { strangerMs: 200 });
    await bo.transport.heads(jamais);
    const jeton = await (bo.transport as unknown as { token: Promise<string> }).token;
    const envoi = request(`${serveur.origine}/v1/contenus/team/file/gros`, { method: 'PUT', ca: serveur.cert, checkServerIdentity: () => undefined, headers: { authorization: `Bearer ${jeton}`, 'content-length': 50 * Mo, 'x-empreinte': '0'.repeat(64) } });
    const coupe = new Promise((fait) => envoi.once('error', () => fait('coupé')).once('response', (r) => fait(r.statusCode)));
    envoi.write(new Uint8Array(1_000));
    const enCours = () => (serveur as unknown as { server: { taking: Map<unknown, string> } }).server.taking.size;
    await vi.waitFor(() => expect(enCours()).toBe(1), { timeout: 5_000 });
    await liste(1);
    expect(await coupe).toBe('coupé');
    await vi.waitFor(() => expect(enCours()).toBe(0), { timeout: 5_000 });
  }, 15_000);

  it('un ordinateur donné trois fois dans le même envoi ne s’inscrit qu’une fois', async () => {
    const autre = poste(bo.memberId);
    const cle = { id: autre.deviceId, signKey: autre.identity.signing.publicKey };
    await brut(bo)('POST', 'acces', { signal: jamais, body: JSON.stringify({ seq: 1, devices: [cle, cle, cle] }) });
    const { kept } = serveur.access as unknown as { kept: { active: { id: string }[]; added: unknown[] } };
    expect([kept.active.filter((d) => d.id === autre.deviceId).length, kept.added.length]).toEqual([1, 1]);
  });
});

describe('qui n’est pas de l’équipe', () => {
  it('ne suit pas le rythme de ses échanges, sauf pour attendre la réponse à son invitation', async () => {
    const inconnu = poste();
    expect(await refus(brut(inconnu)('GET', 'nouvelles?depuis=', { signal: jamais }))).toBe('denied');
    await ana.transport.putBlob({ scope: 'team', kind: 'join', name: 'porte' }, lot(1), jamais);
    expect(await refus(brut(inconnu)('GET', 'nouvelles?depuis=', { signal: jamais, headers: { 'x-porte': 'porte' } }))).toBe('accepté');
    inconnu.offre = 'porte';
    let reveils = 0;
    const cesse = inconnu.transport.watch(() => (reveils += 1));
    await vi.waitFor(() => expect((serveur as unknown as { server: { waiting: Set<unknown> } }).server.waiting.size).toBe(1), { timeout: 5_000 });
    await ana.transport.putBlob({ scope: 'team', kind: 'join', name: 'reponse' }, lot(1), jamais);
    await vi.waitFor(() => expect(reveils).toBe(1), { timeout: 5_000 });
    cesse();
  }, 15_000);

  it('le code du premier démarrage ne sert plus, même si son effacement a manqué', async () => {
    await serveur.retire();
    serveur = await new ServeurEssai().demarre();
    vi.spyOn(serveur.access, 'spend').mockRejectedValueOnce(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }));
    const code = (await serveur.access.code())!;
    ana = poste();
    ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
    await ana.transport.enter(jamais, code);
    await ana.transport.append('team', 1, lots(1, 1, 'ana'), jamais).catch(() => undefined);
    await serveur.redemarre();
    expect(await refus(poste().transport.enter(jamais, code))).toBe('code');
  });

  it('un code illisible sur le serveur est une panne, pas une absence de code', async () => {
    const fichier = join(serveur.dossier, SERVER_DIR, CODE_FILE);
    rmSync(fichier, { force: true });
    expect(await serveur.access.code()).toBeNull();
    mkdirSync(fichier);
    await expect(serveur.access.code()).rejects.toMatchObject({ code: expect.stringMatching(/EISDIR|EPERM|EACCES/) });
  });

  it('une liste ne fait garder ni un ordinateur sorti dont la clé n’est pas la sienne, ni un identifiant inventé', async () => {
    const [bo, eve] = [poste(), poste()];
    const donne = (out: object[]) => brut(ana)('PUT', 'acces', { signal: jamais, body: JSON.stringify({ seen: { [ana.deviceId]: 1, [randomUUID()]: 9 }, devices: [ana.fiche(true), bo.fiche()], out }) });
    expect(await refus(donne([{ ...eve.fiche(), signKey: bo.fiche().signKey }]))).toBe('bad');
    expect(await refus(donne([eve.fiche()]))).toBe('accepté');
    expect((serveur.access as unknown as { kept: { seen: object } }).kept.seen).toEqual({ [ana.deviceId]: 1 });
  });

  it('sorti avant que l’équipe n’arrive au serveur, il l’apprend quand même', async () => {
    const bo = poste();
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), poste().fiche()], out: [bo.fiche()] };
    await ana.transport.heads(jamais);
    expect(await bo.transport.enter(jamais)).toBe('gone');
    expect(await bo.transport.heads(jamais)).toMatchObject([{ deviceId: ana.deviceId, seq: 1 }]);
  });
});

describe('une équipe qui a eu beaucoup d’ordinateurs', () => {
  const cles = (n: number, memberId: string) => Array.from({ length: n }, () => {
    const signKey = drawPair('ed25519').publicKey;
    return { id: deviceIdOf(signKey), memberId, signKey, admin: false };
  });
  it('après un retrait, le serveur redémarre', async () => {
    const bo = poste();
    const siens = cles(700, bo.memberId);
    const seen = { [ana.deviceId]: 1, ...Object.fromEntries(siens.map((d) => [d.id, 1])) };
    for (const devices of [[ana.fiche(true), bo.fiche(), ...siens], [ana.fiche(true)]]) {
      ana.equipe = { seen, devices };
      await ana.transport.heads(jamais);
    }
    await serveur.redemarre();
    expect(admis(ana, bo)).toEqual([true, false]);
  });
  it('les faux exemplaires d’une personne écartée ne cachent pas un contenu', async () => {
    const chloe = poste();
    const siens = cles(600, randomUUID());
    const ref = { scope: 'team', kind: 'file', name: 'piece' } as const;
    const faux = Buffer.from('faux');
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), chloe.fiche(), ...siens] };
    await ana.transport.heads(jamais);
    for (const { id } of siens) await serveur.store.putBlob(id, ref, { size: faux.length, sha256: octets(faux) }, Readable.from([faux]));
    await ana.transport.putBlob(ref, Buffer.from('vrai'), jamais);
    await liste(1, chloe);
    expect(Buffer.from((await chloe.transport.getBlob(ref, jamais, (b) => Buffer.from(b).toString() === 'vrai')) ?? '').toString()).toBe('vrai');
  }, 30_000);
  it('une personne n’inscrit plus d’ordinateur quand la liste est pleine', async () => {
    const bo = poste();
    await liste(1, bo);
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    Object.assign(TEAM_SERVER_LIMITS, { listed: 4 });
    await inscrit(bo, 2);
    expect(await refus(inscrit(bo, 1))).toBe('denied');
  });
});

describe('ce que chacun apprend du serveur', () => {
  it('son propre envoi ne cache pas celui d’un autre, arrivé juste avant', async () => {
    const bo = poste();
    await liste(1, bo);
    const nouvelles = async (depuis: string) => JSON.parse((await brut(bo)('GET', `nouvelles?depuis=${depuis}`, { signal: jamais })).body.toString()) as { at: string; news: boolean };
    const { at } = await nouvelles('');
    await ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais);
    for (const n of [1, 2]) await bo.transport.append('team', n, lots(n, n, 'bo'), jamais);
    const apres = await nouvelles(at);
    expect(apres.news).toBe(true);
    await bo.transport.append('team', 3, lots(3, 3, 'bo'), jamais);
    expect((await nouvelles(apres.at)).news).toBe(false);
  }, 15_000);

  it('une réponse partielle complète la liste qui a servi de repère, même si une autre est arrivée entre-temps', async () => {
    const tete = (scope: string) => ({ scope, deviceId: ana.deviceId, seq: 1, digest: '0'.repeat(64) });
    const interne = ana.transport as unknown as { known: { at: string; heads: Map<string, object> }; askJson: () => Promise<object>; look(s: AbortSignal): Promise<{ scope: string }[]> };
    interne.known = { at: 'a.1', heads: new Map([['team x', tete('team')]]) };
    interne.askJson = () => {
      interne.known = { at: 'b.1', heads: new Map() };
      return Promise.resolve({ role: 'admin', access: null, at: 'a.2', partial: true, heads: [tete('project.neuf')] });
    };
    expect((await interne.look(jamais)).map((h) => h.scope)).toEqual(['team', 'project.neuf']);
  });
});
