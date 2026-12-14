/**
 * SM-21 — critères (1), (3) et (5) du plan : sauvegarde et restauration d'un espace qui porte les objets du Studio
 * (versions publiées avec note, filiation, brouillon archivé, documents attendus rattachés, décisions de points).
 *
 * (1) restauration dans un dossier vide, sur un autre poste simulé : mêmes nombres et mêmes empreintes, lus dans la base ;
 * (3) arrêt brutal (SIGKILL d'un vrai processus enfant) pendant une sauvegarde : espace utilisable, sauvegarde suivante complète ;
 * (5) (J) une sauvegarde échouée donne une ligne au journal technique, sans valeur, titre, nom ni chemin.
 *
 * Liens de modèles de document : SM-19 (en cours) ; ils ne sont pas sur cette base (voir la fiche, « Limites »).
 * Aucune importation d'écran ni de module qui importe React ou `api/client.ts`.
 */
import { buildSync } from 'esbuild';
import { spawn } from 'node:child_process';
import { closeSync, type Dirent, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { testEnv, type TestEnv } from '../helpers/backend';
import { INJECTION, expectNoSensitive } from '../helpers/journal-technique';
import { construireEspaceStudio, empreintesDe, MOT_DE_PASSE, type EspaceStudio } from '../helpers/sm21-studio';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  configureTechLog(null);
  env.cleanup();
});

const poste = (nom: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${nom}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: nom });

describe('SM-21 (1) — restauration dans un dossier vide : mêmes nombres et empreintes', () => {
  it('méthodes, versions, brouillon archivé, documents attendus, décisions de points : identiques sur un autre poste', async () => {
    const a = poste('Auteur');
    const espace = await construireEspaceStudio(env, a);
    const avant = empreintesDe(a);
    // Garde contre un essai vide : chaque famille du Studio est présente dans l'espace sauvegardé.
    expect(avant.nombres.method_draft_archive).toBe(1);
    expect(avant.nombres.method_versions).toBeGreaterThanOrEqual(5);
    expect(avant.nombres.milestone_decisions).toBeGreaterThanOrEqual(1);
    const elements = a.requireSession().db.all<{ method_element: string | null }>('SELECT method_element FROM items WHERE method_element IS NOT NULL ORDER BY method_element');
    expect(elements.map((x) => x.method_element)).toEqual(['doc_note', 'doc_pv']);
    const points = a.requireSession().db.all<{ point_key: string | null }>('SELECT point_key FROM milestone_decisions WHERE point_key IS NOT NULL');
    expect(points.length).toBeGreaterThanOrEqual(1);
    const filiation = a.requireSession().db.all<{ derived_from_key: string | null }>("SELECT derived_from_key FROM method_versions WHERE method_key = 'user.sm21_copie'");
    expect(filiation.every((x) => x.derived_from_key === 'user.sm21_copie' || x.derived_from_key === espace.methodKey)).toBe(true);

    mkdirSync(join(env.root, 'sorties'), { recursive: true });
    const archive = join(env.root, 'sorties', 'studio.posbackup');
    const info = await a.call('backup.create', { destination: archive, password: MOT_DE_PASSE });
    a.dispose();

    const b = poste('Receveur');
    const dossier = join(env.root, 'restaure');
    expect(existsSync(dossier)).toBe(false); // dossier vide ou inexistant
    await expect(b.call('backup.inspect', { path: archive, password: MOT_DE_PASSE })).resolves.toMatchObject({ valid: true });
    const r = await b.call('backup.restore', { path: archive, directory: dossier, password: MOT_DE_PASSE });
    expect(r.summary).toEqual(info.summary);
    await b.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dossier });
    const apres = empreintesDe(b);
    expect(apres.nombres).toEqual(avant.nombres);
    expect(apres.empreintes).toEqual(avant.empreintes);
    // Le brouillon archivé se lit par l'API sur l'espace restauré, comme avant.
    expect(await b.call('methods.archivedDrafts', {})).toHaveLength(1);
  });

  it('témoin : une ligne altérée dans l’espace restauré change l’empreinte (l’essai voit une perte)', async () => {
    const a = poste('Auteur');
    await construireEspaceStudio(env, a);
    const avant = empreintesDe(a);
    // Altération de donnée : un document perd son rattachement (colonne neuve de core.0016).
    a.requireSession().db.run("UPDATE items SET method_element = NULL WHERE method_element = 'doc_pv'");
    const apres = empreintesDe(a);
    expect(apres.empreintes.items_documents).not.toBe(avant.empreintes.items_documents);
    expect(apres.nombres).toEqual(avant.nombres);
  });
});

