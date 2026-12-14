/**
 * Restauration (UC-03) vers un dossier dont les parents n'existaient pas : retrait des dossiers créés par l'appel quand la
 * restauration est annulée ou échoue (relecture croisée du 2026-10-16, constat « retraits », vérifié sous Linux par un
 * essai jetable avant correction).
 *
 * `restoreArchive` crée les parents de la cible (`mkdirSync` récursif ; `createdRoot` = le plus haut créé). L'extraction
 * peut durer plusieurs minutes : la personne peut, entre-temps, enregistrer un document dans ce dossier tout juste
 * apparu. Avant correction, l'annulation ou l'échec retirait `createdRoot` récursivement (`fs.promises.rm`) : le document
 * disparaissait, et le message affirmait « Aucun fichier partiel n’a été conservé. ». Garanties éprouvées ici :
 * - seuls les dossiers créés par l'appel sont retirés, un à un et seulement vides (`rmdir` non récursif), du plus
 *   profond au plus haut, jamais au-dessus de `createdRoot` ; la remontée s'arrête au premier dossier non vide ;
 * - un fichier posé par la personne reste, intact, avec le dossier qui le contient et ceux qui le contiennent ;
 * - la préparation de la restauration est toujours retirée, et sans fichier de la personne, rien ne reste.
 * Vrais fichiers, aucune panne imitée : chemins atteints sous Linux. Sous Windows, `mkdirSync` rend `createdRoot` sous sa
 * forme `\\?\C:\…` : la chaîne des dossiers créés la ramène à la forme ordinaire (relecture du correctif ; éprouvé sous
 * Linux avec `path.win32` par tests/unit/restore-created-chain.test.ts, non exécuté sous Windows ici).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackendApp } from '../../src/backend/app/backend-app';
import { restoreArchive } from '../../src/backend/modules/backup/archive';
import { keptDbKey } from '../helpers/backend';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { removeTreeSync } from '../../src/backend/util/files';
import { PosError } from '../../src/core/contracts/errors';

const KNOWN = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id));
const roots: string[] = [];
/** D-315 : base sauvegardée chiffrée ; sa clé est celle gardée sur le poste d'essai qui l'a sauvegardée. */
const restoreKept = (path: string, directory: string, known: string[], modules?: Parameters<typeof restoreArchive>[3], ctl?: Parameters<typeof restoreArchive>[4]) =>
  restoreArchive(path, directory, known, modules, ctl, undefined, undefined, undefined, keptDbKey(roots));
