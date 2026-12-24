/** Fichiers des projets partagés (D-538) : ils voyagent avec leur document, se lisent chez les autres, et partent quand on les efface. */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FILE_TIMES, PART_BYTES, TeamFiles, type FileScope } from '../../src/backend/modules/team/files/files';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { TeamTransportError } from '../../src/core/contracts/team';
import { closeContent, contentName, type ContentPlace } from '../../src/backend/modules/team/keys/content';
import { awaitedState } from '../../src/backend/workspace/awaited-contents';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { newId } from '../../src/core/domain/ids';
import { inspectFilesOnDisk } from '../../src/backend/workspace/integrity';
import { admet, ana, dossier, membre, passage, profil, soi, env, equipeAssemblee, ordinateur, portee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...FILE_TIMES };
afterEach(() => void Object.assign(FILE_TIMES, TEMPS));

const empreinte = (octets: Uint8Array) => createHash('sha256').update(octets).digest('hex');
/** Contenu quelconque, sans deux morceaux pareils. */
const octets = (taille: number, graine = 1) => {
  const out = Buffer.alloc(taille);
  for (let i = 0; i < taille; i += 4096) out.writeUInt32LE((i / 4096 + graine * 7919) >>> 0, Math.min(i, Math.max(0, taille - 4)));
  return out;
};
const fichier = (nom: string, contenu: Uint8Array) => {
  const chemin = join(env.root, nom);
  writeFileSync(chemin, contenu);
  return chemin;
};
const lu = (o: Ordinateur, sha: string) => Buffer.concat([...keptContentsOf(o.s.db)!.blocks(sha)]);
const a = (o: Ordinateur, sha: string) => keptContentsOf(o.s.db)!.holds(sha);
/** Contenus déposés par tous les ordinateurs dans le dossier partagé. */
const deposes = (racine = dossier): string[] => readdirSync(racine, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.endsWith('contenus')).map((f) => join(f.parentPath, f.name));
const deposesPar = (o: Ordinateur) => deposes().filter((f) => f.includes(join('.project-os-equipe', soi(o).device_id)));
/** Dépose, avec les clés de cet ordinateur mais à la main, un contenu quelconque sous le nom d'un autre. */
async function deposeFaux(o: Ordinateur, vrai: Uint8Array, faux: Uint8Array, morceau = { n: 0, of: 1 }): Promise<void> {
  const espion = vi.spyOn(TeamFiles.prototype, 'after').mockImplementationOnce(async function (this: TeamFiles, transport, signal) {
    const { key, teamId, scope, current } = (this as unknown as { scopes(): FileScope[] }).scopes().find((x) => x.project !== null)!;
    const place: ContentPlace = { teamId, scope, sha256: empreinte(vrai), part: morceau };
    await transport.putBlob({ scope: key, kind: 'file', name: contentName(place, current!.key) }, closeContent(place, current!.key, faux), signal);
    return { more: false, later: false };
  });
  await o.echange();
  espion.mockRestore();
}
/** Bo cite dans le projet partagé un fichier dont il ne connaît que l'empreinte et la taille. */
async function cite(o: Ordinateur, itemId: string, vrai: Uint8Array, taille = vrai.length): Promise<string> {
  const { files } = await o.call('cardfile.add', { itemId, sourcePath: fichier('leurre.pdf', octets(10, 99)) });
  const { id } = files.at(-1)!;
  o.marque();
  o.s.tx(() => o.s.db.run('UPDATE card_files SET sha256 = ?, size = ? WHERE id = ?', empreinte(vrai), taille, id));
  return id;
}
const relance = async (o: Ordinateur) => {
  await o.call('workspace.close');
  await o.demarre(false);
};
async function document(o: Ordinateur, projectId: string, nom: string, contenu: Uint8Array): Promise<string> {
  const d = await o.call('documents.importFile', { projectId, typeKey: 'document', title: nom.replace(/\.\w+$/, ''), sourcePath: fichier(nom, contenu) });
  return d.item.id;
}

