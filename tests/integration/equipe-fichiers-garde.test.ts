/** Fichiers des projets partagés (D-538) : ce qu'un membre au programme modifié n'obtient pas des autres ordinateurs. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { openingZone, templateZone } from '../../src/backend/modules/documents/origin-mark';
import { receivedCopy } from '../../src/backend/modules/documents/received';
import { FILE_TIMES, PART_BYTES, TeamFiles, type FileScope } from '../../src/backend/modules/team/files/files';
import { closeContent, contentName, type ContentPlace } from '../../src/backend/modules/team/keys/content';
import { TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { newId } from '../../src/core/domain/ids';
import { sampleMindmap } from '../fixtures/schemas/models';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, profil, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...FILE_TIMES };
afterEach(() => void Object.assign(FILE_TIMES, TEMPS));

const empreinte = (octets: Uint8Array) => createHash('sha256').update(octets).digest('hex');
const fichier = (nom: string, contenu: Uint8Array | string) => {
  const chemin = join(env.root, nom);
  writeFileSync(chemin, contenu);
  return chemin;
};
const a = (o: Ordinateur, sha: string) => keptContentsOf(o.s.db)!.holds(sha);
const deposes = (o: Ordinateur) =>
  readdirSync(dossier, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.parentPath.endsWith('contenus') && f.parentPath.includes(soi(o).device_id))
    .map((f) => f.name);
const importe = async (o: Ordinateur, projectId: string, nom: string, contenu: Uint8Array | string) =>
  (await o.call('documents.importFile', { projectId, typeKey: 'document', title: nom.replace(/\.\w+$/, ''), sourcePath: fichier(nom, contenu) })).item.id;
const travail = (o: Ordinateur, documentId: string) => o.s.db.get<{ p: string }>('SELECT working_path AS p FROM document_details WHERE document_id = ?', documentId)!.p;
const prive = async () => (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;

type Acces = { transport: Parameters<TeamFiles['after']>[0]; signal: AbortSignal; portee: FileScope };
/** À la place de l'échange des fichiers de `o`, faire ceci avec ses vraies clés. */
async function aLaPlace(o: Ordinateur, fais: (x: Acces) => Promise<void>): Promise<void> {
  const espion = vi.spyOn(TeamFiles.prototype, 'after').mockImplementationOnce(async function (this: TeamFiles, transport, signal) {
    await fais({ transport, signal, portee: (this as unknown as { scopes(): FileScope[] }).scopes().find((x) => x.project !== null)! });
    return { more: false, later: false };
  });
  await o.echange();
  expect(espion).toHaveBeenCalled();
  espion.mockRestore();
}
const place = ({ teamId, scope }: FileScope, sha256: string, n: number): ContentPlace => ({ teamId, scope, sha256, part: { n, of: 1 } });

it('un brouillon de modèle ne part pas, même cité par un collègue après un passage interrompu', async () => {
  const { bo, projet } = await projetPartage();
  const source = writeDocx(join(env.root, 'brouillon.docx'), 'BROUILLON');
  const brouillon = readFileSync(source);
  await ana.call('documents.importTemplate', { sourcePath: source, name: 'Brouillon', methodKey: 'builtin.simple', typeKey: 'document' });
  for (const n of [1, 2, 3, 4]) await importe(ana, projet, `gros${n}.bin`, Buffer.alloc(PART_BYTES * 3 + n, n));
  const modele = await bo.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'autre.docx')), name: 'Autre', methodKey: 'builtin.simple', typeKey: 'document' });
  bo.marque();
  bo.s.tx(() => bo.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by, sha256 = ?, size = ? WHERE template_id = ?", empreinte(brouillon), brouillon.length, modele.id));
  // Un seul morceau par passage : Ana n'a pas fini d'envoyer quand la ligne de Bo arrive.
  FILE_TIMES.afterMs = -1;
  await tour(ana, bo, ana);
  FILE_TIMES.afterMs = TEMPS.afterMs;
  await tour(ana, bo, ana, bo);
  // La ligne est bien arrivée chez Ana.
  expect(ana.s.db.get<{ n: number }>("SELECT count(*) AS n FROM document_template_versions WHERE sha256 = ? AND status = 'published'", empreinte(brouillon))!.n).toBe(1);
  expect(a(bo, empreinte(brouillon))).toBe(false);
});

