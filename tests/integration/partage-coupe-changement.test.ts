/**
 * Changement du dossier des documents (chantier `partage-coupe`, ordre 4) : la copie est menée par le programme à part, jamais par la partie
 * locale. Un serveur qui se tait arrête le changement en le disant ; pendant la copie, les documents se lisent et rien ne s'y enregistre.
 */
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import type { BackendApp } from '../../src/backend/app/backend-app';
import { FOLDER_CHANGE } from '../../src/backend/shared/documents-copy';
import { sharedFolders } from '../../src/backend/shared/folders';
import { launchHere } from '../../src/backend/shared/runner';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { placeReads } from '../../src/backend/util/place';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import type { Db } from '../../src/backend/db/sqlite';
import { sha256File } from '../../src/backend/util/hash';
import { contentsKeyOf } from '../../src/backend/workspace/contents-key';
import { documentContents } from '../../src/backend/workspace/document-contents';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import type { Binding } from '../../src/core/contracts/api/documents';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde } from '../helpers/magasin';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { PartageMuet } from '../helpers/partage-muet';

const regles = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let [a, b]: [string, string] = ['', ''];
const refus = (p: Promise<unknown>): Promise<any> => p.then(() => null, (e) => e);
const regler = (folderPath: string | null) => app.call('documents.setFolder', { folderPath });
const regle = async () => (await app.call('documents.getFolder', {})).folder;
const produire = (title: string) => app.call('documents.generate', { projectId, templateId, title });
const fichiers = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.odt$/.test(f)).sort();
let muet: PartageMuet | null = null;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  partage.racine = join(env.root, 'partage');
  [a, b] = [join(partage.racine, 'a'), join(partage.racine, 'b')];
  mkdirSync(a, { recursive: true });
  mkdirSync(b);
  TEST_SERVERS.push(a, b);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await produire('Premier');
});
afterEach(() => {
  TEST_SERVERS.length = 0;
  delete FOLDER_CHANGE.betweenFiles;
  FOLDER_CHANGE.reads = placeReads();
  Object.assign(SHARED_FOLDER_RULES, regles);
  retablirPartage();
  env.cleanup();
  muet?.retire();
  muet = null;
  sharedFolders.useProgram(launchHere);
});

