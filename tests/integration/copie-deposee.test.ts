/**
 * D-485, chantier `etat-depose`, demande B : la copie d'un projet se dépose toute seule dans son dossier. Vrais espaces, vrais dossiers
 * temporaires ; un dossier absent est un dossier renommé, une coupure est posée par `COPY_HOOKS`. Aucun vrai serveur de fichiers ici.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { copyJudge, openProjectCopy } from '../../src/backend/modules/projectcopy/copy';
import { COPY_TIMES, type ProjectCopies } from '../../src/backend/modules/projectcopy/deposit';
import { openSealedFile } from '../../src/backend/modules/projectcopy/sealed-file';
import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { withProtectionsLifted } from '../../src/backend/modules/trash/purge';
import { projectFoldersOf } from '../../src/backend/workspace/project-folders';
import { parseProjectCopyName, PROJECT_COPY_LIMITS, PROJECT_HOLDER_FILE, type ProjectCopyState } from '../../src/core/contracts/project-copy';
import type { ProjectFileBody } from '../../src/core/contracts/project-file';
import { newId } from '../../src/core/domain/ids';
import { METHOD_KEY, poste, seedBigProject, sql, testEnv, type TestEnv } from './f1a-montage';

type Station = { app: BackendApp; directory: string; secrets: MemorySecretStore };
/** Mot de passe que `poste` donne à chaque espace d'essai. */
const SPACE_PW = 'essai-chiffrement';
const TIMES = { ...COPY_TIMES };

let env: TestEnv;
let a: Station;
let folder: string;
let projectId: string;

const call = (app: BackendApp, m: string, p?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<any>).call(app, m, p);
const state = (app = a.app, id = projectId): Promise<ProjectCopyState> => call(app, 'projectcopy.state', { projectId: id });
const update = (app = a.app, id = projectId): Promise<ProjectCopyState> => call(app, 'projectcopy.update', { projectId: id });
const work = async (title: string, app = a.app) => (await call(app, 'items.create', { projectId, typeKey: 'action', title })).id as string;
const inside = (path = folder) => readdirSync(join(path, '.project-os')).sort();
const copies = (path = folder) => inside(path).filter((name) => parseProjectCopyName(name) !== null);
const at = (name: string, path = folder) => join(path, '.project-os', name);
/** Ouvre une copie avec la clé de l'espace ; rend les titres d'éléments qu'elle contient. */
const titlesIn = async (name: string, station: Station = a): Promise<string[]> => {
  const ring = projectKeysOf(station.app.requireSession()).ring(projectId)!;
  const { bodyValue } = await openProjectCopy(readFileSync(at(name)), ring, copyJudge(station.app.requireSession(), station.secrets, projectKeysOf(station.app.requireSession()), ring.folderId));
  const items = (bodyValue as ProjectFileBody).tables.find((t) => t.name === 'items')!;
  const title = items.columns.indexOf('title');
  return items.rows.map((r) => String(r[title]));
};
/** Dossiers des copies posées, d'après la base. */
const recorded = (app = a.app) => sql<{ file_name: string; state: string }>(app, 'SELECT file_name, state FROM project_copies ORDER BY made_at');

beforeEach(async () => {
  // `answerMs` : sur une machine lente, un dépôt passe trois secondes ; l’essai attend la réponse du geste, pas l’état du moment.
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000, answerMs: 60_000 });
  env = testEnv();
  a = await poste(env, 'Alice');
  projectId = (await call(a.app, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id;
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  await call(a.app, 'projectfolder.move', { projectId, folderPath: folder });
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(COPY_TIMES, TIMES);
  env.cleanup();
});

describe('dépôt', () => {
  it('le bouton dépose une copie relue, qui s’ouvre et contient le travail', async () => {
    expect(await state()).toMatchObject({ status: 'never', copyAt: null });
    await work('Commander les tables');
    const done = await update();
    expect(done).toMatchObject({ status: 'upToDate', waiting: null, others: [], late: false, running: false });
    expect(copies()).toHaveLength(1);
    expect(await titlesIn(copies()[0]!)).toContain('Commander les tables');
    expect(recorded()).toEqual([{ file_name: copies()[0], state: 'placed' }]);
  });

  it('rien n’a changé : le bouton relit la copie en place, sans en faire une autre ni toucher un fichier', async () => {
    await update();
    const before = inside().map((name) => readFileSync(at(name)).toString('base64'));
    expect(await update()).toMatchObject({ status: 'upToDate' });
    expect(inside().map((name) => readFileSync(at(name)).toString('base64'))).toEqual(before);
  });

  it('un changement se voit aussitôt ; trois copies au plus, chacune s’ouvre', async () => {
    for (let i = 1; i <= 5; i++) {
      await work(`Étape ${i}`);
      expect((await state()).status).toBe(i === 1 ? 'never' : 'behind');
      await update();
    }
    expect(copies()).toHaveLength(3);
    expect(recorded()).toHaveLength(3);
    const seen = await Promise.all(copies().map((name) => titlesIn(name)));
    expect(seen.map((titles) => titles.filter((t) => t.startsWith('Étape')).length).sort()).toEqual([3, 4, 5]);
  });
});

