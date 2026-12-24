/** Mode équipe, passage par un dossier partagé (D-534) : dépôt, lecture, fichiers abîmés, instantanés, ménage. Sans coupure ; les coupures sont dans `equipe-dossier-coupures`. */
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLDER_LIMITS, HEAD_FILE, runName, TEAM_DIR, TEAM_MARKER } from '../../src/backend/modules/team/transport/folder/layout';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import { sharedFolders } from '../../src/backend/shared/folders';
import { DossierEquipe, empreinte, jamais, lot, lots, textes } from '../helpers/equipe-dossier';

let e: DossierEquipe;
const projet = randomUUID();
const ouvrir = (create: string | null = e.teamId) => sharedFolders.ask('/', e.partage, 'openTeamFolder', { folder: e.partage, create });

beforeEach(async () => {
  e = new DossierEquipe();
  await ouvrir();
});
afterEach(() => {
  TEAM_WATCH.everyMs = 10_000;
  e.retire();
});

describe('dossier', () => {
  it('à une seule équipe, reconnue ; jamais pris à une autre', async () => {
    expect(await ouvrir(null)).toEqual({ teamId: e.teamId });
    expect(await ouvrir()).toEqual({ teamId: e.teamId });
    await expect(ouvrir(randomUUID())).rejects.toMatchObject({ details: { cause: 'otherTeam' } });
  });

  it('fiche abîmée, version plus récente, dossier remplacé par un lien : dit, rien de touché', async () => {
    const fiche = join(e.partage, TEAM_DIR, TEAM_MARKER);
    const a = e.poste().transport;
    writeFileSync(fiche, '{');
    await expect(a.heads(jamais)).rejects.toMatchObject({ details: { cause: 'markerDamaged' } });
    writeFileSync(fiche, JSON.stringify({ format: 'project-os/team-folder', version: 2, teamId: e.teamId, neuf: 1 }));
    await expect(a.heads(jamais)).rejects.toMatchObject({ details: { cause: 'markerNewer' } });
    renameSync(join(e.partage, TEAM_DIR), join(e.partage, 'vrai'));
    symlinkSync(join(e.partage, 'vrai'), join(e.partage, TEAM_DIR), 'junction');
    await expect(a.heads(jamais)).rejects.toMatchObject({ details: { cause: 'notAFolder' } });
  });

  it('lecteur débranché, dont il reste le point de montage vide : refusé, jamais rempli', async () => {
    const { transport } = e.poste();
    await transport.append('team', 1, lots(1, 2), jamais);
    renameSync(join(e.partage, TEAM_DIR), join(e.racine, 'ailleurs'));
    await expect(transport.append('team', 3, lots(3, 3), jamais)).rejects.toMatchObject({ details: { cause: 'noTeam' } });
    await expect(transport.getBlob({ scope: 'team', name: 'x' }, jamais)).rejects.toMatchObject({ details: { cause: 'noTeam' } });
    expect(existsSync(join(e.partage, TEAM_DIR))).toBe(false);
    renameSync(join(e.racine, 'ailleurs'), join(e.partage, TEAM_DIR));
    await transport.append('team', 3, lots(3, 3), jamais);
    rmSync(e.partage, { recursive: true });
    await expect(transport.heads(jamais)).rejects.toMatchObject({ details: { cause: 'gone' } });
  });
});

