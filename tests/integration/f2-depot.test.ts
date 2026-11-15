/**
 * F2 étape 3 — `projectfile.deposit` : le geste 1, déposer le fichier d'un projet dans le dossier réservé du dossier partagé.
 * Jamais d'écrasement, « déjà enregistré tel quel » seulement après relecture entière et recoupement du corps, dépôts
 * simultanés résolus en relecture ou refus clair, rien d'écrit tant que les contrôles ne sont pas passés. Postes simulés.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { depositProject, type DepositInternals } from '../../src/backend/modules/projectfile/shared';
import { PROJECT_FILES_DIR, PROJECT_FILE_PHRASES } from '../../src/core/contracts/project-file';
import { judgeOf } from './f1a-montage';
import { call, depositKit, spaceFingerprint, tree, type DepositKit } from './f2-montage';

const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
const windows = process.platform === 'win32';
let kit: DepositKit;
afterEach(() => kit?.env.cleanup());

const direct = (app: BackendApp, projectId: string, internals: DepositInternals = {}) =>
  depositProject({ session: app.requireSession(), modules: app.modules, profile: app.profile(), projectId, plain: true, secrets: app === kit.marie.app ? kit.marie.secrets : kit.paul.secrets }, internals);
const events = (app: BackendApp, kind = 'project_file_out'): any[] => app.requireSession().db.all('SELECT * FROM events WHERE entity_kind = ? ORDER BY seq', kind);

/** Rien n'est écrit : l'espace et le dossier partagé sont tels qu'avant, et aucun temporaire ne reste. */
async function refusedWithoutWriting(p: Promise<unknown>, expectation: { reason?: string; message?: RegExp; code?: string }): Promise<any> {
  const before = kit.state();
  const e = await p.then(() => null, (x) => x);
  expect(e, 'le dépôt aurait dû être refusé').not.toBeNull();
  if (expectation.reason) expect(e.details?.reason).toBe(expectation.reason);
  if (expectation.code) expect(e.code).toBe(expectation.code);
  expect(e.message).toMatch(expectation.message ?? /[a-zéè]{4}/);
  expect(e.message).not.toMatch(/paquet|empreinte|rejeu|migration|identifiant|fabriqu/i);
  expect(kit.state()).toBe(before);
  expect((readdirSync(kit.shared, { recursive: true }) as string[]).filter((f) => String(f).endsWith('.project-os-tmp'))).toEqual([]);
  return e;
}

