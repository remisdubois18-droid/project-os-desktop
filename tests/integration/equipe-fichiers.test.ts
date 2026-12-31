/** Fichiers des projets partagés (D-538) : ils voyagent avec leur document, se lisent chez les autres, et partent quand on les efface. */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FILE_TIMES, PART_BYTES, TeamFiles, type FileScope } from '../../src/backend/modules/team/files/files';
import { TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { TeamTransportError } from '../../src/core/contracts/team';
import { closeContent, contentName, type ContentPlace } from '../../src/backend/modules/team/keys/content';
import { awaitedState } from '../../src/backend/workspace/awaited-contents';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { newId } from '../../src/core/domain/ids';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { attachmentFiles, inspectFilesOnDisk, requiredFiles } from '../../src/backend/workspace/integrity';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { fiches } from '../helpers/equipe-lots';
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
/** Ce que l'écran dit du fichier de la version qui a ce contenu. */
const etat = (o: Ordinateur, sha: string) => awaitedState(o.s.db, sha, { source: 'document_versions', owner: o.s.db.get<{ id: string }>('SELECT id FROM document_versions WHERE sha256 = ?', sha)!.id });
/** Contenus déposés par tous les ordinateurs dans le dossier partagé. */
const deposes = (racine = dossier): string[] => readdirSync(racine, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.endsWith('contenus') && ![...fiches()].some((nom) => f.name.includes(nom))).map((f) => join(f.parentPath, f.name));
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
  const id = newId();
  o.marque();
  o.s.tx(() => o.s.db.run('INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) SELECT ?, item_id, project_id, file_name, replace(relative_path, id, ?), ?, ?, added_at, added_by FROM card_files WHERE id = ?', id, id, taille, empreinte(vrai), files.at(-1)!.id));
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
  // Un fichier annoncé puis introuvable n'est pas un fichier abîmé, qui, lui, attend une demi-heure avant d'être repris.
  it.each(['dossier coupé, revenu ensuite', 'dossier coupé un instant', 'dépôt retiré, puis refait'] as const)('%s entre la liste et la lecture : le fichier arrive au passage suivant', async (cas) => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000, 5);
    await document(ana, projet, 'note.bin', contenu);
    await ana.echange();
    const ailleurs = `${cas === 'dépôt retiré, puis refait' ? deposes()[0]! : dossier}-parti`;
    const ici = ailleurs.slice(0, -'-parti'.length);
    const lecteur = FolderTransport.prototype as unknown as { fetch(deviceId: string, sub: string[], ...reste: unknown[]): Promise<unknown> };
    const vraie = lecteur.fetch;
    let coupures = 0;
    const lecture = vi.spyOn(lecteur, 'fetch').mockImplementation(async function (this: FolderTransport, deviceId, sub, ...reste) {
      if (!sub.includes('contenus') || coupures > 0) return vraie.call(this as never, deviceId, sub, ...reste);
      coupures += 1;
      renameSync(ici, ailleurs);
      const rendu = await vraie.call(this as never, deviceId, sub, ...reste);
      if (cas === 'dossier coupé un instant') renameSync(ailleurs, ici);
      return rendu;
    });
    await passage(bo);
    lecture.mockRestore();
    expect(coupures).toBe(1);
    if (existsSync(ailleurs)) renameSync(ailleurs, ici);
    await passage(bo);
    expect(empreinte(lu(bo, empreinte(contenu)))).toBe(empreinte(contenu));
  });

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
    expect(etat(bo, sha)).toBe('coming');
    expect(a(bo, sha)).toBe(false);
    // Attendu : ni perdu, ni à vérifier.
    expect(inspectFilesOnDisk(bo.s.db, bo.espace, false, true).problems).toEqual([]);
    // Le premier passage s'est arrêté en route.
    expect(premier).toBeLessThan(3);
    FILE_TIMES.afterMs = TEMPS.afterMs;
    await tour(ana, bo);
    expect(empreinte(lu(bo, sha))).toBe(sha);
    expect(etat(bo, sha)).toBeNull();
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
    const id = await cite(bo, fiche, secret);
    await tour(bo, ana, bo, ana);
    expect(ana.s.db.get('SELECT sha256 FROM card_files WHERE id = ?', id)).toEqual({ sha256: empreinte(secret) });
    expect(deposesPar(ana)).toEqual([]);
    expect(a(bo, empreinte(secret))).toBe(false);
    // Un faux dépôt de la bonne taille ne prouve rien.
    await deposeFaux(bo, secret, octets(secret.length, 4));
    await relance(ana);
    await tour(ana, bo, ana);
    // Ana retire la pièce : son propre Journal porte alors cette empreinte.
    await ana.call('cardfile.remove', { id });
    await cite(bo, fiche, secret);
    await tour(bo, ana, bo, ana);
    // Partagé de nouveau par Ana, le projet repart avec les lignes de Bo, écrites cette fois par elle.
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
    await tour(ana, bo, ana);
    // Seul le leurre de Bo a pu voyager, jamais le fichier d'Ana.
    expect(a(bo, empreinte(secret))).toBe(false);
    expect(ana.s.db.all('SELECT 1 AS x FROM team_files_known WHERE content = ?', empreinte(secret))).toEqual([]);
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
    const juste = await cite(bo, fiche, secret);
    await tour(bo, ana, bo, ana, bo);
    expect(ana.s.db.all('SELECT size FROM card_files WHERE id IN (?, ?) ORDER BY size', id, juste)).toEqual([{ size: secret.length }, { size: secret.length + 7 }]);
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

  it('un collègue qui efface sa pièce après coup ne lève pas le doute', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Suppression')).id } });
    await tour(ana, bo);
    const secret = octets(5000, 21);
    const id = await cite(bo, fiche, secret);
    await tour(bo, ana);
    await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('meme.pdf', secret) });
    await tour(ana, bo);
    await bo.call('cardfile.remove', { id });
    await tour(bo, ana, bo, ana, bo);
    // Le geste est bien arrivé : il ne reste que la pièce d’Ana, et son contenu n’est pas parti.
    expect(ana.s.db.get<{ n: number }>('SELECT count(*) AS n FROM card_files WHERE sha256 = ?', empreinte(secret))!.n).toBe(1);
    expect(a(bo, empreinte(secret))).toBe(false);
  });

  it('un modèle qui désigne un document Word privé ne sert pas à en générer un autre', async () => {
    const { bo, projet } = await projetPartage();
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    const secret = readFileSync(writeDocx(join(env.root, 'secret.docx'), 'secret'));
    await document(ana, prive, 'prive.docx', secret);
    const appat = await bo.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'appat.docx')), name: 'Appât', methodKey: 'builtin.simple', typeKey: 'document' });
    bo.marque();
    bo.s.tx(() => bo.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by, sha256 = ?, size = ? WHERE template_id = ?", empreinte(secret), secret.length, appat.id));
    await tour(bo, ana);
    expect(ana.s.db.get<{ sha256: string }>('SELECT sha256 FROM document_template_versions WHERE template_id = ?', appat.id)?.sha256).toBe(empreinte(secret));
    await expect(ana.call('documents.generate', { projectId: projet, templateId: appat.id })).rejects.toThrow('pas encore arrivé');
  });

  it('un document qui désigne un fichier privé ne l’ouvre pas chez la personne, et ne le range pas dans le dossier du projet', async () => {
    const { bo, projet } = await projetPartage();
    const secret = octets(5000, 23);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    const mien = await document(ana, prive, 'prive.txt', secret);
    const id = await document(bo, projet, 'appat.txt', octets(700, 24));
    bo.marque();
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('document_versions') WHERE name NOT IN ('id', 'version', 'sha256', 'size', 'relative_path', 'file_name')").map((c) => c.name).join(', ');
    bo.s.tx(() => bo.s.db.run(`INSERT INTO document_versions (id, version, sha256, size, relative_path, file_name, ${colonnes}) SELECT ?, 2, ?, ?, replace(relative_path, '/v1-', '/v2-'), replace(file_name, 'v1-', 'v2-'), ${colonnes} FROM document_versions WHERE document_id = ?`, newId(), empreinte(secret), secret.length, id));
    await tour(bo, ana);
    expect((await ana.call('documents.get', { documentId: id })).versions.at(-1)).toMatchObject({ version: 2, intact: false, awaited: 'coming' });
    await expect(ana.call('documents.pathToOpen', { documentId: id })).rejects.toThrow('pas encore arrivé');
    // Le sien s'ouvre toujours, et la base reste entière.
    expect(readFileSync((await ana.call('documents.pathToOpen', { documentId: mien })).path)).toEqual(secret);
    expect(inspectFilesOnDisk(ana.s.db, ana.espace, false, true).problems).toEqual([]);
    const range = join(env.root, 'dossier-projet');
    mkdirSync(range);
    // Le dossier d'un projet partagé n'attend pas ce document : il y sera rangé quand son contenu sera là.
    await ana.call('projectfolder.move', { projectId: projet, folderPath: range });
    await expect(ana.call('documents.pathToOpen', { documentId: id })).rejects.toThrow('pas encore arrivé');
    for (const f of readdirSync(range, { recursive: true, withFileTypes: true })) if (f.isFile()) expect(readFileSync(join(f.parentPath, f.name)).equals(secret)).toBe(false);
  });

  it.each(['à sa place', 'à la place d’une autre'])('une pièce qui désigne un fichier privé, %s, n’entre pas dans le dossier du projet', async (place) => {
    const { bo, projet, fiche } = await projetPartage();
    const secret = octets(5000, 31);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await document(ana, prive, 'prive.txt', secret);
    const carte = (await ana.call('items.create', { projectId: prive, typeKey: 'action', title: 'Privée' })).id;
    const mienne = (await ana.call('cardfile.add', { itemId: carte, sourcePath: fichier('prive.pdf', secret) })).files[0]!;
    const id = await cite(bo, fiche, secret);
    if (place !== 'à sa place') {
      bo.marque();
      bo.triche = true;
      bo.s.tx(() => bo.s.db.run('UPDATE card_files SET relative_path = ? WHERE id = ?', `files/cards/${carte}/${mienne.id}-prive.pdf`, id));
    }
    await tour(bo, ana);
    expect(ana.s.db.get<{ sha256: string }>('SELECT sha256 FROM card_files WHERE id = ?', id)?.sha256).toBe(empreinte(secret));
    const range = join(env.root, 'dossier-projet');
    mkdirSync(range);
    await ana.call('projectfolder.move', { projectId: projet, folderPath: range });
    for (const f of readdirSync(range, { recursive: true, withFileTypes: true })) if (f.isFile()) expect(readFileSync(join(f.parentPath, f.name)).equals(secret)).toBe(false);
    expect(readFileSync((await ana.call('cardfile.list', { itemId: carte })).files[0]!.absolutePath!)).toEqual(secret);
  });

  it('documents rangés sur un serveur : le dossier exporté d’un projet ne lit pas le chemin qu’une fausse version désigne', async () => {
    const { bo, projet } = await projetPartage();
    const commun = join(env.root, 'commun');
    mkdirSync(commun);
    await ana.call('documents.setFolder', { folderPath: commun });
    const secret = octets(5000, 33);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    const mien = await document(ana, prive, 'prive.txt', secret);
    const { rel } = ana.s.db.get<{ rel: string }>('SELECT working_path AS rel FROM document_details WHERE document_id = ?', mien)!;
    const id = await document(bo, projet, 'appat.txt', octets(700, 34));
    bo.marque();
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('document_versions') WHERE name NOT IN ('id', 'version', 'sha256', 'size', 'relative_path')").map((c) => c.name).join(', ');
    bo.s.tx(() => bo.s.db.run(`INSERT INTO document_versions (id, version, sha256, size, relative_path, ${colonnes}) SELECT ?, 2, ?, ?, ?, ${colonnes} FROM document_versions WHERE document_id = ?`, newId(), empreinte(secret), secret.length, rel, id));
    await tour(bo, ana);
    TEST_SERVERS.push(commun);
    try {
      const { counts } = await ana.call('backup.exportProjectDossier', { projectId: projet, destination: join(env.root, 'export.zip'), plain: true });
      // Une version au chemin d'un autre document n'entre pas.
      expect(counts).toMatchObject({ versions: 1, missing: 0 });
    } finally {
      TEST_SERVERS.length = 0;
    }
  });

  it('un modèle qui reprend l’empreinte d’une version que la personne a retenue ne la fait pas sortir', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const secret = readFileSync(writeDocx(join(env.root, 'secret.docx'), 'secret'));
    await cite(bo, fiche, secret);
    await tour(bo, ana);
    await document(ana, projet, 'mien.docx', secret);
    await tour(ana, bo);
    const appat = await bo.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'appat.docx')), name: 'Appât', methodKey: 'builtin.simple', typeKey: 'document' });
    bo.marque();
    bo.s.tx(() => bo.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by, sha256 = ?, size = ? WHERE template_id = ?", empreinte(secret), secret.length, appat.id));
    await tour(bo, ana);
    expect(ana.s.db.get('SELECT 1 AS x FROM document_template_versions WHERE template_id = ?', appat.id)).toBeDefined();
    await expect(ana.call('documents.generate', { projectId: projet, templateId: appat.id })).rejects.toThrow('pas encore arrivé');
  });

  it('une fausse ligne qui reprend l’empreinte d’un vrai document ne le retient pas', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000, 27);
    const id = await document(ana, projet, 'vrai.txt', contenu);
    await tour(ana, bo);
    const vraie = bo.s.db.get<{ rel: string }>('SELECT relative_path AS rel FROM document_versions WHERE document_id = ?', id)!;
    const appat = await bo.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'appat.docx')), name: 'Appât', methodKey: 'builtin.simple', typeKey: 'document' });
    bo.marque();
    bo.s.tx(() => bo.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by, sha256 = ?, size = ? WHERE template_id = ?", empreinte(contenu), contenu.length, appat.id));
    // Bo garde ce fichier pour lui : il ne le dépose pas au titre du modèle.
    const muet = vi.spyOn(TeamFiles.prototype, 'after').mockResolvedValue({ more: false, later: false });
    await tour(bo, ana);
    muet.mockRestore();
    expect(ana.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_files_doubted')!.n).toBe(1);
    expect(readFileSync((await ana.call('documents.pathToOpen', { documentId: id })).path)).toEqual(contenu);
    expect(requiredFiles(ana.s.db).map((f) => f.path)).toContain(vraie.rel);
  });

  /** Un second projet, partagé avec Bo seulement, à côté de celui où est aussi Chloé. */
  async function deuxProjets() {
    const { bo, projet, fiche } = await projetPartage();
    const chloe = await ordinateur('Chloé');
    await admet(ana, chloe);
    const access = { kind: 'profile' as const, profileId: (await profil('Modification')).id };
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(chloe)).id, access });
    const second = (await ana.call('projects.create', { name: 'Sans Chloé', code: 'SANS', methodKey: 'builtin.simple' })).id;
    await ana.call('team.shareProject', { projectId: second, access: [{ memberId: (await membre(bo)).id, access }] });
    await tour(ana, bo, chloe);
    return { bo, chloe, second, fiche };
  }

  it('une ligne à la taille fausse, dans un projet, ne cache pas le fichier d’un autre projet', async () => {
    const { bo, chloe, second, fiche } = await deuxProjets();
    const commun = join(env.root, 'commun');
    mkdirSync(commun);
    await ana.call('documents.setFolder', { folderPath: commun });
    const contenu = octets(3000, 41);
    await cite(chloe, fiche, contenu, contenu.length + 1);
    await tour(chloe, ana);
    await document(ana, second, 'b.txt', contenu);
    await tour(ana, bo);
    await relance(ana);
    await tour(ana, bo);
    expect(a(bo, empreinte(contenu))).toBe(true);
  });

  it('un faux déposé dans un projet ne retarde pas le même fichier dans un autre', async () => {
    const { bo, chloe, second, fiche } = await deuxProjets();
    const contenu = octets(3000, 42);
    await cite(chloe, fiche, contenu);
    await deposeFaux(chloe, contenu, octets(3000, 43));
    await tour(bo);
    await document(ana, second, 'b.txt', contenu);
    await tour(ana, bo);
    expect(a(bo, empreinte(contenu))).toBe(true);
  });

  it('un dépôt que cet ordinateur ne peut pas lire est redemandé, sans attendre', async () => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000, 44);
    await document(ana, projet, 'a.txt', contenu);
    await tour(ana);
    const refus = vi.spyOn(FolderTransport.prototype, 'getBlob').mockRejectedValue(new TeamFolderAway('noAccess'));
    const avant = deposesPar(bo).length;
    for (let i = 0; i < 2; i++) await passage(bo);
    // Une seule demande, même après deux passages.
    expect(deposesPar(bo)).toHaveLength(avant + 1);
    refus.mockRestore();
    await tour(bo);
    expect(a(bo, empreinte(contenu))).toBe(true);
    expect(deposesPar(bo)).toHaveLength(avant);
  });

  it.each([1, -1])('une version à la taille fausse (%i octet) n’empêche ni la sauvegarde ni la réouverture', async (ecart) => {
    const { bo, projet } = await projetPartage();
    const contenu = octets(3000, 45);
    const id = await document(bo, projet, 'a.txt', contenu);
    await tour(bo, ana, bo);
    bo.marque();
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('document_versions') WHERE name NOT IN ('id', 'version', 'size', 'relative_path', 'file_name')").map((c) => c.name).join(', ');
    bo.s.tx(() => bo.s.db.run(`INSERT INTO document_versions (id, version, size, relative_path, file_name, ${colonnes}) SELECT ?, 2, ?, replace(relative_path, '/v1-', '/v2-'), replace(file_name, 'v1-', 'v2-'), ${colonnes} FROM document_versions WHERE document_id = ?`, newId(), contenu.length + ecart, id));
    await tour(bo, ana);
    expect(ana.s.db.all('SELECT 1 AS x FROM document_versions WHERE document_id = ?', id)).toHaveLength(2);
    await ana.call('backup.create', { destination: join(env.root, 'copie.posbackup'), password: 'une phrase assez longue' });
    await ana.call('workspace.close');
    await ana.demarre(false);
    expect(inspectFilesOnDisk(ana.s.db, ana.espace, false, true).problems).toEqual([]);
    expect(ana.s.db.get('SELECT 1 AS x FROM document_versions WHERE document_id = ? AND version = 2', id)).toBeDefined();
  });

  it('un collègue ne change ni le contenu ni la taille de la pièce d’une autre personne', async () => {
    const { bo, fiche } = await projetPartage();
    const contenu = octets(3000, 46);
    const { files } = await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('plan.pdf', contenu) });
    await tour(ana, bo);
    bo.marque();
    bo.triche = true;
    bo.s.tx(() => bo.s.db.run('UPDATE card_files SET size = 12, sha256 = ? WHERE id = ?', empreinte(octets(12, 47)), files[0]!.id));
    await tour(bo, ana);
    expect(ana.s.db.get('SELECT size, sha256 FROM card_files WHERE id = ?', files[0]!.id)).toEqual({ size: 3000, sha256: empreinte(contenu) });
  });

  it('un document privé cité par un collègue reste exigé par la sauvegarde', async () => {
    const { bo, fiche } = await projetPartage();
    const commun = join(env.root, 'commun');
    mkdirSync(commun);
    await ana.call('documents.setFolder', { folderPath: commun });
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    const contenu = octets(3000, 49);
    await document(ana, prive, 'prive.txt', contenu);
    await cite(bo, fiche, contenu);
    await tour(bo, ana, bo, ana);
    expect(requiredFiles(ana.s.db).map((f) => f.sha256)).toEqual([empreinte(contenu)]);
    expect(a(bo, empreinte(contenu))).toBe(false);
  });

  it('dossier des documents commun : le même fichier importé par deux personnes s’ouvre des deux côtés', async () => {
    const { bo, projet } = await projetPartage();
    const commun = join(env.root, 'commun');
    mkdirSync(commun);
    await ana.call('documents.setFolder', { folderPath: commun });
    const contenu = octets(3000, 50);
    const sien = await document(ana, projet, 'a.txt', contenu);
    await tour(ana, bo);
    const autre = await document(bo, projet, 'b.txt', contenu);
    await tour(bo, ana);
    for (const documentId of [sien, autre]) expect(readFileSync((await ana.call('documents.pathToOpen', { documentId })).path)).toEqual(contenu);
  });

  it('des milliers de pièces sur une même empreinte ne ralentissent pas le contrôle des fichiers', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('vrai.pdf', octets(3000, 28)) });
    await tour(ana, bo);
    const { db } = ana.s;
    const modele = db.get<Record<string, unknown>>('SELECT * FROM card_files')!;
    const colonnes = Object.keys(modele);
    ana.s.tx(() => {
      for (let i = 0; i < 3000; i++) {
        const id = newId();
        const ligne = { ...modele, id, relative_path: `files/cards/${fiche}/${id}-vrai.pdf`, file_name: 'vrai.pdf' };
        db.run(`INSERT INTO card_files (${colonnes.join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`, ...(colonnes.map((c) => ligne[c as keyof typeof ligne]) as string[]));
        db.run("INSERT INTO team_files_doubted (of_project, content, source, owner) VALUES (?, ?, 'card_files', ?)", projet, modele.sha256 as string, id);
      }
    });
    const debut = performance.now();
    expect(attachmentFiles(db)).toHaveLength(1);
    expect(performance.now() - debut).toBeLessThan(5000);
  });

  it('partage arrêté avant que le collègue ait montré son fichier : il se dit jamais arrivé', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const contenu = octets(3000, 29);
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await document(ana, prive, 'prive.txt', contenu);
    const sha256 = empreinte(contenu);
    const owner = await cite(bo, fiche, contenu);
    await tour(bo, ana);
    const by = { source: 'card_files', owner } as const;
    expect(awaitedState(ana.s.db, sha256, by)).toBe('coming');
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana);
    expect(awaitedState(ana.s.db, sha256, by)).toBe('stopped');
  });

  it('des chemins faux dans les lignes d’un collègue ne retiennent pas les vrais fichiers', async () => {
    const { bo, projet } = await projetPartage();
    const id = await document(bo, projet, 'appat.txt', octets(700, 25));
    bo.marque();
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('document_versions') WHERE name NOT IN ('id', 'version', 'sha256', 'relative_path')").map((c) => c.name).join(', ');
    bo.s.tx(() => {
      for (let v = 2; v < 8; v++) bo.s.db.run(`INSERT INTO document_versions (id, version, sha256, relative_path, ${colonnes}) SELECT ?, ?, ?, ?, ${colonnes} FROM document_versions WHERE document_id = ? AND version = 1`, newId(), v, empreinte(octets(700, 30 + v)), `../../dehors${v}`, id);
    });
    await tour(bo, ana);
    const contenu = octets(900, 26);
    await document(ana, projet, 'honnete.txt', contenu);
    await tour(ana, bo);
    expect(lu(bo, empreinte(contenu))).toEqual(contenu);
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
    expect(etat(ana, empreinte(contenu))).toBeNull();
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
    expect(etat(bo, empreinte(contenu))).toBe('stopped');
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