describe('lots', () => {
  it('déposés par l’un, lus par l’autre, dans chaque portée', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.append('team', 1, lots(1, 3), jamais);
    await a.transport.append('team', 4, lots(4, 4), jamais);
    await a.transport.append(projet, 1, lots(1, 1, 'p'), jamais);
    await b.transport.append('team', 1, lots(1, 1, 'b'), jamais);
    const heads = await b.transport.heads(jamais);
    expect(heads).toHaveLength(3);
    expect(heads).toContainEqual({ scope: 'team', deviceId: a.deviceId, seq: 4, sha256: empreinte(lot(4)) });
    expect(heads).toContainEqual({ scope: projet, deviceId: a.deviceId, seq: 1, sha256: empreinte(lot(1, 'p')) });
    expect(textes(await b.transport.read({ scope: 'team', deviceId: a.deviceId, from: 2, to: 9 }, jamais))).toEqual(textes(lots(2, 4)));
    expect(await b.transport.read({ scope: 'team', deviceId: a.deviceId, from: 5, to: 9 }, jamais)).toEqual([]);
    expect(await b.transport.read({ scope: projet, deviceId: b.deviceId, from: 1, to: 1 }, jamais)).toEqual([]);
  });

  it('rejouer un dépôt est sans effet ; un trou ou un autre contenu est refusé', async () => {
    const { transport, deviceId } = e.poste();
    await transport.append('team', 1, lots(1, 3), jamais);
    const avant = e.fichiers();
    await transport.append('team', 1, lots(1, 3), jamais);
    await transport.append('team', 2, lots(2, 2), jamais);
    expect(e.fichiers()).toEqual(avant);
    await expect(transport.append('team', 5, lots(5, 5), jamais)).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'gap', last: 3 } });
    await expect(transport.append('team', 3, lots(3, 4, 'copie'), jamais)).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'taken', seq: 3 } });
    // À cheval : ce qui est déjà là est reconnu, le reste s'ajoute.
    await transport.append('team', 2, lots(2, 6), jamais);
    expect(textes(await transport.read({ scope: 'team', deviceId, from: 1, to: 6 }, jamais))).toEqual(textes(lots(1, 6)));
  });

  it('grande quantité : plusieurs suites, lues par parts bornées jusqu’au bout', async () => {
    const { transport, deviceId } = e.poste();
    await transport.append('team', 1, lots(1, 1_200), jamais);
    expect(e.fichiers().filter((f) => f.endsWith('.lots'))).toHaveLength(3);
    const gros = Array.from({ length: 8 }, (_, i) => Buffer.alloc(FOLDER_LIMITS.envelopeBytes - i, i));
    await transport.append('team', 1_201, gros, jamais);
    const lus: Uint8Array[] = [];
    let appels = 0;
    for (;;) {
      const part = await transport.read({ scope: 'team', deviceId, from: lus.length + 1, to: 5_000 }, jamais);
      if (part.length === 0) break;
      expect(part.reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(FOLDER_LIMITS.readBytes);
      lus.push(...part);
      appels += 1;
    }
    expect(appels).toBeGreaterThan(1);
    expect(lus.map(empreinte)).toEqual([...lots(1, 1_200), ...gros].map(empreinte));
  });

  it('identifiants étrangers refusés avant tout accès', async () => {
    const { transport, deviceId } = e.poste();
    for (const scope of ['../team', 'TEAM', '']) await expect(transport.append(scope, 1, lots(1, 1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(transport.read({ scope: 'team', deviceId: '..', from: 1, to: 1 }, jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const name of ['../x', 'A', 'a.b', '']) await expect(transport.putBlob({ scope: 'team', name }, lot(1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(() => new (transport.constructor as new (o: object) => unknown)({ teamId: e.teamId, deviceId: `${deviceId}/..` })).toThrow();
  });
});

describe('fichiers abîmés ou perdus', () => {
  it('suite coupée : les lots entiers sont lus, le suivant est dit abîmé, l’auteur le répare', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.append('team', 1, lots(1, 3), jamais);
    const suite = e.dossier(a.deviceId, 'team', runName(1, 3));
    truncateSync(suite, readFileSync(suite).length - 5);
    const lire = (from: number) => b.transport.read({ scope: 'team', deviceId: a.deviceId, from, to: 3 }, jamais);
    expect(textes(await lire(1))).toEqual(textes(lots(1, 2)));
    await expect(lire(3)).rejects.toMatchObject({ details: { reason: 'damaged', seq: 3 } });
    await a.transport.append('team', 1, lots(1, 3), jamais);
    expect(textes(await lire(1))).toEqual(textes(lots(1, 3)));
    writeFileSync(suite, 'x');
    await a.transport.append('team', 1, lots(1, 3), jamais);
    expect(textes(await lire(1))).toEqual(textes(lots(1, 3)));
  });

  it('suite d’un autre ordinateur ou d’une autre portée mise à cette place : pas lue', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.append('team', 1, lots(1, 1), jamais);
    mkdirSync(e.dossier(b.deviceId, 'team'), { recursive: true });
    cpSync(e.dossier(a.deviceId, 'team', runName(1, 1)), e.dossier(b.deviceId, 'team', runName(1, 1)));
    await expect(a.transport.read({ scope: 'team', deviceId: b.deviceId, from: 1, to: 1 }, jamais)).rejects.toMatchObject({ details: { reason: 'damaged' } });
  });

  it('fiche d’un ordinateur abîmée : les autres se lisent ; la sienne perdue se refait d’après ses fichiers', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.append('team', 1, lots(1, 3), jamais);
    await b.transport.append('team', 1, lots(1, 1, 'b'), jamais);
    const attendu = await b.transport.heads(jamais);
    writeFileSync(e.dossier(a.deviceId, HEAD_FILE), 'abîmée');
    const neuf = e.poste();
    expect((await neuf.transport.heads(jamais)).map((h) => h.deviceId)).toEqual([b.deviceId]);
    // Application relancée sur l'ordinateur « a ».
    expect(await e.poste(a.deviceId).transport.heads(jamais)).toEqual(attendu);
    expect(await neuf.transport.heads(jamais)).toEqual(attendu);
  });

  it('arrêt entre le dépôt et la fiche ; ancienne fiche remise après coup : remise à jour au passage suivant', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.append('team', 1, lots(1, 2), jamais);
    const ancienne = readFileSync(e.dossier(a.deviceId, HEAD_FILE));
    await a.transport.append('team', 3, lots(3, 4), jamais);
    writeFileSync(e.dossier(a.deviceId, HEAD_FILE), ancienne);
    expect((await b.transport.heads(jamais))[0]!.seq).toBe(2);
    await a.transport.heads(jamais);
    expect((await b.transport.heads(jamais))[0]).toMatchObject({ seq: 4, sha256: empreinte(lot(4)) });
    writeFileSync(e.dossier(a.deviceId, HEAD_FILE), ancienne);
    await e.poste(a.deviceId).transport.heads(jamais);
    expect((await b.transport.heads(jamais))[0]!.seq).toBe(4);
  });

  it('serveur revenu à une sauvegarde de la veille : l’envoi suivant dit d’où reprendre', async () => {
    const a = e.poste();
    await a.transport.append('team', 1, lots(1, 2), jamais);
    cpSync(join(e.partage, TEAM_DIR), join(e.racine, 'veille'), { recursive: true });
    await a.transport.append('team', 3, lots(3, 5), jamais);
    rmSync(join(e.partage, TEAM_DIR), { recursive: true });
    cpSync(join(e.racine, 'veille'), join(e.partage, TEAM_DIR), { recursive: true });
    await expect(a.transport.append('team', 6, lots(6, 6), jamais)).rejects.toMatchObject({ details: { reason: 'gap', last: 2 } });
    expect((await a.transport.heads(jamais))[0]!.seq).toBe(2);
    await a.transport.append('team', 3, lots(3, 6), jamais);
    expect((await a.transport.heads(jamais))[0]!.seq).toBe(6);
  });
});

describe('contenus, instantanés, ménage', () => {
  it('contenu trouvé chez qui l’a ; absent : null ; abîmé chez l’un, pris chez l’autre', async () => {
    const [a, b, c] = [e.poste(), e.poste(), e.poste()];
    const ref = { scope: projet, name: 'con' };
    expect(await c.transport.getBlob(ref, jamais)).toBeNull();
    await a.transport.putBlob(ref, lot(7), jamais);
    await b.transport.putBlob(ref, lot(7), jamais);
    truncateSync(e.dossier(a.deviceId, projet, 'contenus', 'c-con'), 30);
    truncateSync(e.dossier(b.deviceId, projet, 'contenus', 'c-con'), 30);
    expect(await c.transport.getBlob(ref, jamais)).toBeNull();
    await b.transport.putBlob(ref, lot(7), jamais);
    expect(Buffer.from((await c.transport.getBlob(ref, jamais))!)).toEqual(lot(7));
    expect(await b.transport.dropBlob(ref, jamais)).toBe(true);
    expect(await c.transport.getBlob(ref, jamais)).toBeNull();
    await c.transport.putBlob({ scope: 'team', name: 'vide' }, new Uint8Array(), jamais);
    expect(await a.transport.getBlob({ scope: 'team', name: 'vide' }, jamais)).toHaveLength(0);
  });

  it('les deux derniers instantanés restent ; les lots retirés sont dits tels, le dernier reste', async () => {
    const [a, b] = [e.poste(), e.poste()];
    for (let n = 1; n <= 5; n++) await a.transport.append('team', n, lots(n, n), jamais);
    const faits = [];
    for (let n = 1; n <= 3; n++) faits.push(await a.transport.putSnapshot('team', { [a.deviceId]: n }, lot(n, 'instantané'), jamais));
    await b.transport.acknowledge({ team: { [a.deviceId]: 5 } }, jamais);
    const signes = await b.transport.overview(jamais);
    expect(signes.find((s) => s.deviceId === a.deviceId)!.scopes.team!.snapshots).toEqual(faits.slice(1));
    expect(signes.find((s) => s.deviceId === b.deviceId)).toMatchObject({ received: { team: { [a.deviceId]: 5 } }, lastSign: expect.any(Number) as number });
    expect(await b.transport.getSnapshot(a.deviceId, 'team', faits[0]!.name, jamais)).toBeNull();
    expect(empreinte((await b.transport.getSnapshot(a.deviceId, 'team', faits[2]!.name, jamais))!)).toBe(faits[2]!.sha256);

    expect(await a.transport.retire('team', 3, jamais)).toBe(4);
    await expect(b.transport.read({ scope: 'team', deviceId: a.deviceId, from: 2, to: 5 }, jamais)).rejects.toMatchObject({ details: { reason: 'retired' } });
    expect(textes(await b.transport.read({ scope: 'team', deviceId: a.deviceId, from: 4, to: 5 }, jamais))).toEqual(textes(lots(4, 5)));
    await expect(a.transport.append('team', 2, lots(2, 2), jamais)).rejects.toMatchObject({ details: { reason: 'retired', first: 4 } });
    expect(await a.transport.retire('team', 99, jamais)).toBe(5);
    const relance = e.poste(a.deviceId).transport;
    await relance.append('team', 6, lots(6, 6), jamais);
    expect((await b.transport.heads(jamais))[0]).toMatchObject({ seq: 6 });
    expect((await b.transport.overview(jamais)).find((s) => s.deviceId === a.deviceId)!.scopes.team).toMatchObject({ first: 5, seq: 6, snapshots: faits.slice(1) });
  });
});

it('écoute : prévient au premier passage, puis seulement quand un autre ordinateur a du neuf, et au retour du dossier', async () => {
  TEAM_WATCH.everyMs = 20;
  const [a, b] = [e.poste(), e.poste()];
  let n = 0;
  const cesser = b.transport.watch(() => (n += 1));
  await vi.waitFor(() => expect(n).toBe(1));
  await b.transport.append('team', 1, lots(1, 1, 'b'), jamais);
  await new Promise((fait) => setTimeout(fait, 100));
  expect(n).toBe(1);
  await a.transport.append('team', 1, lots(1, 1), jamais);
  await vi.waitFor(() => expect(n).toBe(2));
  renameSync(join(e.partage, TEAM_DIR), join(e.racine, 'parti'));
  await new Promise((fait) => setTimeout(fait, 100));
  renameSync(join(e.racine, 'parti'), join(e.partage, TEAM_DIR));
  await vi.waitFor(() => expect(n).toBe(3));
  cesser();
  await a.transport.append('team', 2, lots(2, 2), jamais);
  await new Promise((fait) => setTimeout(fait, 100));
  expect(n).toBe(3);
});

it('rien de lisible, et aucun reste, dans le dossier', async () => {
  const a = e.poste();
  await a.transport.append('team', 1, lots(1, 2), jamais);
  await a.transport.acknowledge({}, jamais);
  expect(e.fichiers()).toEqual([`${a.deviceId}/${HEAD_FILE}`, `${a.deviceId}/recu.json`, `${a.deviceId}/team/${runName(1, 2)}`, TEAM_MARKER].sort());
  expect(existsSync(join(a.workspace, '.passage'))).toBe(false);
});