describe('F2 — dépôt d’un projet complet', () => {
  it('le fichier est dans projets-partages, nommé lisiblement, relu entier et recoupé ; rien d’autre ne change que le seul événement de dépôt', async () => {
    kit = await depositKit();
    const db = kit.paul.app.requireSession().db;
    const before = spaceFingerprint(db, ['events']);
    const eventsBefore = db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n;
    const r = await kit.deposit();
    expect(r.unchanged).toBe(false);
    expect(r.folderPath).toBe(kit.reserved);
    expect(r.fileName).toMatch(/^\d{8}-D.{1,38}-[0-9a-f]{8}\.posprojet$/);
    expect(kit.files()).toEqual([r.fileName]); // aucun temporaire, aucun autre fichier
    const path = join(kit.reserved, r.fileName);
    expect(statSync(path).size).toBe(r.size);
    const read = await readProjectFile(path, judgeOf(kit.paul));
    expect(read.bodySha256).toBe(r.bodySha256);
    expect(read.header.body.sha256).toBe(r.bodySha256);
    expect(r.counts.items).toBeGreaterThan(0);
    expect(r.events).toBe(read.header.history.events);
    expect(r.head).toEqual(read.header.history.head);
    expect(spaceFingerprint(db, ['events'])).toBe(before);
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n).toBe(eventsBefore + 1);
    const trace = events(kit.paul.app);
    expect(trace).toHaveLength(1);
    expect(trace[0]).toMatchObject({ entity_kind: 'project_file_out', action: 'deposited', project_id: kit.seed.projectId, entity_id: kit.seed.projectId, actor_name: 'Paul' });
  });

  it.skipIf(windows)('mode du fichier : 0640 même sous un umask 077 (fchmod explicite avant publication)', async () => {
    kit = await depositKit();
    const old = process.umask(0o077);
    try {
      const r = await kit.deposit();
      expect(statSync(join(kit.reserved, r.fileName)).mode & 0o777).toBe(0o640);
    } finally {
      process.umask(old);
    }
  });

  it.skipIf(!windows)('témoin Windows du mode 0640 (sauté sous Linux) : pas de droits POSIX, mais le fichier déposé n’est pas en lecture seule', async () => {
    kit = await depositKit();
    const r = await kit.deposit();
    expect(statSync(join(kit.reserved, r.fileName)).mode & 0o222).not.toBe(0);
  });

  it('les anciens fichiers de F1A restent à 0600 : build n’a pas changé', async () => {
    kit = await depositKit();
    const path = join(kit.env.root, 'moi.posprojet');
    await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: path, plain: true });
    if (!windows) expect(statSync(path).mode & 0o777).toBe(0o600);
    // Windows : seul l'attribut lecture seule existe (mode 0o444 ou 0o666) ; le fichier fabriqué doit rester modifiable.
    else expect(statSync(path).mode & 0o222).not.toBe(0);
  });

  it('second dépôt sans changement : « unchanged », rien d’écrit, l’ancien fichier nommé, aucun nouvel événement', async () => {
    kit = await depositKit();
    const first = await kit.deposit();
    const before = kit.state();
    const second = await kit.deposit();
    expect(second).toMatchObject({ unchanged: true, fileName: first.fileName, bodySha256: first.bodySha256 });
    expect(kit.state()).toBe(before);
    expect(events(kit.paul.app)).toHaveLength(1);
  });

  it('dépôt après une modification : un second fichier s’ajoute, le premier est intact octet pour octet', async () => {
    kit = await depositKit();
    const first = await kit.deposit();
    const bytes = readFileSync(join(kit.reserved, first.fileName));
    await call(kit.paul.app, 'items.create', { projectId: kit.seed.projectId, typeKey: 'action', title: 'Appeler l’assurance' });
    const second = await kit.deposit();
    expect(second.unchanged).toBe(false);
    expect(kit.files()).toHaveLength(2);
    expect(kit.files()).toContain(second.fileName);
    expect(readFileSync(join(kit.reserved, first.fileName)).equals(bytes)).toBe(true);
    expect(events(kit.paul.app)).toHaveLength(2);
  });

  it('projet clos et projet archivé se déposent', async () => {
    kit = await depositKit();
    const app = kit.paul.app;
    const p = await call(app, 'projects.create', { name: 'Clos', code: 'CLO', methodKey: 'builtin.simple' });
    await call(app, 'projects.close', { id: p.id, rev: (await call(app, 'projects.get', { id: p.id })).project.rev, kind: 'approved', comment: 'Terminé' });
    expect((await call(app, 'projects.get', { id: p.id })).project.status).toBe('closed');
    expect((await kit.deposit(app, p.id)).unchanged).toBe(false);
    await call(app, 'projects.archive', { id: p.id, rev: (await call(app, 'projects.get', { id: p.id })).project.rev });
    expect((await call(app, 'projects.get', { id: p.id })).project.status).toBe('archived');
    const again = await kit.deposit(app, p.id);
    expect(again.fileName).toMatch(/\.posprojet$/);
    expect(kit.files().length).toBeGreaterThanOrEqual(1);
  });
});

