/** D-548 : prendre la copie de l'équipe quand une autre est déjà ici. Vraie équipe, vrai dossier partagé, projet garni de tout ce qu'un essai sait y mettre. */
import { fileAnswer } from '../helpers/reponse-recue';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as copies from '../../src/backend/modules/team/changes/copies';
import { TEAM_TABLES } from '../../src/backend/modules/team/changes/catalog';
import { classifyTables, planProject } from '../../src/backend/modules/projectfile/select';
import { primaryKeyOf, readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { canonicalJson } from '../../src/core/domain/canonical';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, parFichier, profil, projetPartage, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { faireGeste, GESTES_DE_TEMPS, GESTES_DU_PROJET } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { demenagementMethod, seedDemenagement, seedExtras, type Seed } from './f1a-montage';

equipeAssemblee();

type Ligne = Record<string, string | number | null>;
/** Tables que le geste n'a pas à changer : le Journal, contrôlé à part, et ce que l'équipe tient. */
const AILLEURS = new Set(['events', 'event_chain', 'activity_seen', 'trash_pending_files', '_migrations']);
const tables = (o: Ordinateur) => [...readSchema(o.s.db).values()].filter((t) => !AILLEURS.has(t.name) && !t.name.startsWith('team_'));
const contenu = (o: Ordinateur) => new Map(tables(o).map((t) => [t.name, o.s.db.all<Ligne>(`SELECT * FROM "${t.name}"`)]));
const documentsDe = (dossier: string): string[] => readdirSync(dossier, { recursive: true, withFileTypes: true }).flatMap((d) => (d.isFile() ? [join(d.parentPath, d.name)] : [])).sort();
const evenements = (o: Ordinateur, projet: string) => o.s.db.all<Ligne>('SELECT * FROM events WHERE project_id = ? ORDER BY seq', projet);
const fichiers = (o: Ordinateur, rel = 'files'): string[] =>
  readdirSync(join(o.espace, rel), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? fichiers(o, `${rel}/${d.name}`) : [`${rel}/${d.name}`]));
const IDS = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-f]{32}/g;

/** Correspondance entre deux textes qui ne diffèrent que par leurs identifiants : chacun en a un seul, toujours le même. */
class Appariement {
  readonly vers = new Map<string, string>();
  private readonly de = new Map<string, string>();
  meme(avant: string, apres: string): boolean {
    if (avant.replace(IDS, '#') !== apres.replace(IDS, '#')) return false;
    const [a, b] = [avant.match(IDS) ?? [], apres.match(IDS) ?? []];
    return a.every((id, i) => {
      const [vers, de] = [this.vers.get(id), this.de.get(b[i]!)];
      if (vers === undefined && de === undefined) {
        this.vers.set(id, b[i]!);
        this.de.set(b[i]!, id);
        return true;
      }
      return vers === b[i] && de === id;
    });
  }
}

/** Bo a reçu le projet d'Ana par un fichier, y a travaillé, puis Ana le partage : sa copie ne se relie pas à celle de l'équipe. */
async function copieDeBo(): Promise<{ bo: Ordinateur; projet: string; seed: Seed; commun: string }> {
  const bo = await ordinateur('Bo');
  const commun = join(env.root, 'documents');
  mkdirSync(commun);
  for (const o of [ana, bo]) {
    await o.call('methods.importDefinition', { definition: demenagementMethod() });
    await o.call('documents.setFolder', { folderPath: commun });
  }
  await admet(ana, bo);
  ana.marque();
  const seed = await seedDemenagement(ana.app, env);
  const projet = seed.projectId;
  await parFichier(ana, bo, projet);
  const modification = (await profil('Modification')).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo, ana, bo);
  expect((await bo.equipe()).projects).toMatchObject([{ id: projet, notice: 'copy' }]);
  return { bo, projet, seed, commun };
}
/** Tout ce qui s'écrit dans un projet : éléments, planning, temps, affectations, réunions, import, enregistrement, messagerie. */
async function garnit(o: Ordinateur, projet: string, seed: Seed): Promise<void> {
  const { people } = await o.call('people.add', { name: 'Cléo' });
  const h = hasard(548);
  for (const gestes of [GESTES_DU_PROJET, GESTES_DE_TEMPS]) for (const g of gestes) for (let i = 0; i < 4; i++) await faireGeste(o, h, projet, g);
  await o.call('resources.assign', { projectId: projet, itemId: seed.items.a1!, parts: [{ personId: people.find((p) => p.name === 'Cléo')!.id, percent: 50 }] });
  await o.call('projects.update', { id: projet, rev: o.s.projects.get(projet).rev, name: 'Déménagement' });
  await fileAnswer(o.app, projet, 'action', 'Ana Durand');
  o.marque();
  const { batchId } = await seedExtras(o.app, seed);
  mkdirSync(join(o.espace, 'files', 'imports', batchId), { recursive: true });
  writeFileSync(join(o.espace, 'files', 'imports', batchId, 'taches.csv'), 'titre\n');
}
const prend = (o: Ordinateur, projectId: string) => o.call('team.takeTeamCopy', { projectId });