describe('quand', () => {
  it('après un temps sans changement, jamais avant ; rien de plus ensuite', async () => {
    Object.assign(COPY_TIMES, { tickMs: 20, idleMs: 400, openMs: 0, soonMs: 0 });
    await call(a.app, 'workspace.close', {});
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    await vi.waitFor(async () => expect((await state()).status).toBe('upToDate'), 5_000);
    const first = copies();
    for (let i = 0; i < 6; i++) {
      await work(`Saisie ${i}`);
      await new Promise((done) => setTimeout(done, 100));
      expect(copies()).toEqual(first);
    }
    await vi.waitFor(async () => expect((await state()).status).toBe('upToDate'), 5_000);
    expect(copies()).toHaveLength(first.length + 1);
    // La copie est à jour dès qu'elle est posée ; « dernier-passage.json » est réécrit juste après, par un fichier provisoire.
    await vi.waitFor(() => expect(inside().filter((name) => name.startsWith('provisoire.'))).toEqual([]), 5_000);
    const after = inside();
    await new Promise((done) => setTimeout(done, 700));
    expect(inside()).toEqual(after);
  });

  it('travail continu : une copie quand même au bout du temps fixé', { timeout: 60_000 }, async () => {
    Object.assign(COPY_TIMES, { tickMs: 20, idleMs: 60_000, atMostMs: 300, calmMs: 0, openMs: 3600_000 });
    await call(a.app, 'workspace.close', {});
    const before = copies().length;
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    Object.assign(COPY_TIMES, { openMs: 0 });
    // L'ouverture a mis le projet en attente ; un changement le remet au régime ordinaire.
    await update();
    // Une copie recommence si le projet change pendant qu'elle se fait : les changements s'espacent jusqu'à lui en laisser le temps, même sur
    // une machine lente, sans jamais approcher le temps de calme qui la lancerait autrement.
    for (let pause = 50; copies().length <= before + 1 && pause < 4_000; pause *= 1.3) {
      await work('Encore');
      await new Promise((done) => setTimeout(done, pause));
    }
    expect(copies().length).toBeGreaterThan(before + 1);
  });

  it('à la fermeture de l’Espace de travail, ce qui a changé part avant ; rien n’a changé, rien n’est écrit', async () => {
    await work('Dernière minute');
    await call(a.app, 'workspace.close', {});
    expect(copies()).toHaveLength(1);
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    expect(await state()).toMatchObject({ status: 'upToDate' });
    expect(await titlesIn(copies()[0]!)).toContain('Dernière minute');
    const before = inside();
    await call(a.app, 'workspace.close', {});
    expect(inside()).toEqual(before);
  });

  it('à l’arrêt de l’application et au verrouillage aussi', async () => {
    // Une machine lente dépasse l'attente du verrouillage : l'essai porte sur la copie, pas sur sa durée.
    Object.assign(COPY_TIMES, { lockMs: 60_000, closeMs: 60_000 });
    await call(a.app, 'workspace.rememberOnStation', { remember: false, password: SPACE_PW });
    await work('Avant la pause');
    expect(await a.app.lockWorkspace('idle')).toBe('locked');
    expect(copies()).toHaveLength(1);
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    await work('Avant le soir');
    await a.app.shutdown();
    expect(copies()).toHaveLength(2);
  });
});

