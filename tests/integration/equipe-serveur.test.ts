/** Petit serveur d'équipe (D-541) : dépôt, lecture, contenus, arrêts, et qui a le droit de quoi. Les vrais Espaces de travail sont dans `equipe-serveur-postes`. */
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:https';
import type { AddressInfo } from 'node:net';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { SERVER_TIMES, ServerClient } from '../../src/backend/modules/team/transport/server/client';
import { SERVER_WATCH } from '../../src/backend/modules/team/transport/server/transport';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { packFrames, TEAM_SERVER_LIMITS } from '../../src/core/contracts/team-server';
import { makeCertificate, pinOf } from '../../src/team-server/certificate';
import { STORE_RULES, TeamStore } from '../../src/team-server/store';
import { empreinte, lot, lots, octets, textes } from '../helpers/equipe-dossier';
import { jamais, PosteServeur, ServeurEssai } from '../helpers/equipe-serveur';

const empreinteDe = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const TEMPS = { ...SERVER_TIMES };
const ECOUTE = { ...SERVER_WATCH };
const REGLES = { ...STORE_RULES };
/** L'heure du disque : le serveur date le dernier signe de chacun par celle d'un fichier. */
const heureDuDisque = (): number => {
  const dossier = mkdtempSync(join(tmpdir(), 'pos-heure-'));
  try {
    writeFileSync(join(dossier, 'maintenant'), '');
    return statSync(join(dossier, 'maintenant')).mtimeMs;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
};
const projet = `project.${randomUUID()}.${randomUUID()}`;
let serveur: ServeurEssai;
let teamId: string;
/** Administrateur, qui a ouvert l'équipe et déposé son premier lot. */
let ana: PosteServeur;

const poste = (memberId?: string) => new PosteServeur(serveur, teamId, memberId === undefined ? {} : { memberId });
/** Ana dit au serveur qui est admis, d'après tout ce qui est déposé. */
async function admet(...postes: PosteServeur[]): Promise<void> {
  const seen = Object.fromEntries(serveur.store.heads().filter((h) => h.scope === 'team').map((h) => [h.deviceId, h.seq]));
  ana.equipe = { seen, devices: [ana.fiche(true), ...postes.map((p) => p.fiche())] };
  await ana.transport.heads(jamais);
}
const membre = async (): Promise<PosteServeur> => {
  const p = poste();
  await admet(p);
  return p;
};

beforeEach(async () => {
  Object.assign(SERVER_WATCH, { pauseMs: 5, retryMs: 50 });
  serveur = await new ServeurEssai().demarre();
  teamId = randomUUID();
  ana = poste();
  ana.equipe = { seen: {}, devices: [ana.fiche(true)] };
  await ana.transport.enter(jamais, (await serveur.access.code())!);
  await ana.transport.append('team', 1, lots(1, 1, 'ana'), jamais);
});
afterEach(async () => {
  Object.assign(SERVER_TIMES, TEMPS);
  Object.assign(SERVER_WATCH, ECOUTE);
  Object.assign(STORE_RULES, REGLES);
  vi.restoreAllMocks();
  await serveur.retire();
});

describe('lots', () => {
  it('déposés par l’un, lus par l’autre, dans chaque portée', async () => {
    const bo = await membre();
    await ana.transport.append('team', 2, lots(2, 4, 'ana'), jamais);
    await ana.transport.append(projet, 1, lots(1, 1, 'p'), jamais);
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    const heads = await bo.transport.heads(jamais);
    expect(heads).toHaveLength(3);
    expect(heads).toContainEqual({ scope: 'team', deviceId: ana.deviceId, first: 1, seq: 4, sha256: empreinte(lot(4, 'ana')) });
    expect(textes(await bo.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 2, to: 9 }, jamais))).toEqual(textes(lots(2, 4, 'ana')));
    expect(await bo.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 5, to: 9 }, jamais)).toEqual([]);
    expect(await bo.transport.read({ scope: projet, deviceId: bo.deviceId, from: 1, to: 1 }, jamais)).toEqual([]);
  });

  it('rejouer un dépôt est sans effet ; un trou ou un autre contenu est refusé', async () => {
    const { transport, deviceId } = ana;
    await transport.append('team', 1, lots(1, 3, 'ana'), jamais);
    await transport.append('team', 1, lots(1, 3, 'ana'), jamais);
    await expect(transport.append('team', 5, lots(5, 5, 'ana'), jamais)).rejects.toMatchObject({ reason: 'gap', last: 3 });
    await expect(transport.append('team', 3, lots(3, 4, 'copie'), jamais)).rejects.toMatchObject({ reason: 'taken', last: 3 });
    await transport.append('team', 2, lots(2, 6, 'ana'), jamais);
    expect(textes(await transport.read({ scope: 'team', deviceId, from: 1, to: 6 }, jamais))).toEqual(textes(lots(1, 6, 'ana')));
  });

  it('grande quantité : lue par parts bornées jusqu’au bout', async () => {
    const { transport, deviceId } = ana;
    const tout = [...lots(1, 1_200, 'ana'), ...lots(1_201, 1_206, 'ana', 5 * 1024 * 1024)];
    await transport.append('team', 1, tout, jamais);
    const lus: Uint8Array[] = [];
    let appels = 0;
    for (;;) {
      const part = await transport.read({ scope: 'team', deviceId, from: lus.length + 1, to: 5_000 }, jamais);
      if (part.length === 0) break;
      // Un lot plus gros que la part passe seul.
      if (part.length > 1) expect(part.reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(TEAM_SERVER_LIMITS.readBytes);
      lus.push(...part);
      appels += 1;
    }
    expect(appels).toBeGreaterThan(1);
    expect(lus.map(octets)).toEqual(tout.map(octets));
  });

  it('petits dépôts regroupés, retrait du début, reprise après un redémarrage', async () => {
    STORE_RULES.smallRuns = 8;
    const { transport, deviceId } = ana;
    for (let n = 1; n <= 20; n++) await transport.append(projet, n, lots(n, n), jamais);
    const suites = () => serveur.ecrits().match(new RegExp(`${projet}[\\\\/]lots-\\d+-\\d+\\.lots\\n`, 'g'))!.length;
    expect(suites()).toBeLessThan(9);
    await transport.retire(projet, 10, jamais);
    await transport.retire(projet, 99, jamais);
    const [tete] = (await transport.heads(jamais)).filter((h) => h.scope === projet);
    expect(tete).toMatchObject({ seq: 20 });
    expect(tete!.first).toBeGreaterThan(1);
    await expect(transport.read({ scope: projet, deviceId, from: 1, to: 5 }, jamais)).rejects.toMatchObject({ reason: 'retired' });
    await serveur.redemarre();
    // Même transport : il se présente de nouveau tout seul.
    expect((await transport.heads(jamais)).filter((h) => h.scope === projet)).toEqual([tete]);
    expect(textes(await transport.read({ scope: projet, deviceId, from: tete!.first, to: 20 }, jamais))).toEqual(textes(lots(tete!.first, 20)));
  });

  it('fichier coupé sur le disque : ce qui est entier reste, l’auteur redépose la suite', async () => {
    const bo = await membre();
    await bo.transport.append(projet, 1, lots(1, 4), jamais);
    const fichier = join(serveur.dossier, '.project-os-equipe', bo.deviceId, projet, 'lots-0000000001-0000000004.lots');
    truncateSync(fichier, readFileSync(fichier).length - 10);
    await expect(ana.transport.read({ scope: projet, deviceId: bo.deviceId, from: 4, to: 4 }, jamais)).rejects.toMatchObject({ reason: 'damaged' });
    await serveur.redemarre();
    expect((await ana.transport.heads(jamais)).find((h) => h.scope === projet)).toMatchObject({ seq: 3, sha256: empreinte(lot(3)) });
    await expect(bo.transport.append(projet, 5, lots(5, 5), jamais)).rejects.toMatchObject({ reason: 'gap', last: 3 });
    await bo.transport.append(projet, 4, lots(4, 5), jamais);
    expect(textes(await ana.transport.read({ scope: projet, deviceId: bo.deviceId, from: 1, to: 5 }, jamais))).toEqual(textes(lots(1, 5)));
  });

  it('disque presque plein : refusé avant d’écrire', async () => {
    Object.assign(STORE_RULES, { freeBytes: Number.MAX_SAFE_INTEGER, lastBytes: Number.MAX_SAFE_INTEGER });
    await expect(ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais)).rejects.toMatchObject({ reason: 'away', why: 'full' });
  });

  it('identifiants étrangers refusés, ici comme par le serveur', async () => {
    for (const scope of ['../team', 'TEAM', '', projet.slice(0, -1)]) await expect(ana.transport.append(scope, 1, lots(1, 1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    const brut = (methode: string, chemin: string, corps?: Uint8Array) => (ana.transport as unknown as { ask: (m: string, p: string, a: object) => Promise<unknown> }).ask(methode, chemin, { signal: jamais, ...(corps ? { body: corps } : {}) });
    for (const chemin of ['lots/..%2F..%2Fserveur?de=1', 'lots/team/..%2F..?de=1&a=2', 'contenus/team/file/..%2Fx', 'contenus/team/serveur/x', 'lots/team/%zz?de=1&a=1', 'lots/team?de=0', 'lots/team?de=1e3']) {
      await expect(brut(chemin.includes('contenus') || chemin.includes('&a') ? 'GET' : 'POST', chemin, chemin.includes('&a') || chemin.includes('contenus') ? undefined : lot(1)), chemin).rejects.toMatchObject({ reason: 'bad' });
    }
    await expect(brut('POST', 'lots/team?de=2', new Uint8Array([0, 0, 0, 9, 1]))).rejects.toMatchObject({ reason: 'bad' });
  });
});

describe('contenus et signes', () => {
  it('déposés, comparés, listés, retirés par leur seul auteur', async () => {
    const bo = await membre();
    const ref = { scope: projet, kind: 'file', name: 'a'.repeat(64) } as const;
    const [vrai, faux] = [Buffer.from('le vrai'), Buffer.from('un faux')];
    await bo.transport.putBlob(ref, faux, jamais);
    await ana.transport.putBlob(ref, vrai, jamais);
    const lu = await bo.transport.getBlob(ref, jamais, (b) => Buffer.from(b).equals(vrai));
    expect(Buffer.from(lu!)).toEqual(vrai);
    expect(await bo.transport.getBlob({ ...ref, name: 'absent' }, jamais)).toBeNull();
    expect(await ana.transport.listBlobs(projet, 'file', jamais)).toEqual([{ name: ref.name, size: 7 }]);
    await bo.transport.removeBlob(ref, jamais);
    await serveur.redemarre();
    expect(Buffer.from((await bo.transport.getBlob(ref, jamais))!)).toEqual(vrai);
    await ana.transport.putBlob({ ...ref, name: 'vide' }, new Uint8Array(), jamais);
    expect(await bo.transport.getBlob({ ...ref, name: 'vide' }, jamais)).toHaveLength(0);
    const gros = Buffer.alloc(30 * 1024 * 1024, 'project-os');
    await ana.transport.putBlob({ ...ref, name: 'gros' }, gros, jamais);
    expect(octets((await bo.transport.getBlob({ ...ref, name: 'gros' }, jamais))!)).toBe(octets(gros));
  });

  it('dernier signe de chacun', async () => {
    const bo = await membre();
    await bo.transport.acknowledge({ team: { [ana.deviceId]: 1 } }, jamais);
    await serveur.redemarre();
    const [signe] = await ana.transport.signs(jamais);
    expect(signe).toMatchObject({ deviceId: bo.deviceId, received: {} });
    expect(heureDuDisque() - Date.parse(signe!.at)).toBeLessThan(60_000);
  });

  it('réveille les autres tout de suite, pas celui qui a écrit, et après une panne', async () => {
    const bo = await membre();
    const [chezAna, chezBo] = [vi.fn(), vi.fn()];
    const arrets = [ana.transport.watch(chezAna), bo.transport.watch(chezBo)];
    await new Promise((fait) => setTimeout(fait, 300));
    expect(chezBo).not.toHaveBeenCalled();
    const debut = Date.now();
    await ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais);
    await vi.waitFor(() => expect(chezBo).toHaveBeenCalled(), 1_000);
    expect(Date.now() - debut).toBeLessThan(1_000);
    expect(chezAna).not.toHaveBeenCalled();
    chezBo.mockClear();
    await serveur.arrete();
    await new Promise((fait) => setTimeout(fait, 150));
    await serveur.demarre();
    await vi.waitFor(() => expect(chezBo).toHaveBeenCalled(), 5_000);
    for (const arret of arrets) arret();
  });
});

