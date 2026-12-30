/**
 * VIT-08 (D-1120, D-1121) : sauvegarder et vérifier une grosse base passe par le vrai programme à part (`dist/main/db-program.js`), le
 * reste de l'application continuant pendant ce temps. Même contenu, mêmes refus qu'en une traite.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { APART_RULES, ApartUnavailable, runApart, useDbProgram } from '../../src/backend/db/apart';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { withProtectionsLifted } from '../../src/backend/modules/trash/purge';
import { childProcessHost, registerNodeProcessHost, type NodeChild } from '../../src/backend/util/node-process';
import { extendEventChain, forgetChainCheck, verifyEventChain, verifyEventChainApart } from '../../src/backend/workspace/event-chain';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
const rules = { ...APART_RULES };
let racine: string;
let programme: string;
let env: TestEnv | null = null;
/** Travaux demandés au programme, dans l'ordre. */
let travaux: string[] = [];
/** Appelé au moment où un travail part, avant que le programme ne le reçoive ; une promesse rendue le retient jusqu'à son terme. */
let avant: ((kind: string, child: NodeChild) => unknown) | null = null;

beforeAll(async () => {
  racine = mkdtempSync(join(tmpdir(), 'pos-base-a-part-'));
  programme = join(racine, 'db-program.cjs');
  await build({ entryPoints: ['src/backend/db/apart-program.ts'], outfile: programme, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error', external: ['better-sqlite3-multiple-ciphers'], nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: `module.paths.push(${JSON.stringify(join(process.cwd(), 'node_modules'))});` } });
  registerNodeProcessHost({
    fork: (...a) => {
      expect(JSON.stringify([a[1], a[2]])).not.toMatch(/key/i);
      const child = childProcessHost.fork(...a);
      const send = child.send.bind(child);
      return Object.assign(child, {
        send: (m: unknown) => {
          const kind = (m as { kind: string }).kind;
          travaux.push(kind);
          const retenu = avant?.(kind, child);
          if (retenu instanceof Promise) void retenu.then(() => send(m));
          else send(m);
        },
      });
    },
  });
});
afterEach(() => {
  env?.cleanup();
  env = null;
  avant = null;
  travaux = [];
  Object.assign(APART_RULES, rules);
  useDbProgram(null);
});
afterAll(() => {
  registerNodeProcessHost(null);
  rmSync(racine, { recursive: true, force: true });
});

async function espace(): Promise<{ app: BackendApp; dir: string; projectId: string }> {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'gros');
  await app.call('workspace.create', { directory: dir, name: 'Gros espace' });
  const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
  for (let i = 0; i < 20; i++) await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${i}` });
  APART_RULES.minBytes = 1;
  useDbProgram(programme);
  return { app, dir, projectId: p.id };
}
const zip = (nom = 'copie.poszip') => join(env!.root, nom);
const reste = () => readdirSync(env!.root).filter((n) => /tmp|partiel|en-cours/i.test(n));
const titres = async (app: BackendApp, file: string, projectId: string) => {
  const to = join(env!.root, `restaure-${Math.random().toString(36).slice(2)}`);
  await app.call('backup.restore', { path: file, password: PW, directory: to });
  await app.call('workspace.open', { directory: to });
  return (await app.call('items.list', { projectId })).map((i) => i.title);
};

describe('sauvegarde d’une grosse base par le programme à part', () => {
  it('copie, compacte, contrôle, puis vérifie et restaure le même contenu', async () => {
    const { app, projectId } = await espace();
    await app.call('backup.create', { destination: zip(), password: PW });
    expect(travaux.slice(0, 3)).toEqual(['copy', 'compact', 'check']);
    travaux = [];
    await app.call('backup.inspect', { path: zip(), password: PW });
    expect(travaux).toEqual(['check']);
    expect(await titres(app, zip(), projectId)).toHaveLength(20);
    expect(reste()).toEqual([]);
  });

  it('une écriture pendant la copie : la copie est refaite et la sauvegarde contient l’écriture', async () => {
    const { app, projectId } = await espace();
    let ecrit: Promise<unknown> | null = null;
    avant = (kind) => {
      if (kind === 'copy' && !ecrit) ecrit = app.call('items.create', { projectId, typeKey: 'action', title: 'Pendant la copie' });
    };
    await app.call('backup.create', { destination: zip(), password: PW });
    await ecrit;
    expect(travaux.filter((t) => t === 'copy')).toHaveLength(2);
    expect(await titres(app, zip(), projectId)).toContain('Pendant la copie');
  });

  it('export de toutes les données : lu sur la copie, refaite si l’on écrit pendant ce temps (D-1280)', async () => {
    const { app, projectId } = await espace();
    let ecrit: Promise<unknown> | null = null;
    avant = (kind) => {
      if (kind === 'copy' && !ecrit) ecrit = app.call('items.create', { projectId, typeKey: 'action', title: 'Pendant la copie' });
    };
    await app.call('backup.exportData', { destination: zip('tout.json'), plain: true });
    await ecrit;
    expect(travaux).toEqual(['copy', 'copy']);
    const doc = JSON.parse(readFileSync(zip('tout.json'), 'utf8')) as { items: { title: string }[] };
    expect(doc.items.map((i) => i.title)).toContain('Pendant la copie');
    expect(doc.items).toHaveLength(21);
    expect(reste()).toEqual([]);
  });

  it('un document d’un dossier de projet change pendant la copie : la sauvegarde garde son dernier texte, et un nouveau document n’est pas dit perdu', async () => {
    const { app, dir } = await espace();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await app.call('projects.create', { name: 'École', methodKey: NOTE_METHOD_KEY })).id;
    const source = (nom: string, texte: string) => {
      const chemin = join(env!.root, nom);
      writeFileSync(chemin, texte);
      return chemin;
    };
    const importer = (title: string, texte: string) => app.call('documents.importFile', { projectId, typeKey: 'note', title, sourcePath: source(`${title}.txt`, texte) });
    const note = (await importer('Note', 'ancien')).item.id;
    const folderPath = join(env!.root, 'entreprise');
    mkdirSync(folderPath);
    await app.call('projectfolder.move', { projectId, folderPath });
    for (const programmePresent of [true, false]) {
      const texte = programmePresent ? 'nouveau' : 'plus nouveau';
      let ecrit: Promise<unknown> | null = null;
      avant = (kind, child) => {
        if (kind !== 'copy') return;
        // Le travail part une fois l'écriture finie : sur un poste lent, une si petite base serait copiée avant elle.
        ecrit ??= app.call('documents.importVersion', { documentId: note, sourcePath: source('v.txt', texte) }).then(() => importer(`Autre ${texte}`, texte));
        // Seconde fois, le programme tombe : l'instantané pris sur place doit être aussi juste.
        return programmePresent ? ecrit : ecrit.then(() => void setTimeout(() => child.kill(), 300));
      };
      const file = zip(`dossier-${programmePresent}.poszip`);
      const info = await app.call('backup.create', { destination: file, password: PW });
      await ecrit;
      expect(info.projectFolders).toEqual([{ projectId, name: 'École', taken: true, message: null, missing: [] }]);
      const to = join(env!.root, `rendu-${programmePresent}`);
      await app.call('backup.restore', { path: file, password: PW, directory: to, copy: {} });
      await app.call('workspace.open', { directory: to });
      expect(readFileSync((await app.call('documents.pathToOpen', { documentId: note })).path, 'utf8')).toBe(texte);
      await app.call('workspace.open', { directory: dir });
    }
  });

  it('une opération en plusieurs étapes commencée pendant la copie est attendue', async () => {
    const { app, projectId } = await espace();
    let fini = false;
    avant = (kind) => {
      if (kind !== 'copy' || fini) return;
      const session = app.requireSession();
      session.beginBatch();
      void app.call('items.create', { projectId, typeKey: 'action', title: 'Fin du lot' }).then(() => setTimeout(() => {
        fini = true;
        session.commitBatch();
      }, 1_500));
    };
    await app.call('backup.create', { destination: zip(), password: PW });
    expect(fini).toBe(true);
    expect(await titres(app, zip(), projectId)).toContain('Fin du lot');
  });

  it('une base modifiée sans cesse est prise sur place après trois copies', async () => {
    const { app, projectId } = await espace();
    let n = 0;
    const ecrits: Promise<unknown>[] = [];
    avant = (kind) => {
      if (kind === 'copy') ecrits.push(app.call('items.create', { projectId, typeKey: 'action', title: `Encore ${n++}` }));
    };
    await app.call('backup.create', { destination: zip(), password: PW });
    await Promise.all(ecrits);
    expect(travaux).toEqual(['copy', 'copy', 'copy', 'check']);
    expect(await titres(app, zip(), projectId)).toHaveLength(23);
  });

  it('programme absent, ou arrêté en plein travail : la sauvegarde se fait sur place', async () => {
    const { app, projectId } = await espace();
    useDbProgram(join(racine, 'absent.cjs'));
    await app.call('backup.create', { destination: zip('sans.poszip'), password: PW });
    useDbProgram(programme);
    avant = (_kind, child) => child.kill();
    await app.call('backup.create', { destination: zip('tue.poszip'), password: PW });
    avant = null;
    expect(await titres(app, zip('sans.poszip'), projectId)).toHaveLength(20);
    await app.call('workspace.open', { directory: join(env!.workspacesDir, 'gros') });
    expect(await titres(app, zip('tue.poszip'), projectId)).toHaveLength(20);
  });

  it('espace fermé pendant la copie : la sauvegarde s’arrête, sans fichier ni reste', async () => {
    const { app } = await espace();
    avant = (kind) => {
      if (kind === 'copy') setImmediate(() => app.closeWorkspace());
    };
    await expect(app.call('backup.create', { destination: zip(), password: PW })).rejects.toBeTruthy();
    expect(existsSync(zip())).toBe(false);
    expect(reste()).toEqual([]);
  });

  it('base abîmée : refusée par le programme comme sur place', async () => {
    env = testEnv();
    const path = join(racine, 'abimee.sqlite');
    writeFileSync(path, Buffer.alloc(8_192, 7));
    useDbProgram(programme);
    await expect(runApart({ kind: 'check', path, key: null }).done).rejects.not.toBeInstanceOf(ApartUnavailable);
    const chiffree = join(racine, 'chiffree.sqlite');
    const key = Buffer.alloc(32, 3);
    const db = new SqliteDb(chiffree, { key });
    db.exec('CREATE TABLE t (x)');
    db.close();
    await expect(runApart({ kind: 'check', path: chiffree, key: Buffer.alloc(32, 4) }).done).rejects.toThrow();
    await runApart({ kind: 'compact', source: chiffree, target: join(racine, 'compacte.sqlite'), key }).done;
    expect(() => new SqliteDb(join(racine, 'compacte.sqlite'), { readOnly: true })).toThrow();
  });
});

describe('contrôle du Journal qui rend la main', () => {
  /** Journal de plus de deux lots de lecture. */
  async function journal() {
    const { app, projectId } = await espace();
    const { db } = app.requireSession();
    const modele = db.get<Record<string, string>>('SELECT * FROM events ORDER BY seq DESC LIMIT 1')!;
    const { seq: _seq, ...reste } = modele;
    const noms = Object.keys(reste);
    db.transaction(() => {
      for (let i = 0; i < 2_600; i++) db.run(`INSERT INTO events (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`, ...noms.map((n) => (n === 'id' ? `essai-${i}` : reste[n]!)));
      extendEventChain(db);
    });
    forgetChainCheck(db);
    return { app, db, projectId };
  }

  it('même résultat qu’en une traite, écritures comprises ; une ligne pas encore lue et réécrite est vue', async () => {
    const { app, db, projectId } = await journal();
    let pauses = 0;
    const r = await verifyEventChainApart(db, async () => {
      if (pauses++ === 0) await app.call('items.create', { projectId, typeKey: 'action', title: 'Pendant le contrôle' });
    });
    expect(pauses).toBeGreaterThan(1);
    expect(r).toMatchObject({ altered: 0, unchained: 0 });
    forgetChainCheck(db);
    let fait = false;
    const vu = await verifyEventChainApart(db, async () => {
      if (fait) return;
      fait = true;
      db.transaction(() => withProtectionsLifted(db, () => db.run('UPDATE events SET actor_name = ? WHERE seq = (SELECT max(seq) FROM events)', 'Autre')));
    });
    expect(vu.altered).toBe(verifyEventChain(db).altered);
    expect(vu).toMatchObject({ altered: 1, unchained: 0 });
  });

  it('un relevé oublié sans cesse finit d’une traite ; l’espace fermé pendant le contrôle est dit', async () => {
    const { app, db } = await journal();
    const r = await verifyEventChainApart(db, async () => forgetChainCheck(db));
    expect(r).toMatchObject({ altered: 0, unchained: 0 });
    forgetChainCheck(db);
    const controle = app.call('backup.auditIntegrity');
    setImmediate(() => app.closeWorkspace());
    await expect(controle).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
  });
});