describe('dossier absent, disque plein, coupure', () => {
  const away = () => `${folder} (débranché)`;

  it('dossier absent : dit, sans gêner le travail ni la fermeture ; repris au retour du dossier', async () => {
    await update();
    const first = await state();
    renameSync(folder, away());
    await work('Hors ligne');
    expect(await update()).toMatchObject({ status: 'waiting', copyAt: first.copyAt, waiting: { cause: 'gone' }, late: false });
    const t0 = Date.now();
    await call(a.app, 'workspace.close', {});
    expect(Date.now() - t0).toBeLessThan(3_000);
    expect(existsSync(folder)).toBe(false);
    renameSync(away(), folder);
    Object.assign(COPY_TIMES, { tickMs: 20, openMs: 0 });
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    await vi.waitFor(async () => expect(await state()).toMatchObject({ status: 'upToDate', waiting: null }), 5_000);
    expect(await titlesIn(copies().find((name) => name !== recorded()[0]!.file_name)!)).toContain('Hors ligne');
  });

  it('dossier rebranché pendant le travail : le premier contrôle qui répond relance la copie', async () => {
    Object.assign(COPY_TIMES, { tickMs: 20, soonMs: 0 });
    await call(a.app, 'workspace.close', {});
    Object.assign(COPY_TIMES, { openMs: 3600_000 });
    renameSync(folder, away());
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    await work('Pendant l’absence');
    await update();
    expect((await state()).status).toBe('waiting');
    renameSync(away(), folder);
    await call(a.app, 'projectfolder.state', { projectId });
    await vi.waitFor(async () => expect((await state()).status).toBe('upToDate'), 5_000);
  });

  it.each([
    ['disque plein', 'copy', 'ENOSPC', 'full'],
    ['droit d’écrire perdu', 'publish', 'EACCES', 'noWrite'],
    ['serveur coupé', 'publish', 'ENETUNREACH', 'location'],
  ])('%s : la copie d’avant reste lisible, aucun fichier provisoire, jamais « à jour »', async (_what, step, code, cause) => {
    await work('Première');
    await update();
    const before = copies();
    const copyAt = (await state()).copyAt;
    await work('Deuxième');
    COPY_HOOKS.step = (name, path) => {
      if (name === step && path.includes('copie-')) throw Object.assign(new Error(code), { code });
    };
    expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause }, copyAt });
    expect(copies()).toEqual(before);
    expect(inside().filter((name) => name.startsWith('provisoire'))).toEqual([]);
    expect(await titlesIn(before[0]!)).toContain('Première');
    delete COPY_HOOKS.step;
    expect(await update()).toMatchObject({ status: 'upToDate', waiting: null });
    expect(copies()).toHaveLength(2);
  });

  it('dossier retiré au milieu : rien n’est écrit ailleurs, la copie attend', async () => {
    await update();
    await work('Au milieu');
    COPY_HOOKS.step = (name, path) => {
      if (name === 'publish' && path.includes('copie-')) renameSync(folder, away());
    };
    expect((await update()).status).toBe('waiting');
    expect(existsSync(folder)).toBe(false);
    expect(copies(away())).toHaveLength(1);
  });

  it('arrêt brutal entre la pose et l’inscription : la copie est relue, puis compte', async () => {
    await work('Juste avant la panne');
    COPY_HOOKS.step = (name, path) => {
      if (name === 'verify' && path.includes('copie-')) throw Object.assign(new Error('panne'), { code: 'EIO' });
    };
    expect((await update()).status).toBe('waiting');
    delete COPY_HOOKS.step;
    expect(recorded().map((r) => r.state)).toEqual(['placing']);
    const [placed] = copies();
    expect(await update()).toMatchObject({ status: 'upToDate', others: [] });
    expect(copies()).toEqual([placed]);
    expect(recorded()).toEqual([{ file_name: placed, state: 'placed' }]);
  });

  it('une donnée que personne ne pourrait relire : aucune copie n’est écrite, et la carte ne dit pas « à jour »', async () => {
    const { copyAt } = await update();
    const kept = copies();
    const card = await work('Avec une étiquette perdue');
    a.app.requireSession().db.run("INSERT INTO label_assignments (item_id, label_id, project_id, created_at, created_by) VALUES (?, ?, ?, '2026-12-22T10:00:00.000Z', 'Alice')", card, newId(), projectId);
    expect(await update()).toMatchObject({ status: 'waiting', copyAt, waiting: { cause: 'unwritable' } });
    expect(copies()).toEqual(kept);
  });

  it('copie qui ne se relit pas : retirée, jamais annoncée', async () => {
    COPY_HOOKS.step = (name, path) => {
      if (name !== 'verify' || !path.includes('copie-')) return;
      const bytes = readFileSync(path);
      bytes[bytes.length - 20]! ^= 1;
      writeFileSync(path, bytes);
    };
    expect(await update()).toMatchObject({ status: 'waiting', copyAt: null, waiting: { cause: 'notReadBack' } });
    expect(copies()).toEqual([]);
    expect(recorded()).toEqual([]);
  });

  it('fermeture trop courte : abandonnée sans rien laisser, reprise ensuite', async () => {
    await work('Pressé');
    Object.assign(COPY_TIMES, { closeMs: 40 });
    // La pose ne finit qu'une fois l'espace fermé : une fermeture qui l'attendrait n'aboutirait jamais.
    let finir = () => {};
    const lente = new Promise<void>((done) => (finir = done));
    COPY_HOOKS.step = (name, path) => (name === 'publish' && path.includes('copie-') ? lente : undefined);
    await call(a.app, 'workspace.close', {});
    finir();
    await vi.waitFor(() => expect(inside().filter((name) => name.startsWith('provisoire'))).toEqual([]), 3_000);
    delete COPY_HOOKS.step;
    expect(copies()).toEqual([]);
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    expect((await state()).status).toBe('never');
    expect((await update()).status).toBe('upToDate');
  });

  it('coffre du poste inutilisable : la copie attend, le dit sans promettre de l’ouvrir, et la dernière reste', async () => {
    await update();
    await work('Sans coffre');
    const get = vi.spyOn(a.secrets, 'get').mockImplementation(() => {
      throw new Error('coffre inutilisable');
    });
    expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause: 'noVault' } });
    expect(copies()).toHaveLength(1);
    // Aucun coffre sur ce poste (Linux) : le bouton propose d'en créer un ; sans la personne, la copie attend seulement.
    get.mockReturnValue(null);
    const available = vi.spyOn(a.secrets, 'available').mockReturnValue(false);
    await expect(update()).rejects.toMatchObject({ details: { vaultMissing: true } });
    expect(await state()).toMatchObject({ status: 'waiting', waiting: { cause: 'noVault' } });
    available.mockRestore();
    get.mockRestore();
    expect((await update()).status).toBe('upToDate');
  });

  it('en retard : dit seulement après plusieurs jours, à partir du premier changement non copié', async () => {
    await update();
    renameSync(folder, away());
    await work('Oublié');
    expect((await update()).late).toBe(false);
    Object.assign(COPY_TIMES, { lateMs: 0 });
    expect((await state()).late).toBe(true);
  });
});

describe('copies abîmées, remises ou en double', () => {
  it('dernière copie effacée, ou une plus ancienne remise à sa place : dit, et refaite', async () => {
    await work('Un');
    await update();
    const old = copies()[0]!;
    await work('Deux');
    await update();
    rmSync(at(copies().find((name) => name !== old)!));
    const done = await update();
    expect(done.status).toBe('upToDate');
    expect(done.lostAt).not.toBeNull();
    expect(copies()).toHaveLength(2);
    expect((await call(a.app, 'projectcopy.acknowledge', { projectId, what: 'others' })).lostAt).not.toBeNull();
    expect((await call(a.app, 'projectcopy.acknowledge', { projectId, what: 'lost' })).lostAt).toBeNull();
  });

  it('un octet changé : le bouton le voit et refait la copie, même si le projet n’a pas changé', async () => {
    await update();
    const [name] = copies();
    const bytes = readFileSync(at(name!));
    bytes[bytes.length - 30]! ^= 1;
    writeFileSync(at(name!), bytes);
    const done = await update();
    expect(done).toMatchObject({ status: 'upToDate' });
    expect(done.lostAt).not.toBeNull();
    // L'abîmée n'est plus inscrite : elle n'est pas à retirer d'ici.
    expect(copies()).toHaveLength(2);
    expect(recorded()).toHaveLength(1);
  });

  it('copie en double faite par une synchronisation : ni lue, ni comptée, ni effacée', async () => {
    await update();
    const [name] = copies();
    const twin = name!.replace('.project-os', ' (1).project-os');
    const machine = name!.replace('.project-os', '-PC-DE-MARIE.project-os');
    for (const n of [twin, machine]) cpSync(at(name!), at(n));
    for (let i = 0; i < 4; i++) {
      await work(`Suite ${i}`);
      await update();
    }
    expect(await state()).toMatchObject({ others: [], lostAt: null, formerFiles: 0 });
    expect(inside()).toEqual(expect.arrayContaining([twin, machine]));
    expect(copies()).toHaveLength(3);
  });
});

