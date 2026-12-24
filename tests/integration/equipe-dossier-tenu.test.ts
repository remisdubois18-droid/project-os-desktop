/**
 * Mode équipe, dossier partagé (D-534) : un antivirus, une sauvegarde du serveur ou un collègue tient un fichier de cet ordinateur. Windows refuse alors
 * de le remplacer en `EPERM`, comme un manque de droit : mesuré, voir `docs/conception/DOSSIER_RESEAU_ESSAIS.md`, règle 4.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const droit = vi.hoisted(() => ({ refuse: false }));
/** Toute suite de lots est tenue dès sa création. */
const neufs = vi.hoisted(() => ({ tenus: false }));
vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => {
  const faux = (await import('../helpers/partage-coupe')).partagePromesses(await o());
  /** Pas le droit d'écrire : aucun fichier provisoire ne se crée. */
  const sansDroit = <T extends (path: never, ...suite: never[]) => Promise<unknown>>(vrai: T) =>
    (async (path: never, ...suite: never[]) => {
      if (droit.refuse && String(path).endsWith('.project-os-tmp')) throw Object.assign(new Error('EPERM'), { code: 'EPERM', path });
      return vrai(path, ...suite);
    }) as T;
  const rename: typeof faux.rename = async (de, vers) => {
    if (neufs.tenus && String(vers).endsWith('.lots')) throw Object.assign(new Error('EPERM'), { code: 'EPERM', path: String(vers) });
    return faux.rename(de, vers);
  };
  return { ...faux, rename, writeFile: sansDroit(faux.writeFile), open: sansDroit(faux.open) };
});

import { teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_FOLDER_CAUSES } from '../../src/backend/modules/team/transport/folder/causes';
import { HEAD_FILE, RECEIVED_FILE, runName, TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { openTeamFolder } from '../../src/backend/shared/team-files';
import { NO_TICK } from '../../src/backend/shared/tick';
import { TEMP_SUFFIX } from '../../src/backend/util/temp-files';
import { ana, dossier, equipeAssemblee, type Ordinateur, passage, portee, projetPartage, renomme, soi } from '../helpers/equipe-assemblee';
import { DossierEquipe, jamais, lots, textes } from '../helpers/equipe-dossier';
import { partage, retablirPartage } from '../helpers/partage-coupe';

const regles = { ...SHARED_FOLDER_RULES };
beforeEach(() => void Object.assign(SHARED_FOLDER_RULES, { renameAttempts: 1 }));
afterEach(() => {
  Object.assign(SHARED_FOLDER_RULES, regles);
  droit.refuse = false;
  neufs.tenus = false;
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
});

describe('équipe assemblée', () => {
  equipeAssemblee();
  const TENU = { kind: 'other', message: TEAM_FOLDER_CAUSES.busy };
  const chez = (o: Ordinateur, ...suite: string[]) => join(dossier, TEAM_DIR, soi(o).device_id, ...suite);
  const suites = (o: Ordinateur) => readdirSync(chez(o, portee(o))).filter((n) => n.endsWith('.lots')).length;
  const titre = async (o: Ordinateur, id: string) => (await o.call('items.get', { id })).title;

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
    neufs.tenus = true;
    for (let n = 0; n < 2; n++) {
      const vue = await passage(ana);
      expect(vue.problem).toMatchObject(TENU);
      expect(vue.toSend).toBeGreaterThan(0);
    }
    expect(await titre(ana, autre)).toBe('Fiche de Bo');
    expect(suites(ana)).toBe(avant);
    neufs.tenus = false;
    expect(await passage(ana)).toMatchObject({ toSend: 0, problem: null });
    expect(await passage(bo)).toMatchObject({ waiting: 0, problem: null });
    expect(await titre(bo, fiche)).toBe('Titre d’Ana');
    expect(suites(ana)).toBe(avant + 1);
  }, 60_000);
});