/* ------------------------------------------------------------------ (3) arrêt brutal pendant une sauvegarde */

// Le module natif de SQLite chiffrant (D-315) est désigné par son chemin : le script regroupé ne le trouve pas seul.
const CHILD_SOURCE = `
import { configureSqliteBinding } from './src/backend/db/sqlite';
import { BackendApp } from './src/backend/app/backend-app';
configureSqliteBinding(${JSON.stringify(resolve(`node_modules/better-sqlite3-multiple-ciphers/prebuilds/${process.platform}-${process.arch}.node`))});
const [settingsDir, dir, destination, pw] = process.argv.slice(2);
const app = new BackendApp({ settingsDir, appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false,
  defaultWorkspacesDir: settingsDir, defaultUserName: 'Enfant' });
app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir }).then(() => app.call('backup.create', { destination, password: pw }))
  .then(() => process.stdout.write('TERMINE'), (e) => { process.stdout.write('ERREUR ' + e.message); process.exit(3); });
`;
let childDir: string;
let childScript: string;
beforeAll(() => {
  childDir = mkdtempSync(join(tmpdir(), 'pos-sm21-enfant-'));
  childScript = join(childDir, 'enfant.cjs');
  buildSync({ stdin: { contents: CHILD_SOURCE, resolveDir: resolve('.'), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: childScript, logLevel: 'error' });
});
afterAll(() => rmSync(childDir, { recursive: true, force: true }));

function bigFile(path: string, mb: number): void {
  mkdirSync(join(path, '..'), { recursive: true });
  const block = Buffer.from(randomBytes(1024 * 1024).map((b) => 0x40 + (b & 0x0f)));
  const fd = openSync(path, 'w');
  for (let i = 0; i < mb; i++) {
    block[0] = i & 0xff;
    writeSync(fd, block);
  }
  closeSync(fd);
}
function bytesUnder(dir: string): number {
  let entries: Dirent[] | undefined;
  try {
    entries = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : undefined;
  } catch {
    return 0;
  }
  let n = 0;
  for (const e of entries ?? []) {
    const p = join(dir, e.name);
    try {
      n += e.isDirectory() ? bytesUnder(p) : statSync(p).size;
    } catch {
      /* supprimé entre-temps */
    }
  }
  return n;
}
const temporaires = (parent: string) => (existsSync(parent) ? readdirSync(parent).filter((n) => n.startsWith('.posbackup-en-cours-')) : []);

function lancerEtTuer(args: string[], killWhen: () => boolean): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', childScript, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += String(d)));
    child.stderr.on('data', (d) => (out += String(d)));
    let tue = false;
    const timer = setInterval(() => {
      if (!tue && killWhen()) {
        tue = true;
        child.kill('SIGKILL');
      }
    }, 2);
    child.on('exit', () => {
      clearInterval(timer);
      if (tue) done();
      else fail(new Error(`le processus s’est terminé avant l’interruption : ${out}`));
    });
  });
}