describe('deux postes', () => {
  /** Le même Espace de travail, recopié tel quel sur un autre ordinateur, avec le même dossier de projet. */
  const secondStation = async (before = () => {}, after = () => {}): Promise<Station> => {
    before();
    await call(a.app, 'workspace.close', {});
    const directory = join(env.root, 'espaces', 'copie-bruno');
    cpSync(a.directory, directory, { recursive: true });
    after();
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    const secrets = new MemorySecretStore();
    const app = env.makeApp({ settingsDir: join(env.root, 'reglages-bruno'), defaultUserName: 'Bruno', secrets });
    await call(app, 'workspace.open', { directory, password: SPACE_PW });
    await call(app, 'projectfolder.accept', { projectId });
    return { app, directory, secrets };
  };

  it('deux suites différentes : dites des deux côtés, aucune n’est fusionnée ni retirée', async () => {
    await work('Commun');
    const b = await secondStation();
    const common = copies();
    await work('Chez Alice');
    await update();
    await work('Chez Bruno', b.app);
    expect((await update(b.app)).others).toMatchObject([{ by: 'Alice' }]);
    expect((await update()).others).toHaveLength(1);
    expect(copies()).toHaveLength(common.length + 2);
    const fromBruno = recorded(b.app).at(-1)!.file_name;
    for (let i = 0; i < 4; i++) {
      await work(`Encore Alice ${i}`);
      await update();
    }
    expect(copies()).toContain(fromBruno);
    expect((await state()).others).toMatchObject([{ fileId: parseProjectCopyName(fromBruno)!.fileId }]);
    // Lu, il n'est plus signalé ; une copie nouvelle de l'autre côté l'est.
    expect((await call(a.app, 'projectcopy.acknowledge', { projectId, what: 'others' })).others).toEqual([]);
    expect(copies()).toContain(fromBruno);
    await work('Bruno continue', b.app);
    await update(b.app);
    expect((await update()).others).toHaveLength(1);
  });

  it('poste resté en arrière : il ne suit pas la clé du dossier tout seul ; après accord il la reprend et dépose', async () => {
    // La clé des projets existe déjà quand l'espace est recopié ; celle de ce dossier, pas encore.
    const other = (await call(a.app, 'projects.create', { name: 'Autre', methodKey: METHOD_KEY })).id;
    const otherFolder = join(env.root, 'entreprise', 'Autre');
    mkdirSync(otherFolder);
    await call(a.app, 'projectfolder.move', { projectId: other, folderPath: otherFolder });
    await update(a.app, other);
    const b = await secondStation(() => renameSync(folder, `${folder} (débranché)`), () => renameSync(`${folder} (débranché)`, folder));
    await work('Chez Alice');
    await update();
    const before = readFileSync(at(inside().find((n) => n.startsWith('cle-'))!));
    await work('Chez Bruno', b.app);
    expect(await update(b.app)).toMatchObject({ status: 'waiting', waiting: { cause: 'key' }, keyRefusal: 'ahead' });
    expect(readFileSync(at(inside().find((n) => n.startsWith('cle-'))!)).equals(before)).toBe(true);
    expect(await call(b.app, 'projectcopy.adoptKey', { projectId })).toMatchObject({ status: 'upToDate', keyRefusal: null });
    expect(await titlesIn(recorded(b.app).at(-1)!.file_name, b)).toContain('Chez Bruno');
    expect(await titlesIn(recorded().filter((r) => copies().includes(r.file_name)).at(-1)!.file_name)).toContain('Chez Alice');
  });

  it('les deux en même temps : chacun son fichier, rien n’est écrasé', async () => {
    const b = await secondStation();
    await Promise.all([work('Côté A'), work('Côté B', b.app)]);
    const [x, y] = await Promise.all([update(), update(b.app)]);
    expect([x.status, y.status]).toEqual(['upToDate', 'upToDate']);
    const tags = new Set(copies().map((name) => parseProjectCopyName(name)!.stationTag));
    expect(tags.size).toBe(2);
    expect(await titlesIn(recorded().at(-1)!.file_name)).toContain('Côté A');
    expect(await titlesIn(recorded(b.app).at(-1)!.file_name, b)).toContain('Côté B');
  });

  it('le dernier passage nomme le compte, jamais l’ordinateur', async () => {
    const b = await secondStation();
    await work('Bruno', b.app);
    await update(b.app);
    await work('Alice');
    // Même compte du système dans cet essai : l'écran dit « un autre ordinateur », sans le nommer.
    // La marque est un simple avis : un fichier tenu un instant par Windows se relit au passage suivant.
    await vi.waitFor(async () => expect((await update()).holder).toMatchObject({ sameAccount: true }), { timeout: 20_000, interval: 250 });
    const text = readFileSync(at(PROJECT_HOLDER_FILE), 'utf8');
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['account', 'at', 'folderId', 'format', 'formatVersion', 'stationTag']);
    for (const secret of [hostname(), 'École', 'Alice', env.root]) expect(text).not.toContain(secret);
    expect(text).toContain(userInfo().username);
  });
});