describe('F2 — jamais d’écrasement, doublons, dépôts simultanés', () => {
  it('un fichier de même nom, de contenu différent, apparu avant la publication : refus clair, fichier intact', async () => {
    kit = await depositKit();
    let planted: Buffer | null = null;
    const e = await direct(kit.paul.app, kit.seed.projectId, {
      beforePublish: (target) => {
        planted = Buffer.from('un autre contenu, qui n’est pas celui du dépôt');
        writeFileSync(target, planted);
      },
    }).then(() => null, (x) => x);
    expect(e?.code).toBe('CONFLICT');
    expect(e.message).toMatch(/enregistrement de ce projet est déjà en cours ou a été interrompu/);
    expect(kit.files()).toHaveLength(1);
    expect(readFileSync(join(kit.reserved, kit.files()[0]!)).equals(planted!)).toBe(true);
    expect(events(kit.paul.app)).toHaveLength(0);
  });

  it('deux dépôts simultanés du même projet : un seul fichier, l’autre « unchanged » ou refus clair, jamais un fichier à moitié écrit', async () => {
    kit = await depositKit();
    const results = await Promise.allSettled([kit.deposit(), kit.deposit()]);
    expect(kit.files()).toHaveLength(1);
    expect(kit.files().every((f) => !f.endsWith('.project-os-tmp'))).toBe(true);
    const ok = results.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    expect(ok.length).toBeGreaterThanOrEqual(1);
    expect(ok.filter((r) => !r.value.unchanged)).toHaveLength(1);
    for (const r of results) if (r.status === 'rejected') expect(String((r.reason as Error).message)).toMatch(/déjà en cours ou a été interrompu/);
    await readProjectFile(join(kit.reserved, kit.files()[0]!), judgeOf(kit.paul)); // relu entier : valide
  });

  it('un temporaire de même nom resté d’un autre dépôt : refus clair, rien n’est écrasé, le temporaire n’est pas retiré', async () => {
    kit = await depositKit();
    let temp = '';
    const e = await direct(kit.paul.app, kit.seed.projectId, {
      beforeWrite: (target) => {
        mkdirSync(join(target, '..'), { recursive: true });
        temp = `${target}.project-os-tmp`;
        writeFileSync(temp, 'resté d’une fabrication interrompue');
      },
    }).then(() => null, (x) => x);
    expect(e?.code).toBe('CONFLICT');
    expect(e.message).toMatch(/enregistrement de ce projet est déjà en cours ou a été interrompu/);
    expect(readFileSync(temp, 'utf8')).toBe('resté d’une fabrication interrompue');
    // Nom seul du temporaire : `target` est un chemin absolu, avec des barres obliques inverses sous Windows.
    expect(kit.files()).toEqual([basename(temp)]);
    expect(events(kit.paul.app)).toHaveLength(0);
  });

  it('en-tête vrai, corps altéré (même taille) sous un autre nom : pas de « unchanged », un nouveau fichier est écrit, l’abîmé reste intact', async () => {
    kit = await depositKit();
    const first = await kit.deposit();
    const original = join(kit.reserved, first.fileName);
    const bytes = readFileSync(original);
    rmSync(original);
    const damaged = Buffer.from(bytes);
    const i = damaged.length - 10;
    damaged[i] = damaged[i] === 0x41 ? 0x42 : 0x41; // un octet du corps change, la taille non
    writeFileSync(join(kit.reserved, 'abime.posprojet'), damaged);
    const second = await kit.deposit();
    expect(second.unchanged).toBe(false);
    expect(kit.files()).toEqual(['abime.posprojet', first.fileName].sort());
    expect(readFileSync(join(kit.reserved, 'abime.posprojet')).equals(damaged)).toBe(true);
    expect((await readProjectFile(original, judgeOf(kit.paul))).bodySha256).toBe(first.bodySha256); // le nouveau fichier est valide, de même corps
  });

  it('le fichier de même nom est abîmé : refus clair, jamais remplacé ni supprimé', async () => {
    kit = await depositKit();
    const first = await kit.deposit();
    const path = join(kit.reserved, first.fileName);
    const damaged = readFileSync(path);
    damaged[damaged.length - 10] = damaged[damaged.length - 10] === 0x41 ? 0x42 : 0x41;
    writeFileSync(path, damaged);
    const e = await kit.deposit().then(() => null, (x) => x);
    expect(e?.code).toBe('CONFLICT');
    expect(readFileSync(path).equals(damaged)).toBe(true);
    expect(kit.files()).toEqual([first.fileName]);
  });

  it('plafond d’entrées dépassé : pas de « unchanged », un nouveau fichier est écrit', async () => {
    kit = await depositKit();
    const first = await kit.deposit();
    const original = join(kit.reserved, first.fileName);
    const bytes = readFileSync(original);
    rmSync(original);
    writeFileSync(join(kit.reserved, '20200101-Ancien-0a0a0a0a.posprojet'), bytes); // le même contenu, sous un autre nom
    for (let i = 0; i < 5; i++) writeFileSync(join(kit.reserved, `bruit-${i}.txt`), 'x');
    const second = await direct(kit.paul.app, kit.seed.projectId, { maxEntries: 3 });
    expect(second.unchanged).toBe(false);
    expect(kit.files().filter((f) => f.endsWith('.posprojet'))).toHaveLength(2);
    // Sans le plafond, le même dépôt est reconnu comme déjà enregistré.
    expect((await kit.deposit()).unchanged).toBe(true);
  });
});

