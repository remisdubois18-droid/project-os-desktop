/**
 * Mode équipe, dossier partagé (D-534) : un antivirus, une sauvegarde du serveur ou un collègue tient un fichier de cet ordinateur. Windows refuse alors
 * de le remplacer en `EPERM`, comme un manque de droit : mesuré, voir `docs/conception/DOSSIER_RESEAU_ESSAIS.md`, règle 4.
 */
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const droit = vi.hoisted(() => ({ refuse: false }));
/** Fichiers tenus dès leur création, où qu'ils soient. */
const neufs = vi.hoisted(() => ({ tenus: null as RegExp | null }));
vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => {
  const faux = (await import('../helpers/partage-coupe')).partagePromesses(await o());
  /** Pas le droit d'écrire : aucun fichier provisoire ne se crée. */
  const sansDroit = <T extends (path: never, ...suite: never[]) => Promise<unknown>>(vrai: T) =>
    (async (path: never, ...suite: never[]) => {
      if (droit.refuse && String(path).endsWith('.project-os-tmp')) throw Object.assign(new Error('EPERM'), { code: 'EPERM', path });
      return vrai(path, ...suite);
    }) as T;
  /** Ni nommé d'un coup, ni après avoir retenu sa place. */
  const tenuNeuf = (vrai: typeof faux.rename): typeof faux.rename => async (de, vers) => {
    if (neufs.tenus?.test(String(vers))) throw Object.assign(new Error('EPERM'), { code: 'EPERM', path: String(vers) });
    return vrai(de, vers);
  };
  return { ...faux, link: tenuNeuf(faux.link), rename: tenuNeuf(faux.rename), writeFile: sansDroit(faux.writeFile), open: sansDroit(faux.open) };
});

import { teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_FOLDER_CAUSES } from '../../src/backend/modules/team/transport/folder/causes';
import { BLOB_DIRS, HEAD_FILE, markerText, RECEIVED_FILE, runName, TEAM_DIR, TEAM_MARKER } from '../../src/backend/modules/team/transport/folder/layout';
import { folderWritable } from '../../src/backend/shared/deposit';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { openTeamFolder } from '../../src/backend/shared/team-files';
import { NO_TICK } from '../../src/backend/shared/tick';
import { STATION, TEMP_SUFFIX } from '../../src/backend/util/temp-files';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { admet, ana, dossier, env, equipeAssemblee, membre, type Ordinateur, ordinateur, passage, portee, profil, projetPartage, renomme, soi, tour } from '../helpers/equipe-assemblee';
import { DossierEquipe, jamais, lots, textes } from '../helpers/equipe-dossier';
import { partage, retablirPartage } from '../helpers/partage-coupe';

const regles = { ...SHARED_FOLDER_RULES };
beforeEach(() => void Object.assign(SHARED_FOLDER_RULES, { renameAttempts: 1 }));
afterEach(() => {
  Object.assign(SHARED_FOLDER_RULES, regles);
  droit.refuse = false;
  neufs.tenus = null;
  retablirPartage();
});