describe('signes passagers (D-540)', () => {
  it('gardés en mémoire seulement, remplacés, retirés, puis oubliés avec le temps', async () => {
    const bo = await membre();
    await ana.transport.pulse(Buffer.from('un'), jamais);
    await ana.transport.pulse(Buffer.from('deux'), jamais);
    const [signe, ...reste] = await bo.transport.pulses(jamais);
    expect(reste).toEqual([]);
    expect(signe).toMatchObject({ deviceId: ana.deviceId });
    expect(Buffer.from(signe!.bytes).toString('utf8')).toBe('deux');
    await ana.transport.pulse(null, jamais);
    expect(await bo.transport.pulses(jamais)).toEqual([]);
    await ana.transport.pulse(Buffer.from('trois'), jamais);
    const maintenant = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(maintenant + TEAM_SERVER_LIMITS.pulseMs + 1_000);
    expect(await bo.transport.pulses(jamais)).toEqual([]);
  });

  it('trop gros : refusé ; celui d’un ordinateur écarté disparaît', async () => {
    const bo = await membre();
    const gros = Buffer.alloc(TEAM_LIMITS.pulseBytes + 1);
    await expect(bo.transport.pulse(gros, jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    const envoi = bo.transport as unknown as { ask: (m: string, p: string, a: object) => Promise<unknown> };
    await expect(envoi.ask('PUT', 'ici', { signal: jamais, body: gros })).rejects.toMatchObject({ reason: 'tooBig' });
    expect(await ana.transport.pulses(jamais)).toEqual([]);
    await bo.transport.pulse(Buffer.from('petit'), jamais);
    expect(await ana.transport.pulses(jamais)).toHaveLength(1);
    await ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais);
    await admet();
    expect(await ana.transport.pulses(jamais)).toEqual([]);
  });

  it('un inconnu n’en lit ni n’en dépose aucun', async () => {
    await ana.transport.pulse(Buffer.from('ici'), jamais);
    const inconnu = poste();
    await inconnu.transport.pulse(Buffer.from('faux'), jamais).catch(() => undefined);
    expect(await inconnu.transport.pulses(jamais).catch(() => [])).toEqual([]);
    expect((await ana.transport.pulses(jamais)).map((p) => p.deviceId)).toEqual([ana.deviceId]);
  });
});

describe('qui entre', () => {
  it('code d’installation : une seule équipe, une seule fois', async () => {
    expect(await serveur.access.code()).toBeNull();
    const autre = new PosteServeur(serveur, randomUUID());
    await expect(autre.transport.enter(jamais, 'AAAA')).rejects.toMatchObject({ why: 'otherTeam' });
    await expect(poste().transport.enter(jamais, 'AAAA')).rejects.toMatchObject({ why: 'code' });
    const neuf = await new ServeurEssai().demarre();
    try {
      const code = (await neuf.access.code())!;
      const [un, deux] = [new PosteServeur(neuf, randomUUID()), new PosteServeur(neuf, randomUUID())];
      await expect(un.transport.enter(jamais)).rejects.toMatchObject({ why: 'noTeam' });
      // Création interrompue avant tout dépôt : le code sert encore, à une autre équipe aussi.
      await un.transport.enter(jamais, code);
      expect(await deux.transport.enter(jamais, code)).toBe('admin');
      await expect(un.transport.heads(jamais)).rejects.toMatchObject({ reason: 'away' });
      await deux.transport.append('team', 1, lots(1, 1), jamais);
      await expect(new PosteServeur(neuf, deux.teamId).transport.enter(jamais, code)).rejects.toMatchObject({ why: 'code' });
    } finally {
      await neuf.retire();
    }
  });

  it('un inconnu ne lit et n’écrit rien', async () => {
    const eve = poste();
    await ana.transport.putBlob({ scope: 'team', kind: 'file', name: 'x' }, lot(1), jamais);
    await expect(eve.transport.heads(jamais)).rejects.toMatchObject({ why: 'notAdmitted' });
    await expect(eve.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 1, to: 1 }, jamais)).rejects.toMatchObject({ why: 'notAdmitted' });
    await expect(eve.transport.append('team', 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'notAdmitted' });
    await expect(eve.transport.putBlob({ scope: 'team', kind: 'join', name: 'x' }, lot(1), jamais)).rejects.toMatchObject({ why: 'notAdmitted' });
    expect(await eve.transport.getBlob({ scope: 'team', kind: 'file', name: 'x' }, jamais)).toBeNull();
    const brut = (methode: string, chemin: string, corps?: string) => (eve.transport as unknown as { ask: (m: string, p: string, a: object) => Promise<{ body: Buffer }> }).ask(methode, chemin, { signal: jamais, ...(corps ? { body: corps } : {}) });
    for (const [m, c] of [['GET', 'signes'], ['GET', 'contenus/team/join'], ['GET', 'contenus/team/file/x'], ['PUT', 'recu'], ['PUT', 'acces'], ['POST', 'acces'], ['POST', 'reprise/team?de=1'], ['DELETE', `lots/${projet}?jusque=1`]] as const) {
      await expect(brut(m, c, m === 'GET' || m === 'DELETE' ? undefined : '{}'), `${m} ${c}`).rejects.toMatchObject({ reason: 'denied' });
    }
    // Sans s'être présenté, pas même cela.
    const client = new ServerClient({ origin: serveur.origine, pin: serveur.pin });
    await expect(client.send('GET', 'lots', { signal: jamais })).rejects.toMatchObject({ reason: 'session' });
    await expect(client.send('GET', 'contenus/team/file/x', { signal: jamais })).rejects.toMatchObject({ reason: 'session' });
    client.close();
  });

  it('un invité dépose sa demande seulement s’il connaît une invitation, et rien d’autre', async () => {
    const [offre, demande] = [{ scope: 'team', kind: 'join', name: 'offre' } as const, { scope: 'team', kind: 'join', name: 'demande' } as const];
    const bo = poste();
    bo.offre = 'offre';
    await expect(bo.transport.putBlob(demande, lot(1), jamais)).rejects.toMatchObject({ why: 'doorClosed' });
    await ana.transport.putBlob(offre, lot(1), jamais);
    expect(await bo.transport.heads(jamais)).toEqual([]);
    expect(await bo.transport.getBlob(offre, jamais)).not.toBeNull();
    await bo.transport.putBlob(demande, lot(2), jamais);
    expect(octets((await ana.transport.getBlob(demande, jamais))!)).toBe(octets(lot(2)));
    await expect(bo.transport.putBlob({ ...demande, kind: 'file' }, lot(1), jamais)).rejects.toMatchObject({ reason: 'away' });
    await expect(bo.transport.putBlob({ ...demande, name: 'gros' }, new Uint8Array(TEAM_SERVER_LIMITS.guestBlobBytes + 1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    for (let n = 1; n < TEAM_SERVER_LIMITS.guestBlobs; n++) await bo.transport.putBlob({ ...demande, name: `d${n}` }, lot(1), jamais);
    await expect(bo.transport.putBlob({ ...demande, name: 'trop' }, lot(1), jamais)).rejects.toMatchObject({ why: 'doorClosed' });
    // L'invitation d'un invité n'ouvre rien à un autre.
    const eve = poste();
    eve.offre = 'demande';
    await expect(eve.transport.putBlob({ ...demande, name: 'eve' }, lot(1), jamais)).rejects.toMatchObject({ why: 'doorClosed' });
    await bo.transport.removeBlob(demande, jamais);
    expect(await ana.transport.getBlob(demande, jamais)).toBeNull();
    // Invitation retirée : sa demande ne bloque pas le passage.
    await ana.transport.removeBlob(offre, jamais);
    await bo.transport.removeBlob({ ...demande, name: 'd1' }, jamais);
  });

  it('un ordinateur écarté est coupé tout de suite, et peut seulement apprendre son retrait', async () => {
    const bo = await membre();
    await bo.transport.append('team', 1, lots(1, 2, 'bo'), jamais);
    await bo.transport.append(projet, 1, lots(1, 1), jamais);
    await ana.transport.append('team', 2, lots(2, 2, 'retrait'), jamais);
    await admet();
    await ana.transport.append('team', 3, lots(3, 3, 'secret'), jamais);
    await ana.transport.append(projet, 1, lots(1, 1, 'secret'), jamais);
    const heads = await bo.transport.heads(jamais);
    expect(heads.find((h) => h.deviceId === ana.deviceId)).toEqual({ scope: 'team', deviceId: ana.deviceId, first: 1, seq: 2, sha256: empreinte(lot(2, 'retrait')) });
    expect(heads.some((h) => h.deviceId === ana.deviceId && h.scope === projet)).toBe(false);
    // Ses propres lots restent annoncés : son journal ne croit pas à une sauvegarde remise.
    expect(heads.filter((h) => h.deviceId === bo.deviceId)).toHaveLength(2);
    expect(textes(await bo.transport.read({ scope: 'team', deviceId: ana.deviceId, from: 1, to: 9 }, jamais))).toEqual(textes([lot(1, 'ana'), lot(2, 'retrait')]));
    await expect(bo.transport.read({ scope: projet, deviceId: ana.deviceId, from: 1, to: 1 }, jamais)).rejects.toMatchObject({ why: 'gone' });
    await expect(bo.transport.append('team', 3, lots(3, 3, 'bo'), jamais)).rejects.toMatchObject({ why: 'gone' });
    await expect(bo.transport.putBlob({ scope: 'team', kind: 'file', name: 'x' }, lot(1), jamais)).rejects.toMatchObject({ why: 'gone' });
    await bo.transport.acknowledge({}, jamais);
    expect(await bo.transport.signs(jamais)).toEqual([]);
  });

  it('une liste en retard ne fait ni revenir un écarté, ni sortir un nouveau', async () => {
    const [bo, chloe] = [poste(), poste()];
    // Bo est aussi administrateur.
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(true), chloe.fiche()] };
    await ana.transport.heads(jamais);
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    await ana.transport.append('team', 2, lots(2, 2, 'retrait'), jamais);
    ana.equipe = { seen: { [ana.deviceId]: 2, [bo.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(true)] };
    await ana.transport.heads(jamais);
    bo.equipe = { seen: { [ana.deviceId]: 1, [bo.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(true), chloe.fiche()] };
    await bo.transport.heads(jamais);
    await expect(chloe.transport.append('team', 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'gone' });
    // Un nombre démesuré ne bloque pas les suivantes.
    ana.equipe = { ...ana.equipe, seen: { [ana.deviceId]: 2, [bo.deviceId]: 9_999, [randomUUID()]: 9_999 }, devices: [ana.fiche(true), bo.fiche(true), chloe.fiche()] };
    await ana.transport.heads(jamais);
    bo.equipe = { seen: { [ana.deviceId]: 2, [bo.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(true)] };
    await bo.transport.heads(jamais);
    await expect(chloe.transport.append('team', 1, lots(1, 1), jamais)).rejects.toMatchObject({ why: 'gone' });
  });

  it('un membre ajoute un de ses ordinateurs, jamais un ordinateur écarté ni la liste entière', async () => {
    const bo = await membre();
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    const second = poste(bo.memberId);
    bo.equipe = { seen: { [ana.deviceId]: 1, [bo.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(), second.fiche()] };
    await bo.transport.heads(jamais);
    await second.transport.append('team', 1, lots(1, 1, 'second'), jamais);
    // Ana n'a pas encore reçu l'ajout : sa liste d'avant est refusée.
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche()] };
    await ana.transport.heads(jamais);
    await second.transport.append('team', 2, lots(2, 2, 'second'), jamais);
    await admet(bo);
    await expect(second.transport.append('team', 3, lots(3, 3, 'second'), jamais)).rejects.toMatchObject({ why: 'gone' });
    await bo.transport.append('team', 2, lots(2, 2, 'bo'), jamais);
    await expect(second.transport.append('team', 3, lots(3, 3, 'second'), jamais)).rejects.toMatchObject({ why: 'gone' });
    const brut = (bo.transport as unknown as { ask: (m: string, p: string, a: object) => Promise<unknown> }).ask.bind(bo.transport);
    await expect(brut('PUT', 'acces', { signal: jamais, body: JSON.stringify({ seen: {}, devices: [bo.fiche(true)] }) })).rejects.toMatchObject({ reason: 'denied' });
  });

  it('un ordinateur ajouté n’est inscrit qu’avec le lot qui le dit : une liste d’avant ne l’écarte pas', async () => {
    const bo = await membre();
    await bo.transport.append('team', 1, lots(1, 1, 'bo'), jamais);
    const second = poste(bo.memberId);
    bo.equipe = { seen: { [bo.deviceId]: 2 }, devices: [ana.fiche(true), bo.fiche(), second.fiche()] };
    await bo.transport.heads(jamais);
    await admet(bo);
    expect(await bo.transport.knows(second.deviceId, jamais)).toBe(false);
    await bo.transport.append('team', 2, lots(2, 2, 'bo'), jamais);
    ana.equipe = { seen: { [ana.deviceId]: 1, [bo.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche()] };
    await ana.transport.heads(jamais);
    expect(await bo.transport.knows(second.deviceId, jamais)).toBe(true);
    await admet(bo);
    expect(await bo.transport.knows(second.deviceId, jamais)).toBe(false);
  });

  it('nouveau code : rend la main à un administrateur que le serveur ne connaît plus', async () => {
    const perdu = poste();
    await expect(perdu.transport.heads(jamais)).rejects.toMatchObject({ why: 'notAdmitted' });
    const code = await serveur.access.drawCode();
    expect(await perdu.transport.enter(jamais, code)).toBe('admin');
    expect(await serveur.access.code()).toBeNull();
    await ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais);
  });

  it('accès de 24 heures, défi d’une minute : la suite se fait sans geste', async () => {
    serveur.avance = 25 * 3600_000;
    expect(await ana.transport.heads(jamais)).toHaveLength(1);
  });
});

/** Demande dont le corps n'arrive qu'au moment voulu, avec l'accès de `p`. */
async function lente(p: PosteServeur, methode: string, chemin: string, corps: Uint8Array | string, entetes: Record<string, string> = {}) {
  await p.transport.heads(jamais);
  const jeton = await (p.transport as unknown as { token: Promise<string> }).token;
  const octets = Buffer.from(corps);
  const req = request(`${serveur.origine}/v1/${chemin}`, { method: methode, ca: serveur.cert, checkServerIdentity: () => undefined, headers: { authorization: `Bearer ${jeton}`, 'content-length': String(octets.length), ...entetes } });
  const statut = new Promise<number>((fait, rate) => req.on('response', (res) => (res.resume(), fait(res.statusCode!))).on('error', rate));
  req.write(octets.subarray(0, 1));
  await new Promise((fait) => setTimeout(fait, 100));
  return async () => {
    req.end(octets.subarray(1));
    return statut;
  };
}

describe('ce qu’un ordinateur malveillant ne peut pas faire', () => {
  it('finir, une fois écarté, un envoi commencé avant', async () => {
    const [bo, chloe] = [poste(), poste()];
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(true), chloe.fiche()] };
    await ana.transport.heads(jamais);
    const { deviceId } = bo;
    const contenu = Buffer.from('contenu');
    const suites = [
      await lente(bo, 'PUT', 'acces', JSON.stringify({ seen: { [ana.deviceId]: 9_000_000_000 }, devices: [bo.fiche(true)] })),
      await lente(bo, 'POST', 'acces', JSON.stringify({ seq: 1, devices: [{ id: poste().deviceId, signKey: bo.identity.signing.publicKey }] })),
      await lente(bo, 'POST', 'lots/team?de=1', packFrames(lots(1, 1, 'bo'))),
      await lente(bo, 'PUT', 'recu', '{}'),
      await lente(bo, 'PUT', 'contenus/team/file/x', contenu, { 'x-empreinte': empreinteDe(contenu) }),
    ];
    await admet(chloe);
    for (const suite of suites) expect(await suite()).toBe(403);
    expect([serveur.access.isActive(ana.deviceId), serveur.access.isActive(chloe.deviceId), serveur.access.isActive(deviceId)]).toEqual([true, true, false]);
    expect(serveur.store.heads().some((h) => h.deviceId === deviceId)).toBe(false);
    expect(await ana.transport.getBlob({ scope: 'team', kind: 'file', name: 'x' }, jamais)).toBeNull();
  });

  it('rester, ou bloquer les autres, par des lots d’équipe que personne n’accepte', async () => {
    const bo = await membre();
    const [bo2, chloe] = [poste(bo.memberId), poste()];
    await bo.transport.append('team', 1, lots(1, 1, 'illisible'), jamais);
    bo.equipe = { seen: { [bo.deviceId]: 999_999_999 }, devices: [bo.fiche(), bo2.fiche()] };
    await bo.transport.heads(jamais);
    expect(serveur.access.isActive(bo2.deviceId)).toBe(false);
    bo.equipe = { ...bo.equipe, seen: { [bo.deviceId]: 1 } };
    await bo.transport.heads(jamais);
    expect(serveur.access.isActive(bo2.deviceId)).toBe(true);
    // Ana n'a accepté aucun lot de Bo : une autre personne entre quand même, puis Bo sort avec ce qu'il a ajouté.
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(), chloe.fiche()] };
    await ana.transport.heads(jamais);
    expect([chloe, bo2].map((p) => serveur.access.isActive(p.deviceId))).toEqual([true, true]);
    ana.equipe = { ...ana.equipe, devices: [ana.fiche(true), chloe.fiche()] };
    await ana.transport.heads(jamais);
    expect([chloe, bo, bo2].map((p) => serveur.access.isActive(p.deviceId))).toEqual([true, false, false]);
  });

  it('arrêter les échanges de tous par des signes démesurés', async () => {
    const bo = await membre();
    await bo.transport.acknowledge({ team: { [ana.deviceId]: 1 } }, jamais);
    const vus = Object.fromEntries(Array.from({ length: 500 }, () => [randomUUID(), 1]));
    const recus = Object.fromEntries(Array.from({ length: 170 }, () => [`project.${randomUUID()}.${randomUUID()}`, vus]));
    const autres = Array.from({ length: 9 }, () => poste());
    await admet(bo, ...autres);
    for (const { deviceId } of autres) await serveur.store.acknowledge(deviceId, recus);
    const signes = await ana.transport.signs(jamais);
    expect(signes).toHaveLength(10);
    expect(JSON.stringify(signes).length).toBeLessThan(2_000);
    expect(signes.map((x) => x.deviceId)).toContain(bo.deviceId);
    await admet();
    expect(await ana.transport.signs(jamais)).toEqual([]);
  });

  it('remplir le serveur sous des identités neuves', async () => {
    const offre = { scope: 'team', kind: 'join', name: 'offre' } as const;
    await ana.transport.putBlob(offre, lot(1), jamais);
    const depots = Array.from({ length: 12 }, () => {
      const p = poste();
      p.offre = 'offre';
      return p;
    }).flatMap((p) => Array.from({ length: 4 }, () => p.transport.putBlob({ ...offre, name: randomUUID() }, lot(1), jamais)));
    const passes = (await Promise.allSettled(depots)).filter((d) => d.status === 'fulfilled').length;
    expect(passes).toBe(TEAM_SERVER_LIMITS.doorBlobs);
    // Même nom, envoi coupé ou retiré pendant qu'un autre attend : rien n'échappe au compte.
    const eve = poste();
    eve.offre = 'offre2';
    await ana.transport.putBlob({ ...offre, name: 'offre2' }, lot(1), jamais);
    const corps = lot(1);
    const envoi = (name: string, arret: AbortSignal) => eve.transport.putBlob({ ...offre, name }, corps, arret).catch(() => undefined);
    for (let n = 0; n < 20; n++) {
      const arret = new AbortController();
      const suite = [envoi(`e${n}`, arret.signal), envoi(`e${n}`, jamais), eve.transport.removeBlob({ ...offre, name: `e${n}` }, jamais).catch(() => undefined), envoi(`e${n}`, jamais)];
      arret.abort();
      await Promise.all(suite);
    }
    expect(serveur.store.copies('team', 'join').filter((c) => c.deviceId === eve.deviceId).length).toBeLessThanOrEqual(TEAM_SERVER_LIMITS.guestBlobs);
    // Un membre ne lit pas la liste des invitations ; sans suite, les demandes partent d'elles-mêmes.
    const bo = await membre();
    expect(await bo.transport.listBlobs('team', 'join', jamais)).toEqual([]);
    expect(await ana.transport.listBlobs('team', 'join', jamais)).toHaveLength(2 + passes + serveur.store.copies('team', 'join').filter((c) => c.deviceId === eve.deviceId).length);
    serveur.avance = TEAM_SERVER_LIMITS.guestMs + 1_000;
    await serveur.redemarre();
    const tard = poste();
    tard.offre = 'offre';
    await tard.transport.putBlob({ ...offre, name: 'tard' }, lot(1), jamais);
    expect(await ana.transport.listBlobs('team', 'join', jamais)).toHaveLength(3);
  });
});