describe('F2 — refus : rien n’est écrit', () => {
  it('espace d’équipe', async () => {
    kit = await depositKit();
    kit.paul.app.requireSession().db.run("INSERT INTO access_settings (key, value) VALUES ('team', '1') ON CONFLICT (key) DO UPDATE SET value = '1'");
    await refusedWithoutWriting(kit.deposit(), { reason: 'team_space', code: 'UNSUPPORTED' });
  });
  it('projet inconnu, identifiant d’un autre espace', async () => {
    kit = await depositKit();
    const other = await call(kit.marie.app, 'projects.create', { name: 'Chez Marie', code: 'MAR', methodKey: 'builtin.simple' });
    await refusedWithoutWriting(kit.deposit(kit.paul.app, '01a00000-0000-7000-8000-000000000000'), { code: 'NOT_FOUND', message: /n’existe pas dans cet espace/ });
    await refusedWithoutWriting(kit.deposit(kit.paul.app, other.id), { code: 'NOT_FOUND', message: /n’existe pas dans cet espace/ });
  });
  it('identifiants forgés : chemin, vide, majuscules, 36 signes non conformes, trop long', async () => {
    kit = await depositKit();
    for (const id of ['../x', '..\\x', '../../etc/passwd', 'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz', kit.seed.projectId.toUpperCase(), `${kit.seed.projectId} `, 'projets-partages']) {
      await refusedWithoutWriting(kit.deposit(kit.paul.app, id), { message: /n’existe pas dans cet espace/ });
    }
    // Vide ou trop long : refusé dès le contrat des paramètres.
    for (const id of ['', 'x'.repeat(65)]) await refusedWithoutWriting(kit.deposit(kit.paul.app, id), { code: 'VALIDATION' });
  });
  it('plain absent ou faux : le fichier est en clair, il faut le confirmer', async () => {
    kit = await depositKit();
    await refusedWithoutWriting(call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId }), { code: 'VALIDATION', message: /en clair/ });
    await refusedWithoutWriting(call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: false }), { code: 'VALIDATION', message: /en clair/ });
  });
  it('Dossier des documents non réglé : famille propre au dépôt « folder_not_set »', async () => {
    kit = await depositKit();
    await call(kit.paul.app, 'documents.setFolder', { folderPath: null }); // les documents reviennent dans l'espace
    const e = await refusedWithoutWriting(kit.deposit(), { reason: 'folder_not_set' });
    expect(e.message).toBe(PROJECT_FILE_PHRASES.folder_not_set);
    expect(e.details.reason).not.toBe('documents_folder_required');
  });
  it('partage coupé (dossier détaché) : « folder_unreachable »', async () => {
    kit = await depositKit();
    rmSync(kit.shared, { recursive: true });
    const before = spaceFingerprint(kit.paul.app.requireSession().db);
    const e = await kit.deposit().then(() => null, (x) => x);
    expect(e?.details?.reason).toBe('folder_unreachable');
    expect(e.message).toMatch(/injoignable/);
    expect(spaceFingerprint(kit.paul.app.requireSession().db)).toBe(before);
    expect(existsSync(kit.shared)).toBe(false);
  });
  it('dossier réservé remplacé par un fichier : refus, rien n’est écrit', async () => {
    kit = await depositKit();
    writeFileSync(kit.reserved, 'je suis un fichier');
    await refusedWithoutWriting(kit.deposit(), { reason: 'folder_unreachable', message: /n’est pas un dossier ordinaire/ });
  });
  it('dossier réservé remplacé par un lien : jamais suivi, rien n’est écrit hors du dossier', async () => {
    kit = await depositKit();
    const outside = join(kit.env.root, 'dehors');
    mkdirSync(outside);
    symlinkSync(outside, kit.reserved);
    await refusedWithoutWriting(kit.deposit(), { reason: 'folder_unreachable' });
    expect(readdirSync(outside)).toEqual([]);
  });
  it.skipIf(isRoot || windows)('droits d’écriture retirés (sauté et dit pour le super-utilisateur et sous Windows)', async () => {
    kit = await depositKit();
    chmodSync(kit.shared, 0o555);
    try {
      await refusedWithoutWriting(kit.deposit(), { reason: 'folder_unreachable' });
    } finally {
      chmodSync(kit.shared, 0o755);
    }
  });
  it.skipIf(!isRoot && !windows)('NOTE : l’essai « droits d’écriture retirés » est sauté ici (super-utilisateur ou Windows)', () => {
    expect(true).toBe(true);
  });
  it('disque plein simulé : phrase française, aucun fichier ni temporaire, dossier réservé créé par ce dépôt retiré', async () => {
    kit = await depositKit();
    const failing = (): never => {
      throw Object.assign(new Error('write failed'), { code: 'ENOSPC' });
    };
    const before = kit.state();
    const e = await direct(kit.paul.app, kit.seed.projectId, { beforePublish: failing }).then(() => null, (x) => x);
    expect(e).not.toBeNull();
    expect(e.message).toMatch(/espace disque|disque est plein|plein/i);
    expect(e.message).not.toContain('write failed');
    expect(kit.state()).toBe(before);
    expect(existsSync(kit.reserved)).toBe(false);
  });
  it('disque plein dans un dossier réservé déjà présent : le dossier est gardé, aucun fichier ne reste', async () => {
    kit = await depositKit();
    await kit.deposit(); // crée le dossier réservé
    await call(kit.paul.app, 'items.create', { projectId: kit.seed.projectId, typeKey: 'action', title: 'Une de plus' });
    const failing = (): never => {
      throw Object.assign(new Error('no space'), { code: 'ENOSPC' });
    };
    const before = tree(kit.shared);
    await direct(kit.paul.app, kit.seed.projectId, { beforePublish: failing }).then(() => null, () => null);
    expect(tree(kit.shared)).toEqual(before);
  });
  it('bornes dépassées, méthode introuvable : refus avec la phrase de F1A et aucun dossier réservé créé', async () => {
    kit = await depositKit();
    expect(existsSync(kit.reserved)).toBe(false);
    const fp = kit.state();
    const e = await direct(kit.paul.app, kit.seed.projectId, { limits: { rowsTotal: 3 } }).then(() => null, (x) => x);
    expect(e?.details?.reason).toBe('too_big');
    expect(e.message).toMatch(/trop volumineux/);
    expect(kit.state()).toBe(fp);
    expect(existsSync(kit.reserved)).toBe(false);
    // Méthode introuvable : la ligne de version de méthode du projet disparaît (clés étrangères suspendues le temps de l'essai).
    const db = kit.paul.app.requireSession().db;
    db.exec('PRAGMA foreign_keys = OFF');
    db.run("UPDATE projects SET method_version = '0.0.0-absente' WHERE id = ?", kit.seed.projectId);
    db.exec('PRAGMA foreign_keys = ON');
    const fp2 = kit.state();
    const e2 = await kit.deposit().then(() => null, (x) => x);
    expect(e2?.message).toMatch(/méthode de ce projet est introuvable/);
    expect(kit.state()).toBe(fp2);
    expect(existsSync(kit.reserved)).toBe(false);
  });
  it('seul le dernier moment crée le dossier réservé : tous les refus d’avant n’en laissent aucun', async () => {
    kit = await depositKit();
    for (const internals of [{ limits: { tables: 2 } }, { limits: { inventoryEntries: 1 } }, { limits: { fileBytes: 100 } }, { limits: { headerBytes: 10 } }] as DepositInternals[]) {
      await direct(kit.paul.app, kit.seed.projectId, internals).then(() => null, () => null);
      expect(existsSync(kit.reserved)).toBe(false);
    }
  });
});