describe('dossier seul', () => {
  let e: DossierEquipe;
  let a: ReturnType<DossierEquipe['poste']>;
  const contenu = { scope: 'team', kind: 'file', name: 'contenu' } as const;
  beforeEach(async () => {
    e = new DossierEquipe();
    await openTeamFolder({ folder: e.partage, create: e.teamId }, NO_TICK);
    a = e.poste();
    await a.transport.append('team', 1, lots(1, 2), jamais);
    await a.transport.acknowledge({ team: {} }, jamais);
    await a.transport.putBlob(contenu, Buffer.from('ancien'), jamais);
  });
  afterEach(() => e.retire());

  const GESTES: [string, (nom: string) => boolean, () => Promise<void>][] = [
    ['fiche des envois', (nom) => nom.endsWith(HEAD_FILE), () => a.transport.append('team', 3, lots(3, 4), jamais)],
    ['fiche « reçu »', (nom) => nom.endsWith(RECEIVED_FILE), () => a.transport.acknowledge({ team: { [a.deviceId]: 2 } }, jamais)],
    ['contenu à remplacer', (nom) => nom.includes('/contenus/'), () => a.transport.putBlob(contenu, Buffer.from('nouveau'), jamais)],
  ];
  it.each(GESTES)('%s : tenue, c’est dit et l’ancien reste ; sans droit d’écrire, c’est dit aussi ; puis tout repart', async (_, est, geste) => {
    const cible = join(e.partage, TEAM_DIR, e.fichiers().find(est)!);
    const avant = readFileSync(cible, 'utf8');
    partage.tenu = cible;
    await expect(geste()).rejects.toMatchObject({ reason: 'away', why: 'busy' });
    partage.tenu = '';
    droit.refuse = true;
    await expect(geste()).rejects.toMatchObject({ reason: 'away', why: 'noWrite' });
    droit.refuse = false;
    expect(readFileSync(cible, 'utf8')).toBe(avant);
    expect(e.fichiers().filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
    await geste();
    expect(readFileSync(cible, 'utf8')).not.toBe(avant);
  });

  const depose = (p: typeof a) => p.transport.append('team', 1, lots(1, 2), jamais);
  const NEUFS: [string, boolean, string[], (p: typeof a) => Promise<void>][] = [
    ['première fiche des envois', false, [HEAD_FILE], depose],
    ['première fiche « reçu »', false, [RECEIVED_FILE], (p) => p.transport.acknowledge({ team: {} }, jamais)],
    ['suite de lots, serveur sans lien physique', true, ['team', runName(1, 2)], depose],
  ];
  it.each(NEUFS)('%s : tenue dès sa création, c’est dit ; sans droit, aussi ; puis tout repart, sans double', async (_, sansLien, nom, geste) => {
    const b = e.poste();
    const cible = e.dossier(b.deviceId, ...nom);
    Object.assign(partage, { racine: e.partage, sansLien, tenu: cible });
    for (let n = 0; n < 2; n++) await expect(geste(b)).rejects.toMatchObject({ reason: 'away', why: 'busy' });
    partage.tenu = '';
    droit.refuse = true;
    await expect(geste(b)).rejects.toMatchObject({ reason: 'away', why: 'noWrite' });
    droit.refuse = false;
    // Ni place retenue, ni provisoire.
    expect(existsSync(cible)).toBe(false);
    expect(e.fichiers().filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
    await geste(b);
    expect(existsSync(cible)).toBe(true);
    await depose(b);
    expect(textes(await a.transport.read({ scope: 'team', deviceId: b.deviceId, from: 1, to: 99 }, jamais))).toEqual(textes(lots(1, 2)));
    expect(e.fichiers().filter((f) => f.startsWith(b.deviceId) && f.endsWith('.lots'))).toHaveLength(1);
  });

  it('dépôt dont la fiche est tenue : refait, il n’est ni perdu ni en double', async () => {
    partage.tenu = e.dossier(a.deviceId, HEAD_FILE);
    for (let n = 0; n < 2; n++) await expect(a.transport.append('team', 3, lots(3, 4), jamais)).rejects.toMatchObject({ why: 'busy' });
    // Tant que la fiche n'est pas écrite, rien ne dit que ces lots ont disparu : le passage s'arrête là.
    await expect(a.transport.heads(jamais)).rejects.toMatchObject({ why: 'busy' });
    partage.tenu = '';
    await a.transport.append('team', 3, lots(3, 4), jamais);
    const b = e.poste();
    expect(await b.transport.heads(jamais)).toMatchObject([{ deviceId: a.deviceId, first: 1, seq: 4 }]);
    expect(textes(await b.transport.read({ scope: 'team', deviceId: a.deviceId, from: 1, to: 99 }, jamais))).toEqual(textes(lots(1, 4)));
    expect(e.fichiers().filter((f) => f.endsWith('.lots'))).toHaveLength(2);
  });

  it('deux créations en même temps : une seule équipe garde le dossier, l’autre l’apprend', async () => {
    const folder = join(e.racine, 'neuf');
    mkdirSync(folder);
    const fins = await Promise.allSettled([randomUUID(), randomUUID()].map((create) => openTeamFolder({ folder, create }, NO_TICK)));
    expect(fins.map((f) => f.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(fins.find((f) => f.status === 'rejected')).toMatchObject({ reason: { details: { cause: 'otherTeam' } } });
    expect(readdirSync(join(folder, TEAM_DIR))).toEqual([TEAM_MARKER]);
  });
});

describe('restes d’une création dans le dossier commun', () => {
  let e: DossierEquipe;
  beforeEach(() => void (e = new DossierEquipe()));
  afterEach(() => e.retire());
  const restes = () => readdirSync(join(e.partage, TEAM_DIR)).filter((f) => f.endsWith(TEMP_SUFFIX));

  it('le provisoire d’equipe.json, tenu à la création, part au premier dépôt', async () => {
    partage.retenu = (path) => path.includes(`${TEAM_MARKER}.`);
    await openTeamFolder({ folder: e.partage, create: e.teamId }, NO_TICK);
    expect(restes()).toHaveLength(1);
    const a = e.poste();
    await a.transport.append('team', 1, lots(1, 1), jamais);
    expect(restes()).toHaveLength(1);
    partage.retenu = null;
    await a.transport.append('team', 2, lots(2, 2), jamais);
    expect(restes()).toEqual([]);
  });

  it('le témoin du contrôle, tenu quand la personne montre le dossier, part au premier dépôt', async () => {
    const temoins = () => readdirSync(e.partage).filter((f) => f.endsWith(TEMP_SUFFIX));
    Object.assign(partage, { racine: e.partage, sansRetrait: { code: 'EBUSY', fois: Infinity } });
    expect(await folderWritable({ folder: e.partage })).toBeNull();
    Object.assign(partage, { sansRetrait: { code: 'EBUSY', fois: 0 }, retenu: (path: string) => path.includes('.projectos-controle.') });
    await openTeamFolder({ folder: e.partage, create: e.teamId }, NO_TICK);
    const a = e.poste();
    // Encore tenu : il reste, sans gêner le dépôt.
    await a.transport.append('team', 1, lots(1, 1), jamais);
    expect(temoins()).toEqual([expect.stringMatching(/^\.projectos-controle\./)]);
    partage.retenu = null;
    await a.transport.append('team', 2, lots(2, 2), jamais);
    expect(temoins()).toEqual([]);
  });

  it('après un arrêt : le reste de ce poste part, celui d’un autre poste reste', async () => {
    mkdirSync(join(e.partage, TEAM_DIR));
    writeFileSync(join(e.partage, TEAM_DIR, TEAM_MARKER), markerText(e.teamId));
    const reste = (poste: string) => `${TEAM_MARKER}.${poste}-${(2 ** 31 - 2).toString(36)}-0${TEMP_SUFFIX}`;
    const autre = reste(STATION === '0'.repeat(8) ? '1'.repeat(8) : '0'.repeat(8));
    for (const nom of [reste(STATION), autre]) for (const dir of [e.partage, join(e.partage, TEAM_DIR)]) writeFileSync(join(dir, nom), '');
    await e.poste().transport.acknowledge({ team: {} }, jamais);
    expect(restes()).toEqual([autre]);
    expect(readdirSync(e.partage).sort()).toEqual([TEAM_DIR, autre].sort());
  });
});

describe('équipe assemblée', () => {
  equipeAssemblee();
  const TENU = { kind: 'other', message: TEAM_FOLDER_CAUSES.busy };
  const chez = (o: Ordinateur, ...suite: string[]) => join(dossier, TEAM_DIR, soi(o).device_id, ...suite);
  const suites = (o: Ordinateur) => readdirSync(chez(o, portee(o))).filter((n) => n.endsWith('.lots')).length;
  const titre = async (o: Ordinateur, id: string) => (await o.call('items.get', { id })).title;
  const decrit = async (o: Ordinateur, id: string, description: string) => o.call('items.update', { id, rev: (await o.call('items.get', { id })).rev, fields: { description } });

  it.each(['absent', 'vide'])('création : equipe.json (%s) tenu, la phrase est vraie, et la même équipe se crée ensuite dans le même dossier', async (etat) => {
    const bo = await ordinateur('Bo');
    const neuf = join(env.root, 'neuf');
    const marque = join(neuf, TEAM_DIR, TEAM_MARKER);
    mkdirSync(join(neuf, TEAM_DIR), { recursive: true });
    if (etat === 'vide') writeFileSync(marque, '');
    const cree = () => bo.call('team.create', { name: 'Autre équipe', memberName: 'Bo', personId: null, deviceLabel: 'Portable', folderPath: neuf });
    Object.assign(partage, { racine: neuf, sansLien: true, tenu: marque });
    for (let n = 0; n < 2; n++) {
      const refus = await cree().then(() => null, (x: Error) => x);
      expect(refus?.message).toMatch(/un fichier est tenu par un autre logiciel, ou protégé.*recommencez avec le même dossier/);
      expect(refus?.message).not.toMatch(/réessaiera|droit/);
    }
    expect((await bo.call('team.overview')).kind).toBe('none');
    const commencee = bo.app.settings.get().teamStarting[bo.s.info.id];
    // Dans les deux états, rien d'autre ne reste, et le dossier est toujours libre.
    expect(readdirSync(join(neuf, TEAM_DIR))).toEqual(etat === 'vide' ? [TEAM_MARKER] : []);
    partage.tenu = '';
    expect(await bo.call('team.checkPlace', { folderPath: neuf })).toEqual({ state: 'empty', message: null });
    await cree();
    expect(soi(bo).team_id).toBe(commencee?.teamId);
    expect((await passage(bo)).problem).toBeNull();
    expect((readdirSync(neuf, { recursive: true }) as string[]).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
  }, 60_000);

  /** Deux projets partagés avec Bo, chacun avec un texte qui part à part. Celui du premier, dans l'ordre des portées, est tenu. */
  async function contenuTenu() {
    const { bo } = await projetPartage();
    const modification = (await profil('Modification')).id;
    const second = (await ana.call('projects.create', { name: 'Second', code: 'SEC', methodKey: 'builtin.simple' })).id;
    await ana.call('items.create', { projectId: second, typeKey: 'action', title: 'Fiche du second' });
    await ana.call('team.shareProject', { projectId: second, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
    await tour(ana, bo);
    const [tenu, libre] = ana.s.db
      .all<{ scope: string; item: string }>("SELECT s.scope, (SELECT i.id FROM items i WHERE i.project_id = s.of_project) AS item FROM team_scopes s WHERE s.scope LIKE 'project%' ORDER BY s.scope");
    Object.assign(TEAM_LIMITS, { cellChars: 1000 });
    const texte = (n: number) => `Texte ${n}. `.repeat(200).trim();
    await decrit(ana, tenu!.item, texte(1));
    await decrit(ana, libre!.item, texte(2));
    neufs.tenus = new RegExp(`${tenu!.scope}.${BLOB_DIRS.file}`);
    const lotsDe = (scope: string) => readdirSync(chez(ana, scope)).filter((n) => n.endsWith('.lots')).length;
    const description = async (o: Ordinateur, id: string) => (await o.call('items.get', { id })).fields.description ?? null;
    return { bo, tenu: tenu!, libre: libre!, texte, lotsDe, description };
  }

  it('contenu tenu dans un projet : l’autre projet part, avec ses fichiers ; le premier attend sans rien annoncer, puis part une fois', async () => {
    const { bo, tenu, libre, texte, lotsDe, description } = await contenuTenu();
    const avant = lotsDe(tenu.scope);
    const joint = async (o: Ordinateur) => {
      const dir = join(env.root, `a-joindre-${o.nom}`);
      mkdirSync(dir);
      writeFileSync(join(dir, 'plan.txt'), `plan de ${o.nom}`);
      await o.call('cardfile.add', { itemId: libre.item, sourcePath: join(dir, 'plan.txt') });
      return o.s.db.get<{ sha256: string }>('SELECT sha256 FROM card_files')!.sha256;
    };
    const [dAna, deBo] = [await joint(ana), await joint(bo)];
    await passage(bo);
    for (let n = 0; n < 2; n++) {
      const vue = await passage(ana);
      expect(vue.problem).toMatchObject(TENU);
      expect(vue.toSend).toBeGreaterThan(0);
    }
    // Un lot dont le contenu manque n'est jamais déposé.
    expect(lotsDe(tenu.scope)).toBe(avant);
    expect(await passage(bo)).toMatchObject({ waiting: 0, problem: null });
    expect(await description(bo, libre.item)).toBe(texte(2));
    expect(await description(bo, tenu.item)).toBeNull();
    expect(keptContentsOf(bo.s.db)!.holds(dAna)).toBe(true);
    expect(keptContentsOf(ana.s.db)!.holds(deBo)).toBe(true);
    neufs.tenus = null;
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    expect(await passage(bo)).toMatchObject({ waiting: 0, problem: null });
    expect(await description(bo, tenu.item)).toBe(texte(1));
    expect(lotsDe(tenu.scope)).toBe(avant + 1);
  }, 60_000);

  it('contenu tenu dans un projet : le retrait d’un membre part quand même, dès le premier passage', async () => {
    const { bo, tenu, lotsDe } = await contenuTenu();
    neufs.tenus = null;
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await tour(ana, bo, cy);
    await decrit(ana, tenu.item, 'Autre texte. '.repeat(200));
    neufs.tenus = new RegExp(`${tenu.scope}.${BLOB_DIRS.file}`);
    const avant = lotsDe(tenu.scope);
    await ana.call('team.removeMember', { memberId: (await membre(cy)).id });
    const faits = () => ana.s.db.get<{ n: number }>("SELECT max(seq) AS n FROM team_ops WHERE scope = 'team' AND device_id = ?", soi(ana).device_id)!.n;
    const retrait = faits();
    expect(await passage(ana)).toMatchObject({ problem: TENU });
    // Le même passage ajoute au retrait le dernier lot de l'ordinateur écarté : cela part aussi.
    expect(faits()).toBeGreaterThan(retrait);
    expect(ana.s.db.get("SELECT seq AS n FROM team_sent WHERE scope = 'team'")).toEqual({ n: faits() });
    expect(lotsDe(tenu.scope)).toBe(avant);
    await passage(bo);
    expect((await bo.equipe()).members.map((m) => m.name).sort()).toEqual(['Ana', 'Bo']);
    await passage(cy);
    expect((await cy.call('team.overview')).kind).toBe('removed');
  }, 60_000);

  it('contenu tenu dans un projet : une base restaurée prend quand même son identité neuve, et l’autre projet repart', async () => {
    const { bo, libre } = await contenuTenu();
    await passage(ana);
    await ana.call('workspace.close');
    const copie = join(env.root, 'copie');
    cpSync(ana.espace, copie, { recursive: true });
    await ana.demarre(false);
    await renomme(ana, libre.item, 'Parti avant la panne');
    await passage(ana);
    await ana.call('workspace.close');
    rmSync(ana.espace, { recursive: true, force: true });
    cpSync(copie, ana.espace, { recursive: true });
    await ana.demarre(false);
    const ancienne = soi(ana).device_id;
    await passage(ana);
    expect(soi(ana).device_id).not.toBe(ancienne);
    expect((await passage(ana)).problem).toMatchObject(TENU);
    expect(await titre(ana, libre.item)).toBe('Parti avant la panne');
    await ana.call('items.create', { projectId: (await ana.call('items.get', { id: libre.item })).projectId, typeKey: 'action', title: 'Après la panne' });
    await passage(ana);
    await passage(bo);
    expect(await bo.fiches((await bo.call('items.get', { id: libre.item })).projectId)).toContain('Après la panne');
  }, 60_000);

  it('fiche « reçu » tenue : le reste du passage se fait, et elle se réécrit ensuite', async () => {
    const { bo, fiche } = await projetPartage();
    await renomme(bo, fiche, 'Titre de Bo');
    await passage(bo);
    const autre = (await ana.call('items.create', { projectId: (await ana.call('items.get', { id: fiche })).projectId, typeKey: 'action', title: 'Fiche d’Ana' })).id;
    const avant = readFileSync(chez(ana, RECEIVED_FILE), 'utf8');
    partage.tenu = chez(ana, RECEIVED_FILE);
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: TENU });
    expect(await titre(ana, fiche)).toBe('Titre de Bo');
    // « Qui est là » continue : la place n'est pas en panne.
    expect(await teamExchangeOf(ana.s, ana.app.settings).beside(() => Promise.resolve('fait'))).toBe('fait');
    await passage(bo);
    expect(await titre(bo, autre)).toBe('Fiche d’Ana');
    expect(readFileSync(chez(ana, RECEIVED_FILE), 'utf8')).toBe(avant);
    partage.tenu = '';
    expect((await passage(ana)).problem).toBeNull();
    expect(readFileSync(chez(ana, RECEIVED_FILE), 'utf8')).not.toBe(avant);
  }, 60_000);

  it('fiche des envois tenue pendant deux passages : la raison est juste, et l’envoi part une seule fois', async () => {
    const { bo, fiche } = await projetPartage();
    const avant = suites(ana);
    await renomme(ana, fiche, 'Titre d’Ana');
    partage.tenu = chez(ana, HEAD_FILE);
    for (let n = 0; n < 2; n++) {
      const vue = await passage(ana);
      expect(vue.problem).toMatchObject(TENU);
      expect(vue.toSend).toBeGreaterThan(0);
    }
    partage.tenu = '';
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    expect(await passage(bo)).toMatchObject({ waiting: 0, problem: null });
    expect(await titre(bo, fiche)).toBe('Titre d’Ana');
    expect(suites(ana)).toBe(avant + 1);
  }, 60_000);

  it('serveur sans lien physique, envoi tenu dès sa création : la raison est juste, le reste du passage se fait, et l’envoi part une seule fois', async () => {
    const { bo, fiche } = await projetPartage();
    const autre = (await bo.call('items.create', { projectId: (await bo.call('items.get', { id: fiche })).projectId, typeKey: 'action', title: 'Fiche de Bo' })).id;
    await passage(bo);
    const avant = suites(ana);
    await renomme(ana, fiche, 'Titre d’Ana');
    Object.assign(partage, { racine: dossier, sansLien: true });
    neufs.tenus = /\.lots$/;
    for (let n = 0; n < 2; n++) {
      const vue = await passage(ana);
      expect(vue.problem).toMatchObject(TENU);
      expect(vue.toSend).toBeGreaterThan(0);
    }
    expect(await titre(ana, autre)).toBe('Fiche de Bo');
    expect(suites(ana)).toBe(avant);
    neufs.tenus = null;
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    expect(await passage(bo)).toMatchObject({ waiting: 0, problem: null });
    expect(await titre(bo, fiche)).toBe('Titre d’Ana');
    expect(suites(ana)).toBe(avant + 1);
  }, 60_000);
});