describe('contenu', () => {
  it('ni note privée, ni temps, ni affectation, ni taux dans la copie déposée ; dehors, aucun nom ni titre', async () => {
    const itemId = await work('Réserver le camion');
    const personId = (await call(a.app, 'people.add', { name: 'Zoé Tilleul' })).people.find((p: { name: string }) => p.name === 'Zoé Tilleul').id;
    await call(a.app, 'resources.assign', { projectId, itemId, parts: [{ personId, percent: 37 }] });
    await call(a.app, 'resources.setRate', { personId, amount: 987.65, currency: '€', unit: 'j' });
    await call(a.app, 'timesheets.setFor', { projectId, personId, entries: [{ itemId, day: '2026-11-16', quantity: 2, note: 'NOTE-DE-TEMPS' }] });
    const meeting = (await call(a.app, 'meetings.schedule', { projectId, title: 'Point du lundi', date: '2026-11-16' })).meeting.id;
    await call(a.app, 'meetings.savePrivateNotes', { meetingId: meeting, agendaId: null, text: 'NOTE-PRIVEE' });
    await update();
    const ring = projectKeysOf(a.app.requireSession()).ring(projectId)!;
    const { content } = await openSealedFile(readFileSync(at(copies()[0]!)), ring, 'state', PROJECT_COPY_LIMITS.fileBytes);
    const text = content.toString('utf8');
    expect(text).toContain('Réserver le camion');
    // Le chemin du dossier est propre à ce poste : il n'y va pas non plus.
    for (const secret of ['Zoé Tilleul', '987.65', 'NOTE-DE-TEMPS', 'NOTE-PRIVEE', env.root, `"${hostname()}"`]) expect(text, secret).not.toContain(secret);
    const outside = inside()
      .filter((name) => /\.(json|project-os)$/.test(name))
      .map((name) => name + readFileSync(at(name), 'latin1'))
      .join('\n');
    // Un nom d'ordinateur de deux ou trois lettres peut sortir par hasard d'un contenu chiffré : il n'est cherché ici que s'il est assez long.
    const clears = ['Alice', 'camion', 'Jaur', 'Tilleul', 'NOTE-', env.root, ...(hostname().length > 5 ? [hostname()] : [])];
    expect(clears.filter((clear) => outside.includes(clear))).toEqual([]);
  });
});

describe('clé du dossier', () => {
  const keyName = () => inside().find((name) => name.startsWith('cle-') && !name.includes('cote'))!;

  it('fichier de clé remplacé : dit, la copie se fait quand même ; « remettre » le met de côté sans le détruire', async () => {
    await update();
    await work('Suite');
    writeFileSync(at(keyName()), '{"autre":"clé"}');
    expect(await update()).toMatchObject({ status: 'upToDate', keyRefusal: 'damaged' });
    expect(await call(a.app, 'projectcopy.restoreKey', { projectId })).toMatchObject({ status: 'upToDate', keyRefusal: null });
    const aside = inside().find((name) => name.startsWith('cle-mise-de-cote-'))!;
    expect(readFileSync(at(aside), 'utf8')).toBe('{"autre":"clé"}');
    expect(await titlesIn(copies()[0]!)).toBeInstanceOf(Array);
  });

  it('place déjà prise avant la première copie : rien n’est fait tant que la personne n’a pas choisi', async () => {
    const { folderId } = JSON.parse(readFileSync(join(folder, 'projet-project-os.json'), 'utf8'));
    writeFileSync(at(`cle-${folderId}.json`), 'illisible');
    expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause: 'key' }, keyRefusal: 'damaged' });
    expect(copies()).toEqual([]);
    expect(await call(a.app, 'projectcopy.restoreKey', { projectId })).toMatchObject({ status: 'upToDate', keyRefusal: null });
    expect(copies()).toHaveLength(1);
  });
});

describe('mesure', () => {
  it('5 000 éléments et 60 000 événements : dépôt, et temps ajouté à la fermeture, dossier joignable puis absent', { timeout: 120_000 }, async () => {
    const id = await seedBigProject(a.app);
    const big = join(env.root, 'entreprise', 'Gros');
    mkdirSync(big);
    await call(a.app, 'projectfolder.move', { projectId: id, folderPath: big });
    const timed = async (action: () => Promise<unknown>) => {
      const t0 = performance.now();
      await action();
      return Math.round(performance.now() - t0);
    };
    /** Plus long moment pendant lequel la partie locale n'a pas répondu. */
    let stuck = 0;
    let last = performance.now();
    const watch = setInterval(() => {
      stuck = Math.max(stuck, performance.now() - last - 5);
      last = performance.now();
    }, 5);
    const first = await timed(() => update(a.app, id));
    clearInterval(watch);
    const open = () => call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    const change = () => call(a.app, 'items.create', { projectId: id, typeKey: 'action', title: 'Un de plus' });
    await update();
    const idle = await timed(() => call(a.app, 'workspace.close', {}));
    await open();
    await change();
    const reachable = await timed(() => call(a.app, 'workspace.close', {}));
    expect(copies(big)).toHaveLength(2);
    await open();
    await change();
    renameSync(big, `${big} (débranché)`);
    const gone = await timed(() => call(a.app, 'workspace.close', {}));
    process.stderr.write(`[mesure] dépôt entier : ${first} ms, ${Math.round(stuck)} ms au plus sans répondre ; fermeture sans changement ${idle} ms, avec copie ${reachable} ms, dossier absent ${gone} ms\n`);
    expect(reachable).toBeLessThan(COPY_TIMES.closeMs + 1_500);
    expect(gone).toBeLessThan(COPY_TIMES.closeMs + 1_500);
  });
});