afterEach(() => {
  for (const r of roots.splice(0)) removeTreeSync(r);
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-restauration-cree-'));
  roots.push(r);
  return r;
}

/** Sauvegarde réelle (`backup.create`) d'un espace avec un projet et un élément. */
async function backup(r: string): Promise<string> {
  const app = new BackendApp({
    settingsDir: join(r, 'reglages'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    modules: BACKEND_MODULES,
  });
  try {
    await app.call('workspace.create', { directory: join(r, 'espaces', 'source'), name: 'Espace' });
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Avant restauration' });
    const archive = join(r, 'sauvegarde.zip');
    await app.call('backup.create', { destination: archive });
    return archive;
  } finally {
    app.dispose();
  }
}

/**
 * Pendant la restauration, à la fin de l'extraction complète : la personne enregistre `file` (chemin absolu) dans un
 * dossier créé par l'appel ; `cancel` : elle annule ensuite.
 */
function personWritesDuringExtraction(file: string, cancel: boolean) {
  const controller = new AbortController();
  return {
    signal: controller.signal,
    onProgress: (p: { phase: string; doneBytes: number; totalBytes: number }) => {
      if (p.phase !== 'Extraction et contrôle' || p.doneBytes !== p.totalBytes || existsSync(file)) return;
      writeFileSync(file, 'compte rendu de la personne');
      if (cancel) controller.abort();
    },
  };
}

const failure = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const PREPARATION = /\.espace\.restauration-/;

describe('restoreArchive : dossiers créés par l’appel, retirés seulement vides (jamais avec un fichier de la personne)', () => {
  it('annulation après l’extraction, document posé dans le dossier créé : CANCELLED, le document et son dossier restent, la préparation est retirée', async () => {
    const r = root();
    const archive = await backup(r);
    const created = join(r, 'Projets2026');
    const target = join(created, 'espace');
    const doc = join(created, 'compte-rendu.docx');
    const err = await failure(restoreKept(archive, target, KNOWN, undefined, personWritesDuringExtraction(doc, true)));
    expect(PosError.is(err)).toBe(true);
    expect(err).toMatchObject({ code: 'CANCELLED', message: 'Opération annulée à votre demande. Aucun fichier partiel n’a été conservé.' });
    expect(existsSync(doc), 'document de la personne conservé').toBe(true);
    expect(readFileSync(doc, 'utf8')).toBe('compte rendu de la personne');
    // Seul le document reste : ni la cible, ni la préparation.
    expect(readdirSync(created)).toEqual(['compte-rendu.docx']);
  }, 60_000);

  it('échec après l’extraction (WORKSPACE_TOO_NEW), chaîne de dossiers créés, note posée dans le plus haut : les dossiers vides sous elle sont retirés, la note et son dossier restent', async () => {
    const r = root();
    const archive = await backup(r);
    const created = join(r, 'A');
    const target = join(created, 'B', 'C', 'espace');
    const note = join(created, 'note.txt');
    const err = await failure(restoreKept(archive, target, [], undefined, personWritesDuringExtraction(note, false)));
    expect(err).toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
    expect(readFileSync(note, 'utf8')).toBe('compte rendu de la personne');
    expect(readdirSync(created), 'B et C (créés, vides) retirés ; note conservée').toEqual(['note.txt']);
  }, 60_000);

  it('document posé dans le plus profond des dossiers créés : la remontée s’arrête là, aucun dossier parent n’est retiré', async () => {
    const r = root();
    const archive = await backup(r);
    const parent = join(r, 'X', 'Y');
    const doc = join(parent, 'releve.xlsx');
    const err = await failure(restoreKept(archive, join(parent, 'espace'), KNOWN, undefined, personWritesDuringExtraction(doc, true)));
    expect(err).toMatchObject({ code: 'CANCELLED' });
    expect(readFileSync(doc, 'utf8')).toBe('compte rendu de la personne');
    expect(readdirSync(parent)).toEqual(['releve.xlsx']);
    expect(readdirSync(join(r, 'X'))).toEqual(['Y']);
  }, 60_000);

  it('sans fichier de la personne : tous les dossiers créés par l’appel sont retirés, jamais leur parent existant', async () => {
    const r = root();
    const archive = await backup(r);
    const existing = join(r, 'existant');
    mkdirSync(existing);
    writeFileSync(join(existing, 'voisin.txt'), 'voisin');
    const controller = new AbortController();
    const ctl = {
      signal: controller.signal,
      onProgress: (p: { phase: string; doneBytes: number; totalBytes: number }) => {
        if (p.phase === 'Extraction et contrôle' && p.doneBytes === p.totalBytes) controller.abort();
      },
    };
    const err = await failure(restoreKept(archive, join(existing, 'N1', 'N2', 'espace'), KNOWN, undefined, ctl));
    expect(err).toMatchObject({ code: 'CANCELLED' });
    expect(readdirSync(existing), 'N1 et N2 retirés ; le voisin et le dossier existant restent').toEqual(['voisin.txt']);
  }, 60_000);

  it('parent existant VIDE au-dessus des dossiers créés : jamais retiré (la remontée s’arrête au plus haut créé)', async () => {
    // Relecture du correctif (2026-10-16) : la borne « jamais au-dessus de createdRoot » n'était éprouvée par aucun essai
    // (chaque scénario butait sur un dossier non vide).
    const r = root();
    const archive = await backup(r);
    const empty = join(r, 'vide');
    mkdirSync(empty);
    const controller = new AbortController();
    const ctl = {
      signal: controller.signal,
      onProgress: (p: { phase: string; doneBytes: number; totalBytes: number }) => {
        if (p.phase === 'Extraction et contrôle' && p.doneBytes === p.totalBytes) controller.abort();
      },
    };
    const err = await failure(restoreKept(archive, join(empty, 'N1', 'N2', 'espace'), KNOWN, undefined, ctl));
    expect(err).toMatchObject({ code: 'CANCELLED' });
    expect(existsSync(empty), 'dossier existant vide conservé').toBe(true);
    expect(readdirSync(empty), 'N1 et N2 retirés').toEqual([]);
  }, 60_000);

  it('parent déjà existant (rien de créé par l’appel) : seule la préparation est retirée, le fichier voisin reste', async () => {
    const r = root();
    const archive = await backup(r);
    const parent = join(r, 'deja');
    mkdirSync(parent);
    const doc = join(parent, 'pendant.txt');
    const err = await failure(restoreKept(archive, join(parent, 'espace'), KNOWN, undefined, personWritesDuringExtraction(doc, true)));
    expect(err).toMatchObject({ code: 'CANCELLED' });
    expect(readdirSync(parent).filter((n) => PREPARATION.test(n))).toEqual([]);
    expect(readdirSync(parent)).toEqual(['pendant.txt']);
  }, 60_000);
});