describe('SM-21 (3) — arrêt brutal pendant une sauvegarde : l’espace reste utilisable', () => {
  it('SIGKILL en pleine copie : aucune archive à la destination ; mêmes empreintes ; écriture possible ; nouvelle sauvegarde complète et restaurable', async () => {
    const a = poste('Auteur');
    const espace: EspaceStudio = await construireEspaceStudio(env, a);
    const avant = empreintesDe(a);
    a.dispose();
    bigFile(join(espace.directory, 'files', 'demo', 'gros.bin'), 48);
    const sorties = join(env.root, 'sorties');
    mkdirSync(sorties, { recursive: true });
    const dest = join(sorties, 'studio.posbackup');

    // Même poste que l'auteur (D-315 : la clé de l'espace y est gardée) ; seul le processus diffère.
    await lancerEtTuer([join(env.root, 'reglages-Auteur'), espace.directory, dest, MOT_DE_PASSE], () => temporaires(sorties).some((t) => bytesUnder(join(sorties, t)) > 4 * 1024 * 1024));
    expect(existsSync(dest)).toBe(false);
    expect(temporaires(sorties)).toHaveLength(1);

    // Relance : verrou orphelin repris, espace utilisable, mêmes empreintes, écriture possible.
    const b = poste('Auteur');
    await b.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: espace.directory });
    const apres = empreintesDe(b);
    expect(apres.nombres).toEqual(avant.nombres);
    expect(apres.empreintes).toEqual(avant.empreintes);
    const ecrit = await b.call('items.create', { projectId: espace.projectId, typeKey: 'action', title: 'Écrit après l’interruption' });
    expect((await b.call('items.get', { id: ecrit.id })).title).toBe('Écrit après l’interruption');
    // Nouvelle sauvegarde : complète, restes supprimés, restaurable avec les mêmes empreintes d'avant l'écriture.
    await b.call('backup.create', { destination: dest, password: MOT_DE_PASSE });
    expect(readdirSync(sorties)).toEqual(['studio.posbackup']);
    const c = poste('Receveur');
    const dossier = join(env.root, 'restaure');
    await c.call('backup.restore', { path: dest, directory: dossier, password: MOT_DE_PASSE });
    await c.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dossier });
    const restaure = empreintesDe(c);
    expect(restaure.nombres.method_draft_archive).toBe(avant.nombres.method_draft_archive);
    expect(restaure.nombres.items_documents).toBe(avant.nombres.items_documents! + 1);
    expect(restaure.empreintes.method_versions).toBe(avant.empreintes.method_versions);
    expect(restaure.empreintes.method_draft_archive).toBe(avant.empreintes.method_draft_archive);
    expect(restaure.empreintes.milestone_decisions).toBe(avant.empreintes.milestone_decisions);
  }, 120_000);
});

/* ------------------------------------------------------------------ (5) (J) sur une sauvegarde échouée */

// ROUGE CONSTATÉ, POUR UN DÉFAUT DU CODE (Demande D2 de la fiche) : aucun appel du journal technique dans backup/. Ne pas désactiver.
describe('SM-21 (5) — (J) une sauvegarde échouée écrit une ligne au journal technique', () => {
  it('destination impossible : l’appel échoue, une ligne « sauvegarde » existe, sans valeur, titre, nom ni chemin ; l’espace reste intact', async () => {
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const a = poste('Jean-Marc');
    const espace = await construireEspaceStudio(env, a);
    const avant = empreintesDe(a);
    // Destination sous un FICHIER (ENOTDIR), dont le nom et le chemin portent les valeurs d'injection.
    const piege = join(env.root, 'Refonte du portail des élus');
    writeFileSync(piege, INJECTION.titre);
    const resultat = await a.invoke('backup.create', { destination: join(piege, 'Jean-Marc Dupont-Lefèvre', 'secret.posbackup'), password: MOT_DE_PASSE });
    expect(resultat.ok).toBe(false);
    expect((resultat as { error?: { code?: string } }).error?.code).toBe('VALIDATION'); // échec expliqué, non INTERNAL : le journal ne le voit pas aujourd’hui
    // Une ligne existe pour cette sauvegarde échouée (code propre à la sauvegarde ou INTERNAL de la méthode).
    const lignes = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    const pourSauvegarde = lignes.filter((l) => l.method === 'backup.create' || (typeof l.code === 'string' && /BACKUP/.test(l.code)));
    expect(pourSauvegarde, 'ligne (J) de la sauvegarde échouée').toHaveLength(1);
    expectNoSensitive(readTechLog());
    for (const morceau of ['posbackup', 'portail', 'Dupont', 'Jean-Marc']) expect(readTechLog()).not.toContain(morceau);
    // L'espace reste utilisable et intact.
    expect(empreintesDe(a)).toEqual(avant);
    await a.call('items.create', { projectId: espace.projectId, typeKey: 'action', title: 'Écrit après l’échec' });
    void readFileSync;
  });
});