describe('changement du dossier des documents', () => {
  it('vers un partage, d’un partage à un autre, puis retour dans l’Espace : la partie locale ne touche à aucun des deux', async () => {
    Error.stackTraceLimit = 40;
    partage.directs = [];
    const aller = await regler(a);
    expect(aller).toMatchObject({ folder: a, missing: 0 });
    expect(aller.copied).toBeGreaterThan(1);
    await produire('Second');
    partage.directs = [];
    expect(await regler(b)).toMatchObject({ folder: b, missing: 0 });
    expect(await regler(null)).toMatchObject({ folder: null, missing: 0 });
    expect(partage.directs).toEqual([]);
    expect(fichiers(b)).toEqual(fichiers(a));
    for (const d of await app.call('documents.list', { projectId })) expect((await app.call('documents.get', { documentId: d.item.id })).versions.every((v) => v.intact)).toBe(true);
  });

  it.each([
    ['le dossier en usage', () => a],
    ['le nouveau dossier', () => b],
  ])('%s se tait pendant la copie : dit, réglage gardé, puis le même changement réussit', async (_, qui) => {
    await regler(a);
    Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
    muet = new PartageMuet(qui());
    muet.attenteCourte(200);
    sharedFolders.useProgram(muet.launch);
    muet.muetA = 'copyDocuments';
    const e = await refus(regler(b));
    // Sous Windows, les deux dossiers de l'essai sont sur le même disque : les deux se taisent, et le premier est nommé.
    expect(e?.message).toBe(`Le dossier des documents « ${qui()} » est injoignable : il ne répond plus (serveur ou lecteur réseau coupé ?). Le réglage n’a pas été modifié. Rétablissez l’accès, puis réessayez.`);
    muet.muetA = null;
    muet.retour();
    expect(await regle()).toBe(a);
    await produire('Après');
    expect(await regler(b)).toMatchObject({ folder: b, missing: 0 });
  });

  it.each([
    ['refus nommé', false, 1],
    ['« Changer quand même »', true, 16],
  ])('serveur coupé net au milieu de la copie (%s) : jamais « changé » avec des documents laissés derrière', async (_, acceptRefused, premier) => {
    await regler(a);
    for (const titre of ['Deux', 'Trois']) await produire(titre);
    const avant = fichiers(a);
    // Coupé à un appel de la copie, puis à un autre plus loin, jusqu'au bout.
    let passes = 0;
    for (let n = premier; ; n += 31) {
      let compte = -1;
      const ordinaire = launchHere;
      sharedFolders.useProgram((events) => {
        const vrai = ordinaire(events);
        return { ...vrai, send: (m) => {
          if ('do' in m && m.do === 'copyDocuments') Object.assign(partage, { appels: [], coupeAu: (compte = n) });
          vrai.send(m);
        } };
      });
      const e = await refus(app.call('documents.setFolder', { folderPath: b, acceptRefused }));
      Object.assign(partage, { coupe: false, coupeAu: 0 });
      expect(compte).toBe(n);
      // Coupé une fois tout copié et relu : le changement est bon.
      if (e === null) break;
      passes += 1;
      expect(e.message, `appel ${n}`).toMatch(/^Le dossier des documents « .* » est injoignable : il ne répond plus \(serveur ou lecteur réseau coupé \?\)\. Le réglage n’a pas été modifié\./);
      expect(await regle()).toBe(a);
      expect(fichiers(a)).toEqual(avant);
    }
    expect(passes).toBeGreaterThan(10);
    expect(await regle()).toBe(b);
    expect(fichiers(b)).toEqual(avant);
  });

  describe('anciennes versions gardées chiffrées dans l’Espace de travail (D-500)', () => {
    /** Aucun contenu en clair : ni dans l'Espace de travail, ni dans le dossier privé du poste une fois le geste fini. */
    const rienEnClair = (quand: string) => {
      const { db, info } = app.requireSession();
      const versions = (readdirSync(info.directory, { recursive: true }) as string[]).filter((f) => /[\\/](versions|modeles|originals)[\\/].*\./.test(f));
      expect(versions, quand).toEqual([]);
      expect(readdirSync(keptContentsOf(db as Db)!.privateDir()).filter((f) => f.startsWith('copie-')), quand).toEqual([]);
    };
    const conformes = async (racine: string) => {
      const versions = documentContents(app.requireSession().db as Db);
      expect(versions.length).toBeGreaterThan(3);
      for (const { rel, sha256 } of versions) expect(await sha256File(join(racine, ...rel.split('/').slice(2))), rel).toBe(sha256);
    };
    beforeEach(async () => {
      for (const titre of ['Deux', 'Trois']) await produire(titre);
    });

    it.each([
      ['refus nommé', false],
      ['« Changer quand même »', true],
    ])('serveur coupé net au milieu du passage vers un dossier commun (%s) : réglage gardé, rien en clair derrière, puis tout y est', async (_, acceptRefused) => {
      let passes = 0;
      for (let n = 16; ; n += 31) {
        sharedFolders.useProgram((events) => {
          const vrai = launchHere(events);
          return { ...vrai, send: (m) => {
            if ('do' in m && m.do === 'copyDocuments') Object.assign(partage, { appels: [], coupeAu: n });
            vrai.send(m);
          } };
        });
        const e = await refus(app.call('documents.setFolder', { folderPath: a, acceptRefused }));
        Object.assign(partage, { coupe: false, coupeAu: 0 });
        rienEnClair(`appel ${n}`);
        if (e === null) break;
        passes += 1;
        expect(e.message, `appel ${n}`).toMatch(/est injoignable : il ne répond plus .* Le réglage n’a pas été modifié\./);
        expect(await regle()).toBeNull();
      }
      expect(passes).toBeGreaterThan(5);
      expect(await regle()).toBe(a);
      await conformes(a);
    });

    it('le programme à part ne reçoit ni clé ni chemin du magasin, et la copie prêtée se lit au moment du geste', async () => {
      const demandes: string[] = [];
      sharedFolders.useProgram((events) => {
        const vrai = launchHere(events);
        return { ...vrai, send: (m) => {
          if ('do' in m && m.do === 'copyDocuments') demandes.push(JSON.stringify(m));
          vrai.send(m);
        } };
      });
      let vus = 0;
      FOLDER_CHANGE.betweenFiles = (path) => {
        if (/copie-/.test(path) && existsSync(path)) vus += 1;
      };
      await regler(a);
      expect(vus).toBeGreaterThan(3);
      expect(demandes).toHaveLength(1);
      expect(demandes[0]).not.toContain('.contents');
      expect(demandes[0]).not.toContain((contentsKeyOf(app.requireSession().db as Db)!.key as Buffer).toString('base64'));
      rienEnClair('fini');
      await conformes(a);
    });

    it('une copie prêtée retenue par un autre programme : elle seule reste, et part au prêt suivant', async () => {
      const contents = keptContentsOf(app.requireSession().db as Db)!;
      const prises = () => readdirSync(contents.privateDir(), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.parentPath.includes('copie-'));
      partage.retenu = (path) => /copie-.*[\\/]v1-[^\\/]*$/.test(path) && path.includes('modeles');
      await regler(a);
      expect(prises()).toHaveLength(1);
      partage.retenu = null;
      await contents.lendTree([], async () => undefined);
      expect(prises()).toEqual([]);
    });

    it('une version abîmée dans le magasin : nommée, le réglage attend l’accord ; les autres sont copiées', async () => {
      const { db } = app.requireSession();
      const v = (db as Db).get<{ sha256: string; relative_path: string }>('SELECT sha256, relative_path FROM document_versions LIMIT 1')!;
      const garde = fichierGarde(app.requireSession(), v.sha256);
      const octets = readFileSync(garde);
      octets[octets.length - 1]! ^= 1;
      chmodSync(garde, 0o644);
      writeFileSync(garde, octets);
      const e = await refus(regler(a));
      expect(e).toMatchObject({ code: 'CONFLICT', details: { refusedCount: 1, refused: [{ side: 'old', cause: 'unreadable', holdsRecorded: true }] } });
      expect(await regle()).toBeNull();
      expect(await app.call('documents.setFolder', { folderPath: a, acceptRefused: true })).toMatchObject({ folder: a, missing: 1 });
      expect(existsSync(join(a, ...v.relative_path.split('/').slice(2)))).toBe(false);
      rienEnClair('fini');
    });
  });

  describe('dossier débranché avant le changement', () => {
    beforeEach(async () => {
      await regler(a);
      renameSync(a, `${a}-ailleurs`);
    });
    const attendu = { label: 'Le dossier actuel des documents', holdsRecorded: true, advice: expect.stringMatching(/introuvable ou vide.*Rétablissez l’accès/) };

    it.each([
      ['absent', () => undefined],
      ['vide', () => mkdirSync(a)],
      ['remplacé par le dossier d’autres documents', () => (mkdirSync(join(a, randomUUID()), { recursive: true }), writeFileSync(join(a, readdirSync(a)[0]!, 'autre.odt'), 'x'))],
      ['remplacé par un dossier qui ne contient qu’un lien', () => (mkdirSync(a), symlinkSync(env.root, join(a, 'ailleurs'), 'junction'))],
    ])('%s : le changement ne passe pas en silence', async (_, prendre) => {
      prendre();
      const e = await refus(regler(b));
      expect(e).toMatchObject({ code: 'CONFLICT' });
      expect(e.details.refused[0]).toMatchObject(attendu);
      expect(await regle()).toBe(a);
      // Revenu : rien n'a été perdu.
      rmSync(a, { recursive: true, force: true });
      renameSync(`${a}-ailleurs`, a);
      expect(await regler(b)).toMatchObject({ folder: b, missing: 0 });
    });

    it('perdu pour de bon : « Changer quand même » reste possible, et dit ce qui manque', async () => {
      renameSync(`${a}-ailleurs`, a);
      await produire('Dans le partage');
      renameSync(a, `${a}-ailleurs`);
      // Les versions d'avant le partage, l'Espace de travail les garde encore : elles seules repartent. L'autre était dans le dossier perdu.
      expect(await app.call('documents.setFolder', { folderPath: b, acceptRefused: true })).toMatchObject({ folder: b, copied: 2, missing: 1, refusedCount: 1 });
    });

    it('déplacé à la main : rien ne dit que la copie de travail est la même, le choix est demandé', async () => {
      const folderPath = `${a}-ailleurs`;
      expect(await refus(regler(folderPath))).toMatchObject({ code: 'CONFLICT', details: { refused: [{ advice: expect.stringMatching(/même une copie de travail modifiée/) }] } });
      expect(await app.call('documents.setFolder', { folderPath, acceptRefused: true })).toMatchObject({ folder: folderPath, copied: 0, missing: 0 });
      await produire('Ensuite');
    });

    it('retour dans l’Espace, où il reste d’anciennes copies : jamais en silence', async () => {
      expect(await refus(regler(null))).toMatchObject({ code: 'CONFLICT', details: { refusedCount: 1 } });
      expect(await regle()).toBe(a);
    });
  });

  it.each([
    ['le dossier en usage', () => a, false],
    ['le dossier en usage', () => a, true],
    ['le nouveau dossier', () => b, false],
    ['le nouveau dossier', () => b, true],
  ])('%s est remplacé par un autre pendant la copie (accord : %#) : arrêt, réglage gardé', async (_, qui, acceptRefused) => {
    await regler(a);
    let restants = 2;
    FOLDER_CHANGE.betweenFiles = () => {
      if (restants-- !== 0) return;
      renameSync(qui(), `${qui()}-parti`);
      mkdirSync(qui());
    };
    const e = await refus(app.call('documents.setFolder', { folderPath: b, acceptRefused }));
    expect(e?.message).toContain(`« ${qui()} » est injoignable`);
    expect(e?.message).toContain('Le réglage n’a pas été modifié.');
    expect(await regle()).toBe(a);
  });

  it.each([false, true])('le nouveau dossier, déjà rempli en partie, est remplacé pendant la comparaison (accord : %s) : arrêt, réglage gardé', async (acceptRefused) => {
    await regler(b);
    await regler(a);
    await produire('Second');
    // Pendant le plan, à la place d'un document que `b` n'a pas encore : ce qui suit y serait dit absent, donc à copier.
    const nouveau = readdirSync(a).find((nom) => !readdirSync(b).includes(nom))!;
    const lire = FOLDER_CHANGE.reads;
    FOLDER_CHANGE.reads = {
      ...lire,
      lstat: (path) => {
        if (path === join(b, nouveau) && !existsSync(`${b}-parti`)) {
          renameSync(b, `${b}-parti`);
          mkdirSync(b);
        }
        return lire.lstat(path);
      },
    };
    expect((await refus(app.call('documents.setFolder', { folderPath: b, acceptRefused })))?.message).toContain(`« ${b} » est injoignable`);
    expect(await regle()).toBe(a);
  });

  it('deux changements demandés en même temps : le second est refusé, un seul copie', async () => {
    await regler(a);
    const [un, deux] = await Promise.all([refus(regler(b)), refus(regler(null))]);
    expect([un, deux].filter((e) => e === null)).toHaveLength(1);
    expect([un, deux].find((e) => e !== null)?.message).toMatch(/déjà en cours/);
  });

  it('dossier en usage déjà muet : refusé avant de rien copier', async () => {
    await regler(a);
    muet = new PartageMuet(a);
    muet.attenteCourte(200);
    sharedFolders.useProgram(muet.launch);
    muet.muet = true;
    const e = await refus(regler(b));
    expect(e?.message).toMatch(/« .*[\\/]a » est injoignable/);
    expect(muet.gestes).not.toContain('copyDocuments');
    expect(fichiers(b)).toEqual([]);
  });

  it('pendant la copie : les documents se lisent, un enregistrement et un second changement sont refusés tout de suite', async () => {
    await regler(a);
    const lent = (muet = new PartageMuet(b));
    sharedFolders.useProgram(lent.launch);
    lent.delaiMs = 150;
    let fini = false;
    const change = regler(b).finally(() => (fini = true));
    await vi.waitFor(() => expect(lent.gestes).toContain('copyDocuments'));
    const [doc] = await app.call('documents.list', { projectId });
    expect((await app.call('documents.get', { documentId: doc!.item.id })).workingCopy).toBe('unchanged');
    expect((await refus(produire('Trop tôt')))?.message).toBe('Les documents sont en cours de copie vers un autre dossier : rien n’a été enregistré. Réessayez dès que le changement est fini.');
    expect((await refus(regler(null)))?.message).toMatch(/déjà en cours/);
    expect(fini).toBe(false);
    expect(await change).toMatchObject({ folder: b, missing: 0 });
    await produire('Ensuite');
    expect(await app.call('documents.list', { projectId })).toHaveLength(2);
  });
});
