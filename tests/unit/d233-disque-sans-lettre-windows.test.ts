/**
 * D233-DISQUE-SANS-LETTRE (UC-42, UC-26), étape 1, session 1b-α : essais **Windows réels**, sautés ailleurs (avec leur raison). Ils
 * n'ont jamais tourné : « non éprouvé sous Windows » jusqu'à la troisième recette Windows (point 10 a de D-226 ; ORCH ajoute ce
 * fichier aux fichiers de cette recette).
 *
 * Hypothèse lue dans le code de libuv, non éprouvée : sous Windows, une jonction (ou un point de montage) vers un volume sans
 * lettre n'est pas vue comme un lien par `lstat` de Node : `lstat` la suit et rend le `dev` du volume visé, et son chemin réel
 * ne se relève pas. Elle passait donc les contrôles de place d'avant D-233 ; elle rend maintenant `unletteredMount`.
 *
 * - jonction vers le chemin de volume `\\?\Volume{…}\` **du même disque** : le chemin réel se relève, le verdict est `elsewhere`
 *   (refus dur, comme avant), jamais `unletteredMount`, et `workspace.allowMount` est refusé : **aucun faux refus « sans lettre »** ;
 * - dossier ordinaire : aucun refus ;
 * - si possible (droits d'administrateur, `diskpart` présent), disque virtuel de 64 Mo attaché sans lettre (avenant D-240, d'après
 *   la quatrième recette : un point de montage a un chemin réel **lisible**, l'hypothèse libuv est fausse pour lui) :
 *   - point de montage (`mountvol`) dans le dossier d'un document : **à sa place**, aucun refus, le document est écrit sur le disque ;
 *   - sans point de montage, **jonction** vers `\\?\Volume{…}\` à la place du dossier d'un document : on attend `unletteredMount`
 *     (l'hypothèse libuv, à éprouver pour ce cas : si le chemin réel se relève, l'essai échoue avec le fait observé, jamais sauté) ;
 *     puis autorisation, accès, retrait, refus ; puis **disque avec lettre**, la jonction en place : verdict `elsewhere`,
 *     `allowMount` refusé (décision 11 d'ORCH).
 *   Le disque est détaché dans un `finally`. Sinon `skip`, avec la raison écrite au journal : le saut ne fait pas échouer la
 *   recette. Ces essais modifient la machine de la recette (disque virtuel, point de montage, jonction, lettre).
 * Aucune variable d'environnement n'est lue côté produit.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { removeTreeSync } from '../../src/backend/util/files';
import type { Binding } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { avecDisqueVirtuel, avecDisqueVirtuelParJonction, sauter } from '../helpers/d233-disque-virtuel';

const ON_WINDOWS = process.platform === 'win32';
const sh = (command: string, args: string[]) => spawnSync(command, args, { encoding: 'utf8' });

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let shared: string;

async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}
async function newDocument(title: string): Promise<{ id: string; dir: string }> {
  const item = await app.call('items.create', { projectId, typeKey: 'note', title });
  return { id: item.id, dir: join(shared, item.id) };
}
const generate = (documentId: string) => app.call('documents.generate', { projectId, templateId, documentId });

beforeEach(async () => {
  if (!ON_WINDOWS) return;
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  await app.call('documents.setFolder', { folderPath: shared });
});
afterEach(() => {
  if (ON_WINDOWS) env.cleanup();
});

describe.skipIf(!ON_WINDOWS)('Windows réel : disque monté sans lettre (non éprouvé sous Windows jusqu’à la troisième recette)', () => {
  it('dossier ordinaire : aucun refus, rien dans la liste des refus', async () => {
    const a = await newDocument('Compte rendu ordinaire');
    mkdirSync(a.dir);
    expect((await generate(a.id)).document.item.id).toBe(a.id);
    expect((await app.call('workspace.mounts')).refused).toEqual([]);
  });

  it('jonction vers le chemin de volume du même disque : le chemin réel se relève, verdict elsewhere (refus dur), jamais « sans lettre » ; allowMount refusé', async (ctx) => {
    const a = await newDocument('Compte rendu jonction');
    const outside = mkdtempSync(join(tmpdir(), 'pos-d233-vol-'));
    try {
      const lettre = outside.slice(0, 3);
      const vol = sh('mountvol', [lettre, '/L']).stdout?.trim() ?? '';
      if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(vol)) sauter(ctx, `chemin de volume de ${lettre} introuvable (mountvol : « ${vol.slice(0, 80)} »)`);
      const mk = sh('cmd', ['/d', '/c', 'mklink', '/J', a.dir, vol + outside.slice(3)]);
      if (mk.status !== 0) sauter(ctx, `jonction vers un chemin de volume impossible sur ce poste (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
      try {
        const e = await rejection(generate(a.id));
        expect(e).toMatchObject({ code: 'CONFLICT' });
        expect(e.message).not.toContain('disque monté sans lettre'); // aucun faux refus « sans lettre »
        expect(e.details).not.toHaveProperty('mount');
        expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
        expect((await app.call('workspace.mounts')).refused).toEqual([]);
        expect(readdirSync(outside)).toEqual([]); // rien n'a été écrit à travers la jonction
      } finally {
        sh('cmd', ['/d', '/c', 'rmdir', a.dir]); // retire la jonction elle-même, jamais sa cible
      }
    } finally {
      removeTreeSync(outside);
    }
  });

  it('disque virtuel sans lettre monté par mountvol dans le dossier (chemin réel lisible : fait de la quatrième recette) : à sa place, aucun refus, le document est écrit sur le disque', async (ctx) => {
    const a = await newDocument('Compte rendu disque monté');
    mkdirSync(a.dir);
    // Disque virtuel créé, attaché sans lettre et monté dans le dossier du document, puis toujours démonté et détaché : aide commune
    // (`tests/helpers/d233-disque-virtuel.ts`, session 1c), qui saute l'essai avec sa raison (écrite au journal) si le poste ne le permet pas.
    await avecDisqueVirtuel(ctx, a.dir, async (disque) => {
      const path = `files/documents/${a.id}`;
      // Avenant D-240 : un point de montage dont le chemin réel est le chemin même par lequel on l'atteint est à sa place.
      const done = await generate(a.id);
      expect(done.document.item.id, `fait observé : ${disque.releve}`).toBe(a.id);
      expect((await app.call('workspace.mounts')).refused).toEqual([]);
      expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
      // Le document est écrit sur le disque : son fichier est sous le point de montage, sur le volume du disque, pas sur celui du partage.
      const file = join(shared, ...done.version.relativePath.slice('files/documents/'.length).split('/'));
      expect(file.startsWith(join(a.dir, sep))).toBe(true);
      expect(existsSync(file)).toBe(true);
      expect(statSync(file, { bigint: true }).dev).toBe(statSync(a.dir, { bigint: true }).dev);
      expect(statSync(file, { bigint: true }).dev).not.toBe(statSync(shared, { bigint: true }).dev);
    });
  }, 240_000);

  it('disque virtuel sans lettre ni point de montage, atteint par une jonction vers son volume : unletteredMount, autorisation, accès, retrait, refus ; puis disque avec lettre : elsewhere', async (ctx) => {
    const a = await newDocument('Compte rendu disque virtuel');
    // Variante sans point de montage de l'aide commune (avenant D-240) : la jonction crée le dossier du document ; elle est retirée
    // par `rmdir` et le disque détaché, toujours.
    await avecDisqueVirtuelParJonction(ctx, a.dir, async (disque) => {
      const path = `files/documents/${a.id}`;
      // L'hypothèse de libuv, à éprouver ici : le chemin réel d'une jonction vers un volume sans lettre ni point de montage ne se
      // relève pas. Si Windows rend un chemin lisible, l'essai échoue avec le fait observé (jamais sauté pour cette raison).
      expect(disque.cheminReel, `fait observé, contraire à l’hypothèse « chemin réel illisible » : ${disque.releve}`).toBeNull();
      const refused = await rejection(generate(a.id));
      expect(refused).toMatchObject({ code: 'CONFLICT', details: { mount: { place: 'documents', path } } });
      expect(refused.message).toContain('est un disque monté sans lettre de lecteur');
      const m = await app.call('workspace.allowMount', { place: 'documents', path, acknowledged: true });
      expect(m.allowed).toHaveLength(1);
      expect((await generate(a.id)).document.item.id).toBe(a.id); // accès : le disque est écrit
      await app.call('workspace.forgetMount', { place: 'documents', path });
      expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT', details: { mount: { place: 'documents', path } } });
      // Le même disque reçoit une lettre, la jonction reste : verdict elsewhere, jamais levable (point 3 des points ouverts).
      await disque.donnerLettre();
      const lettered = await rejection(generate(a.id));
      expect(lettered).toMatchObject({ code: 'CONFLICT' });
      expect(lettered.message).not.toContain('est un disque monté sans lettre de lecteur');
      expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
    });
  }, 240_000);
});