describe('prendre celle de l’équipe', () => {
  it('met la copie d’ici à part, entière et sous d’autres identifiants ; rien n’en part', async () => {
    const { bo, projet, seed, commun } = await copieDeBo();
    await garnit(bo, projet, seed);
    const schema = readSchema(bo.s.db);
    const { classes } = classifyTables(bo.app.modules, schema);
    const garnies = planProject(bo.s.db, bo.app.modules, projet).tables.filter((t) => bo.s.db.get(`SELECT 1 AS x FROM ${t.from}`, ...t.params)).map((t) => t.name);
    // L'essai ne vaut que par ce qu'il met dans le projet.
    for (const t of ['items', 'links', 'card_comments', 'card_comment_threads', 'project_baselines', 'document_versions', 'card_files', 'meeting_minutes', 'import_rows', 'label_assignments', 'trash_purges', 'progress_reports', 'form_defs', 'form_receipts']) expect(garnies).toContain(t);
    for (const t of ['timesheets_entries', 'resources_assignments', 'recordings', 'connector_mail_accounts']) expect(bo.s.db.get(`SELECT 1 AS x FROM ${t} WHERE project_id = ?`, projet), t).toBeDefined();
    const [avant, journal, disque] = [contenu(bo), evenements(bo, projet), fichiers(bo)];
    const chezAna = contenu(ana);
    const ailleurs = () => bo.s.db.all<Ligne>('SELECT * FROM events WHERE seq <= ? AND project_id IS NOT ? ORDER BY seq', Math.max(...journal.map((e) => Number(e.seq))), projet);
    const autres = ailleurs();

    const { projectId, name } = await prend(bo, projet);
    expect(name).toBe('Déménagement (ma copie)');
    const apres = contenu(bo);
    const ids = new Appariement();
    for (const [table, lignes] of avant) {
      const suite = apres.get(table)!;
      expect(suite.length, table).toBe(lignes.length);
      if (primaryKeyOf(schema.get(table)!).length !== 1) continue;
      lignes.forEach((ligne, i) => {
        for (const [colonne, valeur] of Object.entries(ligne)) {
          if (table === 'projects' && ligne.id === projet && ['name', 'code', 'updated_at', 'updated_by', 'rev'].includes(colonne)) continue;
          if (table === 'project_migrations' && colonne === 'event_seq') continue;
          if (table === 'meeting_minutes' && colonne === 'checksum') continue;
          const ok = typeof valeur === 'string' ? ids.meme(valeur, String(suite[i]![colonne])) : suite[i]![colonne] === valeur;
          expect(ok, `${table}.${colonne} : ${String(valeur)} -> ${String(suite[i]![colonne])}`).toBe(true);
        }
      });
    }
    // Les tables à plusieurs clés se rangent autrement sous d'autres identifiants : mêmes lignes, dans n'importe quel ordre.
    const traduit = (x: unknown): string => JSON.stringify(x).replace(IDS, (id) => ids.vers.get(id) ?? id);
    for (const [table, lignes] of avant) {
      if (primaryKeyOf(schema.get(table)!).length !== 1) expect(apres.get(table)!.map((l) => JSON.stringify(l)).sort(), table).toEqual(lignes.map(traduit).sort());
    }
    // Chaque ligne que l'équipe pourrait envoyer a changé de clé, et plus aucune table ne cite l'ancien projet.
    for (const [table, c] of classes) {
      const [cle, autre] = primaryKeyOf(schema.get(table)!);
      if (c.kind !== 'carried' || autre !== undefined || !avant.has(table) || !garnies.includes(table)) continue;
      const restent = new Set(apres.get(table)!.map((l) => l[cle!]));
      for (const l of avant.get(table)!) if (UUID_PATTERN.test(String(l[cle!])) && ids.vers.get(String(l[cle!])) !== l[cle!]) expect(restent.has(l[cle!]!), table).toBe(false);
    }
    const changes = [...ids.vers].flatMap(([de, vers]) => (de === vers ? [] : [de]));
    expect(changes.length).toBeGreaterThan(50);
    for (const [table, lignes] of apres) if (!(TEAM_TABLES as readonly string[]).includes(table)) expect(changes.filter((id) => JSON.stringify(lignes).includes(id)), table).toEqual([]);

    const suite = evenements(bo, projectId);
    expect(suite.length).toBe(journal.length + 1);
    journal.forEach((e, i) => {
      for (const [colonne, valeur] of Object.entries(e)) if (colonne !== 'seq') expect(typeof valeur === 'string' ? ids.meme(valeur, String(suite[i]![colonne])) : suite[i]![colonne] === valeur, `events.${colonne} ${String(valeur)}`).toBe(true);
    });
    expect(suite.at(-1)).toMatchObject({ action: 'updated', entity_id: projectId });
    // Ce que les autres projets et l'Espace de travail en disent reste à sa place.
    expect(ailleurs()).toEqual(autres);
    // Mêmes fichiers, sous les nouveaux noms.
    expect(fichiers(bo).sort()).toEqual(disque.map((f) => traduit(f).slice(1, -1)).sort());
    // Dans le dossier que d'autres lisent, l'original reste à côté de la copie.
    const document = ids.vers.get(seed.items.document)!;
    expect(readdirSync(commun).sort()).toEqual([seed.items.document, document].sort());
    expect(readdirSync(join(commun, document))).toEqual(readdirSync(join(commun, seed.items.document)));
    expect(bo.s.db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(await bo.call('backup.auditIntegrity')).toMatchObject({ ok: true, missing: 0 });
    expect(contenu(ana)).toEqual(chezAna);

    await tour(bo, ana, bo, ana, bo);
    expect((await bo.equipe()).projects).toMatchObject([{ id: projet, name: 'Déménagement', here: true }]);
    // La clé d'un formulaire est unique dans l'Espace de travail : celui de l'équipe doit trouver sa place à côté du mien.
    expect((await bo.call('form.list', { projectId: projet })).length).toBe((await ana.call('form.list', { projectId: projet })).length);
    expect((await bo.equipe()).projects[0]!.notice).toBeUndefined();
    expect(await bo.fiches(projet)).toEqual(await ana.fiches(projet));
    for (const table of ['items', 'card_comments', 'card_files', 'document_versions', 'labels', 'meeting_details', 'board_columns', 'checklist_items']) {
      const lit = (o: Ordinateur) => o.s.db.all<Ligne>(`SELECT * FROM ${table} WHERE project_id = ?`, projet).map(({ rev: _rev, fields, ...l }) => canonicalJson({ ...l, ...(typeof fields === 'string' && { fields: JSON.parse(fields) }) })).sort();
      expect(lit(bo), table).toEqual(lit(ana));
    }
    expect(bo.s.db.get<{ code: string }>('SELECT code FROM projects WHERE id = ?', projet)!.code).toBe('DEM');
    await renomme(bo, seed.items.a1, 'Repris par Bo');
    await bo.call('items.create', { projectId, typeKey: 'action', title: 'Dans ma copie' });
    await tour(bo, ana, bo);
    expect(await ana.fiches(projet)).toContain('Repris par Bo');
    // L'équipe n'a rien reçu de la copie à part, et elle n'est pas partagée.
    expect((await ana.call('projects.list')).map((p) => p.name).sort()).toEqual(['Autre chantier', 'Déménagement']);
    expect(await ana.fiches(projet)).not.toContain('Dans ma copie');
    expect((await bo.equipe()).projects.map((p) => p.id)).toEqual([projet]);
    for (const o of [ana, bo]) {
      expect((await o.call('team.exchange')).toSend, o.nom).toBe(0);
      expect(o.s.db.all('PRAGMA foreign_key_check')).toEqual([]);
      expect(await o.call('backup.auditIntegrity'), o.nom).toMatchObject({ ok: true, missing: 0 });
    }
  }, 120_000);

  it('un échec au milieu ne change rien, ni dans la base ni sur le disque', async () => {
    const { bo, projet, commun } = await copieDeBo();
    const [avant, journal, disque, documents] = [contenu(bo), evenements(bo, projet), fichiers(bo), documentsDe(commun)];
    const casse = vi.spyOn(copies, 'eraseHere').mockImplementation(() => {
      throw new Error('coupure');
    });
    await expect(prend(bo, projet)).rejects.toMatchObject({ code: 'INTERNAL', message: expect.stringContaining('Rien n’a changé') });
    casse.mockRestore();
    expect(contenu(bo)).toEqual(avant);
    expect(evenements(bo, projet)).toEqual(journal);
    expect(fichiers(bo)).toEqual(disque);
    expect(documents.length).toBeGreaterThan(0);
    expect(documentsDe(commun)).toEqual(documents);
    expect(bo.s.db.all('SELECT * FROM trash_pending_files')).toEqual([]);
    expect((await bo.equipe()).projects).toMatchObject([{ id: projet, notice: 'copy' }]);
    expect((await prend(bo, projet)).name).toBe('Déménagement (ma copie)');
  }, 90_000);

  /** Ana partage un projet sans rien dire de plus à Bo, qui en a déjà une copie, sans documents. */
  async function copieSimple(): Promise<{ bo: Ordinateur; projet: string; fiche: string; lui: string }> {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const projet = (await ana.call('projects.create', { name: 'Site public', methodKey: 'builtin.simple' })).id;
    const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite avant' })).id;
    await parFichier(ana, bo, projet);
    await ana.call('team.shareProject', { projectId: projet, access: [] });
    await tour(ana, bo);
    return { bo, projet, fiche, lui: (await membre(bo)).id };
  }

  it('attend un accès au projet ; un projet non partagé, ou déjà celui de l’équipe, n’a rien à prendre', async () => {
    const { bo, projet, lui } = await copieSimple();
    await expect(prend(bo, projet)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('pas partagé avec vous') });
    await ana.call('team.setAdmin', { memberId: lui, admin: true });
    await tour(ana, bo);
    await expect(prend(bo, projet)).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Donnez-vous d’abord un accès') });
    await expect(prend(ana, projet)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('déjà celle de l’équipe') });
    const seul = (await bo.call('projects.create', { name: 'À Bo seul', methodKey: 'builtin.simple' })).id;
    await expect(prend(bo, seul)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await bo.fiches(projet)).toEqual(['Écrite avant']);
  }, 90_000);

  it('refuse une copie prêtée, ou dont les documents sont dans un dossier à part', async () => {
    const { bo, projet, lui } = await copieSimple();
    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'owner' } });
    await tour(ana, bo);
    const { kind } = bo.s.db.get<{ kind: string }>("SELECT kind FROM project_relays WHERE project_id = ? AND state = 'open'", projet)!;
    const recu = (comment: string) => bo.s.db.run('UPDATE project_relays SET kind = ? WHERE project_id = ?', comment, projet);
    recu('lend');
    await expect(prend(bo, projet)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('prêt') });
    recu(kind);
    const ailleurs = join(env.root, 'dossier-du-projet');
    mkdirSync(ailleurs);
    await bo.call('projectfolder.move', { projectId: projet, folderPath: ailleurs });
    await expect(prend(bo, projet)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Ramenez-les') });
    await bo.call('projectfolder.bringBack', { projectId: projet });
    expect(await prend(bo, projet)).toMatchObject({ name: 'Site public (ma copie)' });
  }, 90_000);

  it('au passage suivant, le Journal ne déclare sans effet aucun acte de l’équipe', async () => {
    const { bo, projet, lui } = await copieSimple();
    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
    await tour(ana, bo);
    await prend(bo, projet);
    await ana.call('team.saveProfile', { profileId: null, name: 'Encore un', cells: {} });
    await tour(bo, ana, bo);
    expect(bo.s.db.all("SELECT data FROM events WHERE entity_kind = 'team' AND action = 'act_void'")).toEqual([]);
  }, 90_000);

  it('partage repris par une autre personne : l’ancienne copie part de côté à chaque fois, sous un nom et un code libres', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const ids = { [ana.nom]: (await membre(ana)).id, [bo.nom]: (await membre(bo)).id };
    for (const [tient, reprend, nom] of [[ana, bo, '(ma copie)'], [bo, ana, '(ma copie)'], [ana, bo, '(ma copie 2)']] as const) {
      await tient.call('team.unshareProject', { projectId: projet });
      await tour(tient, reprend);
      await renomme(tient, fiche, `Chez ${tient.nom} seulement`);
      await reprend.call('team.shareProject', { projectId: projet, access: [{ memberId: ids[tient.nom]!, access: { kind: 'owner' } }] });
      await tour(reprend, tient);
      expect((await tient.equipe()).projects).toMatchObject([{ id: projet, notice: 'copy' }]);
      const part = await prend(tient, projet);
      expect(part.name).toBe(`Site public ${nom}`);
      expect(await tient.fiches(part.projectId)).toEqual([`Chez ${tient.nom} seulement`]);
      await tour(tient, reprend, tient);
      await renomme(tient, fiche, `Ensemble, par ${tient.nom}`);
      await tour(tient, reprend);
      for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual([`Ensemble, par ${tient.nom}`]);
    }
    expect(ana.s.db.all('SELECT code FROM projects ORDER BY code')).toEqual([{ code: 'SITE' }, { code: 'SITE-COPIE' }, { code: 'SITE-COPIE-2' }]);
    for (const o of [ana, bo]) expect(await o.call('backup.auditIntegrity'), o.nom).toMatchObject({ ok: true, missing: 0 });
  }, 120_000);
});