describe('retrait', () => {
  const erase = async () => {
    await call(a.app, 'projects.delete', { id: projectId, rev: (await call(a.app, 'projects.get', { id: projectId })).project.rev });
    return (await call(a.app, 'trash.purgeProject', { projectId, confirmName: 'École Jaurès' })).projectFolder;
  };
  const strange = 'note de la personne.txt';

  it('projet effacé : clé, copies et marque partent ; un fichier de la personne reste', async () => {
    await work('À effacer');
    await update();
    writeFileSync(at(strange), 'à moi');
    expect(await erase()).toMatchObject({ message: null });
    expect(inside()).toEqual([strange]);
    expect(recorded()).toEqual([]);
    expect(sql(a.app, 'SELECT 1 FROM project_copy_folders')).toEqual([]);
  });

  it('projet effacé, copie d’un autre poste comprise', async () => {
    await update();
    const [name] = copies();
    const { stationTag, fileId } = parseProjectCopyName(name!)!;
    // Posée par un autre poste : la base ne la connaît pas, mais elle dit être à ce projet.
    const other = name!.replace(stationTag, 'abcdefabcdef').replace(fileId, crypto.randomUUID());
    cpSync(at(name!), at(other));
    await erase();
    expect(readdirSync(folder)).toEqual([]);
  });

  it('dossier absent à l’effacement : retiré à son retour', async () => {
    await update();
    renameSync(folder, `${folder} (débranché)`);
    expect((await erase()).message).toContain('réessaiera');
    renameSync(`${folder} (débranché)`, folder);
    await projectFoldersOf(a.app.requireSession().db)!.finishRemovals();
    expect(readdirSync(folder)).toEqual([]);
  });

  it('dossier perdu puis projet repris ailleurs : l’effacement passe aussi par l’ancien dossier', async () => {
    await update();
    const lost = `${folder} (débranché)`;
    renameSync(folder, lost);
    await call(a.app, 'projectfolder.recover', { projectId });
    const next = join(env.root, 'entreprise', 'Nouveau');
    mkdirSync(next);
    await call(a.app, 'projectfolder.move', { projectId, folderPath: next });
    await update();
    renameSync(lost, folder);
    await erase();
    await projectFoldersOf(a.app.requireSession().db)!.finishRemovals();
    expect(readdirSync(next)).toEqual([]);
    expect(existsSync(join(folder, '.project-os')) ? inside() : []).toEqual([]);
  });

  it('ramené dans l’Espace de travail : ce que l’application a posé part', async () => {
    await update();
    await call(a.app, 'projectfolder.bringBack', { projectId });
    expect(readdirSync(folder)).toEqual([]);
    expect(await state()).toMatchObject({ status: 'none' });
    expect(sql(a.app, 'SELECT 1 FROM project_copy_folders')).toEqual([]);
    expect(sql(a.app, 'SELECT 1 FROM project_copy_keys')).toEqual([]);
  });

  it('ramené, une copie inconnue dans le dossier : elle reste, avec la clé qui l’ouvre', async () => {
    await update();
    const [name] = copies();
    const { stationTag, fileId } = parseProjectCopyName(name!)!;
    const other = name!.replace(stationTag, 'abcdefabcdef').replace(fileId, crypto.randomUUID());
    cpSync(at(name!), at(other));
    await call(a.app, 'projectfolder.bringBack', { projectId });
    expect(inside()).toEqual([expect.stringMatching(/^cle-/), other]);
  });

  it('copie tenue par un autre logiciel : le retour le dit et reprend plus tard', async () => {
    await update();
    COPY_HOOKS.step = (name, path) => {
      if (name === 'remove' && path.includes('copie-')) throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    };
    expect((await call(a.app, 'projectfolder.bringBack', { projectId })).move).toMatchObject({ direction: 'back', step: 'switched' });
    expect(copies()).toHaveLength(1);
    delete COPY_HOOKS.step;
    expect((await call(a.app, 'projectfolder.resume', { projectId })).move).toBeNull();
    expect(readdirSync(folder)).toEqual([]);
  });

  it('élément effacé de la corbeille : aucune copie posée ici ne le contient encore', async () => {
    const id = await work('SECRET-A-OUBLIER');
    await update();
    await work('Autre');
    await update();
    await call(a.app, 'items.delete', { id, rev: (await call(a.app, 'items.get', { id })).rev });
    await call(a.app, 'trash.purge', { projectId, targets: [{ kind: 'item', id }] });
    await update();
    expect(copies()).toHaveLength(1);
    expect(await titlesIn(copies()[0]!)).not.toContain('SECRET-A-OUBLIER');
  });
});