describe('F2 — avertissements corrigés : documents et pièces', () => {
  it('une pièce de carte ou de réunion reste sur le poste : phrase « pièces jointes », aucun conseil impossible', async () => {
    kit = await depositKit();
    const r = await kit.deposit();
    const text = r.warnings.join(' | ');
    expect(text).toMatch(/pièces? jointes? (reste|restent) sur ce poste \([^)]*\) : (elle ne voyage|elles ne voyagent) pas avec le projet/);
    expect(text).not.toMatch(/rangez/);
    expect(text).not.toMatch(/documents? (n’est|ne sont) que sur ce poste/);
  });
  it('un document qui n’est que dans l’espace : phrase « documents » avec un conseil réalisable (par build, sans dossier réglé)', async () => {
    kit = await depositKit();
    // Paul sans dossier partagé : ses documents sont dans l'espace.
    const lea = await (await import('./f1a-montage')).poste(kit.env, 'Léa');
    const seed = await (await import('./f1a-montage')).seedDemenagement(lea.app, kit.env);
    const built = await call(lea.app, 'projectfile.build', { projectId: seed.projectId, filePath: join(kit.env.root, 'lea.posprojet'), plain: true });
    const text = built.warnings.join(' | ');
    expect(text).toMatch(/2 documents ne sont que sur ce poste \(dans l’espace : [^)]*Plan du camion[^)]*\) : la personne qui reprendra le projet ne les retrouvera pas ; rangez-les dans le Dossier des documents partagé/);
    expect(text).toMatch(/pièces? jointes? (reste|restent) sur ce poste/);
    // Les deux phrases sont distinctes.
    expect(built.warnings.filter((w: string) => /document/.test(w) && /rangez/.test(w))).toHaveLength(1);
    expect(built.warnings.filter((w: string) => /pièce/.test(w) && !/rangez/.test(w))).toHaveLength(1);
  });
});

describe('F2 — le dépôt n’écrit que dans le dossier réservé', () => {
  it('rien dans le dossier de l’espace, rien à la racine du dossier partagé, rien d’autre que le fichier', async () => {
    kit = await depositKit();
    const rootBefore = readdirSync(kit.shared).sort();
    const space = tree(kit.paul.directory).filter((x) => !x.startsWith('db') && !x.includes('.sqlite'));
    const r = await kit.deposit();
    expect(readdirSync(kit.shared).sort()).toEqual([...rootBefore, PROJECT_FILES_DIR].sort());
    expect(kit.files()).toEqual([r.fileName]);
    const after = tree(kit.paul.directory).filter((x) => !x.startsWith('db') && !x.includes('.sqlite'));
    expect(after.filter((x) => !space.includes(x) && /posprojet|projets-partages/.test(x))).toEqual([]);
  });
});
