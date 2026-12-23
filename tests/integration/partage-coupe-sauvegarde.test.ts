/**
 * Sauvegardes sur un serveur (docs/conception/SAUVEGARDE_PARTAGE.md), par la porte de l'écran et par le passage programmé : un serveur qui
 * se tait n'arrête rien d'autre, ce qui est dit est juste, et la sauvegarde précédente reste entière. Tout accès direct de la partie locale
 * au serveur échoue : c'est lui qui figeait l'application.
 */
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import { DB_ENTRY } from '../../src/core/backup/format';
import { readArchiveManifest } from '../../src/backend/modules/backup/archive';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { GestureName } from '../../src/backend/shared/gestures';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import type { ApiResponse } from '../../src/core/contracts/api';
import { PASSWORD, tree, twoProjects, type TwoProjects } from '../helpers/ensemble';
import { versionSurDisque } from '../helpers/magasin';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { PartageMuet } from '../helpers/partage-muet';
import { fermerPartie, MOT_DE_PASSE, partieServie, retirerPartie } from '../helpers/partie-servie';

const SECRET = 'essai-sauvegarde-partage';
const LIVREE = join(__dirname, '../fixtures/espaces-livres/0.9.1.posbackup');
const rules = { ...SHARED_FOLDER_RULES };
let muet: PartageMuet;
let serveur: string;

const jouer = (racine: string) => {
  serveur = racine;
  TEST_SERVERS.push(serveur);
  sharedFolders.useProgram((muet = new PartageMuet(serveur)).launch);
  Object.assign(partage, { racine: serveur, directsRefuses: true });
  Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
};
const ranger = () => {
  muet.retire();
  delete COPY_HOOKS.step;
  TEST_SERVERS.length = 0;
  Object.assign(SHARED_FOLDER_RULES, rules);
  retablirPartage();
};
const surLePoste = () => readdirSync(tmpdir()).filter((n) => n.startsWith('project-os-sauvegarde-'));