it('copies d’un ancien rattachement : comptées, retirées seulement à la demande', async () => {
  await update();
  const former = inside().filter((name) => name !== PROJECT_HOLDER_FILE);
  await call(a.app, 'workspace.close', {});
  // Un autre Espace de travail a repris le dossier, puis celui-ci le reprend : nouvel identifiant.
  const markerPath = join(folder, 'projet-project-os.json');
  const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
  writeFileSync(markerPath, JSON.stringify({ ...marker, folderId: crypto.randomUUID(), workspaceId: crypto.randomUUID() }));
  await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
  await call(a.app, 'projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
  await work('Après la reprise');
  expect(await update()).toMatchObject({ status: 'upToDate', formerFiles: 2 });
  expect(inside()).toEqual(expect.arrayContaining(former));
  expect(await call(a.app, 'projectcopy.clearFormer', { projectId })).toMatchObject({ status: 'upToDate', formerFiles: 0 });
  for (const name of former) expect(inside()).not.toContain(name);
  expect(copies()).toHaveLength(1);
});

describe('cas trouvés à la relecture', () => {
  const OTHER_TAG = 'abcdefabcdef';
  const reattach = async () => {
    const markerPath = join(folder, 'projet-project-os.json');
    const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
    writeFileSync(markerPath, JSON.stringify({ ...marker, folderId: crypto.randomUUID(), workspaceId: crypto.randomUUID() }));
    await call(a.app, 'projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
  };

  it('opération en plusieurs étapes annulée pendant un dépôt : rien n’en reste dans la copie', async () => {
    await work('Validé');
    const lot = (await a.app.invoke('batch.begin', {})) as { data: { id: string } };
    const batch = { batch: lot.data.id };
    expect(await a.app.invoke('items.create', { projectId, typeKey: 'action', title: 'JAMAIS-VALIDE' }, batch)).toMatchObject({ ok: true });
    // Demandé par l'opération elle-même, il attendrait sans fin : refusé.
    expect(await a.app.invoke('projectcopy.update', { projectId }, batch)).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    // Dépôt en fond : il ne passe pas par la file des appels de l'écran.
    const copying = a.app.requireSession().service<ProjectCopies>('projectcopy-deposits', () => expect.unreachable()).update(projectId);
    await new Promise((done) => setTimeout(done, 300));
    expect(copies()).toEqual([]);
    await a.app.invoke('batch.abort', { id: lot.data.id }, batch);
    expect(await copying).toMatchObject({ status: 'upToDate', others: [] });
    const titles = await titlesIn(copies()[0]!);
    expect(titles).toContain('Validé');
    expect(titles).not.toContain('JAMAIS-VALIDE');
  });

  it('point d’avancement effacé de la corbeille : aucune copie posée ici ne le contient encore', async () => {
    const r = await call(a.app, 'report.create', { projectId, reportDate: '2026-12-01', weather: 'watch', weatherNote: 'POINT-A-OUBLIER' });
    await update();
    await work('Un');
    await update();
    await call(a.app, 'report.remove', { id: r.id });
    await call(a.app, 'trash.purge', { projectId, targets: [{ kind: 'report', id: r.id }] });
    await update();
    expect(copies()).toHaveLength(1);
  });

  it('effacement pendant un dépôt : la copie en cours part aussi au dépôt suivant', async () => {
    const id = await work('SECRET-A-OUBLIER');
    const { rev } = await call(a.app, 'items.get', { id });
    await call(a.app, 'items.delete', { id, rev });
    COPY_HOOKS.step = async (name, path) => {
      if (name !== 'publish' || !path.includes('copie-')) return;
      delete COPY_HOOKS.step;
      await call(a.app, 'trash.purge', { projectId, targets: [{ kind: 'item', id }] });
    };
    await update();
    expect(await titlesIn(copies()[0]!)).toContain('SECRET-A-OUBLIER');
    await update();
    expect(copies()).toHaveLength(1);
    expect(await titlesIn(copies()[0]!)).not.toContain('SECRET-A-OUBLIER');
  });

  it('copie d’avant un effacement, tenue par un autre logiciel : retirée au passage suivant, même sans changement', async () => {
    const id = await work('SECRET-A-OUBLIER');
    await update();
    await call(a.app, 'items.delete', { id, rev: (await call(a.app, 'items.get', { id })).rev });
    await call(a.app, 'trash.purge', { projectId, targets: [{ kind: 'item', id }] });
    COPY_HOOKS.step = (name, path) => {
      if (name === 'remove' && path.includes('copie-')) throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    };
    await update();
    expect(copies()).toHaveLength(2);
    delete COPY_HOOKS.step;
    await update();
    expect(copies()).toHaveLength(1);
  });

  it('fichier provisoire laissé par un arrêt brutal : retiré au passage suivant ; celui d’un autre poste reste', async () => {
    await update();
    const { stationTag } = parseProjectCopyName(copies()[0]!)!;
    const temp = (tag: string) => `provisoire-copie-${tag}-${crypto.randomUUID()}.project-os.project-os-tmp`;
    const [mine, theirs] = [temp(stationTag), temp(OTHER_TAG)];
    for (const name of [mine, theirs]) writeFileSync(at(name), 'moitié de copie');
    // Le nom est bien celui qu'emploie un dépôt.
    let seen: string[] = [];
    COPY_HOOKS.step = (name, path) => void (name === 'publish' && path.includes('copie-') && (seen = inside().filter((n) => n.startsWith(`provisoire-copie-${stationTag}-`))));
    await work('Suite');
    await update();
    expect(seen).toHaveLength(1);
    expect(seen).not.toContain(mine);
    expect(inside()).not.toContain(mine);
    expect(inside()).toContain(theirs);
  });

  it('dossier repris : la marque de passage est refaite, et ne se plaint pas de ce même poste', async () => {
    await update();
    const before = JSON.parse(readFileSync(at(PROJECT_HOLDER_FILE), 'utf8'));
    await reattach();
    expect((await update()).holder).toBeNull();
    const after = JSON.parse(readFileSync(at(PROJECT_HOLDER_FILE), 'utf8'));
    expect(after.folderId).not.toBe(before.folderId);
    expect(after.folderId).toBe(JSON.parse(readFileSync(join(folder, 'projet-project-os.json'), 'utf8')).folderId);
  });

  it('marque abîmée : refaite ; d’une version plus récente : laissée', async () => {
    await update();
    const newer = JSON.stringify({ format: 'project-os/project-holder', formatVersion: 2 });
    writeFileSync(at(PROJECT_HOLDER_FILE), newer);
    await work('Un');
    await update();
    expect(readFileSync(at(PROJECT_HOLDER_FILE), 'utf8')).toBe(newer);
    writeFileSync(at(PROJECT_HOLDER_FILE), '{');
    await work('Deux');
    await update();
    expect(JSON.parse(readFileSync(at(PROJECT_HOLDER_FILE), 'utf8'))).toMatchObject({ formatVersion: 1 });
  });

  it('retard : un changement propre à ce poste (affectation) n’en fait pas un', async () => {
    const itemId = await work('Réserver');
    const personId = (await call(a.app, 'people.add', { name: 'Zoé Tilleul' })).people.find((p: { name: string }) => p.name === 'Zoé Tilleul').id;
    await update();
    await call(a.app, 'resources.assign', { projectId, itemId, parts: [{ personId, percent: 37 }] });
    const old = '2026-01-01T00:00:00.000Z';
    const session = a.app.requireSession();
    const { db } = session;
    const own = db.get<{ seq: number }>('SELECT MAX(seq) AS seq FROM events WHERE project_id = ?', projectId)!.seq;
    session.tx(() => withProtectionsLifted(db, () => db.run('UPDATE events SET at = ? WHERE seq = ?', old, own)));
    expect((await state()).status).toBe('upToDate');
    await work('À l’instant');
    expect(await state()).toMatchObject({ status: 'behind', late: false });
  });

  it('`.project-os` remplacé par un lien : rien n’est lu ni retiré là où il mène', async () => {
    await update();
    const elsewhere = join(env.root, 'ailleurs');
    renameSync(join(folder, '.project-os'), elsewhere);
    symlinkSync(elsewhere, join(folder, '.project-os'), 'junction');
    const kept = readdirSync(elsewhere).sort();
    expect((await update()).status).toBe('waiting');
    await call(a.app, 'projects.delete', { id: projectId, rev: (await call(a.app, 'projects.get', { id: projectId })).project.rev });
    await call(a.app, 'trash.purgeProject', { projectId, confirmName: 'École Jaurès' });
    expect(readdirSync(elsewhere).sort()).toEqual(kept);
  });

  it('travail continu dans un autre projet : la copie d’un gros projet attend un moment calme, sans se dire en échec', { timeout: 60_000 }, async () => {
    const id = await seedBigProject(a.app);
    const big = join(env.root, 'entreprise', 'Gros');
    mkdirSync(big);
    await call(a.app, 'projectfolder.move', { projectId: id, folderPath: big });
    const inBig = () => (existsSync(join(big, '.project-os')) ? copies(big) : []);
    Object.assign(COPY_TIMES, { tickMs: 20, idleMs: 0, openMs: 0, soonMs: 0, calmMs: 500, closeMs: 0 });
    await call(a.app, 'workspace.close', {});
    await call(a.app, 'workspace.open', { directory: a.directory, password: SPACE_PW });
    for (let i = 0; i < 60; i++) {
      await work(`Ailleurs ${i}`);
      await new Promise((done) => setTimeout(done, 40));
    }
    expect(inBig()).toEqual([]);
    expect(await state(a.app, id)).toMatchObject({ status: 'never', waiting: null });
    await vi.waitFor(async () => expect(await state(a.app, id)).toMatchObject({ status: 'upToDate' }), { timeout: 20_000, interval: 100 });
    expect(inBig()).toHaveLength(1);
  });

  it('dossier lent : le bouton rend la main, l’écran suit la copie jusqu’au bout', async () => {
    Object.assign(COPY_TIMES, { answerMs: 50 });
    let finir = () => {};
    const lente = new Promise<void>((done) => (finir = done));
    COPY_HOOKS.step = (name, path) => (name === 'publish' && path.includes('copie-') ? lente : undefined);
    expect(await update()).toMatchObject({ running: true });
    finir();
    await vi.waitFor(async () => expect(await state()).toMatchObject({ running: false, status: 'upToDate' }), { timeout: 5_000 });
  });

  it('ancien fichier de clé illisible : ni compté, ni proposé au retrait', async () => {
    await update();
    writeFileSync(at(`cle-${crypto.randomUUID()}.json`), 'illisible');
    await work('Suite');
    expect((await update()).formerFiles).toBe(0);
  });

  it('place de la clé prise par un fichier trop gros : « remettre » le met de côté tel quel', async () => {
    await update();
    const key = inside().find((name) => name.startsWith('cle-'))!;
    writeFileSync(at(key), 'x'.repeat(200_000));
    await work('Suite');
    expect((await update()).keyRefusal).toBe('damaged');
    expect((await call(a.app, 'projectcopy.restoreKey', { projectId })).keyRefusal).toBeNull();
    expect(readFileSync(at(inside().find((name) => name.startsWith('cle-mise-de-cote-'))!), 'utf8')).toHaveLength(200_000);
    expect(JSON.parse(readFileSync(at(key), 'utf8')).format).toBe('project-os/project-key');
  });

  it('copie datée du futur par une horloge déréglée : la suivante compte quand même comme la dernière', async () => {
    await update();
    a.app.requireSession().db.run("UPDATE project_copies SET made_at = '2199-01-01T00:00:00.000Z'");
    await work('Suite');
    await update();
    const names = copies();
    expect((await update()).status).toBe('upToDate');
    expect(copies()).toEqual(names);
  });
});
