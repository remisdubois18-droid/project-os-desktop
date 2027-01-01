/** Mode équipe, passage par un dossier partagé (D-534) : dépôt, lecture, fichiers abîmés, instantanés, ménage. Sans coupure ; les coupures sont dans `equipe-dossier-coupures`. */
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLDER_LIMITS, HEAD_FILE, PULSE_FILE, runName, TEAM_DIR, TEAM_MARKER } from '../../src/backend/modules/team/transport/folder/layout';
import { retirableUpTo, snapshotDue, type Situation } from '../../src/backend/modules/team/transport/folder/housekeeping';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import { sharedFolders } from '../../src/backend/shared/folders';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { DossierEquipe, empreinte, jamais, lot, lots, octets, textes } from '../helpers/equipe-dossier';

let e: DossierEquipe;
const projet = `project.${randomUUID()}.${randomUUID()}`;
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
    expect(await ouvrir(null)).toMatchObject({ teamId: e.teamId });
    expect(await ouvrir()).toMatchObject({ teamId: e.teamId });
    await expect(ouvrir(randomUUID())).rejects.toMatchObject({ details: { cause: 'otherTeam' } });
  });

  it('fiche abîmée, version plus récente, dossier remplacé par un lien : dit, rien de touché', async () => {
    const fiche = join(e.partage, TEAM_DIR, TEAM_MARKER);
    const a = e.poste().transport;
    writeFileSync(fiche, '{');
    await expect(a.heads(jamais)).rejects.toMatchObject({ reason: 'away', why: 'markerDamaged' });
    writeFileSync(fiche, JSON.stringify({ format: 'project-os/team-folder', version: 2, teamId: e.teamId, neuf: 1 }));
    await expect(a.heads(jamais)).rejects.toMatchObject({ reason: 'away', why: 'markerNewer' });
    renameSync(join(e.partage, TEAM_DIR), join(e.partage, 'vrai'));
    symlinkSync(join(e.partage, 'vrai'), join(e.partage, TEAM_DIR), 'junction');
    await expect(a.heads(jamais)).rejects.toMatchObject({ reason: 'away', why: 'notAFolder', message: expect.stringContaining(`« ${TEAM_DIR} » n’est pas à sa place`) });
  });

  it('lecteur débranché, dont il reste le point de montage vide : refusé, jamais rempli', async () => {
    const { transport } = e.poste();
    await transport.append('team', 1, lots(1, 2), jamais);
    renameSync(join(e.partage, TEAM_DIR), join(e.racine, 'ailleurs'));
    await expect(transport.append('team', 3, lots(3, 3), jamais)).rejects.toMatchObject({ reason: 'away', why: 'noTeam' });
    await expect(transport.getBlob({ scope: 'team', kind: 'file', name: 'x' }, jamais)).rejects.toMatchObject({ reason: 'away', why: 'noTeam' });
    expect(existsSync(join(e.partage, TEAM_DIR))).toBe(false);
    renameSync(join(e.racine, 'ailleurs'), join(e.partage, TEAM_DIR));
    await transport.append('team', 3, lots(3, 3), jamais);
    rmSync(e.partage, { recursive: true });
    await expect(transport.heads(jamais)).rejects.toMatchObject({ reason: 'away', why: 'gone' });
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
    expect(heads).toContainEqual({ scope: 'team', deviceId: a.deviceId, first: 1, seq: 4, sha256: empreinte(lot(4)) });
    expect(heads).toContainEqual({ scope: projet, deviceId: a.deviceId, first: 1, seq: 1, sha256: empreinte(lot(1, 'p')) });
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
    await expect(transport.append('team', 5, lots(5, 5), jamais)).rejects.toMatchObject({ reason: 'gap', last: 3 });
    await expect(transport.append('team', 3, lots(3, 4, 'copie'), jamais)).rejects.toMatchObject({ reason: 'taken' });
    // À cheval : ce qui est déjà là est reconnu, le reste s'ajoute.
    await transport.append('team', 2, lots(2, 6), jamais);
    expect(textes(await transport.read({ scope: 'team', deviceId, from: 1, to: 6 }, jamais))).toEqual(textes(lots(1, 6)));
  });

  it('remis par deux collègues à la fois, pendant que leur auteur revient (D-546) : une seule suite, entière, puis plus rien ne bouge', async () => {
    const { deviceId, transport } = e.poste();
    for (const scope of ['team', projet]) {
      // Chacun a reçu plus ou moins, et coupe à sa façon ; un poste neuf à chaque remise, comme `bring`.
      const depose = (de: number, a: number, t = e.poste(deviceId).transport) => t.append(scope, de, lots(de, a), jamais).catch((x: unknown) => x);
      await Promise.all([depose(1, 7), depose(1, 4), depose(1, 9, transport)]);
      await Promise.all([depose(1, 12), depose(5, 9), depose(10, 11, transport)]);
      const lecteur = e.poste().transport;
      const dit = async () => (await lecteur.heads(jamais)).find((h) => h.scope === scope)?.seq ?? 0;
      for (let i = 0; i < 3 && (await dit()) < 12; i++) await depose((await dit()) + 1, 12);
      expect(await lecteur.heads(jamais)).toContainEqual({ scope, deviceId, first: 1, seq: 12, sha256: empreinte(lot(12)) });
      expect(textes(await lecteur.read({ scope, deviceId, from: 1, to: 20 }, jamais))).toEqual(textes(lots(1, 12)));
      const avant = e.fichiers();
      await transport.append(scope, 13, lots(13, 13), jamais);
      expect(e.fichiers().length).toBe(avant.length + 1);
      expect(await lecteur.heads(jamais)).toContainEqual({ scope, deviceId, first: 1, seq: 13, sha256: empreinte(lot(13)) });
    }
  });

  it('grande quantité : plusieurs suites, lues par parts bornées jusqu’au bout', async () => {
    const { transport, deviceId } = e.poste();
    await transport.append('team', 1, lots(1, 1_200), jamais);
    expect(e.fichiers().filter((f) => f.endsWith('.lots'))).toHaveLength(3);
    const gros = lots(1_201, 1_208, 'a', 8 * 1024 * 1024);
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
    expect(lus.map(octets)).toEqual([...lots(1, 1_200), ...gros].map(octets));
  });

  it('identifiants étrangers refusés avant tout accès', async () => {
    const { transport, deviceId } = e.poste();
    for (const scope of ['../team', 'TEAM', '', projet.slice(0, -1), `${projet}/..`]) await expect(transport.append(scope, 1, lots(1, 1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(transport.read({ scope: 'team', deviceId: '..', from: 1, to: 1 }, jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const name of ['../x', 'A', 'a b', '']) await expect(transport.putBlob({ scope: 'team', kind: 'file', name }, lot(1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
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
    await expect(lire(3)).rejects.toMatchObject({ reason: 'damaged', last: 2 });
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
    await expect(a.transport.read({ scope: 'team', deviceId: b.deviceId, from: 1, to: 1 }, jamais)).rejects.toMatchObject({ reason: 'damaged' });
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
    await expect(a.transport.append('team', 6, lots(6, 6), jamais)).rejects.toMatchObject({ reason: 'gap', last: 2 });
    expect((await a.transport.heads(jamais))[0]!.seq).toBe(2);
    await a.transport.append('team', 3, lots(3, 6), jamais);
    expect((await a.transport.heads(jamais))[0]!.seq).toBe(6);
  });
});

describe('contenus et ménage', () => {
  it('contenu trouvé chez qui l’a ; absent : null ; abîmé chez l’un, pris chez l’autre ; chacun ne retire que le sien', async () => {
    const [a, b, c] = [e.poste(), e.poste(), e.poste()];
    const ref = { scope: projet, kind: 'file', name: 'con.' } as const;
    const lu = async () => {
      const bytes = await c.transport.getBlob(ref, jamais);
      return bytes && Buffer.from(bytes).toString('utf8');
    };
    expect(await lu()).toBeNull();
    await a.transport.putBlob(ref, Buffer.from('contenu chiffré'), jamais);
    await b.transport.putBlob(ref, Buffer.from('contenu chiffré'), jamais);
    truncateSync(e.dossier(a.deviceId, projet, 'contenus', 'c-con..bin'), 30);
    expect(await lu()).toBe('contenu chiffré');
    truncateSync(e.dossier(b.deviceId, projet, 'contenus', 'c-con..bin'), 30);
    expect(await lu()).toBeNull();
    await b.transport.putBlob(ref, Buffer.from('contenu chiffré'), jamais);
    await a.transport.removeBlob(ref, jamais);
    expect(await lu()).toBe('contenu chiffré');
    await b.transport.removeBlob(ref, jamais);
    await b.transport.removeBlob(ref, jamais);
    expect(await lu()).toBeNull();
  });

  it('liste des demandes d’entrée et des instantanés de tous, avec leur taille', async () => {
    const [a, b] = [e.poste(), e.poste()];
    for (const taille of [0, 9, 10, 99, 100, 12_345]) await a.transport.putBlob({ scope: projet, kind: 'snapshot', name: `t${taille}` }, Buffer.alloc(taille), jamais);
    await b.transport.putBlob({ scope: projet, kind: 'snapshot', name: 't9' }, Buffer.alloc(9), jamais);
    await b.transport.putBlob({ scope: 'team', kind: 'join', name: 'demande' }, Buffer.from('?'), jamais);
    writeFileSync(e.dossier(a.deviceId, projet, 'instantanes', 'Copie de c-t9.bin'), 'x');
    expect(await b.transport.listBlobs(projet, 'snapshot', jamais)).toEqual([0, 100, 10, 12_345, 9, 99].sort((x, y) => (`t${x}` < `t${y}` ? -1 : 1)).map((size) => ({ name: `t${size}`, size })));
    expect(await a.transport.listBlobs('team', 'join', jamais)).toEqual([{ name: 'demande', size: 1 }]);
    expect(await a.transport.listBlobs('team', 'file', jamais)).toEqual([]);
  });

  it('lots retirés : dits tels, le premier gardé annoncé, le dernier jamais retiré', async () => {
    const [a, b] = [e.poste(), e.poste()];
    for (let n = 1; n <= 5; n++) await a.transport.append(projet, n, lots(n, n), jamais);
    await b.transport.acknowledge({ [projet]: { [a.deviceId]: 5 } }, jamais);
    expect(await a.transport.signs(jamais)).toEqual([{ deviceId: b.deviceId, at: expect.any(String) as string, received: { [projet]: { [a.deviceId]: 5 } } }]);
    await a.transport.retire(projet, 3, jamais);
    const lire = (from: number) => b.transport.read({ scope: projet, deviceId: a.deviceId, from, to: 5 }, jamais);
    await expect(lire(2)).rejects.toMatchObject({ reason: 'retired' });
    expect(textes(await lire(4))).toEqual(textes(lots(4, 5)));
    expect(await b.transport.heads(jamais)).toMatchObject([{ first: 4, seq: 5 }]);
    await expect(a.transport.append(projet, 2, lots(2, 2), jamais)).rejects.toMatchObject({ reason: 'retired', last: 5 });
    await a.transport.retire(projet, 99, jamais);
    await e.poste(a.deviceId).transport.append(projet, 6, lots(6, 6), jamais);
    expect(await b.transport.heads(jamais)).toMatchObject([{ first: 5, seq: 6 }]);
    await expect(a.transport.retire('team', 1, jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('signes passagers (D-540)', () => {
  const lus = async (p: { transport: { pulses: (s: AbortSignal) => Promise<{ deviceId: string; bytes: Uint8Array }[]> } }) =>
    Object.fromEntries((await p.transport.pulses(jamais)).map((x) => [x.deviceId, Buffer.from(x.bytes).toString('utf8')]));
  it('le dernier remplace le précédent ; retiré, il disparaît ; il n’annonce aucun lot', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.pulse(Buffer.from('un'), jamais);
    expect(await lus(b)).toEqual({ [a.deviceId]: 'un' });
    await a.transport.pulse(Buffer.from('de'), jamais);
    await b.transport.pulse(Buffer.from('b'), jamais);
    expect(await lus(b)).toEqual({ [a.deviceId]: 'de', [b.deviceId]: 'b' });
    expect(await b.transport.heads(jamais)).toEqual([]);
    await a.transport.pulse(null, jamais);
    expect(await lus(b)).toEqual({ [b.deviceId]: 'b' });
  });

  it('un signe tenu à cet instant n’est pas un retrait : le dernier lu vaut encore', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await a.transport.pulse(Buffer.from('un'), jamais);
    expect(await lus(b)).toEqual({ [a.deviceId]: 'un' });
    // Illisible à cet instant : un dossier à la place du fichier rend la même réponse qu'un fichier tenu.
    const fiche = join(e.partage, TEAM_DIR, a.deviceId, PULSE_FILE);
    rmSync(fiche);
    mkdirSync(fiche);
    expect(await lus(b)).toEqual({ [a.deviceId]: 'un' });
    rmSync(fiche, { recursive: true });
    expect(await lus(b)).toEqual({});
  });

  it('trop gros : refusé à l’écriture, ignoré à la lecture ; abîmé ou d’un autre ordinateur : ignoré, sans cacher les autres', async () => {
    const [a, b, c] = [e.poste(), e.poste(), e.poste()];
    await expect(a.transport.pulse(Buffer.alloc(TEAM_LIMITS.pulseBytes + 1), jamais)).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const p of [a, b, c]) await p.transport.pulse(Buffer.from('ok'), jamais);
    const fiche = (p: { deviceId: string }) => join(e.partage, TEAM_DIR, p.deviceId, PULSE_FILE);
    const texte = readFileSync(fiche(a), 'utf8');
    writeFileSync(fiche(b), texte);
    expect(await lus(c)).toEqual({ [a.deviceId]: 'ok', [c.deviceId]: 'ok' });
    writeFileSync(fiche(b), texte.replaceAll(a.deviceId, b.deviceId).replace('b2s=', Buffer.alloc(TEAM_LIMITS.pulseBytes + 3).toString('base64')));
    expect(await lus(c)).toEqual({ [a.deviceId]: 'ok', [c.deviceId]: 'ok' });
    writeFileSync(fiche(b), ' '.repeat(FOLDER_LIMITS.pulseBytes + 1));
    expect(await lus(c)).toEqual({ [a.deviceId]: 'ok', [c.deviceId]: 'ok' });
  });
});

describe('quand retirer, quand refaire un instantané', () => {
  const jour = (n: number) => new Date(Date.UTC(2027, 0, 1) + n * 86_400_000).toISOString();
  const signe = (deviceId: string, n: number, recu: number) => ({ deviceId, at: jour(n), received: { p: { moi: recu } } });
  const base: Situation = { scope: 'p', devices: new Set(['moi', 'b', 'c']), signs: [signe('moi', 100, 0), signe('b', 99, 40), signe('c', 50, 30)], snapshots: [{ moi: 10 }, { moi: 35, b: 2 }, { moi: 38, b: 2 }] };

  it('rien sans deux instantanés ; sinon ce que tous ont reçu et que les deux derniers contiennent', () => {
    expect(retirableUpTo({ ...base, snapshots: [{ moi: 38 }] }, 'moi')).toBe(0);
    expect(retirableUpTo(base, 'moi')).toBe(30);
    // Absent depuis plus de 90 jours, ou sans droit aujourd'hui : ne retient plus rien.
    expect(retirableUpTo({ ...base, signs: [signe('moi', 100, 0), signe('b', 99, 40), signe('c', 9, 30)] }, 'moi')).toBe(35);
    expect(retirableUpTo({ ...base, devices: new Set(['moi', 'b']) }, 'moi')).toBe(35);
    expect(retirableUpTo({ ...base, signs: [...base.signs, { deviceId: 'b', at: jour(100), received: {} }] }, 'moi')).toBe(0);
  });

  it('une date dans l’avenir ne fait tenir personne pour absent', () => {
    expect(retirableUpTo({ ...base, signs: [...base.signs, { deviceId: 'intrus', at: jour(9_000), received: {} }] }, 'moi')).toBe(30);
  });

  it('un seul ordinateur désigné, puis n’importe lequel', () => {
    const tetes = (seq: number) => [{ scope: 'p', deviceId: 'moi', first: 1, seq, sha256: '' }];
    const tous = new Set(['moi', 'b']);
    expect(snapshotDue(base, tetes(537), 'b', tous)).toBe(false);
    expect(snapshotDue(base, tetes(538), 'b', tous)).toBe(true);
    expect(snapshotDue(base, tetes(538), 'moi', tous)).toBe(false);
    expect(snapshotDue(base, tetes(538), 'moi', new Set(['moi']))).toBe(true);
    expect(snapshotDue(base, tetes(1_038), 'moi', tous)).toBe(true);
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
  await vi.waitFor(() => expect(n).toBeGreaterThan(1));
  // Un regard tombé pendant le dépôt voit la fiche avant sa dernière écriture : elle est alors annoncée deux fois. Puis plus rien.
  await new Promise((fait) => setTimeout(fait, 200));
  expect(n).toBeLessThanOrEqual(3);
  const pose = n;
  await new Promise((fait) => setTimeout(fait, 100));
  expect(n).toBe(pose);
  // Le dossier part : une annonce, pas une à chaque regard. Un regard coupé en deux par le départ voit d'abord des fiches manquer, puis plus de
  // dossier : deux annonces au plus. Il revient : une autre, ou deux de même.
  const puisPlusRien = async (avant: number): Promise<number> => {
    await vi.waitFor(() => expect(n).toBeGreaterThan(avant));
    await new Promise((fait) => setTimeout(fait, 200));
    const apres = n;
    expect(apres).toBeLessThanOrEqual(avant + 2);
    await new Promise((fait) => setTimeout(fait, 200));
    expect(n).toBe(apres);
    return apres;
  };
  renameSync(join(e.partage, TEAM_DIR), join(e.racine, 'parti'));
  const parti = await puisPlusRien(pose);
  renameSync(join(e.racine, 'parti'), join(e.partage, TEAM_DIR));
  const revenu = await puisPlusRien(parti);
  cesser();
  await a.transport.append('team', 2, lots(2, 2), jamais);
  await new Promise((fait) => setTimeout(fait, 100));
  expect(n).toBe(revenu);
});

it('rien de lisible, et aucun reste, dans le dossier', async () => {
  const a = e.poste();
  await a.transport.append('team', 1, lots(1, 2), jamais);
  await a.transport.acknowledge({}, jamais);
  expect(e.fichiers()).toEqual([`${a.deviceId}/${HEAD_FILE}`, `${a.deviceId}/recu.json`, `${a.deviceId}/team/${runName(1, 2)}`, TEAM_MARKER].sort());
  expect(existsSync(join(a.workspace, '.passage'))).toBe(false);
});