describe('à l’écran', () => {
  let s: Awaited<ReturnType<typeof partieServie>>;
  let cible: string;
  let avant: string[];

  beforeEach(async () => {
    avant = surLePoste();
    s = await partieServie();
    jouer(s.outside);
    cible = join(serveur, 'espace.posbackup');
  });
  afterEach(async () => {
    ranger();
    await s.client.shutdown();
    fermerPartie();
  });
  afterAll(retirerPartie);

  const permettre = async (path: string, access: 'read' | 'write' | 'write-directory') => {
    s.dialogs.confirm = true;
    await s.invoke('shell.confirmPath', { path, access });
  };
  const sauver = async (destination = cible) => {
    await permettre(destination, 'write');
    return s.invoke('backup.create', { destination, password: SECRET });
  };
  const controler = async (path = cible) => {
    await permettre(path, 'read');
    return s.invoke('backup.inspect', { path, password: SECRET });
  };
  const restaurer = async (nom: string, path = cible, password = SECRET) => {
    await permettre(path, 'read');
    return s.invoke('backup.restore', { path, password, directory: join(s.root, 'workspaces', nom) });
  };
  /** Le geste reste sans réponse ; pendant ce temps, un autre écran s'affiche. */
  const pendantLeSilence = async (geste: GestureName, mener: () => Promise<ApiResponse>) => {
    muet.muetA = geste;
    let fini = false;
    const attendu = mener().finally(() => (fini = true));
    while (!muet.muet) await new Promise((done) => setTimeout(done, 2));
    const depart = performance.now();
    const autres = await Promise.all([s.invoke('projects.list', {}), s.invoke('items.create', { projectId: s.projectId, typeKey: 'action', title: `Pendant ${geste}` }), s.invoke('backup.progress', undefined)]);
    expect(performance.now() - depart).toBeLessThan(1_000);
    expect(autres.filter((r) => !r.ok)).toEqual([]);
    expect(fini).toBe(false);
    return { attendu, revenir: () => ((muet.muetA = null), muet.retour()) };
  };

  it('créée, contrôlée puis restaurée : mêmes octets, une seule sauvegarde sur le serveur, rien sur le poste', async () => {
    const r = await sauver();
    expect(partage.directs).toEqual([]);
    expect(r).toMatchObject({ ok: true, data: { path: cible, encrypted: true } });
    expect(readdirSync(serveur)).toEqual(['espace.posbackup']);
    expect(surLePoste()).toEqual(avant);
    expect(await controler()).toMatchObject({ ok: true, data: { valid: true, path: cible } });
    const lectures = muet.gestes.filter((g) => g === 'fetchChosen').length;
    expect(await restaurer('Restauré')).toMatchObject({ ok: true });
    // Contrôler puis restaurer ne lit le serveur qu'une fois.
    expect(muet.gestes.filter((g) => g === 'fetchChosen')).toHaveLength(lectures);
    expect(partage.directs).toEqual([]);
    expect(await s.invoke('workspace.open', { directory: join(s.root, 'workspaces', 'Restauré'), password: MOT_DE_PASSE })).toMatchObject({ ok: true });
    expect((await s.app().call('projects.list', {})).map((p) => p.name)).toEqual(['Projet']);
  });

  it('identique, à la date près, à celle faite sur le poste', async () => {
    const local = join(s.root, 'local.posbackup');
    expect(await sauver(local)).toMatchObject({ ok: true });
    expect(await sauver()).toMatchObject({ ok: true });
    partage.directsRefuses = false;
    const [ici, la] = await Promise.all([local, cible].map((p) => readArchiveManifest(p, { password: SECRET })));
    // La base porte la ligne du Journal de la première sauvegarde : seules son empreinte et sa taille changent.
    const sansBase = (m: typeof ici) => ({ ...m, createdAt: '', entries: m!.entries.filter((e) => e.path !== DB_ENTRY), summary: { ...m!.summary, events: 0, lastEventSeq: 0 } });
    expect(sansBase(la)).toEqual(sansBase(ici));
    expect(la!.entries.map((e) => e.path)).toEqual(ici!.entries.map((e) => e.path));
  });

  it('sur le poste : aucun geste, aucune copie de plus', async () => {
    expect(await sauver(join(s.root, 'local.posbackup'))).toMatchObject({ ok: true, data: { path: join(s.root, 'local.posbackup') } });
    expect(muet.lances).toBe(0);
    expect(surLePoste()).toEqual(avant);
  });

  it('pendant l’envoi, le serveur ne porte ni base ni journal de base, et rien sous le nom choisi', async () => {
    const vus = new Set<string>();
    COPY_HOOKS.step = () => {
      for (const n of readdirSync(serveur)) vus.add(n);
    };
    expect(await sauver()).toMatchObject({ ok: true });
    expect(vus.size).toBe(1);
    expect([...vus][0]).toMatch(/project-os-tmp$/);
  });

  it.each<GestureName>(['lookAtPlace', 'depositWhole'])('le serveur se tait pendant la sauvegarde (%s) : le travail continue, la précédente est intacte, l’essai suivant réussit', async (geste) => {
    expect(await sauver()).toMatchObject({ ok: true });
    const precedente = readFileSync(cible);
    muet.attenteCourte(1_500);
    const { attendu, revenir } = await pendantLeSilence(geste, () => sauver());
    const r = await attendu;
    expect(r).toMatchObject({ ok: false, error: { details: { reason: 'notReachable' }, message: `Le dossier choisi ne répond plus. ${geste === 'lookAtPlace' ? 'L’envoi n’a pas abouti. Ce qui se trouvait dans ce dossier est intact.' : 'L’envoi n’est pas confirmé : ce dossier est resté tel quel, ou contient le nouveau fichier, entier.'} Réessayez quand il répondra de nouveau.` } });
    expect(partage.directs).toEqual([]);
    expect(surLePoste()).toEqual(avant);
    revenir();
    expect(readFileSync(cible).equals(precedente)).toBe(true);
    expect(await controler()).toMatchObject({ ok: true });
    expect(await sauver()).toMatchObject({ ok: true });
    expect(readFileSync(cible).equals(precedente)).toBe(false);
    expect(await controler()).toMatchObject({ ok: true });
  });

  it('coupé au milieu de l’envoi : rien sous le nom choisi ; au retour, son reste part, et lui seul', async () => {
    COPY_HOOKS.step = () => {
      throw Object.assign(new Error('coupé'), { code: 'UNKNOWN' });
    };
    expect(await sauver()).toMatchObject({ ok: false });
    expect(existsSync(cible)).toBe(false);
    delete COPY_HOOKS.step;
    writeFileSync(join(serveur, 'rapport.docx.project-os-tmp'), 'fichier d’une personne');
    expect(await sauver()).toMatchObject({ ok: true });
    expect(readdirSync(serveur).sort()).toEqual(['espace.posbackup', 'rapport.docx.project-os-tmp']);
  });

  it.each([
    ['contrôle', () => controler()],
    ['restauration', () => restaurer('Neuf')],
  ])('le serveur se tait pendant une lecture (%s) : refus juste, rien de créé, l’essai suivant réussit', async (_nom, mener) => {
    expect(await sauver()).toMatchObject({ ok: true });
    muet.attenteCourte(1_500);
    for (const geste of ['lookAtPlace', 'fetchChosen'] as const) {
      const { attendu, revenir } = await pendantLeSilence(geste, mener);
      expect(await attendu).toMatchObject({ ok: false, error: { details: { reason: 'notReachable' }, message: 'Le dossier choisi ne répond plus. Ce fichier n’a pas pu être lu. Rien n’a été modifié. Réessayez quand il répondra de nouveau.' } });
      expect(existsSync(join(s.root, 'workspaces', 'Neuf'))).toBe(false);
      revenir();
    }
    expect(partage.directs).toEqual([]);
    expect(await mener()).toMatchObject({ ok: true });
  });

  it('arrêt demandé, puis fermeture, pendant un silence : réponse en moins d’une seconde', async () => {
    const depart = async (geste: () => Promise<ApiResponse>, attendu: Promise<ApiResponse>) => {
      const t = performance.now();
      const [fait, r] = await Promise.all([geste(), attendu]);
      expect(performance.now() - t).toBeLessThan(1_000);
      expect(fait.ok).toBe(true);
      expect(r).toMatchObject({ ok: false, error: { code: 'CANCELLED' } });
    };
    const un = await pendantLeSilence('depositWhole', () => sauver());
    await depart(() => s.invoke('backup.cancel', undefined), un.attendu);
    un.revenir();
    const deux = await pendantLeSilence('depositWhole', () => sauver());
    await depart(() => s.invoke('workspace.close', undefined), deux.attendu);
    deux.revenir();
    expect(surLePoste()).toEqual(avant);
  });

  it('coffre verrouillé pendant un silence : réponse en moins d’une seconde, la sauvegarde manuelle ne s’arrête pas', async () => {
    const { attendu, revenir } = await pendantLeSilence('depositWhole', () => sauver());
    const t = performance.now();
    await s.invoke('vault.lock', undefined);
    expect(performance.now() - t).toBeLessThan(1_000);
    expect(await s.invoke('backup.progress', undefined)).toMatchObject({ ok: true, data: { operation: 'create' } });
    await s.invoke('backup.cancel', undefined);
    expect(await attendu).toMatchObject({ ok: false, error: { code: 'CANCELLED' } });
    revenir();
  });

  it('dossier absent, dossier à cette place, dossier de l’Espace de travail : dits comme sur le poste', async () => {
    mkdirSync(join(serveur, 'dossier.posbackup'));
    const poste = join(s.root, 'poste');
    mkdirSync(join(poste, 'dossier.posbackup'), { recursive: true });
    for (const nom of ['absent/x.posbackup', 'dossier.posbackup']) {
      const [la, ici] = [await sauver(join(serveur, nom)), await sauver(join(poste, nom))];
      expect(la.ok).toBe(false);
      // Un chemin de Windows a ses barres obliques doublées dans ce texte : le dossier est cherché sous la même forme.
      const sans = (r: ApiResponse, dossier: string) => JSON.stringify(r).replaceAll(JSON.stringify(dossier).slice(1, -1), '');
      expect(sans(la, serveur)).toBe(sans(ici, poste));
    }
    expect(await controler(join(serveur, 'rien.posbackup'))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });

  it('une sauvegarde de la 0.9.1 se contrôle et se restaure depuis le serveur', { timeout: 60_000 }, async () => {
    partage.directsRefuses = false;
    copyFileSync(LIVREE, cible);
    Object.assign(partage, { directs: [], directsRefuses: true });
    expect(await restaurer('Livré', cible, 'essai-sauvegarde-091')).toMatchObject({ ok: true });
    expect(await s.invoke('workspace.open', { directory: join(s.root, 'workspaces', 'Livré'), password: 'essai-espace-091' })).toMatchObject({ ok: true });
    expect(await s.app().call('backup.verifyFiles')).toMatchObject({ problems: 0 });
  });

  it('dossier d’un projet : exporté, vérifié, extrait et déchiffré sur le serveur', async () => {
    const dossier = join(serveur, 'projet.posdossier');
    const extrait = join(serveur, 'extrait');
    const clair = join(serveur, 'clair.zip');
    await permettre(dossier, 'write');
    const r = await s.invoke('backup.exportProjectDossier', { projectId: s.projectId, destination: dossier, password: SECRET });
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true, data: { path: dossier } });
    await permettre(dossier, 'read');
    const lire = async (output?: 'zip' | 'directory', destination?: string) => {
      if (destination !== undefined) await permettre(destination, 'write');
      return s.invoke('backup.verifyProjectDossier', { path: dossier, password: SECRET, ...(output ? { output, destination } : {}) });
    };
    expect(await lire()).toMatchObject({ ok: true, data: { path: dossier, output: null } });
    expect(await lire('directory', extrait)).toMatchObject({ ok: true, data: { output: { path: extrait }, index: join(extrait, 'index.html') } });
    expect(existsSync(join(extrait, 'index.html'))).toBe(true);
    expect(await lire('directory', extrait)).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(await lire('zip', clair)).toMatchObject({ ok: true, data: { output: { path: clair } } });
    expect(await lire('zip', clair)).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(partage.directs).toEqual([]);
    expect(readdirSync(serveur).sort()).toEqual(['clair.zip', 'extrait', 'projet.posdossier']);
    // Un dossier chiffré relu plusieurs fois n'est apporté qu'une fois ; sa copie part avec l'Espace de travail.
    expect(surLePoste()).toHaveLength(avant.length + 1);
    await s.invoke('workspace.close', undefined);
    expect(surLePoste()).toEqual(avant);
  });
});