it('la copie de travail d’un document reçu a la place que cet ordinateur lui donne', async () => {
  const { bo, projet } = await projetPartage();
  const partage = await importe(bo, projet, 'x.txt', 'contenu de Bo');
  const secret = Buffer.from('PRIVE '.repeat(50));
  const mien = await importe(ana, await prive(), 's.txt', secret);
  await ana.call('documents.pathToOpen', { documentId: mien });
  bo.marque();
  bo.s.tx(() => bo.s.db.run('UPDATE document_details SET working_path = ? WHERE document_id = ?', 'files/lance-moi.bat', partage));
  await tour(bo, ana);
  expect(travail(ana, partage)).toMatch(new RegExp(`^files/documents/${partage}/[^/]+\\.txt$`));
  const { path } = await ana.call('documents.pathToOpen', { documentId: partage });
  expect(readFileSync(path, 'utf8')).toBe('contenu de Bo');
  expect(existsSync(join(ana.espace, 'files', 'lance-moi.bat'))).toBe(false);
  // Changée après coup, elle ne désigne pas non plus le fichier d'un autre projet.
  bo.marque();
  bo.s.tx(() => bo.s.db.run('UPDATE document_details SET working_path = ? WHERE document_id = ?', travail(ana, mien), partage));
  await tour(bo, ana);
  await ana.call('documents.syncExternal', { projectId: projet } as never);
  await tour(ana, bo);
  expect(travail(ana, partage)).not.toBe(travail(ana, mien));
  expect(a(bo, empreinte(secret))).toBe(false);
});

it('le nom d’une copie de travail vient de la version, remis en forme, jamais avec l’extension d’un programme', () => {
  const ID = newId();
  expect(receivedCopy(ID, 'v1-DOC-2 Carte.posschema')).toBe(`files/documents/${ID}/DOC-2 Carte.posschema`);
  expect(receivedCopy('../..', 'v1-workspace.sqlite')).toBe('files/documents/inconnu/workspace.sqlite');
  expect(receivedCopy(ID, 'v3-DOC-1 Plan v1.2.docx')).toBe(`files/documents/${ID}/DOC-1 Plan v1.2.docx`);
  expect(receivedCopy(ID, 'v1-../../clé.txt')).toBe(`files/documents/${ID}/_.._clé.txt`);
  for (const nom of ['v1-lance.bat', 'v1-lance.docx.exe', 'v1-sans-extension', 'v1-drole.a b', 'v1-']) expect(receivedCopy(ID, nom)).toBe(`files/documents/${ID}/document`);
});

it('un fichier ajouté après un retrait ne se redépose jamais sous l’ancienne clé', async () => {
  const { bo, projet } = await projetPartage();
  let ancienne!: FileScope;
  let transportDeBo!: FolderTransport;
  await aLaPlace(bo, async ({ portee, transport }) => {
    ancienne = portee;
    transportDeBo = transport as FolderTransport;
  });
  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tour(ana, ana);
  const contenu = Buffer.from('ajouté après le départ '.repeat(20));
  await importe(ana, projet, 'apres.txt', contenu);
  await tour(ana, ana);
  const cle = ancienne.current!.key;
  const demande = place(ancienne, empreinte(contenu), 1);
  // Bo a encore le dossier partagé : il y laisse la demande de redépôt.
  await transportDeBo.putBlob({ scope: ancienne.key, kind: 'file', name: contentName(demande, cle) }, closeContent(demande, cle, Buffer.alloc(1)), new AbortController().signal);
  await ana.call('workspace.close');
  await ana.demarre(false);
  await tour(ana, ana);
  expect(deposes(ana).length).toBeGreaterThan(0);
  expect(deposes(ana).some((f) => f.includes(contentName(place(ancienne, empreinte(contenu), 0), cle)))).toBe(false);
});

it('la réponse d’un ordinateur ne dit pas s’il a un fichier cité par un autre', async () => {
  const { bo, fiche } = await projetPartage();
  const present = Buffer.from('présent chez Ana '.repeat(50));
  const absent = Buffer.from('présent chez personne '.repeat(50));
  await importe(ana, await prive(), 'p.txt', present);
  const taille = 77;
  for (const [i, c] of [present, absent].entries()) {
    const { files } = await bo.call('cardfile.add', { itemId: fiche, sourcePath: fichier(`l${i}.pdf`, `leurre ${i}`) });
    bo.marque();
    const id = newId();
    bo.s.tx(() => bo.s.db.run('INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) SELECT ?, item_id, project_id, file_name, replace(relative_path, id, ?), ?, ?, added_at, added_by FROM card_files WHERE id = ?', id, id, taille, empreinte(c), files.at(-1)!.id));
  }
  const demandes: string[] = [];
  await aLaPlace(bo, async ({ transport, signal, portee }) => {
    const { key } = portee.current!;
    for (const c of [present, absent]) {
      const la = place(portee, empreinte(c), 0);
      await transport.putBlob({ scope: portee.key, kind: 'file', name: contentName(la, key) }, closeContent(la, key, Buffer.alloc(taille)), signal);
      demandes.push(contentName(place(portee, empreinte(c), 1), key));
    }
  });
  await tour(ana);
  await aLaPlace(bo, async ({ transport, signal, portee }) => {
    const vus = new Set((await transport.listBlobs(portee.key, 'file', signal)).map((b) => b.name));
    expect(demandes.map((d) => vus.has(d))).toEqual([true, true]);
  });
});