describe('administrateur en retard', () => {
  it('sa liste attend, mais son identité neuve est inscrite', async () => {
    const [bo, neuf] = [poste(), poste(ana.memberId)];
    await admet();
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), bo.fiche(true)] };
    await ana.transport.heads(jamais);
    await ana.transport.append('team', 2, lots(2, 2, 'ana'), jamais);
    bo.equipe = { seen: { [ana.deviceId]: 2 }, devices: [ana.fiche(true), bo.fiche(true)] };
    await serveur.access.replace(bo.deviceId, bo.equipe, { [ana.deviceId]: 2 });
    ana.equipe = { seen: { [ana.deviceId]: 1 }, devices: [ana.fiche(true), neuf.fiche(true)] };
    expect(await ana.transport.knows(neuf.deviceId, jamais)).toBe(false);
    await ana.transport.heads(jamais);
    expect(await ana.transport.knows(neuf.deviceId, jamais)).toBe(true);
    expect(await neuf.transport.enter(jamais)).toBe('admin');
    expect(serveur.access.isActive(bo.deviceId)).toBe(true);
  });
});

describe('à qui l’on parle', () => {
  it('autre certificat : rien n’est envoyé', async () => {
    const recu: string[] = [];
    const { key, cert } = makeCertificate();
    const faux = createServer({ key, cert }, (req, res) => {
      recu.push(req.url!);
      res.end('{}');
    });
    await new Promise<void>((fait) => faux.listen(0, '127.0.0.1', fait));
    try {
      const origin = `https://127.0.0.1:${(faux.address() as AddressInfo).port}`;
      const client = new ServerClient({ origin, pin: serveur.pin });
      await expect(client.state(jamais)).rejects.toMatchObject({ why: 'pin' });
      await expect(new ServerClient({ origin, pin: null }).state(jamais)).rejects.toMatchObject({ why: 'certificate' });
      expect(recu).toEqual([]);
      await expect(new ServerClient({ origin, pin: pinOf(cert) }).state(jamais)).rejects.toMatchObject({ why: 'notServer' });
    } finally {
      faux.closeAllConnections();
      faux.close();
    }
  });

  it('une signature obtenue par un autre serveur n’ouvre pas celui-ci', async () => {
    const autre = await new ServeurEssai().demarre();
    try {
      const pirate = new PosteServeur(serveur, teamId);
      // Il croit parler à `autre` ; le défi et la réponse sont relayés vers `serveur`.
      Object.assign((pirate.transport as unknown as { o: { address: object } }).o, { address: { origin: autre.origine, pin: autre.pin } });
      await expect(pirate.transport.enter(jamais)).rejects.toMatchObject({ reason: 'away' });
    } finally {
      await autre.retire();
    }
  });

  it('serveur muet, éteint, ou qui n’est pas le bon programme : dit, dans un délai borné', async () => {
    SERVER_TIMES.silenceMs = 200;
    SERVER_TIMES.connectMs = 200;
    const { key, cert } = makeCertificate();
    const muet = createServer({ key, cert }, () => undefined);
    await new Promise<void>((fait) => muet.listen(0, '127.0.0.1', fait));
    const client = new ServerClient({ origin: `https://127.0.0.1:${(muet.address() as AddressInfo).port}`, pin: pinOf(cert) });
    await expect(client.state(jamais)).rejects.toMatchObject({ why: 'unreachable' });
    muet.closeAllConnections();
    await new Promise((fait) => muet.close(fait));
    await expect(client.state(jamais)).rejects.toMatchObject({ why: 'unreachable' });
    await expect(client.state(AbortSignal.abort(new Error('arrêt demandé')))).rejects.toThrow('arrêt demandé');
  });

  it('demandes trop grosses ou coupées : refusées, le serveur continue', async () => {
    const statut = await new Promise<number>((fait, rate) => {
      const req = request(`${serveur.origine}/v1/entree`, { method: 'POST', ca: serveur.cert, checkServerIdentity: () => undefined, headers: { 'content-length': '999999999' } }, (res) => (res.resume(), fait(res.statusCode!)));
      req.on('error', rate);
      req.write('{');
    });
    expect(statut).toBe(413);
    const brut = connect(serveur.port, '127.0.0.1');
    brut.on('error', () => undefined);
    brut.write('n’importe quoi');
    brut.destroy();
    await expect((ana.transport as unknown as { ask: (m: string, p: string, a: object) => Promise<unknown> }).ask('PUT', 'contenus/team/file/x', { signal: jamais, body: 'abc', headers: { 'x-empreinte': '0'.repeat(64) } })).rejects.toMatchObject({ reason: 'bad' });
    expect(await ana.transport.getBlob({ scope: 'team', kind: 'file', name: 'x' }, jamais)).toBeNull();
    expect(await ana.transport.heads(jamais)).toHaveLength(1);
  });
});