describe('programmées', () => {
  let t: TwoProjects;
  beforeEach(async () => {
    t = await twoProjects();
    jouer(t.dest);
  });
  afterEach(() => {
    ranger();
    t.cleanup();
  });
  const copies = () => readdirSync(t.dest).filter((n) => n.endsWith('.posbackup')).sort();
  const vue = () => t.app.call('backup.scheduleGet');

  it('dix de suite, la 4e et la 7e coupées : huit copies, aucune ancienne retirée pendant une coupure', { timeout: 120_000 }, async () => {
    await t.schedule(5);
    muet.attenteCourte(100);
    for (let n = 1; n <= 10; n++) {
      const deja = tree(t.dest);
      if (n === 4 || n === 7) {
        muet.muetA = 'depositWhole';
        expect(await t.nextDay()).toMatchObject({ failureStreak: 1, lastError: { kind: 'destination', message: expect.stringContaining('ne répond plus') } });
        muet.muetA = null;
        muet.retour();
        expect(tree(t.dest)).toEqual(deja);
        continue;
      }
      expect(await t.nextDay()).toMatchObject({ lastError: null, failureStreak: 0 });
      const faites = n - (n > 7 ? 2 : n > 4 ? 1 : 0);
      expect(copies()).toHaveLength(Math.min(faites, 5));
    }
    expect(partage.directs).toEqual([]);
    expect((await vue()).trackedCount).toBe(5);
    expect(readdirSync(t.dest)).toHaveLength(5);
  });

  it('arrivée sans que sa réponse le soit : comptée au passage suivant, jamais refaite ni perdue de vue', async () => {
    await t.schedule(null);
    muet.attenteCourte(1_500);
    muet.muetA = 'depositWhole';
    muet.faitQuandMeme = true;
    expect(await t.nextDay()).toMatchObject({ failureStreak: 1 });
    muet.muetA = null;
    muet.faitQuandMeme = false;
    muet.retour();
    sharedFolders.stopAll();
    expect(copies()).toHaveLength(1);
    t.clock.t += 3_600_000;
    const { runScheduleTick } = await import('../../src/backend/modules/backup/schedule');
    expect(await runScheduleTick(t.app)).toBe('ran');
    expect(copies()).toHaveLength(1);
    expect(await vue()).toMatchObject({ lastError: null, failureStreak: 0, lastFileName: copies()[0], due: false, trackedCount: 1 });
    await t.nextDay();
    expect(copies()).toHaveLength(2);
    expect((await vue()).trackedCount).toBe(2);
  });

  it('deux à la même seconde : la première garde son nom et son contenu, la seconde prend « (2) »', async () => {
    await t.schedule(null);
    await t.app.call('backup.scheduleRunNow');
    const [premiere] = copies();
    const octets = readFileSync(join(t.dest, premiere!));
    expect(await t.app.call('backup.scheduleRunNow')).toMatchObject({ lastError: null });
    expect(copies()).toEqual([premiere!.replace('.posbackup', ' (2).posbackup'), premiere]);
    expect(readFileSync(join(t.dest, premiere!)).equals(octets)).toBe(true);
    // Arrivée sous « (3) » sans réponse : reconnue sous ce nom.
    muet.attenteCourte(1_500);
    Object.assign(muet, { muetA: 'depositWhole', faitQuandMeme: true });
    expect(await t.app.call('backup.scheduleRunNow')).toMatchObject({ failureStreak: 1 });
    Object.assign(muet, { muetA: null, faitQuandMeme: false });
    muet.retour();
    sharedFolders.stopAll();
    expect(copies()).toHaveLength(3);
    t.clock.t += 3_600_000;
    await t.app.call('backup.scheduleRunNow');
    expect(copies()).toHaveLength(4);
    expect((await vue()).trackedCount).toBe(4);
  });

  it('arrivée sans réponse et tenue par un autre programme : ni refaite ni oubliée, comptée quand elle se lit', async () => {
    await t.schedule(null);
    muet.attenteCourte(1_500);
    Object.assign(muet, { muetA: 'depositWhole', faitQuandMeme: true });
    expect(await t.nextDay()).toMatchObject({ failureStreak: 1 });
    Object.assign(muet, { muetA: null, faitQuandMeme: false });
    muet.retour();
    sharedFolders.stopAll();
    const run = sharedFolders.run.bind(sharedFolders);
    const tenue = vi.spyOn(sharedFolders, 'run').mockImplementation(((at: string, dir: string, name: GestureName, ...reste: unknown[]) => (name === 'settleCopy' ? Promise.resolve({ value: 'unreadable' }) : (run as (...a: unknown[]) => unknown)(at, dir, name, ...reste))) as never);
    const vu = await t.app.call('backup.scheduleRunNow');
    expect(vu.lastError?.message).toContain('un autre programme la tient ouverte');
    expect(copies()).toHaveLength(1);
    tenue.mockRestore();
    await t.app.call('backup.scheduleRunNow');
    expect((await vue()).trackedCount).toBe(2);
    expect(copies()).toHaveLength(2);
  });

  it('serveur muet, puis un dossier du poste choisi à la place : le serveur n’est plus jamais touché', async () => {
    await t.schedule(null);
    muet.attenteCourte(100);
    muet.muetA = 'depositWhole';
    expect(await t.nextDay()).toMatchObject({ failureStreak: 1 });
    const poste = join(t.env.root, 'poste');
    mkdirSync(poste);
    await t.app.call('backup.scheduleSet', { destination: poste, rhythm: { kind: 'daily', time: '12:00' }, keep: null, password: PASSWORD });
    expect(await t.nextDay()).toMatchObject({ lastError: null });
    expect(partage.directs).toEqual([]);
    expect(readdirSync(poste)).toHaveLength(1);
    muet.retour();
  });

  it('fichier abîmé remplacé depuis une sauvegarde du serveur : silence suivi et arrêtable, réussi au retour', async () => {
    await t.schedule(null);
    await t.nextDay();
    const { relative_path: path } = t.app.requireSession().db.get<{ relative_path: string }>('SELECT v.relative_path FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.project_id = ?', t.gym.id)!;
    const disque = versionSurDisque(t.app, path);
    await t.app.call('workspace.close');
    chmodSync(disque, 0o644);
    appendFileSync(disque, 'x');
    await t.app.call('workspace.open', { directory: t.ws });
    expect(await t.app.call('backup.filesToCheck')).toMatchObject([{ path, problem: 'altered' }]);
    const remplacer = () => t.app.call('backup.replaceDamagedFile', { path, from: 'backup', source: join(t.dest, copies()[0]!), password: PASSWORD });
    muet.muetA = 'fetchChosen';
    let fini = false;
    const attendu = remplacer().then(() => null, (e: unknown) => e).finally(() => (fini = true));
    while (!muet.muet && !fini) await new Promise((done) => setTimeout(done, 2));
    expect(await t.app.call('backup.progress')).toMatchObject({ phase: 'Lecture depuis le dossier partagé' });
    expect(await t.app.call('backup.cancel')).toEqual({ cancelled: true });
    expect(await attendu).toMatchObject({ code: 'CANCELLED' });
    muet.muetA = null;
    muet.retour();
    // Le programme simulé qui s'est tu ne reprend pas ses messages : un autre prend sa place.
    sharedFolders.stopAll();
    await remplacer();
    expect(partage.directs).toEqual([]);
    expect(await t.app.call('backup.filesToCheck')).toEqual([]);
  });

  it('serveur muet : l’écran des sauvegardes répond, sans annoncer un nombre qu’il ne connaît pas', async () => {
    await t.schedule(3);
    await t.nextDay();
    expect((await vue()).trackedCount).toBe(1);
    muet.muet = true;
    const depart = performance.now();
    const seen = await vue();
    expect(performance.now() - depart).toBeLessThan(1_500);
    expect(seen.trackedCount).toBeUndefined();
    expect(seen.settings?.destination).toBe(t.dest);
    muet.retour();
  });

  it('programme lent à se lancer (antivirus) : le dossier, qui répond, n’est pas dit injoignable', async () => {
    await t.schedule(3);
    await t.nextDay();
    sharedFolders.useProgram((events) => {
      const vrai = muet.launch(events);
      const pret = new Promise((done) => setTimeout(done, 1_200));
      return { send: (m) => void pret.then(() => vrai.send(m)), stop: () => vrai.stop() };
    });
    expect((await vue()).trackedCount).toBe(1);
  });

  it('serveur muet au réglage : refusé, l’ancien réglage reste', async () => {
    await t.schedule(3);
    muet.attenteCourte(100);
    muet.muet = true;
    await expect(t.schedule(9)).rejects.toMatchObject({ details: { reason: 'notReachable' }, message: expect.stringContaining('Votre réglage n’a pas changé.') });
    muet.retour();
    expect((await vue()).settings?.keep).toBe(3);
  });
});