it('une version venue d’un collègue ouvre le document comme un fichier reçu ; les siennes, non', async () => {
  const { bo, projet } = await projetPartage();
  const zone = (id: string) => openingZone(ana.s.db, id);
  const seul = await importe(ana, projet, 'seul.txt', 'à moi');
  const commun = await importe(ana, projet, 'commun.txt', 'à moi aussi');
  await tour(ana, bo);
  await bo.call('documents.importVersion', { documentId: commun, sourcePath: fichier('commun.txt', 'de Bo') } as never);
  const deBo = await importe(bo, projet, 'bo.txt', 'de Bo');
  await tour(bo, ana);
  expect([zone(seul), zone(commun), zone(deBo)]).toEqual([0, 3, 3]);
});

it('un import reçu sans nom de fichier d’origine n’empêche ni la sauvegarde ni l’échange', async () => {
  const { bo, projet } = await projetPartage();
  const recu = await importe(bo, projet, 'x.txt', 'ordinaire');
  const version = bo.s.db.get<{ id: string }>('SELECT id FROM document_versions WHERE document_id = ?', recu)!.id;
  bo.marque();
  const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('events')").map((c) => c.name).filter((n) => !['seq', 'id', 'data'].includes(n)).join(', ');
  bo.s.tx(() => {
    for (const fileName of [undefined, 12])
      bo.s.db.run(`INSERT INTO events (id, data, ${colonnes}) SELECT ?, ?, ${colonnes} FROM events WHERE action = 'documents.imported' AND entity_id = ? LIMIT 1`, newId(), JSON.stringify({ original: { sha256: 'ab'.repeat(32), versionId: version, size: 500, fileName } }), recu);
  });
  await passage(bo);
  await tour(ana);
  await importe(ana, projet, 'h.txt', 'travail d’Ana');
  await tour(ana);
  expect(deposes(ana).length).toBeGreaterThan(0);
  await ana.call('backup.create', { destination: join(env.root, 'c.posbackup'), password: 'une phrase assez longue' });
  await ana.call('workspace.close');
  await ana.demarre(false);
});

it('un schéma reçu reste un schéma', async () => {
  const { bo, projet } = await projetPartage();
  const { item } = (await bo.call('documents.createDiagram', { projectId: projet, typeKey: 'document', title: 'Carte', content: sampleMindmap() } as never)) as { item: { id: string } };
  await tour(bo, ana);
  expect(await ana.call('documents.listDiagrams', { projectId: projet })).toHaveLength(1);
  await ana.call('documents.saveDiagramVersion', { documentId: item.id, baseVersion: 1, content: sampleMindmap() } as never);
});

it('un document dont l’identifiant est un chemin n’entre pas', async () => {
  const { bo } = await projetPartage();
  const projet = (await bo.call('projects.create', { name: 'De Bo', code: 'DEBO', methodKey: 'builtin.simple' })).id;
  const modele = await importe(bo, projet, 'x.txt', 'contenu de Bo');
  const faux = '../..';
  await bo.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(ana)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(bo, ana);
  bo.triche = 'sans retour';
  bo.marque();
  const copie = (table: string, change: Record<string, unknown>, cle: string) => {
    const ligne = { ...bo.s.db.get<Record<string, unknown>>(`SELECT * FROM ${table} WHERE ${cle} = ?`, modele)!, ...change };
    bo.s.db.run(`INSERT INTO ${table} (${Object.keys(ligne).join(',')}) VALUES (${Object.keys(ligne).map(() => '?').join(',')})`, ...(Object.values(ligne) as never[]));
  };
  bo.s.tx(() => {
    copie('items', { id: faux, ref: 'DOC-77', seq: 77 }, 'id');
    copie('document_details', { document_id: faux }, 'document_id');
    copie('document_versions', { id: newId(), document_id: faux, file_name: 'v1-workspace.sqlite', relative_path: 'files/documents/autre/versions/v1-w.sqlite' }, 'document_id');
  });
  await passage(bo);
  await passage(ana);
  expect(ana.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', modele)).toBeDefined();
  expect(ana.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', faux)).toBeUndefined();
  expect(ana.s.db.get('SELECT 1 AS x FROM document_details WHERE document_id = ?', faux)).toBeUndefined();
});

it('un modèle reçu marque les documents qu’il produit, quoi qu’il dise de lui', async () => {
  const { bo } = await projetPartage();
  const { id } = await bo.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'm.docx')), name: 'De Bo', methodKey: 'builtin.simple', typeKey: 'document' });
  bo.marque();
  bo.s.tx(() => bo.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by, notices = '[]' WHERE template_id = ?", id));
  await tour(bo, ana);
  const version = ana.s.db.get<{ id: string }>('SELECT id FROM document_template_versions WHERE template_id = ?', id)!.id;
  expect(templateZone(ana.s.db, version)).toBe(3);
});