describe('copie', () => {
  it('remise en service, puis raccourcie et redémarrée : rien de confirmé ne disparaît', async () => {
    STORE_RULES.smallRuns = 1_000;
    for (let n = 1; n <= 20; n++) await ana.transport.append(projet, n, lots(n, n), jamais);
    const copie = await new ServeurEssai().demarre();
    try {
      await copie.arrete();
      await serveur.store.copyTo(copie.dossier);
      const remis = await TeamStore.open(copie.dossier);
      await remis.retire(ana.deviceId, projet, 10);
      await remis.append(ana.deviceId, projet, 21, lots(21, 21));
      const relu = await TeamStore.open(copie.dossier);
      expect(relu.heads().find((h) => h.scope === projet)).toEqual(remis.heads().find((h) => h.scope === projet));
      expect(relu.heads().find((h) => h.scope === projet)).toMatchObject({ first: 11, seq: 21 });
    } finally {
      await copie.retire();
    }
  });

  it('liste des admis abîmée : dite, avec quoi faire', async () => {
    await serveur.arrete();
    writeFileSync(join(serveur.dossier, 'serveur', 'acces.json'), '{');
    await expect(serveur.demarre()).rejects.toThrow('nouveau-code');
  });

  it('l’équipe exportée se lit comme un dossier partagé, et se remet dans un serveur', async () => {
    const bo = await membre();
    await bo.transport.append('team', 1, lots(1, 3, 'bo'), jamais);
    await bo.transport.putBlob({ scope: projet, kind: 'file', name: 'piece' }, lot(9), jamais);
    await ana.transport.acknowledge({ team: { [bo.deviceId]: 3 } }, jamais);
    const cible = join(serveur.dossier, '..', `copie-${teamId}`);
    mkdirSync(cible);
    const copie = await TeamStore.open(serveur.dossier, { readOnly: true });
    expect((await copie.copyTo(cible)).files).toBeGreaterThan(2);
    expect((await copie.copyTo(cible)).files).toBe(0);
    const espace = join(cible, 'espace');
    mkdirSync(espace);
    const dossier = new FolderTransport({ folder: cible, real: cible, teamId, deviceId: ana.deviceId, workspace: espace, requireOwned: () => undefined });
    expect((await dossier.heads(jamais)).map(({ deviceId, seq, sha256 }) => ({ deviceId, seq, sha256 })).sort((a, b) => a.seq - b.seq)).toEqual([
      { deviceId: ana.deviceId, seq: 1, sha256: empreinte(lot(1, 'ana')) }, { deviceId: bo.deviceId, seq: 3, sha256: empreinte(lot(3, 'bo')) },
    ]);
    expect(textes(await dossier.read({ scope: 'team', deviceId: bo.deviceId, from: 1, to: 3 }, jamais))).toEqual(textes(lots(1, 3, 'bo')));
    expect(await dossier.getBlob({ scope: projet, kind: 'file', name: 'piece' }, jamais)).not.toBeNull();
    await dossier.append('team', 2, lots(2, 2, 'ana'), jamais);
    const relu = await TeamStore.open(cible);
    expect(relu.heads().map((h) => h.seq).sort()).toEqual([2, 3]);
    writeFileSync(join(cible, '.project-os-equipe', 'equipe.json'), '{');
    await expect(TeamStore.open(cible)).rejects.toThrow('illisible');
  });
});