describe('Fichiers d’un projet partagé', () => {
  it('un document importé arrive avec son fichier, en un passage, et s’ouvre chez l’autre', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = Buffer.from('Cahier des charges, première version');
    const id = await document(ana, projet, 'cahier.txt', contenu);
    await tour(ana, bo);
    expect(lu(bo, empreinte(contenu))).toEqual(contenu);
    const { path } = await bo.call('documents.pathToOpen', { documentId: id });
    expect(readFileSync(path)).toEqual(contenu);
    // Rien de lisible dans le dossier partagé.
    for (const f of deposes()) expect(readFileSync(f).includes(contenu)).toBe(false);
  });

  it('une pièce jointe de carte est posée à sa place, puis retirée partout', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const contenu = octets(20_000);
    const { files } = await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('plan.pdf', contenu) });
    await tour(ana, bo);
    const chez = (await bo.call('cardfile.list', { itemId: fiche })).files[0]!;
    expect(chez).toMatchObject({ fileName: 'plan.pdf', state: 'available' });
    expect(readFileSync(chez.absolutePath!)).toEqual(contenu);
    await ana.call('cardfile.remove', { id: files[0]!.id });
    await tour(ana, bo);
    expect((await bo.call('cardfile.list', { itemId: fiche })).files).toEqual([]);
    expect(existsSync(chez.absolutePath!)).toBe(false);
    expect(projet).toBeTruthy();
  });

  it('un gros fichier part après les lots, par morceaux, et se reprend où il s’est arrêté', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(PART_BYTES * 2 + 1234);
    const sha = empreinte(contenu);
    await document(ana, projet, 'video.bin', contenu);
    // Un seul morceau par passage : ce qui reste attend le suivant.
    FILE_TIMES.afterMs = -1;
    await ana.echange();
    const premier = deposes().length;
    await bo.echange();
    expect((await bo.call('documents.list', { projectId: projet })).length).toBe(1);
    expect(awaitedState(bo.s.db, sha)).toBe('coming');
    expect(a(bo, sha)).toBe(false);
    // Attendu : ni perdu, ni à vérifier.
    expect(inspectFilesOnDisk(bo.s.db, bo.espace, false, true).problems).toEqual([]);
    // Le premier passage s'est arrêté en route.
    expect(premier).toBeLessThan(3);
    FILE_TIMES.afterMs = TEMPS.afterMs;
    await tour(ana, bo);
    expect(empreinte(lu(bo, sha))).toBe(sha);
    expect(awaitedState(bo.s.db, sha)).toBeNull();
  });

  it('un fichier attendu se dit attendu, et une sauvegarde faite entre-temps réussit', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000);
    const id = await document(ana, projet, 'note.txt', contenu);
    await ana.echange();
    for (const f of deposes()) rmSync(f);
    await bo.echange();
    await expect(bo.call('documents.pathToOpen', { documentId: id })).rejects.toThrow('pas encore arrivé');
    const copie = join(env.root, 'copie.posbackup');
    await bo.call('backup.create', { destination: copie, password: 'une phrase assez longue' });
    // Et se restaure, sans réclamer ce qui n'était jamais venu.
    const dela = await env.makeApp({ settingsDir: join(env.root, 'delà') });
    await dela.call('backup.restore', { path: copie, directory: join(env.root, 'rendu'), password: 'une phrase assez longue' });
  });

  it('un dépôt perdu se refait par l’ordinateur qui a le fichier', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000);
    await document(ana, projet, 'note.txt', contenu);
    await ana.echange();
    for (const f of deposes()) rmSync(f);
    await bo.echange();
    expect(a(bo, empreinte(contenu))).toBe(false);
    await ana.call('workspace.close');
    await ana.demarre(false);
    await tour(ana, bo);
    expect(lu(bo, empreinte(contenu))).toEqual(contenu);
  });

  it('les fichiers d’un projet gardé pour soi ne partent jamais, même si leur empreinte est citée ailleurs', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const secret = octets(5000, 3);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await document(ana, prive, 'prive.txt', secret);
    await ana.echange();
    expect(deposes()).toEqual([]);
    // Bo cite cette empreinte dans le projet partagé, sans avoir le fichier.
    await cite(bo, fiche, secret);
    await tour(bo, ana, bo, ana);
    expect(ana.s.db.get('SELECT sha256 FROM card_files WHERE project_id = ?', projet)).toEqual({ sha256: empreinte(secret) });
    expect(deposesPar(ana)).toEqual([]);
    expect(a(bo, empreinte(secret))).toBe(false);
    // Un faux dépôt de la bonne taille ne prouve rien.
    await deposeFaux(bo, secret, octets(secret.length, 4));
    await relance(ana);
    await tour(ana, bo, ana);
    // Ana retire la pièce : son propre Journal porte alors cette empreinte.
    const id = (await ana.call('cardfile.list', { itemId: fiche })).files[0]?.id;
    await ana.call('cardfile.remove', { id: id! });
    await cite(bo, fiche, secret);
    await tour(bo, ana, bo, ana);
    // Partagé de nouveau par Ana, le projet repart avec les lignes de Bo, écrites cette fois par elle.
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
    await tour(ana, bo, ana);
    // Seul le leurre de Bo a pu voyager, jamais le fichier d'Ana.
    expect(a(bo, empreinte(secret))).toBe(false);
    expect(ana.s.db.all('SELECT * FROM team_files_known')).toEqual([]);
    for (const f of deposesPar(ana)) expect(statSync(f).size).toBeLessThan(secret.length);
  });

  it('effacé définitivement, un document quitte aussi le dossier partagé et les autres ordinateurs', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(4000);
    const id = await document(ana, projet, 'a-effacer.txt', contenu);
    await tour(ana, bo);
    expect(deposes().length).toBeGreaterThan(0);
    const item = await ana.call('items.get', { id });
    await ana.call('items.delete', { id, rev: item.rev });
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id }] });
    await tour(ana, bo, ana);
    expect(deposes()).toEqual([]);
    expect(a(ana, empreinte(contenu))).toBe(false);
    expect(a(bo, empreinte(contenu))).toBe(false);
  });

  it('une citation à la taille fausse, corrigée une fois le projet partagé de nouveau par un autre, ne fait rien sortir', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const secret = octets(5000, 8);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await document(ana, prive, 'prive.txt', secret);
    const id = await cite(bo, fiche, secret, secret.length + 7);
    await tour(bo, ana);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
    await tour(ana, bo);
    bo.marque();
    bo.s.tx(() => bo.s.db.run('UPDATE card_files SET size = ? WHERE id = ?', secret.length, id));
    await tour(bo, ana, bo, ana, bo);
    expect(ana.s.db.get('SELECT size FROM card_files WHERE id = ?', id)).toEqual({ size: secret.length });
    expect(a(bo, empreinte(secret))).toBe(false);
    expect(deposesPar(ana)).toEqual([]);
  });

  it.each([
    ['écrit normalement', (sha: string, version: string) => JSON.stringify({ original: { sha256: sha, versionId: version, size: 5000, fileName: 'x.txt' } })],
    ['où la même clé est écrite deux fois', (sha: string, version: string) => `{"original":{"sha256":"${sha}","versionId":"${version}","size":5000},"original":null}`],
  ])('un événement d’import piégé, %s, ne fait rien sortir', async (_nom, piege) => {
    const { bo, projet } = await projetPartage();
    const secret = octets(5000, 14);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await document(ana, prive, 'prive.txt', secret);
    const id = await document(bo, projet, 'appat.txt', octets(700, 15));
    const [{ id: version }] = (await bo.call('documents.get', { documentId: id })).versions as unknown as [{ id: string }];
    bo.marque();
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('events') WHERE name NOT IN ('seq', 'id', 'data')").map((c) => c.name).join(', ');
    bo.s.tx(() => bo.s.db.run(`INSERT INTO events (id, data, ${colonnes}) SELECT ?, ?, ${colonnes} FROM events WHERE action = 'documents.imported' AND entity_id = ?`, newId(), piege(empreinte(secret), version), id));
    await tour(bo, ana, bo, ana, bo);
    // La citation est bien arrivée chez Ana.
    expect(ana.s.db.get("SELECT 1 AS x FROM stored_contents WHERE use = 'document_original' AND sha256 = ?", empreinte(secret))).toBeTruthy();
    expect(a(bo, empreinte(secret))).toBe(false);
  });

  it('joindre soi-même le fichier qu’un collègue a seulement cité ne le fait pas sortir', async () => {
    const { bo, fiche } = await projetPartage();
    const secret = octets(5000, 16);
    await cite(bo, fiche, secret);
    await tour(bo, ana);
    await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('meme.pdf', secret) });
    await tour(ana, bo, ana, bo);
    expect(a(bo, empreinte(secret))).toBe(false);
  });

  it('base restaurée : un document ajouté avant le retour en ligne part avec son fichier', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const copie = join(env.root, 'copie');
    cpSync(bo.espace, copie, { recursive: true });
    await bo.demarre(false);
    await document(bo, projet, 'avant.txt', octets(900, 17));
    await tour(bo, ana);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true });
    cpSync(copie, bo.espace, { recursive: true });
    await bo.demarre(false);
    const contenu = octets(1100, 18);
    await document(bo, projet, 'apres.txt', contenu);
    for (let i = 0; i < 5; i++) await tour(bo, ana);
    expect(lu(ana, empreinte(contenu))).toEqual(contenu);
  }, 60_000);

  it('liste de morceaux abîmée, et envoi de la nouvelle coupé : elle repart au passage suivant', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(PART_BYTES + 300, 19);
    await document(ana, projet, 'gros.bin', contenu);
    await ana.echange();
    // La liste : le plus petit dépôt.
    const liste = deposes().sort((x, y) => statSync(x).size - statSync(y).size)[0]!;
    const abime = readFileSync(liste);
    abime[abime.length - 1]! ^= 1;
    writeFileSync(liste, abime);
    FILE_TIMES.againMs = FILE_TIMES.unreadableMs = 0;
    await bo.echange();
    const vrai = FolderTransport.prototype.putBlob;
    let envois = 0;
    const coupe = vi.spyOn(FolderTransport.prototype, 'putBlob').mockImplementation(function (this: FolderTransport, ...args) {
      return args[0].kind === 'file' && ++envois === 3 ? Promise.reject(new TeamTransportError('away', 'coupé')) : vrai.apply(this, args);
    });
    await passage(ana);
    expect(envois).toBe(3);
    coupe.mockRestore();
    await tour(ana, bo);
    expect(empreinte(lu(bo, empreinte(contenu)))).toBe(empreinte(contenu));
  });

  it('un faux dépôt, chez un autre ordinateur, ne cache pas le vrai', async () => {
    const { bo, projet } = await projetPartage();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cleo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, bo, cleo);
    // Les exemplaires se lisent dans l'ordre des ordinateurs : celui qui triche passe le premier.
    const [tricheur, source, lecteur] = [ana, bo, cleo].sort((x, y) => (soi(x).device_id < soi(y).device_id ? -1 : 1)) as [Ordinateur, Ordinateur, Ordinateur];
    const petit = octets(3000, 9);
    const gros = octets(PART_BYTES + 500, 10);
    await deposeFaux(tricheur, petit, octets(petit.length, 11));
    await deposeFaux(tricheur, gros, octets(PART_BYTES, 12), { n: 0, of: 2 });
    await deposeFaux(tricheur, gros, octets(500, 12), { n: 1, of: 2 });
    await deposeFaux(tricheur, gros, octets(64, 12), { n: 3, of: 2 });
    await document(source, projet, 'petit.txt', petit);
    await document(source, projet, 'gros.bin', gros);
    FILE_TIMES.againMs = FILE_TIMES.unreadableMs = 0;
    await tour(source, lecteur, source, lecteur);
    expect(lu(lecteur, empreinte(petit))).toEqual(petit);
    expect(empreinte(lu(lecteur, empreinte(gros)))).toBe(empreinte(gros));
  });

  it('un fichier perdu ici, que l’équipe n’a pas, reste signalé perdu', async () => {
    const { projet } = await projetPartage();
    const contenu = octets(3000, 13);
    await document(ana, projet, 'seul.txt', contenu);
    await ana.echange();
    for (const f of deposes()) rmSync(f);
    const magasin = join(ana.espace, 'files', '.contents');
    for (const f of readdirSync(magasin, { recursive: true, withFileTypes: true })) if (f.isFile()) rmSync(join(f.parentPath, f.name));
    expect(a(ana, empreinte(contenu))).toBe(false);
    FILE_TIMES.againMs = 0;
    await ana.echange();
    expect(awaitedState(ana.s.db, empreinte(contenu))).toBeNull();
    expect(inspectFilesOnDisk(ana.s.db, ana.espace, false, true).problems).toHaveLength(1);
  });

  it('beaucoup de petits fichiers ne retiennent pas les changements', async () => {
    const { bo, projet } = await projetPartage();
    for (let i = 0; i < 6; i++) await document(ana, projet, `petit-${i}.txt`, octets(500, 20 + i));
    FILE_TIMES.beforeMs = FILE_TIMES.afterMs = -1;
    await ana.echange();
    // Un fichier avant les lots, un après ; les lots, eux, sont tous partis.
    expect(deposes().length).toBeLessThan(4);
    await bo.echange();
    expect(await bo.call('documents.list', { projectId: projet })).toHaveLength(6);
  });

  it('un fichier que les deux avaient déjà est reconnu : joint par l’un, il s’ouvre chez l’autre', async () => {
    const { bo, fiche } = await projetPartage();
    const contenu = octets(6000, 5);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await document(ana, prive, 'commun.txt', contenu);
    await bo.call('cardfile.add', { itemId: fiche, sourcePath: fichier('commun.pdf', contenu) });
    await tour(bo, ana);
    expect((await ana.call('cardfile.list', { itemId: fiche })).files[0]).toMatchObject({ state: 'available' });
  });

  it('un fichier effacé puis remis dans la même ouverture revient', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(4000, 6);
    const id = await document(ana, projet, 'retour.txt', contenu);
    await tour(ana, bo);
    const item = await ana.call('items.get', { id });
    await ana.call('items.delete', { id, rev: item.rev });
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id }] });
    await tour(ana, bo, ana);
    expect(a(bo, empreinte(contenu))).toBe(false);
    await document(ana, projet, 'retour.txt', contenu);
    await tour(ana, bo);
    expect(lu(bo, empreinte(contenu))).toEqual(contenu);
  });

  it('partage arrêté avant l’arrivée d’un fichier : l’écran le dit, et la sauvegarde se fait', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000);
    const id = await document(ana, projet, 'note.txt', contenu);
    await ana.echange();
    for (const f of deposes()) rmSync(f);
    await bo.echange();
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, bo);
    expect(awaitedState(bo.s.db, empreinte(contenu))).toBe('stopped');
    expect((await bo.call('documents.get', { documentId: id })).versions[0]).toMatchObject({ awaited: 'stopped' });
    await expect(bo.call('documents.pathToOpen', { documentId: id })).rejects.toThrow('le partage du projet s’est arrêté');
    await bo.call('backup.create', { destination: join(env.root, 'copie.posbackup'), password: 'une phrase assez longue' });
  });

  it('un dépôt abîmé, de la bonne taille, est redéposé par qui a le fichier', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000);
    await document(ana, projet, 'note.txt', contenu);
    await ana.echange();
    const [depot] = deposes();
    const abime = readFileSync(depot!);
    abime[abime.length - 1]! ^= 1;
    writeFileSync(depot!, abime);
    await bo.echange();
    expect(a(bo, empreinte(contenu))).toBe(false);
    FILE_TIMES.againMs = 0;
    await ana.echange();
    // Bo ne le reprend pas à chaque passage, mais au bout d'un moment ; ici, à l'ouverture.
    await relance(bo);
    await tour(bo);
    expect(lu(bo, empreinte(contenu))).toEqual(contenu);
    // La demande de Bo est retirée.
    expect(deposesPar(bo)).toEqual([]);
  });

  it('partage arrêté, puis document effacé : le fichier quitte aussi le dossier partagé', async () => {
    const { bo, projet } = await projetPartage();
    const id = await document(ana, projet, 'a-effacer.txt', octets(4000));
    await tour(ana, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    expect(deposesPar(ana)).toHaveLength(1);
    const item = await ana.call('items.get', { id });
    await ana.call('items.delete', { id, rev: item.rev });
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id }] });
    await ana.echange();
    expect(deposesPar(ana)).toEqual([]);
  });

  it('une ligne à la taille fausse n’empêche pas le vrai fichier d’arriver', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const contenu = octets(3000);
    await document(ana, projet, 'note.txt', contenu);
    await ana.echange();
    await cite(bo, fiche, contenu, 12);
    await tour(ana, bo, ana, bo);
    expect(lu(bo, empreinte(contenu))).toEqual(contenu);
  });

  it('une personne qui rejoint le projet plus tard en reçoit tous les fichiers', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(9000);
    await document(ana, projet, 'ancien.txt', contenu);
    await tour(ana, bo);
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cleo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, cleo, ana, cleo);
    expect(portee(cleo)).toBe(portee(ana));
    expect(lu(cleo, empreinte(contenu))).toEqual(contenu);
  });
});