/** Ana dépose un fichier, puis la clé change ; sous la nouvelle, Bo pose un faux, avec sa liste de morceaux. Dora arrive, Ana est absente. */
async function fauxSousLaCleEnService(contenu: Buffer): Promise<{ dora: Ordinateur; faux: string }> {
  const { bo, projet } = await projetPartage();
  const chloe = await ordinateur('Chloé');
  await admet(ana, chloe);
  const acces = { kind: 'profile' as const, profileId: (await profil('Modification')).id };
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(chloe)).id, access: acces });
  await tour(ana, chloe, bo, ana);
  await importe(ana, projet, 'k.txt', contenu);
  await tour(ana, bo);
  await ana.call('team.removeMember', { memberId: (await membre(chloe)).id });
  await tour(ana, bo, ana, bo);
  let faux = '';
  await aLaPlace(bo, async ({ transport, signal, portee }) => {
    const { key } = portee.current!;
    const of = Math.max(1, Math.ceil(contenu.length / PART_BYTES));
    const morceaux = Array.from({ length: of }, (_, n) => Buffer.alloc(Math.min(PART_BYTES, contenu.length - n * PART_BYTES), 7));
    const pose = async (n: number, octets: Buffer): Promise<string> => {
      const la: ContentPlace = { ...place(portee, empreinte(contenu), 0), part: { n, of } };
      await transport.putBlob({ scope: portee.key, kind: 'file', name: contentName(la, key) }, closeContent(la, key, octets), signal);
      return contentName(la, key);
    };
    const noms: string[] = [];
    for (const [n, octets] of morceaux.entries()) noms.push(await pose(n, octets));
    faux = noms[0]!;
    if (of > 1) await pose(of + 1, Buffer.concat(morceaux.map((m) => createHash('sha256').update(m).digest())));
  });
  const dora = await ordinateur('Dora');
  await admet(ana, dora);
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(dora)).id, access: acces });
  await ana.echange();
  return { dora, faux };
}

it('un faux déposé sous la clé en service ne cache pas le vrai, resté sous l’ancienne', async () => {
  const contenu = Buffer.from('bon fichier '.repeat(30));
  const { dora } = await fauxSousLaCleEnService(contenu);
  await tour(dora, dora);
  expect(a(dora, empreinte(contenu))).toBe(true);
});

it('ni un gros faux, même quand le temps d’un passage ne suffit pas à le lire', async () => {
  const contenu = Buffer.alloc(PART_BYTES + 5000, 'vrai ');
  const { dora } = await fauxSousLaCleEnService(contenu);
  FILE_TIMES.afterMs = -1;
  for (let i = 0; i < 6; i++) await dora.echange();
  expect(a(dora, empreinte(contenu))).toBe(true);
});

it('ni un dépôt que son auteur a rendu illisible', async () => {
  const contenu = Buffer.from('bon fichier '.repeat(30));
  const { dora, faux } = await fauxSousLaCleEnService(contenu);
  const vrai = FolderTransport.prototype.getBlob;
  const espion = vi.spyOn(FolderTransport.prototype, 'getBlob').mockImplementation(function (this: FolderTransport, ref, ...reste) {
    return ref.name === faux ? Promise.reject(new TeamFolderAway('noAccess')) : vrai.call(this, ref, ...reste);
  });
  await tour(dora, dora);
  expect(espion.mock.calls.some(([ref]) => ref.name === faux)).toBe(true);
  expect(a(dora, empreinte(contenu))).toBe(true);
  espion.mockRestore();
});
